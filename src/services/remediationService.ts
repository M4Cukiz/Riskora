/**
 * remediationService.ts
 *
 * CRUD operations for remediation actions and risk score history.
 * Called by useRemediation hook and EvaluationContext on completion.
 */

import { supabase } from 'integrations/supabase/client';
import type {
  RemediationAction,
  RemediationActionCreate,
  RemediationActionUpdate,
  RemediationStats,
  RiskScoreSnapshot,
  SourcePillar,
  RemediationPriority,
} from '@/types/remediation';
import type { CompositeRiskScore } from '@/types/evaluation';

// ============================================
// REMEDIATION ACTIONS — CRUD
// ============================================

/** Fetch all remediation actions for a supplier */
export async function getRemediationActions(supplierId: string): Promise<RemediationAction[]> {
  const { data, error } = await supabase
    .from('remediation_actions')
    .select('*')
    .eq('supplier_id', supplierId)
    .order('priority', { ascending: true }) // critical first
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[remediationService] getRemediationActions failed:', error.message);
    return [];
  }
  return (data as unknown as RemediationAction[]) || [];
}

/** Create a single remediation action */
export async function createRemediationAction(
  action: RemediationActionCreate,
  userId: string
): Promise<RemediationAction | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.from('remediation_actions') as any)
    .insert({
      supplier_id: action.supplier_id,
      evaluation_id: action.evaluation_id || null,
      title: action.title,
      description: action.description || null,
      source_pillar: action.source_pillar || null,
      source_finding: action.source_finding || null,
      priority: action.priority || 'medium',
      assigned_to: action.assigned_to || null,
      due_date: action.due_date || null,
      status: 'open',
      created_by: userId,
    })
    .select('*')
    .single();

  if (error) {
    console.error('[remediationService] createRemediationAction failed:', error.message);
    return null;
  }

  const created = data as unknown as RemediationAction;

  // Send email when assigned_to looks like an email address
  if (created && action.assigned_to?.includes('@')) {
    sendRemediationAssignmentEmail(created, action.assigned_to).catch(() => {
      // Non-blocking — email failure must not break action creation
    });
  }

  return created;
}

async function sendRemediationAssignmentEmail(
  action: RemediationAction,
  assigneeEmail: string
): Promise<void> {
  const { data: supplierRow } = await supabase
    .from('suppliers')
    .select('name')
    .eq('id', action.supplier_id)
    .single();

  const supplierName = (supplierRow as { name?: string } | null)?.name ?? 'fournisseur';
  const dueLabel = action.due_date
    ? new Date(action.due_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
    : null;

  const priorityColor: Record<string, string> = {
    critical: '#dc2626',
    high: '#ea580c',
    medium: '#d97706',
    low: '#16a34a',
  };
  const color = priorityColor[action.priority] ?? '#64748b';

  const html = `
    <div style="background:#f4f6f8;padding:0;margin:0;width:100%;font-family:'Segoe UI',Arial,sans-serif;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;">
        <tr><td align="center" style="padding:32px 16px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
            <tr>
              <td align="center" style="padding:24px 32px;background:linear-gradient(135deg,#1e3a5f 0%,#2563eb 100%);border-radius:12px 12px 0 0;">
                <h1 style="margin:0;font-size:22px;font-weight:700;color:#fff;">Riskora</h1>
                <p style="margin:4px 0 0;font-size:11px;color:#93c5fd;text-transform:uppercase;letter-spacing:1.5px;">TPRM Solution</p>
              </td>
            </tr>
            <tr>
              <td style="background:#fff;padding:32px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;">
                <h2 style="margin:0 0 16px;font-size:18px;color:#0f172a;">Une action vous a été assignée</h2>
                <p style="font-size:15px;color:#334155;">Bonjour,</p>
                <p style="font-size:15px;color:#334155;">
                  Une action de remédiation vous a été assignée dans le cadre du suivi fournisseur
                  <strong>${supplierName}</strong>.
                </p>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid ${color};border-radius:8px;padding:16px 20px;margin:20px 0;">
                  <p style="margin:0 0 6px;font-size:14px;font-weight:700;color:#0f172a;">${action.title}</p>
                  ${action.description ? `<p style="margin:0 0 8px;font-size:13px;color:#64748b;">${action.description}</p>` : ''}
                  <p style="margin:0;font-size:12px;color:${color};font-weight:600;text-transform:uppercase;">${action.priority}</p>
                  ${dueLabel ? `<p style="margin:6px 0 0;font-size:12px;color:#64748b;">Échéance : <strong>${dueLabel}</strong></p>` : ''}
                </div>
                <p style="margin-top:24px;font-size:14px;color:#64748b;">Cordialement,<br/>L'équipe Riskora</p>
              </td>
            </tr>
            <tr>
              <td style="background:#f8fafc;padding:16px 32px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb;border-top:none;text-align:center;">
                <p style="margin:0;font-size:11px;color:#94a3b8;">&copy; ${new Date().getFullYear()} Riskora — Tous droits réservés.</p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </div>
  `;

  await supabase.functions.invoke('resend-email', {
    body: {
      to: [assigneeEmail],
      subject: `Action assignée : ${action.title} — ${supplierName}`,
      html,
    },
  });
}

/** Update an existing remediation action */
export async function updateRemediationAction(
  id: string,
  updates: RemediationActionUpdate
): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.from('remediation_actions') as any)
    .update(updates)
    .eq('id', id);

  if (error) {
    console.error('[remediationService] updateRemediationAction failed:', error.message);
    return false;
  }
  return true;
}

