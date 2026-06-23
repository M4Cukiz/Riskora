/**
 * evaluationService.ts
 *
 * Handles all Supabase persistence for the TPRM evaluation wizard.
 * Called by EvaluationContext whenever state changes.
 */

import { supabase } from 'integrations/supabase/client';
import { EvaluationData, EvaluationStep } from '@/types/evaluation';

export interface SavedEvaluation {
  id: string;
  supplier_id: string;
  client_id: string;
  evaluator_id: string;
  current_step: EvaluationStep;
  evaluation_data: EvaluationData;
  status: string;
  overall_score: number | null;
  criticality_level: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// UPSERT - create or update the evaluation row
// Called on every step navigation + key actions
// ============================================
export async function upsertEvaluation(
  data: EvaluationData,
  currentStep: EvaluationStep
): Promise<string | null> {
  const { supplierId, clientId, evaluatorId, criticalityScore, status } = data;
  if (!supplierId || !evaluatorId) return null;

  // Map any EvaluationData status to the allowed DB CHECK constraint values:
  // 'in_progress' | 'pending_questionnaire' | 'completed' | 'approved' | 'rejected'
  const rawStatus = status as string | undefined;
  const dbStatus =
    rawStatus === 'completed' ? 'completed'
      : rawStatus === 'approved' ? 'approved'
        : rawStatus === 'rejected' ? 'rejected'
          : rawStatus === 'pending_questionnaire' ? 'pending_questionnaire'
            : 'in_progress'; // default for draft, pending_supplier, archived, undefined

  const payload = {
    supplier_id: supplierId,
    client_id: clientId || supplierId,
    evaluator_id: evaluatorId,
    current_step: currentStep as string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    evaluation_data: data as any,
    status: dbStatus,
    overall_score: criticalityScore?.overallScore ?? null,
    criticality_level: (criticalityScore?.criticalityLevel ?? null) as string | null,
  };

  // 1. Try to find an existing active row for this supplier
  const { data: existing } = await supabase
    .from('tprm_evaluations')
    .select('id')
    .eq('supplier_id', supplierId)
    .not('status', 'in', '(completed,approved,rejected)')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    // 2a. UPDATE the existing row
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from('tprm_evaluations') as any)
      .update(payload)
      .eq('id', existing.id);

    if (error) {
      console.error('[evaluationService] update failed:', error.message);
      return null;
    }
    return existing.id;
  } else {
    // 2b. INSERT a fresh row
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: inserted, error } = await (supabase.from('tprm_evaluations') as any)
      .insert(payload)
      .select('id')
      .single();

    if (error) {
      console.error('[evaluationService] insert failed:', error.message);
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (inserted as any)?.id ?? null;
  }
}

// ============================================
// LOAD - resume an in-progress evaluation
// ============================================
export async function loadEvaluation(
  supplierId: string
): Promise<SavedEvaluation | null> {
  const { data, error } = await supabase
    .from('tprm_evaluations')
    .select('*')
    .eq('supplier_id', supplierId)
    .not('status', 'in', '(completed,approved,rejected)')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[evaluationService] load failed:', error.message);
    return null;
  }

  if (!data) return null;

  // Cast the JSONB blob back to EvaluationData
  return {
    ...data,
    current_step: data.current_step as EvaluationStep,
    evaluation_data: data.evaluation_data as unknown as EvaluationData,
  } as SavedEvaluation;
}

// ============================================
// LOAD COMPLETED - load a completed/approved/rejected evaluation for viewing
// ============================================
export async function loadCompletedEvaluation(
  supplierId: string
): Promise<SavedEvaluation | null> {
  const { data, error } = await supabase
    .from('tprm_evaluations')
    .select('*')
    .eq('supplier_id', supplierId)
    .in('status', ['completed', 'approved', 'rejected'])
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[evaluationService] loadCompleted failed:', error.message);
    return null;
  }

  if (!data) return null;

  return {
    ...data,
    current_step: data.current_step as EvaluationStep,
    evaluation_data: data.evaluation_data as unknown as EvaluationData,
  } as SavedEvaluation;
}

