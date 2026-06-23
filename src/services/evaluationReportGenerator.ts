// ============================================
// Evaluation Report Generator — Riskora
// ============================================
//
// Produces a structured EvaluationReport from the outputs of
// computeCompositeRiskScore() + calculateCriticalityScore() + computeQuestionnaireScore().
//
// The report can be:
//   - Rendered as formatted plain-text  (renderAsText)
//   - Serialised to JSON                (JSON.stringify)
//   - Fed to pdfGenerator or a UI component
//
// Usage:
//   const report = generateEvaluationReport(input);
//   console.log(renderAsText(report));
// ============================================

import type {
  CriticalityLevel,
  CompositeRiskScore,
  CriticalityScore,
  EvaluationData,
  RequiredDocument,
} from '@/types/evaluation';

// ============================================
// OUTPUT TYPES
// ============================================

export type RiskGrade = 'A' | 'B' | 'C' | 'D' | 'F';
export type ApprovalRecommendation = 'approve' | 'conditional_approve' | 'escalate' | 'reject';
export type PillarStatus = 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
export type DimensionLevel = 'critical' | 'high' | 'medium' | 'low';

export interface PillarScore {
  name: string;
  nameFr: string;
  score: number;         // 0–100
  weight: number;        // pillar weight applied
  weightedContribution: number;
  status: PillarStatus;
  findings: string[];
}

export interface DimensionScore {
  name: string;
  nameFr: string;
  score: number;         // 0–100 (100 = most critical exposure)
  level: DimensionLevel;
  topFactors: string[];  // up to 3 key drivers
}

export interface CategoryAnalysis {
  category: string;
  label: string;
  score: number;
  answeredCount: number;
  totalCount: number;
  coverageRate: number;  // answered / total
}

export interface DocumentStatus {
  mandatoryRequired: number;
  mandatoryCollected: number;
  mandatoryCompletionRate: number; // 0-1
  optionalRequired: number;
  optionalCollected: number;
  verifiedCount: number;
  totalCollected: number;
  missingMandatoryIds: string[];
  unverifiedIds: string[];
}

export interface RecommendationGroup {
  immediate: string[];  // < 30 days
  shortTerm: string[];  // 30–90 days
  mediumTerm: string[]; // 90–180 days
  ongoing: string[];    // continuous monitoring
}

export interface MonitoringPlan {
  frequency: string;
  nextReviewDate: string;    // ISO date string
  keyIndicators: string[];
  escalationTriggers: string[];
}

export interface EvaluationReport {
  // ── Section 1: Metadata ────────────────────────────────────────────────
  metadata: {
    reportId: string;
    generatedAt: string;
    supplierName: string;
    supplierSector: string;
    supplierScenario: string;
    clientName: string;
    evaluatorName: string;
  };

  // ── Section 2: Headline (1-screen executive view) ─────────────────────
  headline: {
    overallScore: number;
    riskLevel: CriticalityLevel;
    riskLevelLabel: string;
    riskGrade: RiskGrade;
    confidenceLevel: string;
    confidenceScore: number;
    dataCompleteness: number;
    sanctionsStatus: 'clear' | 'low' | 'medium' | 'high' | 'critical' | 'not_screened';
    monitoringFrequency: string;
    nextReviewDate: string;
    approvalRecommendation: ApprovalRecommendation;
    approvalRationale: string;
  };

  // ── Section 3: Executive Summary ──────────────────────────────────────
  executiveSummary: {
    oneLineSummary: string;
    keyStrengths: string[];     // top 3 mitigating factors
    keyRisks: string[];         // top 3 critical findings
    immediateActions: string[]; // must-do within 48 h
  };

  // ── Section 4: Pillar Scorecard ────────────────────────────────────────
  pillars: {
    questionnaire: PillarScore;
    criticality: PillarScore;
    documents: PillarScore;
    sanctions: PillarScore;
  };

  // ── Section 5: Criticality Dimension Breakdown ────────────────────────
  dimensions: {
    businessImpact: DimensionScore;
    dataAccess: DimensionScore;
    systemAccess: DimensionScore;
    operationalDependency: DimensionScore;
    regulatoryCompliance: DimensionScore;
  };