/** Delete a remediation action */
export async function deleteRemediationAction(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('remediation_actions')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('[remediationService] deleteRemediationAction failed:', error.message);
    return false;
  }
  return true;
}

// ============================================
// REMEDIATION STATS
// ============================================

/** Compute aggregate stats from a list of actions */
export function computeRemediationStats(actions: RemediationAction[]): RemediationStats {
  const now = new Date();
  const stats: RemediationStats = {
    total: actions.length,
    open: 0,
    in_progress: 0,
    resolved: 0,
    accepted: 0,
    deferred: 0,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    completionRate: 0,
    overdue: 0,
  };

  for (const a of actions) {
    // Status counts
    if (a.status in stats) stats[a.status]++;
    // Priority counts
    if (a.priority in stats) stats[a.priority]++;
    // Overdue check
    if (a.due_date && a.status !== 'resolved' && a.status !== 'accepted') {
      if (new Date(a.due_date) < now) {
        stats.overdue++;
      }
    }
  }

  const resolvedOrAccepted = stats.resolved + stats.accepted;
  stats.completionRate = stats.total > 0 ? resolvedOrAccepted / stats.total : 0;

  return stats;
}

// ============================================
// AUTO-GENERATE FROM EVALUATION
// ============================================

/**
 * Auto-generate remediation actions from a completed evaluation's findings
 * and recommendations. Called once when an evaluation is approved.
 */
