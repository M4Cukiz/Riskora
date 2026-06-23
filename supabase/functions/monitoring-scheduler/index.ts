// @ts-nocheck
/**
 * monitoring-scheduler — Supabase Edge Function
 *
 * Invoked daily by pg_cron (see migration 20260521100001_cron_jobs.sql).
 * Also callable manually via POST /functions/v1/monitoring-scheduler
 * with Authorization: Bearer <service_role_key>.
 *
 * Responsibilities:
 *   1. Call notify_due_reassessments() to create in-app notifications
 *      for every supplier whose next_assessment_date has passed.
 *   2. Send an email digest to each affected consultant.
 *   3. Log the run to monitoring_scheduler_log.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GMAIL_USER                = Deno.env.get('GMAIL_USER');
const GMAIL_APP_PASSWORD        = Deno.env.get('GMAIL_APP_PASSWORD');
const APP_URL                   = Deno.env.get('APP_URL') || 'https://www.riskora.me';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

interface DueSupplier {
  supplier_id:   string;
  consultant_id: string;
  supplier_name: string;
}

interface ConsultantProfile {
  full_name: string | null;
  email:     string | null;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req: Request) => {
  const startMs = Date.now();

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS });
  }

  // Accept: service-role key, pg_cron header, or any authenticated consultant/admin JWT
  const authHeader = req.headers.get('authorization') || '';
  const isCron        = req.headers.get('x-cron-invocation') === 'true';
  const isServiceRole = authHeader.includes(SUPABASE_SERVICE_ROLE_KEY);
  const hasJwt        = authHeader.toLowerCase().startsWith('bearer ');

  if (!isCron && !isServiceRole && !hasJwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });
  }

  const errors: string[] = [];
  let notifsSent = 0;
  let suppliersChecked = 0;

  try {
    // 1. Call DB function to create notifications + get affected rows
    const { data: dueSuppliers, error: rpcErr } = await supabase
      .rpc('notify_due_reassessments') as { data: DueSupplier[] | null; error: unknown };

    if (rpcErr) {
      errors.push(`notify_due_reassessments failed: ${String(rpcErr)}`);
    }

    const due = dueSuppliers ?? [];
    suppliersChecked = due.length;
    notifsSent = due.length;

    // 2. Group by consultant and send one email digest per consultant
    if (due.length > 0 && GMAIL_USER && GMAIL_APP_PASSWORD) {
      const byConsultant = new Map<string, DueSupplier[]>();
      for (const row of due) {
        const list = byConsultant.get(row.consultant_id) ?? [];
        list.push(row);
        byConsultant.set(row.consultant_id, list);
      }

      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
      });

      for (const [consultantId, suppliers] of byConsultant) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, email')
            .eq('user_id', consultantId)
            .single() as { data: ConsultantProfile | null };

          if (!profile?.email) continue;

          const rows = suppliers.map(s =>
            `<tr>
               <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${s.supplier_name}</td>
               <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:center;">
                 <a href="${APP_URL}/suppliers/${s.supplier_id}"
                    style="color:#2563eb;font-weight:600;">Review</a>
               </td>
             </tr>`
          ).join('');

          const html = `
            <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;">
              <div style="background:linear-gradient(135deg,#1e3a5f,#2563eb);padding:24px 32px;border-radius:12px 12px 0 0;">
                <h1 style="margin:0;color:#fff;font-size:20px;">Riskora — Reassessment Digest</h1>
              </div>
              <div style="background:#fff;padding:32px;border:1px solid #e5e7eb;border-top:none;">
                <p style="color:#334155;">Hi ${profile.full_name ?? 'Consultant'},</p>
                <p style="color:#334155;">
                  The following supplier${suppliers.length > 1 ? 's are' : ' is'} due for reassessment today:
                </p>
                <table style="width:100%;border-collapse:collapse;margin:16px 0;">
                  <thead>
                    <tr style="background:#f8fafc;">
                      <th style="padding:10px 12px;text-align:left;font-size:13px;color:#64748b;border-bottom:2px solid #e5e7eb;">Supplier</th>
                      <th style="padding:10px 12px;text-align:center;font-size:13px;color:#64748b;border-bottom:2px solid #e5e7eb;">Action</th>
                    </tr>
                  </thead>
                  <tbody>${rows}</tbody>
                </table>
                <p style="margin-top:24px;">
                  <a href="${APP_URL}/dashboard"
                     style="background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">
                    Open Dashboard
                  </a>
                </p>
              </div>
              <div style="background:#f8fafc;padding:16px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;text-align:center;">
                <p style="margin:0;font-size:12px;color:#94a3b8;">© ${new Date().getFullYear()} Riskora — Automated monitoring digest</p>
              </div>
            </div>`;

          await transporter.sendMail({
            from:    `Riskora <${GMAIL_USER}>`,
            to:      profile.email,
            subject: `[Riskora] ${suppliers.length} supplier${suppliers.length > 1 ? 's' : ''} due for reassessment`,
            html,
          });
        } catch (emailErr) {
          errors.push(`Email failed for consultant ${consultantId}: ${String(emailErr)}`);
        }
      }
    }
  } catch (err) {
    errors.push(`Scheduler fatal error: ${String(err)}`);
  }

  // 3. Log the run
  await supabase.from('monitoring_scheduler_log').insert({
    run_type:          isCron ? 'cron' : 'manual',
    suppliers_checked: suppliersChecked,
    notifications_sent: notifsSent,
    errors:            errors.length ? errors : [],
    duration_ms:       Date.now() - startMs,
  });

  return new Response(
    JSON.stringify({ ok: true, suppliers_due: suppliersChecked, notifications_sent: notifsSent, errors }),
    { headers: { ...CORS, 'Content-Type': 'application/json' } },
  );
});
