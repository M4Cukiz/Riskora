// ============================================
// TPRM Composite Risk Scoring Engine
// Riskora — Data-driven scoring from ALL evaluation sources
// ============================================

import type {
  EvaluationData,
  QuestionnaireQuestion,
  QuestionnaireResponse,
  RequiredDocument,
  CollectedDocument,
  CriticalityScore,
  CriticalityLevel,
  CompositeRiskScore,
  ConfidenceScore,
  SupplierSector,
} from '@/types/evaluation';

// ============================================
// PILLAR WEIGHTS (Improvement 5: sector-adaptive)
// ============================================

const DEFAULT_PILLAR_WEIGHTS = {
  questionnaireMaturity: 0.35,
  criticalityExposure: 0.30,
  documentCompliance: 0.15,
  sanctionsIntelligence: 0.20,
};

const IT_PILLAR_WEIGHTS = {
  questionnaireMaturity: 0.40,
  criticalityExposure: 0.25,
  documentCompliance: 0.15,
  sanctionsIntelligence: 0.20,
};

const NON_IT_PILLAR_WEIGHTS = {
  questionnaireMaturity: 0.30,
  criticalityExposure: 0.30,
  documentCompliance: 0.20,
  sanctionsIntelligence: 0.20,
};

function getPillarWeightsForSector(sector?: SupplierSector | null) {
  if (sector === 'it') return IT_PILLAR_WEIGHTS;
  if (sector === 'non-it') return NON_IT_PILLAR_WEIGHTS;
  return DEFAULT_PILLAR_WEIGHTS;
}

// ============================================
// CATEGORY → RISK DOMAIN MAPPING
// ============================================

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General Information',
  iss_governance: 'ISS Governance',
  operational_security: 'Operational Security',
  incident_management: 'Incident Management',
  business_continuity: 'Business Continuity',
  data_protection: 'Data Protection',
  encryption: 'Encryption',
  network_security: 'Network Security',
  supplier_management: 'Subcontractor Management',
  compliance: 'Compliance',
  physical_security: 'Physical Security',
};

// ============================================
// PILLAR 1: QUESTIONNAIRE MATURITY SCORE
// ============================================

interface CategoryScore {
  score: number;
  answeredCount: number;
  totalCount: number;
}

/**
 * Compute a maturity score (0-100) from questionnaire responses.
 *
 * Logic:
 * - For each applicable question, check if a response exists.
 * - Boolean questions: true (positive security answer) = full points, false = 0.
 * - Select questions: scored based on answer favorability (first option = worst, last = best for risk-related).
 *   For simplicity, any non-empty answer gets partial credit proportional to riskWeight.
 * - Each question contributes weighted by its riskWeight (1-5).
 * - Result is (weighted sum of favorable answers) / (max possible weighted sum) × 100.
 * - Grouped by category for breakdown.
 */
