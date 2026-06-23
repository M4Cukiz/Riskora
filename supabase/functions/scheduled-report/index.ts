// @ts-nocheck
/**
 * scheduled-report — Supabase Edge Function
 *
 * Invoked by pg_cron daily at 07:00 UTC. Checks report_schedules for
 * entries whose delivery day matches today, builds an HTML summary
 * email with key portfolio metrics and compliance posture, then sends
 * it via the resend-email function to all recipients.
 *
 * Also callable manually:
 *   POST /functions/v1/scheduled-report
 *   Authorization: Bearer <service_role_key>
 *   Body: { "schedule_id": "<uuid>" }  — optional, runs one specific schedule
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL              = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP_URL                   = Deno.env.get('APP_URL') || 'https://www.riskora.me';

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function todayDayOfWeek()  { return new Date().getDay(); }
function todayDayOfMonth() { return new Date().getDate(); }

// ── Portfolio metrics ─────────────────────────────────────────────────────────

async function getPortfolioMetrics(consultantId: string) {
  // Suppliers accessible to this consultant
  const { data: clients } = await db
    .from('clients')
    .select('id')
    .eq('consultant_id', consultantId);

  const clientIds = (clients ?? []).map((c: any) => c.id);
  if (clientIds.length === 0) return null;

  const { data: suppliers } = await db
    .from('suppliers')
    .select('id, name, status')
    .in('client_id', clientIds);

  const total       = suppliers?.length ?? 0;
  const underReview = suppliers?.filter((s: any) => s.status === 'under_review').length ?? 0;
  const approved    = suppliers?.filter((s: any) => s.status === 'approved').length ?? 0;

  const supplierIds = (suppliers ?? []).map((s: any) => s.id);

  let highRisk = 0;
  if (supplierIds.length > 0) {
    const { data: scores } = await db
      .from('risk_score_history')
      .select('supplier_id, inherent_score, recorded_at')
      .in('supplier_id', supplierIds)
      .order('recorded_at', { ascending: false });

    const latest = new Map<string, number>();
    for (const r of scores ?? []) {
      if (!latest.has(r.supplier_id)) latest.set(r.supplier_id, r.inherent_score);
    }
    highRisk = [...latest.values()].filter(s => s < 40).length;
  }

  const { data: actions } = await db
    .from('remediation_actions')
    .select('id')
    .in('supplier_id', supplierIds)
    .in('status', ['open', 'in_progress']);

  return {
    total,
    approved,
    underReview,
    highRisk,
    openActions: actions?.length ?? 0,
    clientCount: clientIds.length,
  };
}

// ── Email HTML ────────────────────────────────────────────────────────────────

function buildEmailHtml(metrics: any, scheduleLabel: string, frequency: string): string {
  const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const freqLabel = frequency === 'weekly' ? 'hebdomadaire' : 'mensuel';

  const statBlock = (label: string, value: string | number, color: string) => `
    <td style="text-align:center;padding:12px 16px;">
      <div style="font-size:28px;font-weight:700;color:${color};line-height:1;">${value}</div>
      <div style="font-size:11px;color:#64748b;margin-top:4px;">${label}</div>
    </td>
  `;

  return `
  <div style="background:#f4f6f8;padding:0;margin:0;width:100%;font-family:'Segoe UI',Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;">
      <tr><td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

          <!-- Header -->
          <tr>
            <td align="center" style="padding:24px 32px;background:linear-gradient(135deg,#1e3a5f 0%,#2563eb 100%);border-radius:12px 12px 0 0;">
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#fff;">Riskora</h1>
              <p style="margin:6px 0 0;font-size:13px;color:#93c5fd;">
                Rapport ${freqLabel} — ${date}
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#fff;padding:28px 32px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;">
              <h2 style="margin:0 0 6px;font-size:17px;color:#0f172a;">${scheduleLabel}</h2>
              <p style="margin:0 0 20px;font-size:14px;color:#64748b;">
                Voici un résumé de l'état de votre portefeuille fournisseurs.
              </p>

              <!-- Stats grid -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:24px;">
                <tr>
                  ${statBlock('Fournisseurs', metrics.total, '#0f172a')}
                  ${statBlock('Approuvés', metrics.approved, '#16a34a')}
                  ${statBlock('En révision', metrics.underReview, '#2563eb')}
                  ${statBlock('Score < 40', metrics.highRisk, '#dc2626')}
                  ${statBlock('Actions ouvertes', metrics.openActions, '#f97316')}
                </tr>
              </table>

              ${metrics.highRisk > 0 ? `
              <div style="background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #dc2626;border-radius:8px;padding:12px 16px;margin-bottom:20px;">
                <p style="margin:0;font-size:13px;color:#991b1b;">
                  ⚠️ <strong>${metrics.highRisk} fournisseur${metrics.highRisk > 1 ? 's' : ''}</strong>
                  ${metrics.highRisk > 1 ? 'ont' : 'a'} un score de risque critique (< 40). Une réévaluation est recommandée.
                </p>
              </div>
              ` : `
              <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #16a34a;border-radius:8px;padding:12px 16px;margin-bottom:20px;">
                <p style="margin:0;font-size:13px;color:#15803d;">
                  ✅ Aucun fournisseur en situation critique. Portefeuille sous contrôle.
                </p>
              </div>
              `}

              <p style="margin:20px 0 0;text-align:center;">
                <a href="${APP_URL}/reports"
                  style="background:#2563eb;color:#fff;padding:12px 28px;text-decoration:none;
                         border-radius:8px;display:inline-block;font-weight:600;font-size:14px;">
                  Voir le tableau de bord complet
                </a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;padding:16px 32px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb;border-top:none;text-align:center;">
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                Rapport généré automatiquement par Riskora •
                <a href="${APP_URL}/reports" style="color:#2563eb;text-decoration:none;">Gérer mes rapports</a>
              </p>
            </td>
          </tr>

        </table>
      </td></tr>
    </table>
  </div>
  `;
}

// ── Main handler ──────────────────────────────────────────────────────────────

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  let scheduleIdFilter: string | null = null;
  try {
    const body = await req.json().catch(() => ({}));
    scheduleIdFilter = body.schedule_id ?? null;
  } catch {}

  const today = new Date();
  const dow = todayDayOfWeek();
  const dom = todayDayOfMonth();

  // Find due schedules
  let query = db.from('report_schedules').select('*').eq('active', true);
  if (scheduleIdFilter) {
    query = query.eq('id', scheduleIdFilter);
  } else {
    // Weekly: day_of_week matches today
    // Monthly: day_of_month matches today
    query = query.or(`and(frequency.eq.weekly,day_of_week.eq.${dow}),and(frequency.eq.monthly,day_of_month.eq.${dom})`);
  }

  const { data: schedules, error } = await query;
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  const errors: string[] = [];

  for (const sched of schedules ?? []) {
    try {
      const metrics = await getPortfolioMetrics(sched.consultant_id);
      if (!metrics) continue;

      const html = buildEmailHtml(metrics, sched.label, sched.frequency);
      const freqLabel = sched.frequency === 'weekly' ? 'hebdomadaire' : 'mensuel';
      const dateStr = today.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

      await db.functions.invoke('resend-email', {
        body: {
          to: sched.recipients,
          subject: `[Riskora] Rapport ${freqLabel} — ${dateStr}`,
          html,
        },
      });

      await db.from('report_schedules')
        .update({ last_sent_at: new Date().toISOString() })
        .eq('id', sched.id);

      sent++;
    } catch (err: any) {
      errors.push(`schedule ${sched.id}: ${err.message}`);
    }
  }

  return json({ sent, errors, total: schedules?.length ?? 0 });
});
