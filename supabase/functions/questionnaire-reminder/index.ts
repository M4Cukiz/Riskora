// @ts-nocheck
/**
 * questionnaire-reminder — Supabase Edge Function
 *
 * Invoked daily by pg_cron.
 * Finds questionnaire_responses with status='pending' that were
 * sent exactly 3 or 7 days ago (with a ±6 h window) and sends
 * a reminder email to the supplier contact.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GMAIL_USER                = Deno.env.get('GMAIL_USER');
const GMAIL_APP_PASSWORD        = Deno.env.get('GMAIL_APP_PASSWORD');
const APP_URL                   = Deno.env.get('APP_URL') || 'https://www.riskora.me';

const REMINDER_DAYS = [3, 7]; // send reminders at Day 3 and Day 7

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS });
  }

  const authHeader    = req.headers.get('authorization') || '';
  const isCron        = req.headers.get('x-cron-invocation') === 'true';
  const isServiceRole = authHeader.includes(SUPABASE_SERVICE_ROLE_KEY);
  const hasJwt        = authHeader.toLowerCase().startsWith('bearer ');

  if (!isCron && !isServiceRole && !hasJwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });
  }

  const results = { sent: 0, skipped: 0, errors: [] as string[] };

  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Gmail not configured' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
  });

  for (const dayOffset of REMINDER_DAYS) {
    // Window: created between (dayOffset days ago - 6h) and (dayOffset days ago + 6h)
    const windowEnd   = new Date(Date.now() - (dayOffset * 86_400_000 - 6 * 3_600_000));
    const windowStart = new Date(Date.now() - (dayOffset * 86_400_000 + 6 * 3_600_000));

    const { data: rows, error } = await supabase
      .from('questionnaire_responses')
      .select(`
        id, supplier_id, token, expires_at, created_at,
        suppliers!inner (
          name,
          contact_email,
          clients!inner (
            name,
            profiles!inner ( full_name, email )
          )
        )
      `)
      .eq('status', 'pending')
      .gte('created_at', windowStart.toISOString())
      .lte('created_at', windowEnd.toISOString())
      .gt('expires_at', new Date().toISOString());

    if (error) {
      results.errors.push(`Day-${dayOffset} query failed: ${String(error)}`);
      continue;
    }

    for (const row of (rows ?? []) as unknown as any[]) {
      const supplier      = row.suppliers;
      const client        = supplier?.clients;
      const consultantProfile = client?.profiles;
      const contactEmail  = supplier?.contact_email;

      if (!contactEmail) {
        results.skipped++;
        continue;
      }

      const questionnaireUrl = `${APP_URL}/questionnaire/${row.token}`;
      const supplierName     = supplier?.name ?? 'your company';
      const consultantName   = consultantProfile?.full_name ?? 'Riskora';
      const expiresAt        = new Date(row.expires_at).toLocaleDateString('fr-FR', {
        day: '2-digit', month: 'long', year: 'numeric',
      });

      const urgencyLabel = dayOffset === 7 ? '⚠️ Final reminder' : 'Reminder';

      const html = `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;">
          <div style="background:linear-gradient(135deg,#1e3a5f,#2563eb);padding:24px 32px;border-radius:12px 12px 0 0;">
            <h1 style="margin:0;color:#fff;font-size:20px;">Riskora — TPRM Questionnaire</h1>
          </div>
          <div style="background:#fff;padding:32px;border:1px solid #e5e7eb;border-top:none;">
            <p style="color:#334155;">${urgencyLabel}: you have a pending TPRM questionnaire to complete for <strong>${supplierName}</strong>.</p>
            <p style="color:#64748b;font-size:14px;">This questionnaire expires on <strong>${expiresAt}</strong>. Please complete it as soon as possible.</p>
            <p style="margin:24px 0;text-align:center;">
              <a href="${questionnaireUrl}"
                 style="background:#2563eb;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;">
                Complete questionnaire
              </a>
            </p>
            <p style="font-size:13px;color:#64748b;">
              Or copy this link:<br/>
              <a href="${questionnaireUrl}" style="color:#2563eb;word-break:break-all;">${questionnaireUrl}</a>
            </p>
            <p style="margin-top:24px;font-size:14px;color:#64748b;">Regards,<br/>${consultantName}</p>
          </div>
          <div style="background:#f8fafc;padding:16px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;text-align:center;">
            <p style="margin:0;font-size:11px;color:#94a3b8;">© ${new Date().getFullYear()} Riskora — Automated reminder (Day ${dayOffset})</p>
          </div>
        </div>`;

      try {
        await transporter.sendMail({
          from:    `${consultantName} via Riskora <${GMAIL_USER}>`,
          to:      contactEmail,
          subject: `[${urgencyLabel}] TPRM Questionnaire — Action required`,
          html,
          ...(consultantProfile?.email ? { replyTo: consultantProfile.email } : {}),
        });
        results.sent++;
      } catch (emailErr) {
        results.errors.push(`Email to ${contactEmail} failed: ${String(emailErr)}`);
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, ...results }),
    { headers: { 'Content-Type': 'application/json' } },
  );
});