export function computeQuestionnaireScore(
  responses: QuestionnaireResponse[],
  applicableQuestions: QuestionnaireQuestion[]
): { overallScore: number; categoryBreakdown: Record<string, CategoryScore>; findings: string[]; recommendations: string[] } {

  const findings: string[] = [];
  const recommendations: string[] = [];

  if (applicableQuestions.length === 0) {
    return {
      overallScore: 50, // Neutral when no questions apply
      categoryBreakdown: {},
      findings: ['No question applicable for this supplier profile'],
      recommendations: [],
    };
  }

  const responseMap = new Map<string, QuestionnaireResponse>();
  for (const r of responses) {
    responseMap.set(r.questionId, r);
  }

  // Per-category accumulators
  const categoryData: Record<string, { earned: number; max: number; answered: number; total: number }> = {};

  let totalEarned = 0;
  let totalMax = 0;
  let answeredCount = 0;
  let highWeightFailures = 0;

  for (const q of applicableQuestions) {
    const cat = q.category;
    if (!categoryData[cat]) {
      categoryData[cat] = { earned: 0, max: 0, answered: 0, total: 0 };
    }
    categoryData[cat].total++;

    const weight = q.riskWeight || 1;
    const maxPoints = weight * 20; // Scale so weight-5 question = 100pts
    categoryData[cat].max += maxPoints;
    totalMax += maxPoints;

    const response = responseMap.get(q.id);
    if (!response) {
      // Unanswered — no points
      continue;
    }

    categoryData[cat].answered++;
    answeredCount++;

    let questionScore = 0;

    if (q.type === 'boolean') {
      // Boolean: true = security control present = full points
      if (response.answer === true || response.answer === 'true') {
        questionScore = maxPoints;
      } else {
        // false on a high-weight question is a significant finding
        if (weight >= 4) {
          highWeightFailures++;
        }
      }
    } else if (q.type === 'select' && q.options && q.options.length > 0) {
      // Improvement 3: Use explicit riskScore if available
      const selectedOption = q.options.find(o => o.value === response.answer);
      if (selectedOption) {
        if (selectedOption.riskScore !== undefined) {
          // riskScore: 0 = no risk (full maturity points), 100 = max risk (0 maturity points)
          questionScore = Math.round(maxPoints * ((100 - selectedOption.riskScore) / 100));
        } else {
          // Fallback: positional scoring (first option = worst, last = best)
          const idx = q.options.indexOf(selectedOption);
          questionScore = Math.round(maxPoints * ((idx + 1) / q.options.length));
        }
      }
    } else if (q.type === 'multi-select' && Array.isArray(response.answer)) {
      // Multi-select: more selections = more controls in place = better
      const totalOptions = q.options?.length || 1;
      const selectedCount = (response.answer as string[]).length;
      questionScore = Math.round(maxPoints * (selectedCount / totalOptions));
    } else if (q.type === 'text' || q.type === 'textarea') {
      // Free text: any non-empty answer = partial credit (60% of max)
      const text = typeof response.answer === 'string' ? response.answer.trim() : '';
      if (text.length > 0) {
        questionScore = Math.round(maxPoints * 0.6);
      }
    } else if (q.type === 'number') {
      // Number: any valid response = partial credit
      if (response.answer !== null && response.answer !== undefined && response.answer !== '') {
        questionScore = Math.round(maxPoints * 0.6);
      }
    } else if (q.type === 'date') {
      // Date: any valid date = partial credit
      if (response.answer && typeof response.answer === 'string' && response.answer.trim().length > 0) {
        questionScore = Math.round(maxPoints * 0.6);
      }
    }

    categoryData[cat].earned += questionScore;
    totalEarned += questionScore;
  }

  // Compute overall and per-category scores
  const rawScore = totalMax > 0 ? (totalEarned / totalMax) * 100 : 50;

  // Enhancement 1: Steeper missing-data penalty.
  // Unanswered questions introduce significant uncertainty — an unscored control may well be absent.
  // New formula: penalty = 1 - 0.5 * (1 - answerRate)
  //   answerRate=1.0 → 1.00 (no penalty)
  //   answerRate=0.8 → 0.90
  //   answerRate=0.5 → 0.75  (was 0.90)
  //   answerRate=0.2 → 0.60  (was 0.84)
  //   answerRate=0.0 → 0.50  (was 0.80)
  const answerRate = applicableQuestions.length > 0
    ? answeredCount / applicableQuestions.length
    : 1;
  const missingDataPenalty = 1 - (0.5 * (1 - answerRate));
  const overallScore = totalMax > 0 ? Math.round(rawScore * missingDataPenalty) : 50;
  const categoryBreakdown: Record<string, CategoryScore> = {};

  for (const [cat, data] of Object.entries(categoryData)) {
    categoryBreakdown[cat] = {
      score: data.max > 0 ? Math.round((data.earned / data.max) * 100) : 0,
      answeredCount: data.answered,
      totalCount: data.total,
    };
  }

  // Generate findings
  const answerRatePercent = applicableQuestions.length > 0
    ? Math.round((answeredCount / applicableQuestions.length) * 100)
    : 0;

  if (answerRatePercent < 50) {
    findings.push(`Low questionnaire response rate (${answerRatePercent}%)`);
    recommendations.push('Complete the security questionnaire for a more accurate assessment');
  } else if (answerRatePercent < 80) {
    findings.push(`Questionnaire partially completed (${answerRatePercent}%)`);
    recommendations.push('Answer the missing questions to refine the score');
  } else {
    findings.push(`Questionnaire well completed (${answerRatePercent}%)`);
  }

  if (highWeightFailures >= 3) {
    findings.push(`${highWeightFailures} critical security controls missing`);
    recommendations.push('Require implementation of the missing critical security controls');
  }

  // Per-category findings for weak areas
  for (const [cat, data] of Object.entries(categoryBreakdown)) {
    if (data.answeredCount > 0 && data.score < 40) {
      const label = CATEGORY_LABELS[cat] || cat;
      findings.push(`Low score in ${label} (${data.score}/100)`);
      recommendations.push(`Strengthen controls in ${label}`);
    }
  }

  return { overallScore, categoryBreakdown, findings, recommendations };
}