  // ── Section 6: Questionnaire Analysis ────────────────────────────────
  questionnaireAnalysis: {
    overallAnswerRate: number;         // 0–1
    overallAnswerRatePercent: number;  // 0–100
    categoryScores: CategoryAnalysis[];
    weakestCategory: CategoryAnalysis | null;
    strongestCategory: CategoryAnalysis | null;
    highWeightFailureCount: number;
  };

  // ── Section 7: Document Status ────────────────────────────────────────
  documentStatus: DocumentStatus;

  // ── Section 8: Risk Factors & Mitigants ──────────────────────────────
  riskFactors: string[];
  mitigatingFactors: string[];

  // ── Section 9: Recommendations ────────────────────────────────────────
  recommendations: RecommendationGroup;

  // ── Section 10: Monitoring Plan ───────────────────────────────────────
  monitoringPlan: MonitoringPlan;
}

// ============================================
// INPUT TYPE
// ============================================

export interface ReportInput {
  evaluationData: EvaluationData;
  compositeScore: CompositeRiskScore;
  criticalityScore: CriticalityScore | null;
  questionnaireAnswerRate: number;       // 0–1 (answered / applicable)
  highWeightFailureCount?: number;       // optional: count of weight≥4 boolean false
  requiredDocuments: RequiredDocument[];
  sanctionsRiskLevel?: string | null;    // raw riskLevel string from screening
}

// ============================================
// CATEGORY LABELS
// ============================================

const CATEGORY_LABELS: Record<string, string> = {
  general: 'Informations générales',
  iss_governance: 'Gouvernance SSI',
  operational_security: 'Sécurité opérationnelle',
  incident_management: 'Gestion des incidents',
  business_continuity: 'Continuité d\'activité',
  data_protection: 'Protection des données',
  encryption: 'Chiffrement',
  network_security: 'Sécurité réseau',
  supplier_management: 'Gestion des sous-traitants',
  compliance: 'Conformité',
  physical_security: 'Sécurité physique',
};

// ============================================
// HELPERS
// ============================================

function scoreToGrade(score: number): RiskGrade {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 50) return 'C';
  if (score >= 30) return 'D';
  return 'F';
}

function levelToLabel(level: CriticalityLevel): string {
  const map: Record<string, string> = {
    critical: 'Critique',
    high: 'Élevé',
    medium: 'Moyen',
    low: 'Faible',
    very_high: 'Très élevé',
  };
  return map[level] ?? level;
}

function scoreToStatus(score: number): PillarStatus {
  if (score >= 85) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'fair';
  if (score >= 30) return 'poor';
  return 'critical';
}

