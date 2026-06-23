// ============================================
// Remediation & Risk Trend Types — Riskora
// ============================================

// ── Remediation Action ──────────────────────

export type RemediationStatus = 'open' | 'in_progress' | 'resolved' | 'accepted' | 'deferred';
export type RemediationPriority = 'critical' | 'high' | 'medium' | 'low';
export type SourcePillar = 'questionnaire' | 'criticality' | 'documents' | 'sanctions' | 'general';

export interface RemediationAction {
  id: string;
  supplier_id: string;
  evaluation_id: string | null;

  // Content
  title: string;
  description: string | null;
  source_pillar: SourcePillar | null;
  source_finding: string | null;

  // Workflow
  status: RemediationStatus;
  priority: RemediationPriority;
  assigned_to: string | null;
  due_date: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_notes: string | null;

  // Contract linkage & escalation
  contract_id: string | null;
  sla_obligation: string | null;
  escalation_level: number;
  escalated_at: string | null;

  // Metadata
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RemediationActionCreate {
  supplier_id: string;
  evaluation_id?: string | null;
  title: string;
  description?: string;
  source_pillar?: SourcePillar;
  source_finding?: string;
  priority?: RemediationPriority;
  assigned_to?: string;
  due_date?: string;
  contract_id?: string | null;
  sla_obligation?: string;
}

export interface RemediationActionUpdate {
  title?: string;
  description?: string;
  status?: RemediationStatus;
  priority?: RemediationPriority;
  assigned_to?: string | null;
  due_date?: string | null;
  resolution_notes?: string;
  resolved_at?: string;
  resolved_by?: string;
}

// ── Remediation Statistics ──────────────────

export interface RemediationStats {
  total: number;
  open: number;
  in_progress: number;
  resolved: number;
  accepted: number;
  deferred: number;
  // Priority breakdown
  critical: number;
  high: number;
  medium: number;
  low: number;
  // Computed
  completionRate: number; // 0–1
  overdue: number;
}

// ── Risk Score History ──────────────────────

export interface RiskScoreSnapshot {
  id: string;
  supplier_id: string;
  evaluation_id: string | null;

  inherent_score: number;
  residual_score: number;
  criticality_level: string;

  pillar_scores: {
    questionnaireMaturity?: number;
    criticalityExposure?: number;
    documentCompliance?: number;
    sanctionsIntelligence?: number;
  };

  data_completeness: number | null;
  confidence_level: string | null;
  open_actions_count: number;
  resolved_actions_count: number;

  recorded_at: string;
}

// ── Residual Risk Result ────────────────────

export interface ResidualRiskResult {
  inherentScore: number;
  residualScore: number;
  mitigationEffect: number;   // Points gained from resolved actions
  residualLevel: string;      // CriticalityLevel after mitigation
}

// ── UI Labels & Colors ──────────────────────

export const STATUS_CONFIG: Record<RemediationStatus, { label: string; color: string; bgColor: string }> = {
  open:        { label: 'Ouvert',     color: 'text-red-700',    bgColor: 'bg-red-100' },
  in_progress: { label: 'En cours',   color: 'text-blue-700',   bgColor: 'bg-blue-100' },
  resolved:    { label: 'Résolu',     color: 'text-green-700',  bgColor: 'bg-green-100' },
  accepted:    { label: 'Accepté',    color: 'text-gray-700',   bgColor: 'bg-gray-100' },
  deferred:    { label: 'Différé',    color: 'text-yellow-700', bgColor: 'bg-yellow-100' },
};

export const PRIORITY_CONFIG: Record<RemediationPriority, { label: string; color: string; bgColor: string }> = {
  critical: { label: 'Critique', color: 'text-red-800',    bgColor: 'bg-red-200' },
  high:     { label: 'Élevée',  color: 'text-orange-800', bgColor: 'bg-orange-200' },
  medium:   { label: 'Moyenne', color: 'text-yellow-800', bgColor: 'bg-yellow-200' },
  low:      { label: 'Faible',  color: 'text-green-800',  bgColor: 'bg-green-200' },
};