// ============================================
// PILLAR 2: CRITICALITY EXPOSURE SCORE
// ============================================

/**
 * Invert criticality score to produce a "safety" score.
 * High criticality (high score from criticalityCalculator) = high risk = LOW safety score.
 */
export function computeCriticalityExposureScore(
  criticalityScore: CriticalityScore | null
): { score: number; findings: string[]; recommendations: string[] } {
  if (!criticalityScore) {
    return {
      score: 50, // Neutral when no criticality assessment
      findings: ['Criticality assessment not performed'],
      recommendations: ['Complete the criticality assessment (step 4)'],
    };
  }

  // Invert: criticalityCalculator gives 0-100 where 100 = most critical
  // We want 0-100 where 100 = safest
  const safetyScore = 100 - criticalityScore.overallScore;

  return {
    score: safetyScore,
    findings: criticalityScore.riskFactors.length > 0
      ? criticalityScore.riskFactors
      : ['No major risk factor identified in the criticality assessment'],
    recommendations: criticalityScore.recommendations,
  };
}

// ============================================
// PILLAR 3: DOCUMENT COMPLIANCE SCORE
// ============================================

/**
 * Compute document compliance: ratio of collected mandatory docs vs required.
 */
export function computeDocumentComplianceScore(
  collectedDocuments: CollectedDocument[],
  requiredDocuments: RequiredDocument[]
): { score: number; findings: string[]; recommendations: string[] } {
  const findings: string[] = [];
  const recommendations: string[] = [];

  if (requiredDocuments.length === 0) {
    return {
      score: 100, // No docs required = perfect compliance
      findings: ['No document required for this profile'],
      recommendations: [],
    };
  }

  const mandatoryDocs = requiredDocuments.filter(d => d.mandatory);
  const optionalDocs = requiredDocuments.filter(d => !d.mandatory);

  const collectedIds = new Set(collectedDocuments.map(d => d.documentId));

  // Mandatory docs: critical
  const mandatoryCollected = mandatoryDocs.filter(d => collectedIds.has(d.id)).length;
  const mandatoryRate = mandatoryDocs.length > 0
    ? mandatoryCollected / mandatoryDocs.length
    : 1;

  // Optional docs: bonus
  const optionalCollected = optionalDocs.filter(d => collectedIds.has(d.id)).length;
  const optionalRate = optionalDocs.length > 0
    ? optionalCollected / optionalDocs.length
    : 1;

  // Weighted: 80% mandatory compliance + 20% optional bonus
  const score = Math.round(mandatoryRate * 80 + optionalRate * 20);

  // Verified docs bonus
  const verifiedCount = collectedDocuments.filter(d => d.verified).length;
  const verifiedBonus = collectedDocuments.length > 0
    ? Math.round((verifiedCount / collectedDocuments.length) * 10)
    : 0;

  const finalScore = Math.min(100, score + verifiedBonus);

  // Generate findings
  if (mandatoryRate < 1) {
    const missing = mandatoryDocs.length - mandatoryCollected;
    findings.push(`${missing} mandatory document(s) missing out of ${mandatoryDocs.length}`);
    recommendations.push('Collect all mandatory documents before validation');

    // List specific missing docs
    const missingDocs = mandatoryDocs.filter(d => !collectedIds.has(d.id));
    for (const d of missingDocs.slice(0, 3)) {
      findings.push(`Missing document: ${d.nameFr || d.name}`);
    }
    if (missingDocs.length > 3) {
      findings.push(`…and ${missingDocs.length - 3} other missing document(s)`);
    }
  } else {
    findings.push('All mandatory documents collected');
  }

  if (verifiedCount > 0) {
    findings.push(`${verifiedCount}/${collectedDocuments.length} document(s) verified`);
  } else if (collectedDocuments.length > 0) {
    recommendations.push('Verify the authenticity of the collected documents');
  }

  return { score: finalScore, findings, recommendations };
}