// ============================================
// MARK COMPLETE
// ============================================
export async function completeEvaluation(
  data: EvaluationData,
  approved: boolean
): Promise<void> {
  const status = approved ? 'approved' : 'rejected';

  // 1. Mark tprm_evaluations as approved/rejected
  const { error: evalError } = await supabase
    .from('tprm_evaluations')
    .update({ status })
    .eq('supplier_id', data.supplierId)
    .not('status', 'in', '(completed,approved,rejected)');

  if (evalError) {
    console.error('[evaluationService] complete failed:', evalError.message);
  }

  // 2. Always sync to supplier_assessments (approved or rejected) so Dashboard,
  //    History, and status charts always have a record for every finished evaluation.
  const recommendations: string[] = [];
  if (data.approvalNotes) recommendations.push(data.approvalNotes);
  if (data.reviewNotes) recommendations.push(data.reviewNotes);
  if (recommendations.length === 0) recommendations.push("Continuer la surveillance standard.");

  let dbCriticalityLevel = data.criticalityScore?.criticalityLevel || 'medium';
  if (dbCriticalityLevel === 'critical') dbCriticalityLevel = 'very_high';

  const { error: assessError } = await supabase.from('supplier_assessments').insert({
    supplier_id: data.supplierId,
    assessment_type: 'initial',
    overall_score: data.criticalityScore?.overallScore || 0,
    criticality_level: dbCriticalityLevel as "high" | "medium" | "low" | "very_high" | null,
    recommendations,
    status,
    assessed_by: data.evaluatorId,
    assessed_at: new Date().toISOString()
  });

  if (assessError) {
    console.error('[evaluationService] sync to supplier_assessments failed:', assessError.message);
  }

  // 3. Update supplier status and generate remediation only on approval
  if (approved) {
    await supabase.from('suppliers').update({ status: 'approved' }).eq('id', data.supplierId);

    if (data.compositeRiskScore) {
      try {
        const { data: evalRow } = await supabase
          .from('tprm_evaluations')
          .select('id')
          .eq('supplier_id', data.supplierId)
          .eq('status', 'approved')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const evaluationId = evalRow?.id || data.id;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { autoGenerateFromEvaluation, recordScoreSnapshot } = await import('./remediationService' as any);

        const created = await autoGenerateFromEvaluation(
          data.supplierId,
          evaluationId,
          data.compositeRiskScore,
          data.evaluatorId
        );
        if (created > 0) {
          console.log(`[evaluationService] Auto-generated ${created} remediation actions`);
        }

        const inherentScore = data.compositeRiskScore.overallScore;
        await recordScoreSnapshot({
          supplierId: data.supplierId,
          evaluationId,
          inherentScore,
          residualScore: inherentScore,
          criticalityLevel: data.compositeRiskScore.criticalityLevel,
          pillarScores: data.compositeRiskScore.pillarScores,
          dataCompleteness: data.compositeRiskScore.dataCompleteness,
          confidenceLevel: data.compositeRiskScore.confidence?.level,
          openActionsCount: created,
          resolvedActionsCount: 0,
        });
      } catch (err) {
        console.error('[evaluationService] remediation/snapshot generation failed:', err);
      }
    }
  } else {
    await supabase.from('suppliers').update({ status: 'rejected' }).eq('id', data.supplierId);
  }
}

// ============================================
// GENERATE SUPPLIER TOKEN
// Creates a questionnaire_responses row with:
//  - a secure random token
//  - supplier sector/scenario/serviceType context
//  - 14-day expiry
// Returns the shareable URL
// ============================================
export async function generateSupplierToken(params: {
  supplierId: string;
  evaluationId: string | null;
  supplierSector: string;
  supplierScenario: string;
  serviceType: string | null;
  initialResponses?: Record<string, unknown>;
  expiryDays?: number;
}): Promise<{ token: string; url: string; recordId: string } | null> {
  const {
    supplierId,
    evaluationId,
    supplierSector,
    supplierScenario,
    serviceType,
    initialResponses = {},
    expiryDays = 14,
  } = params;

  // Generate a cryptographically random token (32 bytes → 64 hex chars)
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  const token = Array.from(array, b => b.toString(16).padStart(2, '0')).join('');

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + expiryDays);

  // Valid questionnaire_type values per DB CHECK constraint:
  // 'onboarding' | 'complementary' | 'it_security' | 'non_it_operational'
  const questionnaireType = supplierSector === 'it' ? 'it_security' : 'non_it_operational';

  const { data, error } = await supabase
    .from('questionnaire_responses')
    .insert({
      supplier_id: supplierId,
      questionnaire_type: questionnaireType,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      responses: initialResponses as any,
      status: 'pending',
      token,
      expires_at: expiresAt.toISOString(),
      supplier_sector: supplierSector,
      supplier_scenario: supplierScenario,
      service_type: serviceType,
      tprm_evaluation_id: evaluationId,
    })
    .select('id')
    .single();

  if (error) {
    console.error('[evaluationService] token generation failed:', error.message);
    return null;
  }

  const origin = window.location.origin;
  return {
    token,
    url: `${origin}/questionnaire/${token}`,
    recordId: data.id,
  };
}

// ============================================
// FETCH SUPPLIER TOKEN (for "resend" scenarios)
// ============================================
export async function getActiveToken(supplierId: string): Promise<string | null> {
  const { data } = await supabase
    .from('questionnaire_responses')
    .select('token, expires_at, status')
    .eq('supplier_id', supplierId)
    .neq('status', 'completed')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data?.token) return null;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null;
  return data.token;
}