function dimScoreToLevel(score: number): DimensionLevel {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

/** Add N months to today and return ISO date string (YYYY-MM-DD). */
function addMonths(months: number, from?: string): string {
  const base = from ? new Date(from) : new Date();
  base.setMonth(base.getMonth() + months);
  return base.toISOString().split('T')[0];
}

/** Determine next review date from monitoring frequency. */
function nextReviewFromFrequency(freq: string): string {
  if (freq === 'monthly')        return addMonths(1);
  if (freq === 'quarterly')      return addMonths(3);
  if (freq === 'semi-annually')  return addMonths(6);
  return addMonths(12); // annually
}

function approvalRecommendation(
  level: CriticalityLevel,
  confidence: string,
  sanctionsStatus: string,
): { recommendation: ApprovalRecommendation; rationale: string } {
  if (sanctionsStatus === 'critical') {
    return {
      recommendation: 'reject',
      rationale: 'Correspondance sanctions critique — toute relation commerciale doit être immédiatement bloquée.',
    };
  }
  if (level === 'critical') {
    return {
      recommendation: 'escalate',
      rationale: 'Risque critique détecté. Escalade vers la Direction Générale obligatoire avant toute décision.',
    };
  }
  if (level === 'high') {
    return {
      recommendation: 'conditional_approve',
      rationale: 'Approbation conditionnelle — plan de mitigation obligatoire sous 30 jours et surveillance mensuelle.',
    };
  }
  if (level === 'medium' && confidence === 'very_low') {
    return {
      recommendation: 'conditional_approve',
      rationale: 'Données insuffisantes pour une décision définitive — compléter l\'évaluation avant approbation finale.',
    };
  }
  return {
    recommendation: 'approve',
    rationale: 'Niveau de risque acceptable selon les critères standard. Surveillance périodique suffisante.',
  };
}

/** Classify raw sanctions risk level into standardised status. */
function classifySanctions(rawLevel?: string | null): EvaluationReport['headline']['sanctionsStatus'] {
  if (!rawLevel) return 'not_screened';
  const map: Record<string, EvaluationReport['headline']['sanctionsStatus']> = {
    clear: 'clear', low: 'low', medium: 'medium', high: 'high', critical: 'critical',
  };
  return map[rawLevel] ?? 'not_screened';
}

/** Categorise recommendations by urgency based on keywords / level. */
function categoriseRecommendations(
  allRecs: string[],
  level: CriticalityLevel,
): RecommendationGroup {
  const immediate: string[] = [];
  const shortTerm: string[] = [];
  const mediumTerm: string[] = [];
  const ongoing: string[] = [];

  const immediateKeywords = [
    'immédiat', 'suspend', 'bloquer', 'urgence', 'immédiate',
    'audit de sécurité complet', 'sanctions', 'critique détecté',
  ];
  const shortTermKeywords = [
    '30 jours', 'mensuel', 'mensuelle', 'mois', 'DPA', 'plan de sortie',
    'plan de continuité', 'restreindre les accès', 'certifications', 'audit de protection',
  ];
  const ongoingKeywords = [
    'surveillance', 'maintenir', 'suivi', 'monitoring', 'annuelle', 'bisannuelle',
  ];

  for (const rec of allRecs) {
    const lower = rec.toLowerCase();
    if (immediateKeywords.some(k => lower.includes(k))) {
      immediate.push(rec);
    } else if (shortTermKeywords.some(k => lower.includes(k))) {
      shortTerm.push(rec);
    } else if (ongoingKeywords.some(k => lower.includes(k))) {
      ongoing.push(rec);
    } else {
      // Default: short-term for critical/high, medium-term for others
      if (level === 'critical' || level === 'high') shortTerm.push(rec);
      else mediumTerm.push(rec);
    }
  }

  return {
    immediate: [...new Set(immediate)],
    shortTerm: [...new Set(shortTerm)],
    mediumTerm: [...new Set(mediumTerm)],
    ongoing: [...new Set(ongoing)],
  };
}

/** Generate escalation triggers based on what drove the risk. */
function buildEscalationTriggers(
  criticalityScore: CriticalityScore | null,
  level: CriticalityLevel,
): string[] {
  const triggers: string[] = [
    'Détection d\'une correspondance sanctions (même partielle)',
    'Incident de sécurité signalé par ou impliquant le fournisseur',
    'Non-renouvellement d\'une certification clé',
  ];

  if (criticalityScore) {
    const dims = criticalityScore.dimensionScores;
    if (dims.operationalDependency >= 50) {
      triggers.push('Interruption de service imprévue > 24h');
    }
    if (dims.dataAccess >= 50) {
      triggers.push('Notification d\'une fuite ou d\'un accès non autorisé aux données');
    }
    if (dims.systemAccess >= 50) {
      triggers.push('Accès non autorisé détecté sur les systèmes connectés');
    }
  }

  if (level === 'medium' || level === 'low') {
    triggers.push('Dégradation significative du score lors du prochain audit (>15 points)');
  }

  return triggers;
}

/** Key indicators to monitor, derived from high-scoring dimensions. */
function buildKeyIndicators(criticalityScore: CriticalityScore | null): string[] {
  const indicators: string[] = [
    'Validité des certifications (ISO 27001, SOC 2, etc.)',
    'Résultats du criblage sanctions — vérification trimestrielle',
    'Taux de disponibilité / SLA contractuels',
  ];

  if (!criticalityScore) return indicators;
  const dims = criticalityScore.dimensionScores;

  if (dims.dataAccess >= 40) {
    indicators.push('Rapport annuel de protection des données (DPA)');
    indicators.push('Notifications de violation de données (délai RGPD 72h)');
  }
  if (dims.systemAccess >= 40) {
    indicators.push('Journaux d\'accès et alertes de sécurité — revue mensuelle');
    indicators.push('Résultats des tests de pénétration annuels');
  }
  if (dims.operationalDependency >= 40) {
    indicators.push('Exercice du plan de continuité — test annuel obligatoire');
    indicators.push('Suivi des indicateurs de santé financière du fournisseur');
  }
  if (dims.regulatoryCompliance >= 40) {
    indicators.push('Évolution du cadre réglementaire applicable');
    indicators.push('Résultats des audits internes / tiers du fournisseur');
  }

  return [...new Set(indicators)];
}

/** One-line summary based on level and supplier info. */
function buildOneLineSummary(
  supplierName: string,
  level: CriticalityLevel,
  score: number,
  sector: string,
): string {
  const levelText = levelToLabel(level).toLowerCase();
  const grade = scoreToGrade(score);
  const sectorLabel = sector === 'it' ? 'IT' : 'non-IT';
  return `${supplierName} (fournisseur ${sectorLabel}) présente un niveau de risque ${levelText} ` +
    `avec un score global de ${score}/100 (note ${grade}).`;
}

// ============================================
// MAIN GENERATOR
// ============================================

export function generateEvaluationReport(input: ReportInput): EvaluationReport {
  const {
    evaluationData,
    compositeScore,
    criticalityScore,
    questionnaireAnswerRate,
    highWeightFailureCount = 0,
    requiredDocuments,
    sanctionsRiskLevel,
  } = input;

  const {
    supplierName, clientName, consultantName: evaluatorName,
    supplierSector, supplierScenario,
    collectedDocuments,
    id: evaluationId,
  } = evaluationData;

  const generatedAt = new Date().toISOString();
  const sanctionsStatus = classifySanctions(sanctionsRiskLevel);

  // ── Section 1: Metadata ───────────────────────────────────────────────
  const metadata: EvaluationReport['metadata'] = {
    reportId: `RPT-${evaluationId.slice(0, 8).toUpperCase()}`,
    generatedAt,
    supplierName: supplierName || 'Inconnu',
    supplierSector: supplierSector === 'it' ? 'IT' : supplierSector === 'non-it' ? 'Non-IT' : 'N/A',
    supplierScenario: supplierScenario ?? 'N/A',
    clientName: clientName || 'Inconnu',
    evaluatorName: evaluatorName || 'Inconnu',
  };

  // ── Section 2: Headline ───────────────────────────────────────────────
  const { recommendation, rationale } = approvalRecommendation(
    compositeScore.criticalityLevel,
    compositeScore.confidence.level,
    sanctionsStatus,
  );

  const nextReviewDate = nextReviewFromFrequency(compositeScore.monitoringFrequency);

  const headline: EvaluationReport['headline'] = {
    overallScore: compositeScore.overallScore,
    riskLevel: compositeScore.criticalityLevel,
    riskLevelLabel: levelToLabel(compositeScore.criticalityLevel),
    riskGrade: scoreToGrade(compositeScore.overallScore),
    confidenceLevel: compositeScore.confidence.level,
    confidenceScore: compositeScore.confidence.score,
    dataCompleteness: compositeScore.dataCompleteness,
    sanctionsStatus,
    monitoringFrequency: compositeScore.monitoringFrequency,
    nextReviewDate,
    approvalRecommendation: recommendation,
    approvalRationale: rationale,
  };

  // ── Section 3: Executive Summary ─────────────────────────────────────
  const keyStrengths = (criticalityScore?.mitigatingFactors ?? []).slice(0, 3);
  const keyRisks = (criticalityScore?.riskFactors ?? compositeScore.findings).slice(0, 3);

  const immediateActions = compositeScore.recommendations
    .filter(r => {
      const lower = r.toLowerCase();
      return lower.includes('immédiat') || lower.includes('suspend') ||
        lower.includes('bloquer') || lower.includes('urgence') ||
        lower.includes('critique détecté');
    })
    .slice(0, 3);

  const executiveSummary: EvaluationReport['executiveSummary'] = {
    oneLineSummary: buildOneLineSummary(
      supplierName || 'Ce fournisseur',
      compositeScore.criticalityLevel,
      compositeScore.overallScore,
      supplierSector ?? 'unknown',
    ),
    keyStrengths: keyStrengths.length > 0 ? keyStrengths : ['Aucun facteur atténuant identifié'],
    keyRisks: keyRisks.length > 0 ? keyRisks : ['Évaluation incomplète — risques non quantifiés'],
    immediateActions: immediateActions.length > 0
      ? immediateActions
      : compositeScore.criticalityLevel === 'critical'
        ? ['Escalader immédiatement à la Direction Générale']
        : [],
  };

  // ── Section 4: Pillar Scorecard ───────────────────────────────────────
  const ps = compositeScore.pillarScores;
  const pw = compositeScore.pillarWeights;

  function buildPillar(
    name: string,
    nameFr: string,
    score: number,
    weight: number,
    findings: string[],
  ): PillarScore {
    return {
      name,
      nameFr,
      score,
      weight,
      weightedContribution: Math.round(score * weight * 10) / 10,
      status: scoreToStatus(score),
      findings: findings.slice(0, 4),
    };
  }

  // Split composite findings roughly by pillar (best-effort)
  const qFindings = compositeScore.findings.filter(f =>
    f.includes('questionnaire') || f.includes('Taux') || f.includes('réponse') ||
    f.includes('contrôle') || f.includes('Score faible'));
  const docFindings = compositeScore.findings.filter(f =>
    f.includes('document') || f.includes('Doc') || f.includes('manquant') || f.includes('vérifié'));
  const sanctionsFindings = compositeScore.findings.filter(f =>
    f.includes('sanction') || f.includes('criblage') || f.includes('OFAC') || f.includes('Criblage'));
  const critFindings = compositeScore.findings.filter(f =>
    !qFindings.includes(f) && !docFindings.includes(f) && !sanctionsFindings.includes(f));

  const pillars: EvaluationReport['pillars'] = {
    questionnaire: buildPillar(
      'Questionnaire Maturity', 'Maturité Questionnaire',
      ps.questionnaireMaturity, pw.questionnaireMaturity,
      qFindings,
    ),
    criticality: buildPillar(
      'Criticality Exposure', 'Exposition Criticité',
      ps.criticalityExposure, pw.criticalityExposure,
      critFindings,
    ),
    documents: buildPillar(
      'Document Compliance', 'Conformité Documentaire',
      ps.documentCompliance, pw.documentCompliance,
      docFindings,
    ),
    sanctions: buildPillar(
      'Sanctions & Intelligence', 'Criblage Sanctions',
      ps.sanctionsIntelligence, pw.sanctionsIntelligence,
      sanctionsFindings,
    ),
  };

  // ── Section 5: Criticality Dimension Breakdown ────────────────────────
  function buildDimension(
    name: string,
    nameFr: string,
    score: number,
    factors: string[],
  ): DimensionScore {
    return {
      name,
      nameFr,
      score,
      level: dimScoreToLevel(score),
      topFactors: factors.slice(0, 3),
    };
  }

  const dimScores = criticalityScore?.dimensionScores ?? {
    businessImpact: 0, dataAccess: 0, systemAccess: 0,
    operationalDependency: 0, regulatoryCompliance: 0,
  };

  // Extract per-dimension risk factors from criticalityScore
  const allRiskFactors = criticalityScore?.riskFactors ?? [];

  const dimensions: EvaluationReport['dimensions'] = {
    businessImpact: buildDimension(
      'Business Impact', 'Impact Métier',
      dimScores.businessImpact,
      allRiskFactors.filter(f =>
        f.includes('continuité') || f.includes('interruption') || f.includes('financier') || f.includes('revenue')
      ),
    ),
    dataAccess: buildDimension(
      'Data Access', 'Accès aux Données',
      dimScores.dataAccess,
      allRiskFactors.filter(f =>
        f.includes('donnée') || f.includes('data') || f.includes('transfert') || f.includes('santé')
      ),
    ),
    systemAccess: buildDimension(
      'System Access', 'Accès Systèmes',
      dimScores.systemAccess,
      allRiskFactors.filter(f =>
        f.includes('réseau') || f.includes('VPN') || f.includes('administrateur') ||
        f.includes('production') || f.includes('ERP') || f.includes('base de données')
      ),
    ),
    operationalDependency: buildDimension(
      'Operational Dependency', 'Dépendance Opérationnelle',
      dimScores.operationalDependency,
      allRiskFactors.filter(f =>
        f.includes('mono-source') || f.includes('alternative') || f.includes('remplacement') ||
        f.includes('transition') || f.includes('sortie')
      ),
    ),
    regulatoryCompliance: buildDimension(
      'Regulatory Compliance', 'Conformité Réglementaire',
      dimScores.regulatoryCompliance,
      allRiskFactors.filter(f =>
        f.includes('réglementation') || f.includes('certification') || f.includes('juridique') ||
        f.includes('audit') || f.includes('RGPD') || f.includes('GDPR')
      ),
    ),
  };

  // ── Section 6: Questionnaire Analysis ────────────────────────────────
  const breakdown = compositeScore.categoryBreakdown;
  const categoryScores: CategoryAnalysis[] = Object.entries(breakdown).map(([cat, data]) => ({
    category: cat,
    label: CATEGORY_LABELS[cat] ?? cat,
    score: data.score,
    answeredCount: data.answeredCount,
    totalCount: data.totalCount,
    coverageRate: data.totalCount > 0 ? data.answeredCount / data.totalCount : 0,
  }));

  const answeredCategories = categoryScores.filter(c => c.answeredCount > 0);
  const weakestCategory = answeredCategories.length > 0
    ? answeredCategories.reduce((a, b) => a.score < b.score ? a : b)
    : null;
  const strongestCategory = answeredCategories.length > 0
    ? answeredCategories.reduce((a, b) => a.score > b.score ? a : b)
    : null;

  const questionnaireAnalysis: EvaluationReport['questionnaireAnalysis'] = {
    overallAnswerRate: Math.round(questionnaireAnswerRate * 100) / 100,
    overallAnswerRatePercent: Math.round(questionnaireAnswerRate * 100),
    categoryScores: categoryScores.sort((a, b) => a.score - b.score),
    weakestCategory,
    strongestCategory,
    highWeightFailureCount,
  };

  // ── Section 7: Document Status ────────────────────────────────────────
  const mandatoryDocs = requiredDocuments.filter(d => d.mandatory);
  const optionalDocs  = requiredDocuments.filter(d => !d.mandatory);
  const collectedIds  = new Set(collectedDocuments.map(d => d.documentId));

  const missingMandatoryIds = mandatoryDocs
    .filter(d => !collectedIds.has(d.id))
    .map(d => d.id);

  const unverifiedIds = collectedDocuments
    .filter(d => !d.verified)
    .map(d => d.documentId);

  const mandatoryCollected = mandatoryDocs.filter(d => collectedIds.has(d.id)).length;
  const optionalCollected  = optionalDocs.filter(d => collectedIds.has(d.id)).length;

  const documentStatus: DocumentStatus = {
    mandatoryRequired: mandatoryDocs.length,
    mandatoryCollected,
    mandatoryCompletionRate: mandatoryDocs.length > 0
      ? Math.round((mandatoryCollected / mandatoryDocs.length) * 100) / 100
      : 1,
    optionalRequired: optionalDocs.length,
    optionalCollected,
    verifiedCount: collectedDocuments.filter(d => d.verified).length,
    totalCollected: collectedDocuments.length,
    missingMandatoryIds,
    unverifiedIds,
  };

  // ── Section 8: Risk Factors & Mitigants ──────────────────────────────
  const riskFactors = criticalityScore?.riskFactors ?? compositeScore.findings.slice(0, 5);
  const mitigatingFactors = criticalityScore?.mitigatingFactors ?? [];

  // ── Section 9: Recommendations (categorised) ─────────────────────────
  const recommendations = categoriseRecommendations(
    compositeScore.recommendations,
    compositeScore.criticalityLevel,
  );

  // ── Section 10: Monitoring Plan ───────────────────────────────────────
  const monitoringPlan: MonitoringPlan = {
    frequency: compositeScore.monitoringFrequency,
    nextReviewDate,
    keyIndicators: buildKeyIndicators(criticalityScore),
    escalationTriggers: buildEscalationTriggers(criticalityScore, compositeScore.criticalityLevel),
  };

  return {
    metadata,
    headline,
    executiveSummary,
    pillars,
    dimensions,
    questionnaireAnalysis,
    documentStatus,
    riskFactors,
    mitigatingFactors,
    recommendations,
    monitoringPlan,
  };
}

// ============================================
// TEXT RENDERER
// ============================================

const SEP = '─'.repeat(72);
const THIN = '·'.repeat(72);

function pad(label: string, value: string | number, width = 38): string {
  const l = String(label);
  const v = String(value);
  return l + ' '.repeat(Math.max(1, width - l.length)) + v;
}

function scoreBar(score: number, width = 30): string {
  const filled = Math.round((score / 100) * width);
  return '[' + '█'.repeat(filled) + '░'.repeat(width - filled) + '] ' + String(score).padStart(3) + '/100';
}

function pillarLine(p: PillarScore, w: number): string {
  const label = p.nameFr.padEnd(28);
  const bar   = scoreBar(p.score, 20);
  const wPct  = (w * 100).toFixed(0) + '%';
  return `  ${label}  ${bar}  (poids ${wPct})  [${p.status.toUpperCase()}]`;
}

function dimLine(d: DimensionScore): string {
  const label = d.nameFr.padEnd(28);
  const bar   = scoreBar(d.score, 20);
  return `  ${label}  ${bar}  [${d.level.toUpperCase()}]`;
}

/**
 * Render an EvaluationReport as a formatted plain-text string suitable for
 * printing to a console, embedding in a log file, or displaying in a terminal.
 */
export function renderAsText(report: EvaluationReport): string {
  const lines: string[] = [];
  const { metadata: m, headline: h, executiveSummary: es, pillars, dimensions,
          questionnaireAnalysis: qa, documentStatus: ds, riskFactors,
          mitigatingFactors, recommendations: recs, monitoringPlan: mp } = report;

  const push = (...ls: string[]) => lines.push(...ls);

  // ── Header ─────────────────────────────────────────────────────────────
  push('', SEP);
  push(`  RISKORA — RAPPORT D'ÉVALUATION TPRM`);
  push(`  ${m.reportId}  |  Généré le ${new Date(m.generatedAt).toLocaleDateString('fr-FR')}`);
  push(SEP);
  push(`  Fournisseur : ${m.supplierName}`);
  push(`  Client      : ${m.clientName}`);
  push(`  Secteur     : ${m.supplierSector}  |  Scénario : ${m.supplierScenario}`);
  push(`  Évaluateur  : ${m.evaluatorName}`);
  push(SEP, '');

  // ── Section 2: Headline ───────────────────────────────────────────────
  push(`  RÉSUMÉ EXÉCUTIF`, THIN);
  push(`  ${es.oneLineSummary}`, '');
  push(pad('  Score global :', `${h.overallScore}/100  Note ${h.riskGrade}`));
  push(pad('  Niveau de risque :', `${h.riskLevelLabel} (${h.riskLevel})`));
  push(pad('  Niveau de confiance :', `${h.confidenceLevel} (${h.confidenceScore}/100)`));
  push(pad('  Complétude des données :', `${h.dataCompleteness}%`));
  push(pad('  Statut sanctions :', h.sanctionsStatus));
  push(pad('  Surveillance :', h.monitoringFrequency));
  push(pad('  Prochaine révision :', h.nextReviewDate));
  push(pad('  Recommandation :', h.approvalRecommendation.replace(/_/g, ' ').toUpperCase()));
  push(`  → ${h.approvalRationale}`, '');

  // ── Section 3: Key Risks / Strengths ─────────────────────────────────
  push(THIN);
  push('  POINTS FORTS');
  for (const s of es.keyStrengths) push(`    ✓ ${s}`);
  push('');
  push('  RISQUES PRINCIPAUX');
  for (const r of es.keyRisks) push(`    ✗ ${r}`);
  push('');
  if (es.immediateActions.length > 0) {
    push('  ACTIONS IMMÉDIATES (< 48h)');
    for (const a of es.immediateActions) push(`    ⚠ ${a}`);
    push('');
  }

  // ── Section 4: Pillar Scorecard ───────────────────────────────────────
  push(SEP);
  push('  TABLEAU DE BORD DES PILIERS');
  push(SEP);
  push(pillarLine(pillars.questionnaire, pillars.questionnaire.weight));
  push(pillarLine(pillars.criticality,   pillars.criticality.weight));
  push(pillarLine(pillars.documents,     pillars.documents.weight));
  push(pillarLine(pillars.sanctions,     pillars.sanctions.weight));
  push('');

  // ── Section 5: Criticality Dimensions ────────────────────────────────
  push(SEP);
  push('  DIMENSIONS DE CRITICITÉ  (0 = pas de risque, 100 = risque maximal)');
  push(SEP);
  push(dimLine(dimensions.businessImpact));
  push(dimLine(dimensions.dataAccess));
  push(dimLine(dimensions.systemAccess));
  push(dimLine(dimensions.operationalDependency));
  push(dimLine(dimensions.regulatoryCompliance));
  push('');

  // ── Section 6: Questionnaire ──────────────────────────────────────────
  push(SEP);
  push(`  ANALYSE QUESTIONNAIRE  (taux de réponse : ${qa.overallAnswerRatePercent}%)`);
  push(SEP);
  if (qa.weakestCategory)   push(`  Catégorie la plus faible  : ${qa.weakestCategory.label} (${qa.weakestCategory.score}/100)`);
  if (qa.strongestCategory) push(`  Catégorie la plus forte   : ${qa.strongestCategory.label} (${qa.strongestCategory.score}/100)`);
  if (qa.highWeightFailureCount > 0) {
    push(`  Contrôles critiques absents : ${qa.highWeightFailureCount}`);
  }
  push('');
  push('  Scores par catégorie :');
  for (const c of qa.categoryScores) {
    const bar = scoreBar(c.score, 18);
    push(`    ${c.label.padEnd(32)} ${bar}  (${c.answeredCount}/${c.totalCount} réponses)`);
  }
  push('');

  // ── Section 7: Documents ─────────────────────────────────────────────
  push(SEP);
  push('  STATUT DOCUMENTAIRE');
  push(SEP);
  push(pad('  Documents obligatoires :', `${ds.mandatoryCollected}/${ds.mandatoryRequired}  (${Math.round(ds.mandatoryCompletionRate * 100)}%)`));
  push(pad('  Documents optionnels :', `${ds.optionalCollected}/${ds.optionalRequired}`));
  push(pad('  Documents vérifiés :', `${ds.verifiedCount}/${ds.totalCollected}`));
  if (ds.missingMandatoryIds.length > 0) {
    push(`  Manquants obligatoires : ${ds.missingMandatoryIds.join(', ')}`);
  }
  if (ds.unverifiedIds.length > 0) {
    push(`  Non vérifiés : ${ds.unverifiedIds.join(', ')}`);
  }
  push('');

  // ── Section 8: Risk Factors ───────────────────────────────────────────
  push(SEP);
  push('  FACTEURS DE RISQUE IDENTIFIÉS');
  push(SEP);
  for (const f of riskFactors.slice(0, 8)) push(`    • ${f}`);
  push('');
  if (mitigatingFactors.length > 0) {
    push('  FACTEURS ATTÉNUANTS');
    for (const f of mitigatingFactors.slice(0, 5)) push(`    ✓ ${f}`);
    push('');
  }

  // ── Section 9: Recommendations ───────────────────────────────────────
  push(SEP);
  push('  RECOMMANDATIONS');
  push(SEP);
  if (recs.immediate.length > 0) {
    push('  ⚠  IMMÉDIATES (< 30 jours)');
    for (const r of recs.immediate) push(`     • ${r}`);
    push('');
  }
  if (recs.shortTerm.length > 0) {
    push('  ◆  COURT TERME (30–90 jours)');
    for (const r of recs.shortTerm) push(`     • ${r}`);
    push('');
  }
  if (recs.mediumTerm.length > 0) {
    push('  ○  MOYEN TERME (90–180 jours)');
    for (const r of recs.mediumTerm) push(`     • ${r}`);
    push('');
  }
  if (recs.ongoing.length > 0) {
    push('  ↻  CONTINU');
    for (const r of recs.ongoing) push(`     • ${r}`);
    push('');
  }

  // ── Section 10: Monitoring Plan ───────────────────────────────────────
  push(SEP);
  push('  PLAN DE SURVEILLANCE');
  push(SEP);
  push(pad('  Fréquence de révision :', mp.frequency));
  push(pad('  Prochaine révision :', mp.nextReviewDate));
  push('');
  push('  Indicateurs clés à surveiller :');
  for (const i of mp.keyIndicators) push(`    • ${i}`);
  push('');
  push('  Déclencheurs d\'escalade :');
  for (const t of mp.escalationTriggers) push(`    ⚡ ${t}`);
  push('', SEP, '');

  return lines.join('\n');
}