// ============================================
// PILLAR 4: SANCTIONS & INTELLIGENCE SCORE
// ============================================

export interface SanctionsScreeningResult {
  score: number;           // 0-100 from sanctionsRiskIntegration
  riskLevel: string;       // 'clear' | 'low' | 'medium' | 'high' | 'critical'
  findings: string[];
  recommendations: string[];
}

/**
 * Use sanctions screening result if available. Default to neutral if not screened.
 */
export function computeSanctionsScore(
  sanctionsResult?: SanctionsScreeningResult | null
): { score: number; findings: string[]; recommendations: string[] } {
  if (!sanctionsResult) {
    return {
      // Enhancement 2: Unknown ≠ safe. 40 (below neutral) signals that the absence
      // of a sanctions check is itself a risk factor, not a clean bill of health.
      score: 40,
      findings: ['Sanctions screening not performed'],
      recommendations: ['Perform a sanctions screening before approving the supplier'],
    };
  }

  return {
    score: sanctionsResult.score,
    findings: sanctionsResult.findings,
    recommendations: sanctionsResult.recommendations,
  };
}

// ============================================
// CONFIDENCE SCORING (Improvement 6)
// ============================================

function computeConfidence(
  answerRate: number,
  hasCriticalityData: boolean,
  hasDocumentData: boolean,
  hasSanctionsData: boolean,
  verificationRate: number,
): ConfidenceScore {
  let score = 0;
  const factors: string[] = [];

  // Questionnaire completeness (40 points max)
  score += Math.round(answerRate * 40);
  if (answerRate >= 0.8) factors.push('Questionnaire well completed');
  else if (answerRate < 0.5) factors.push('Questionnaire insufficiently completed');

  // Criticality assessment (25 points)
  if (hasCriticalityData) {
    score += 25;
    factors.push('Criticality assessment performed');
  } else {
    factors.push('Criticality assessment missing');
  }

  // Document verification (20 points)
  score += Math.round(verificationRate * 20);
  if (verificationRate >= 0.8) factors.push('Documents well verified');
  else if (hasDocumentData && verificationRate < 0.3) factors.push('Documents poorly verified');

  // Sanctions screening (15 points)
  if (hasSanctionsData) {
    score += 15;
    factors.push('Sanctions screening performed');
  } else {
    factors.push('Sanctions screening not performed');
  }

  let level: ConfidenceScore['level'];
  if (score >= 80) level = 'high';
  else if (score >= 60) level = 'medium';
  else if (score >= 40) level = 'low';
  else level = 'very_low';

  return { level, score, factors };
}

// ============================================
// COMPOSITE SCORE AGGREGATION
// ============================================

function determineCriticalityLevel(score: number): CriticalityLevel {
  if (score >= 80) return 'low';
  if (score >= 60) return 'medium';
  if (score >= 40) return 'high';
  return 'critical';
}

function determineMitigationPriority(level: CriticalityLevel): 'low' | 'medium' | 'high' | 'critical' {
  switch (level) {
    case 'low': return 'low';
    case 'medium': return 'medium';
    case 'high': return 'high';
    case 'critical':
    case 'very_high':
      return 'critical';
    default: return 'medium';
  }
}

function determineMonitoringFrequency(level: CriticalityLevel): 'monthly' | 'quarterly' | 'semi-annually' | 'annually' {
  switch (level) {
    case 'critical':
    case 'very_high':
      return 'monthly';
    case 'high': return 'quarterly';
    case 'medium': return 'semi-annually';
    case 'low': return 'annually';
    default: return 'quarterly';
  }
}

/**
 * Main entry point: Compute the composite risk score from all evaluation data.
 */