export async function autoGenerateFromEvaluation(
  supplierId: string,
  evaluationId: string,
  compositeScore: CompositeRiskScore,
  userId: string
): Promise<number> {
  const actions: RemediationActionCreate[] = [];

  // Helper: determine priority from criticality level
  const defaultPriority = mapLevelToPriority(compositeScore.criticalityLevel);

  // Helper: determine due date based on priority
  const getDueDate = (priority: RemediationPriority): string => {
    const d = new Date();
    switch (priority) {
      case 'critical': d.setDate(d.getDate() + 14); break;   // 2 weeks
      case 'high':     d.setDate(d.getDate() + 30); break;   // 1 month
      case 'medium':   d.setDate(d.getDate() + 90); break;   // 3 months
      case 'low':      d.setDate(d.getDate() + 180); break;  // 6 months
    }
    return d.toISOString().split('T')[0]; // YYYY-MM-DD
  };

  // Process recommendations — these become actionable items
  for (const rec of compositeScore.recommendations) {
    const pillar = guessPillar(rec);
    const priority = guessPriority(rec, defaultPriority);

    actions.push({
      supplier_id: supplierId,
      evaluation_id: evaluationId,
      title: rec,
      description: `Action auto-générée à partir de l'évaluation TPRM.`,
      source_pillar: pillar,
      source_finding: rec,
      priority,
      due_date: getDueDate(priority),
    });
  }

  // Bulk insert
  if (actions.length === 0) return 0;

  let created = 0;
  for (const action of actions) {
    const result = await createRemediationAction(action, userId);
    if (result) created++;
  }

  return created;
}

/** Map criticality level to a default priority */
function mapLevelToPriority(level: string): RemediationPriority {
  switch (level) {
    case 'critical': return 'critical';
    case 'high':     return 'high';
    case 'medium':   return 'medium';
    case 'low':      return 'low';
    default:         return 'medium';
  }
}

/** Guess which pillar a recommendation belongs to based on keywords */
function guessPillar(text: string): SourcePillar {
  const lower = text.toLowerCase();
  if (lower.includes('sanction') || lower.includes('criblage') || lower.includes('embargo'))
    return 'sanctions';
  if (lower.includes('document') || lower.includes('collecte') || lower.includes('certificat'))
    return 'documents';
  if (lower.includes('questionnaire') || lower.includes('contrôle') || lower.includes('sécurité') || lower.includes('renforcer'))
    return 'questionnaire';
  if (lower.includes('criticité') || lower.includes('dépendance') || lower.includes('continuité'))
    return 'criticality';
  return 'general';
}

/** Guess priority from recommendation text */
function guessPriority(text: string, fallback: RemediationPriority): RemediationPriority {
  const lower = text.toLowerCase();
  if (lower.includes('immédiat') || lower.includes('urgence') || lower.includes('suspendre') || lower.includes('critique'))
    return 'critical';
  if (lower.includes('prioritaire') || lower.includes('obligatoire'))
    return 'high';
  return fallback;
}

// ============================================
// RISK SCORE HISTORY
// ============================================

/** Fetch score trend data for a supplier */
export async function getRiskScoreHistory(supplierId: string): Promise<RiskScoreSnapshot[]> {
  const { data, error } = await supabase
    .from('risk_score_history')
    .select('*')
    .eq('supplier_id', supplierId)
    .order('recorded_at', { ascending: true });

  if (error) {
    console.error('[remediationService] getRiskScoreHistory failed:', error.message);
    return [];
  }
  return (data as unknown as RiskScoreSnapshot[]) || [];
}

/** Record a score snapshot (called when evaluation completes) */
export async function recordScoreSnapshot(params: {
  supplierId: string;
  evaluationId: string;
  inherentScore: number;
  residualScore: number;
  criticalityLevel: string;
  pillarScores: Record<string, number>;
  dataCompleteness?: number;
  confidenceLevel?: string;
  openActionsCount?: number;
  resolvedActionsCount?: number;
}): Promise<boolean> {
  const { error } = await supabase
    .from('risk_score_history')
    .insert({
      supplier_id: params.supplierId,
      evaluation_id: params.evaluationId,
      inherent_score: params.inherentScore,
      residual_score: params.residualScore,
      criticality_level: params.criticalityLevel,
      pillar_scores: params.pillarScores,
      data_completeness: params.dataCompleteness ?? null,
      confidence_level: params.confidenceLevel ?? null,
      open_actions_count: params.openActionsCount ?? 0,
      resolved_actions_count: params.resolvedActionsCount ?? 0,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

  if (error) {
    console.error('[remediationService] recordScoreSnapshot failed:', error.message);
    return false;
  }
  return true;
}