export function computeCompositeRiskScore(
  evaluationData: EvaluationData,
  applicableQuestions: QuestionnaireQuestion[],
  requiredDocuments: RequiredDocument[],
  sanctionsResult?: SanctionsScreeningResult | null
): CompositeRiskScore {

  // ---- Pillar 1: Questionnaire ----
  const questionnaire = computeQuestionnaireScore(
    evaluationData.questionnaireResponses,
    applicableQuestions
  );

  // ---- Pillar 2: Criticality Exposure ----
  const criticality = computeCriticalityExposureScore(
    evaluationData.criticalityScore
  );

  // ---- Pillar 3: Documents ----
  const documents = computeDocumentComplianceScore(
    evaluationData.collectedDocuments,
    requiredDocuments
  );

  // ---- Pillar 4: Sanctions ----
  const sanctions = computeSanctionsScore(sanctionsResult);

  // ---- Compute data completeness ----
  // How much of the possible data was actually provided?
  const hasQuestionnaireData = evaluationData.questionnaireResponses.length > 0;
  const hasCriticalityData = evaluationData.criticalityScore !== null;
  const hasDocumentData = evaluationData.collectedDocuments.length > 0 || requiredDocuments.length === 0;
  const hasSanctionsData = sanctionsResult != null;

  const completenessFactors = [
    hasQuestionnaireData ? 1 : 0,
    hasCriticalityData ? 1 : 0,
    hasDocumentData ? 1 : 0,
    hasSanctionsData ? 1 : 0,
  ];
  const dataCompleteness = Math.round((completenessFactors.reduce((a, b) => a + b, 0) / completenessFactors.length) * 100);

  // Improvement 5: Sector-adaptive pillar weights
  const pillarWeights = getPillarWeightsForSector(evaluationData.supplierSector);

  // ---- Weighted composite ----
  const overallScore = Math.round(
    questionnaire.overallScore * pillarWeights.questionnaireMaturity +
    criticality.score * pillarWeights.criticalityExposure +
    documents.score * pillarWeights.documentCompliance +
    sanctions.score * pillarWeights.sanctionsIntelligence
  );

  // ---- Hard override: sanctions critical match forces very low score ----
  let finalScore = overallScore;
  if (sanctionsResult && sanctionsResult.riskLevel === 'critical') {
    finalScore = Math.min(finalScore, 10);
  }

  const criticalityLevel = determineCriticalityLevel(finalScore);

  // ---- Aggregate findings & recommendations ----
  const allFindings = [
    ...questionnaire.findings,
    ...criticality.findings,
    ...documents.findings,
    ...sanctions.findings,
  ];

  const allRecommendations = [
    ...generateLevelRecommendations(criticalityLevel),
    ...questionnaire.recommendations,
    ...criticality.recommendations,
    ...documents.recommendations,
    ...sanctions.recommendations,
  ];

  // Deduplicate recommendations
  const uniqueRecommendations = [...new Set(allRecommendations)];

  // Improvement 6: Confidence scoring
  const questionnaireAnswerRate = applicableQuestions.length > 0
    ? evaluationData.questionnaireResponses.length / applicableQuestions.length
    : 0;
  const verifiedDocCount = evaluationData.collectedDocuments.filter(d => d.verified).length;
  const docVerificationRate = evaluationData.collectedDocuments.length > 0
    ? verifiedDocCount / evaluationData.collectedDocuments.length
    : 0;
  const confidence = computeConfidence(
    questionnaireAnswerRate,
    hasCriticalityData,
    hasDocumentData,
    hasSanctionsData,
    docVerificationRate,
  );

  return {
    overallScore: finalScore,
    criticalityLevel,
    pillarScores: {
      questionnaireMaturity: questionnaire.overallScore,
      criticalityExposure: criticality.score,
      documentCompliance: documents.score,
      sanctionsIntelligence: sanctions.score,
    },
    pillarWeights: { ...pillarWeights },
    categoryBreakdown: questionnaire.categoryBreakdown,
    findings: allFindings,
    recommendations: uniqueRecommendations,
    mitigationPriority: determineMitigationPriority(criticalityLevel),
    monitoringFrequency: determineMonitoringFrequency(criticalityLevel),
    dataCompleteness,
    confidence,
  };
}

// ============================================
// LEVEL-BASED RECOMMENDATIONS
// ============================================

function generateLevelRecommendations(level: CriticalityLevel): string[] {
  switch (level) {
    case 'critical':
    case 'very_high':
      return [
        'Immediate assessment required — Critical risk detected',
        'Suspend any new engagement until mitigated',
        'Urgent contractual review',
      ];
    case 'high':
      return [
        'Priority mitigation plan to be established within 30 days',
        'Mandatory monthly monitoring',
        'Review of contractual controls',
      ];
    case 'medium':
      return [
        'Mitigation plan to be established within 90 days',
        'Quarterly monitoring recommended',
      ];
    case 'low':
      return [
        'Annual monitoring sufficient',
        'Maintain standard controls',
      ];
    default:
      return [];
  }
}

// ============================================
// RESIDUAL RISK SCORING (Inherent vs. Residual)
// ============================================

/**
 * Compute the residual risk score based on resolved remediation actions.
 *
 * Logic:
 * - Inherent score = the raw composite score (what you'd get without mitigations)
 * - Each resolved action earns mitigation points, up to a max of 30 points total
 * - Critical/high resolved items are weighted 2x vs medium/low items
 * - Residual score = inherentScore + mitigationEffect, capped at 100
 * - If no actions exist, residual === inherent (no free points)
 */
export function computeResidualRiskScore(
  inherentScore: number,
  remediationStats: {
    total: number;
    resolved: number;
    criticalResolved: number;
    criticalTotal: number;
    highResolved: number;
    highTotal: number;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  }
): { residualScore: number; mitigationEffect: number; residualLevel: CriticalityLevel } {
  const MAX_MITIGATION = 30; // Maximum points that remediation can add

  if (remediationStats.total === 0) {
    // No actions generated → residual equals inherent
    return {
      residualScore: inherentScore,
      mitigationEffect: 0,
      residualLevel: determineCriticalityLevel(inherentScore),
    };
  }

  // Weighted resolution rate:
  // Critical + high resolved items count 2x, medium + low count 1x
  const critHighResolved = remediationStats.criticalResolved + remediationStats.highResolved;
  const critHighTotal = remediationStats.criticalTotal + remediationStats.highTotal;
  const normalResolved = remediationStats.resolved - critHighResolved;
  const normalTotal = remediationStats.total - critHighTotal;

  // Weighted points earned
  const weightedResolved = (critHighResolved * 2) + (normalResolved * 1);
  const weightedTotal = (critHighTotal * 2) + (normalTotal * 1);

  const resolutionRate = weightedTotal > 0 ? weightedResolved / weightedTotal : 0;

  // Apply diminishing returns: sqrt curve so first resolutions matter most
  const mitigationEffect = Math.round(MAX_MITIGATION * Math.sqrt(resolutionRate));

  const residualScore = Math.min(100, inherentScore + mitigationEffect);

  return {
    residualScore,
    mitigationEffect,
    residualLevel: determineCriticalityLevel(residualScore),
  };
}

// ============================================
// LEGACY COMPATIBILITY EXPORTS
// ============================================
// These are kept so existing imports don't break.
// The old functions are effectively replaced by computeCompositeRiskScore.

export interface RiskScore {
  overallScore: number;
  criticalityLevel: CriticalityLevel;
  breakdown: Array<{ category: string; score: number; weight: number; weightedScore: number }>;
  riskAssessments: { category: string; score: number; weight: number; findings: string[]; recommendations: string[] }[];
  recommendations: string[];
  overallFindings: string[];
  mitigationPriority: 'low' | 'medium' | 'high' | 'critical';
  recommendedActions: string[];
  monitoringFrequency: 'monthly' | 'quarterly' | 'annually';
}

export function generateRiskRecommendations(riskScore: RiskScore): string[] {
  return riskScore.recommendedActions;
}

/**
 * Legacy stub — generates placeholder alternative suppliers.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function generateAlternatives(_supplier: any): { name: string; strengths: string[]; matchScore: number }[] {
  return [
    { name: 'Alternative Supplier A', strengths: ['ISO 27001 Certified', 'EU Location'], matchScore: 85 },
    { name: 'Alternative Supplier B', strengths: ['Sector Experience', 'Competitive Pricing'], matchScore: 72 },
    { name: 'Alternative Supplier C', strengths: ['24/7 Support', 'High Availability'], matchScore: 68 },
  ];
}