/**
 * seedTestData.ts
 *
 * Populates Supabase with 5 realistic suppliers + completed TPRM evaluations
 * so you can visualize the evaluation results in the UI.
 *
 * Usage:  npx tsx scripts/seedTestData.ts
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as crypto from 'crypto';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// ============================================
// HELPER: generate deterministic UUIDs for idempotent re-runs
// ============================================
function seedUUID(name: string): string {
  const hash = crypto.createHash('sha256').update(`seed-tprm-${name}`).digest('hex');
  // Format as UUID v4-like
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '4' + hash.substring(13, 16),
    '8' + hash.substring(17, 20),
    hash.substring(20, 32),
  ].join('-');
}

// Fixed IDs so re-runs are idempotent
const CLIENT_ID = seedUUID('client-acme');
const EVALUATOR_ID = seedUUID('evaluator-demo');

const SUPPLIER_IDS = {
  cloudguard: seedUUID('supplier-cloudguard'),
  datastream: seedUUID('supplier-datastream'),
  logitrans: seedUUID('supplier-logitrans'),
  shadowtech: seedUUID('supplier-shadowtech'),
  medsecure: seedUUID('supplier-medsecure'),
};

// ============================================
// SCORING ENGINE (inline, mirrors the real code)
// We compute scores directly to avoid import issues
// with Vite-only path aliases in a Node script.
// ============================================

function softCap(raw: number): number {
  if (raw <= 70) return raw;
  return Math.round(70 + 30 * (1 - Math.exp(-(raw - 70) / 40)));
}

function clamp(v: number, min = 0, max = 100) { return Math.max(min, Math.min(max, v)); }

interface DimScores {
  businessImpact: number;
  dataAccess: number;
  systemAccess: number;
  operationalDependency: number;
  regulatoryCompliance: number;
}

interface CriticalityScore {
  dimensionScores: DimScores;
  overallScore: number;
  criticalityLevel: string;
  riskFactors: string[];
  mitigatingFactors: string[];
  recommendations: string[];
}

function calcBizImpact(d: any): number {
  let pts = 0;
  if (d.essentialToContinuity) pts += 30;
  else pts += 5;
  const interruptionMap: Record<string, number> = { none: 5, minor: 15, moderate: 22, major: 30, total: 30 };
  pts += interruptionMap[d.interruptionImpactLevel] ?? 0;
  const finMap: Record<string, number> = { negligible: 3, low: 10, medium: 18, high: 25, critical: 25 };
  pts += finMap[d.financialImpactLevel] ?? 0;
  const rev = d.revenueDependencyPercent ?? 0;
  if (rev > 30) pts += 15; else if (rev > 15) pts += 10; else if (rev > 5) pts += 5; else pts += 2;
  return softCap(pts);
}

function calcDataAccess(d: any): number {
  let pts = 0;
  if (d.accessToCustomerData) {
    pts += 15;
    const types = d.customerDataTypes || [];
    if (types.includes('health')) pts += 10;
    if (types.includes('financial')) pts += 8;
    if (types.includes('personal')) pts += 5;
    if (types.includes('contact')) pts += 3;
    const volMap: Record<string, number> = { low: 3, medium: 5, high: 10 };
    pts += volMap[d.customerDataVolume] ?? 0;
  }
  if (d.accessToFinancialData) {
    pts += 10;
    const ft = d.financialDataTypes || [];
    if (ft.includes('transactions')) pts += 8;
    if (ft.includes('payroll')) pts += 7;
    if (ft.includes('accounts')) pts += 7;
  }
  if (d.accessToConfidentialData) {
    pts += 10;
    const ct = d.confidentialDataTypes || [];
    if (ct.includes('intellectual_property')) pts += 8;
    if (ct.includes('trade_secrets')) pts += 8;
  }
  if (d.crossBorderDataTransfer) pts += 10;
  const locMap: Record<string, number> = { supplier_premises: 0, cloud: 5, unknown: 10 };
  pts += locMap[d.dataProcessingLocation] ?? 0;
  return softCap(pts);
}

function calcSystemAccess(d: any): number {
  let pts = 0;
  if (d.hasNetworkAccess) {
    pts += 10;
    const nt = d.networkAccessType || [];
    if (nt.includes('lan')) pts += 10;
    if (nt.includes('vpn')) pts += 5;
  }
  if (d.hasVpnAccess) {
    pts += 10;
    if (d.vpnAccessLevel === 'full') pts += 10; else if (d.vpnAccessLevel === 'restricted') pts += 5;
  }
  if (d.hasSystemIntegration) pts += 10;
  if (d.hasApiIntegration) pts += 5;
  const intTypes = d.integrationTypes || [];
  if (intTypes.includes('database')) pts += 10;
  if (intTypes.includes('erp')) pts += 8;
  if (intTypes.includes('api')) pts += 5;
  if (d.hasAdminAccess) pts += 15;
  if (d.accessToProductionSystems) pts += 10;
  return softCap(pts);
}

function calcOpDep(d: any): number {
  let pts = 0;
  if (d.isSingleSourceSupplier) pts += 30;
  if (d.alternativesAvailable) {
    const n = d.numberOfAlternatives ?? 0;
    if (n >= 5) pts += 3; else if (n >= 3) pts += 8; else if (n >= 1) pts += 15; else pts += 25;
  } else pts += 25;
  const wk = d.replacementTimeWeeks ?? 0;
  if (wk > 24) pts += 25; else if (wk > 12) pts += 20; else if (wk > 4) pts += 10; else pts += 5;
  const cMap: Record<string, number> = { low: 1, medium: 5, high: 8, very_high: 10 };
  pts += cMap[d.replacementComplexity] ?? 0;
  if (!d.exitClauseExists) pts += 5;
  if (!d.transitionPlanExists) pts += 5;
  return softCap(pts);
}

function calcRegulatory(d: any): number {
  let pts = 0;
  const regs = d.applicableRegulations || [];
  const highImpact = ['gdpr', 'hipaa', 'pci_dss', 'sox', 'dora'];
  regs.forEach((r: string) => { if (highImpact.includes(r)) pts += 10; });
  const certs = d.supplierCertifications || [];
  if (certs.includes('iso27001')) pts += 10;
  if (certs.includes('soc2')) pts += 5;
  if (certs.length > 0 && d.certificationsVerified) pts -= 15; else if (certs.length > 0) pts -= 5;
  const legalMap: Record<string, number> = { negligible: 3, low: 8, medium: 15, high: 25, critical: 25 };
  pts += legalMap[d.legalImpactInCaseOfIncident] ?? 0;
  if (d.auditRightsInContract) pts -= 15; else pts += 0;
  return softCap(Math.max(0, pts));
}

const IT_WEIGHTS = { biz: 0.20, data: 0.30, sys: 0.20, ops: 0.15, reg: 0.15 };
const NON_IT_WEIGHTS = { biz: 0.30, data: 0.15, sys: 0.10, ops: 0.25, reg: 0.20 };

function calcCriticality(biz: any, data: any, sys: any, ops: any, reg: any, sector: string): CriticalityScore {
  const bizScore = calcBizImpact(biz);
  const dataScore = calcDataAccess(data);
  const sysScore = calcSystemAccess(sys);
  const opsScore = calcOpDep(ops);
  const regScore = calcRegulatory(reg);
  const w = sector === 'it' ? IT_WEIGHTS : sector === 'non-it' ? NON_IT_WEIGHTS : { biz: 0.25, data: 0.25, sys: 0.15, ops: 0.20, reg: 0.15 };
  let weighted = bizScore * w.biz + dataScore * w.data + sysScore * w.sys + opsScore * w.ops + regScore * w.reg;
  const dims = [bizScore, dataScore, sysScore, opsScore, regScore];
  const highCount = dims.filter(s => s >= 70).length;
  if (highCount >= 4) weighted *= 1.20;
  else if (highCount >= 3) weighted *= 1.15;
  else if (highCount >= 2) weighted *= 1.10;
  const overall = clamp(Math.round(weighted));
  const level = overall >= 80 ? 'critical' : overall >= 60 ? 'high' : overall >= 40 ? 'medium' : 'low';
  return {
    dimensionScores: { businessImpact: bizScore, dataAccess: dataScore, systemAccess: sysScore, operationalDependency: opsScore, regulatoryCompliance: regScore },
    overallScore: overall,
    criticalityLevel: level,
    riskFactors: dims.filter(s => s >= 60).length > 0 ? ['Dimensions à risque élevé détectées'] : [],
    mitigatingFactors: [],
    recommendations: level === 'critical' ? ['Évaluation renforcée immédiate requise'] : level === 'high' ? ['Surveillance trimestrielle recommandée'] : [],
  };
}

// Composite risk score computation (simplified, mirrors riskCalculator.ts)
function calcComposite(
  questionnaireScore: number,
  critScore: CriticalityScore,
  docScore: number,
  sanctionsScore: number,
  sector: string,
  dataCompleteness: number,
  sanctionsOverride: boolean,
  categoryBreakdown: Record<string, { score: number; answeredCount: number; totalCount: number }>,
) {
  const itW = { q: 0.40, c: 0.25, d: 0.15, s: 0.20 };
  const nonItW = { q: 0.30, c: 0.30, d: 0.20, s: 0.20 };
  const w = sector === 'it' ? itW : nonItW;

  const critExposure = 100 - critScore.overallScore; // lower criticality = higher safety
  let overall = Math.round(
    questionnaireScore * w.q +
    critExposure * w.c +
    docScore * w.d +
    sanctionsScore * w.s
  );
  if (sanctionsOverride) overall = Math.min(overall, 10);
  overall = clamp(overall);

  const level = overall >= 80 ? 'low' : overall >= 60 ? 'medium' : overall >= 40 ? 'high' : 'critical';
  const mitPriority = level === 'low' ? 'low' : level === 'medium' ? 'medium' : level === 'high' ? 'high' : 'critical';
  const monFreq = level === 'critical' ? 'monthly' : level === 'high' ? 'quarterly' : level === 'medium' ? 'semi-annually' : 'annually';

  const findings: string[] = [];
  if (questionnaireScore < 50) findings.push('Score de maturité questionnaire faible');
  if (critScore.overallScore >= 60) findings.push('Criticité fournisseur élevée');
  if (docScore < 50) findings.push('Conformité documentaire insuffisante');
  if (sanctionsScore < 50) findings.push('Risque sanctions détecté');
  if (sanctionsOverride) findings.push('Correspondance critique avec liste de sanctions — score plafonné');

  const recommendations: string[] = [];
  if (level === 'critical') {
    recommendations.push('Évaluation immédiate requise — Risque critique détecté');
    recommendations.push('Suspendre tout nouvel engagement jusqu\'à mitigation');
  }
  if (level === 'high') {
    recommendations.push('Plan de mitigation à établir sous 30 jours');
    recommendations.push('Surveillance trimestrielle recommandée');
  }
  if (questionnaireScore < 50) recommendations.push('Demander au fournisseur de compléter le questionnaire');
  if (docScore < 60) recommendations.push('Relancer la collecte des documents manquants');

  // Confidence
  let confScore = 0;
  if (dataCompleteness >= 75) confScore += 40; else confScore += Math.round(40 * (dataCompleteness / 100));
  if (critScore.overallScore > 0) confScore += 25;
  if (docScore > 0) confScore += 20;
  if (sanctionsScore > 0 || sanctionsOverride) confScore += 15;
  const confLevel = confScore >= 80 ? 'high' : confScore >= 60 ? 'medium' : confScore >= 40 ? 'low' : 'very_low';

  return {
    overallScore: overall,
    criticalityLevel: level,
    pillarScores: {
      questionnaireMaturity: questionnaireScore,
      criticalityExposure: critExposure,
      documentCompliance: docScore,
      sanctionsIntelligence: sanctionsScore,
    },
    pillarWeights: {
      questionnaireMaturity: w.q,
      criticalityExposure: w.c,
      documentCompliance: w.d,
      sanctionsIntelligence: w.s,
    },
    categoryBreakdown,
    findings,
    recommendations,
    mitigationPriority: mitPriority,
    monitoringFrequency: monFreq,
    dataCompleteness,
    confidence: { level: confLevel, score: confScore, factors: [] },
  };
}

// ============================================
// SUPPLIER PROFILES (5 realistic scenarios)
// ============================================

interface SupplierProfile {
  id: string;
  name: string;
  isIT: boolean;
  sector: 'it' | 'non-it';
  scenario: 'new' | 'referenced' | 'existing';
  serviceType: string;
  industry: string;
  country: string;
  size: string;
  website: string;
  contactName: string;
  contactEmail: string;
  notes: string;

  // Assessment data
  businessImpact: any;
  dataAccess: any;
  systemAccess: any;
  operationalDependency: any;
  regulatoryCompliance: any;
  questionnaireScore: number;
  docScore: number;
  sanctionsScore: number;
  sanctionsOverride: boolean;
  serviceDescription: string;
  categoryBreakdown: Record<string, { score: number; answeredCount: number; totalCount: number }>;

  // Questionnaire responses (simplified for seed)
  questionnaireResponses: any[];
  collectedDocuments: any[];
}

const suppliers: SupplierProfile[] = [
  // ── 1. CloudGuard Pro — Mature IT SaaS, low risk ──────────────────────
  {
    id: SUPPLIER_IDS.cloudguard,
    name: 'CloudGuard Pro',
    isIT: true,
    sector: 'it',
    scenario: 'existing',
    serviceType: 'cloud_saas',
    industry: 'Cybersécurité',
    country: 'France',
    size: 'eti',
    website: 'https://cloudguard-pro.example.com',
    contactName: 'Marie Dupont',
    contactEmail: 'marie.dupont@cloudguard.example.com',
    notes: 'Fournisseur SaaS de sécurité cloud. ISO 27001, SOC2 Type II. En place depuis 2014.',
    serviceDescription: 'Plateforme SaaS de sécurité cloud — SIEM, détection d\'intrusion, conformité',
    businessImpact: {
      essentialToContinuity: false,
      interruptionImpactLevel: 'moderate',
      financialImpactLevel: 'medium',
      revenueDependencyPercent: 8,
    },
    dataAccess: {
      accessToCustomerData: true,
      customerDataTypes: ['contact'],
      customerDataVolume: 'low',
      accessToFinancialData: false,
      financialDataTypes: [],
      accessToConfidentialData: false,
      confidentialDataTypes: [],
      crossBorderDataTransfer: false,
      dataProcessingLocation: 'cloud',
    },
    systemAccess: {
      hasNetworkAccess: false,
      networkAccessType: [],
      hasVpnAccess: false,
      vpnAccessLevel: null,
      hasSystemIntegration: true,
      hasApiIntegration: true,
      integrationTypes: ['api'],
      hasAdminAccess: false,
      accessToProductionSystems: false,
    },
    operationalDependency: {
      isSingleSourceSupplier: false,
      alternativesAvailable: true,
      numberOfAlternatives: 5,
      replacementTimeWeeks: 4,
      replacementComplexity: 'low',
      exitClauseExists: true,
      transitionPlanExists: true,
    },
    regulatoryCompliance: {
      applicableRegulations: ['gdpr'],
      supplierCertifications: ['iso27001', 'soc2'],
      certificationsVerified: true,
      legalImpactInCaseOfIncident: 'medium',
      auditRightsInContract: true,
    },
    questionnaireScore: 96,
    docScore: 95,
    sanctionsScore: 98,
    sanctionsOverride: false,
    categoryBreakdown: {
      iss_governance: { score: 100, answeredCount: 8, totalCount: 8 },
      operational_security: { score: 95, answeredCount: 5, totalCount: 5 },
      data_protection: { score: 90, answeredCount: 4, totalCount: 4 },
      incident_management: { score: 100, answeredCount: 3, totalCount: 3 },
      business_continuity: { score: 90, answeredCount: 3, totalCount: 3 },
      general: { score: 95, answeredCount: 3, totalCount: 3 },
    },
    questionnaireResponses: [
      { questionId: 'gen-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:00:00Z' },
      { questionId: 'gen-002', answer: 'more_10', answeredBy: 'evaluator', answeredAt: '2026-02-12T10:01:00Z' },
      { questionId: 'gen-003', answer: '201_1000', answeredBy: 'evaluator', answeredAt: '2026-02-12T10:02:00Z' },
      { questionId: 'gov-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:03:00Z' },
      { questionId: 'gov-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:04:00Z' },
      { questionId: 'gov-003', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:05:00Z' },
      { questionId: 'gov-004', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:06:00Z' },
      { questionId: 'sec-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:07:00Z' },
      { questionId: 'sec-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:08:00Z' },
      { questionId: 'dp-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:09:00Z' },
      { questionId: 'dp-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:10:00Z' },
      { questionId: 'inc-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:11:00Z' },
      { questionId: 'bc-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:12:00Z' },
      { questionId: 'bc-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-12T10:13:00Z' },
    ],
    collectedDocuments: [
      { documentId: 'iso27001-cert', fileName: 'CloudGuard_ISO27001_2025.pdf', uploadedAt: '2026-01-20', verified: true },
      { documentId: 'soc2-report', fileName: 'CloudGuard_SOC2_TypeII_2025.pdf', uploadedAt: '2026-01-22', verified: true },
      { documentId: 'dpa-agreement', fileName: 'CloudGuard_DPA_GDPR.pdf', uploadedAt: '2026-01-22', verified: true },
      { documentId: 'pentest-report', fileName: 'CloudGuard_PenTest_Q4_2025.pdf', uploadedAt: '2026-02-01', verified: true },
      { documentId: 'insurance-cyber', fileName: 'CloudGuard_CyberInsurance.pdf', uploadedAt: '2026-02-01', verified: false },
    ],
  },

  // ── 2. DataStream Analytics — New IT startup, high risk ───────────────
  {
    id: SUPPLIER_IDS.datastream,
    name: 'DataStream Analytics',
    isIT: true,
    sector: 'it',
    scenario: 'new',
    serviceType: 'data_processing',
    industry: 'Data Analytics',
    country: 'Irlande',
    size: 'startup',
    website: 'https://datastream-analytics.example.com',
    contactName: 'Kevin O\'Brien',
    contactEmail: 'kevin@datastream.example.com',
    notes: 'Startup FinTech en phase de croissance. Traite des données financières sensibles. Aucune certification.',
    serviceDescription: 'Plateforme analytique financière — traitement de données transactionnelles',
    businessImpact: {
      essentialToContinuity: true,
      interruptionImpactLevel: 'major',
      financialImpactLevel: 'high',
      revenueDependencyPercent: 35,
    },
    dataAccess: {
      accessToCustomerData: true,
      customerDataTypes: ['financial', 'personal'],
      customerDataVolume: 'high',
      accessToFinancialData: true,
      financialDataTypes: ['transactions', 'accounts'],
      accessToConfidentialData: false,
      confidentialDataTypes: [],
      crossBorderDataTransfer: true,
      dataProcessingLocation: 'unknown',
    },
    systemAccess: {
      hasNetworkAccess: true,
      networkAccessType: ['vpn'],
      hasVpnAccess: true,
      vpnAccessLevel: 'restricted',
      hasSystemIntegration: true,
      hasApiIntegration: true,
      integrationTypes: ['api', 'database'],
      hasAdminAccess: false,
      accessToProductionSystems: true,
    },
    operationalDependency: {
      isSingleSourceSupplier: true,
      alternativesAvailable: true,
      numberOfAlternatives: 1,
      replacementTimeWeeks: 16,
      replacementComplexity: 'high',
      exitClauseExists: true,
      transitionPlanExists: false,
    },
    regulatoryCompliance: {
      applicableRegulations: ['gdpr', 'pci_dss'],
      supplierCertifications: [],
      certificationsVerified: false,
      legalImpactInCaseOfIncident: 'high',
      auditRightsInContract: true,
    },
    questionnaireScore: 28,
    docScore: 35,
    sanctionsScore: 75,
    sanctionsOverride: false,
    categoryBreakdown: {
      iss_governance: { score: 25, answeredCount: 4, totalCount: 8 },
      operational_security: { score: 40, answeredCount: 2, totalCount: 5 },
      data_protection: { score: 15, answeredCount: 1, totalCount: 4 },
      incident_management: { score: 33, answeredCount: 1, totalCount: 3 },
      business_continuity: { score: 0, answeredCount: 1, totalCount: 3 },
      general: { score: 30, answeredCount: 2, totalCount: 3 },
    },
    questionnaireResponses: [
      { questionId: 'gen-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:00:00Z' },
      { questionId: 'gen-002', answer: 'less_1', answeredBy: 'evaluator', answeredAt: '2026-03-01T09:01:00Z' },
      { questionId: 'gov-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:02:00Z' },
      { questionId: 'gov-002', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:03:00Z' },
      { questionId: 'gov-003', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:04:00Z' },
      { questionId: 'sec-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:05:00Z' },
      { questionId: 'dp-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:06:00Z' },
      { questionId: 'bc-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-01T09:07:00Z' },
    ],
    collectedDocuments: [
      { documentId: 'dpa-agreement', fileName: 'DataStream_DPA_draft.pdf', uploadedAt: '2026-03-02', verified: false },
    ],
  },

  // ── 3. LogiTrans SARL — Non-IT logistics, medium risk ────────────────
  {
    id: SUPPLIER_IDS.logitrans,
    name: 'LogiTrans SARL',
    isIT: false,
    sector: 'non-it',
    scenario: 'referenced',
    serviceType: 'logistics_transport',
    industry: 'Logistique & Transport',
    country: 'France',
    size: 'pme',
    website: 'https://logitrans.example.fr',
    contactName: 'Jean-Pierre Martin',
    contactEmail: 'jp.martin@logitrans.example.fr',
    notes: 'Transporteur routier national. En activité depuis 2018. Certifié ISO 9001. Client depuis 3 ans.',
    serviceDescription: 'Transport routier de marchandises — livraison nationale et régionale',
    businessImpact: {
      essentialToContinuity: true,
      interruptionImpactLevel: 'moderate',
      financialImpactLevel: 'medium',
      revenueDependencyPercent: 15,
    },
    dataAccess: {
      accessToCustomerData: false,
      customerDataTypes: [],
      customerDataVolume: null,
      accessToFinancialData: false,
      financialDataTypes: [],
      accessToConfidentialData: false,
      confidentialDataTypes: [],
      crossBorderDataTransfer: false,
      dataProcessingLocation: 'supplier_premises',
    },
    systemAccess: {
      hasNetworkAccess: false,
      networkAccessType: [],
      hasVpnAccess: false,
      vpnAccessLevel: null,
      hasSystemIntegration: false,
      hasApiIntegration: false,
      integrationTypes: [],
      hasAdminAccess: false,
      accessToProductionSystems: false,
    },
    operationalDependency: {
      isSingleSourceSupplier: false,
      alternativesAvailable: true,
      numberOfAlternatives: 3,
      replacementTimeWeeks: 8,
      replacementComplexity: 'medium',
      exitClauseExists: true,
      transitionPlanExists: false,
    },
    regulatoryCompliance: {
      applicableRegulations: [],
      supplierCertifications: ['iso9001'],
      certificationsVerified: true,
      legalImpactInCaseOfIncident: 'low',
      auditRightsInContract: true,
    },
    questionnaireScore: 72,
    docScore: 70,
    sanctionsScore: 50,  // Not screened → neutral
    sanctionsOverride: false,
    categoryBreakdown: {
      iss_governance: { score: 80, answeredCount: 5, totalCount: 5 },
      operational_security: { score: 67, answeredCount: 3, totalCount: 3 },
      data_protection: { score: 75, answeredCount: 2, totalCount: 2 },
      incident_management: { score: 50, answeredCount: 1, totalCount: 2 },
      general: { score: 80, answeredCount: 3, totalCount: 3 },
    },
    questionnaireResponses: [
      { questionId: 'nit-gen-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:00:00Z' },
      { questionId: 'nit-gen-002', answer: '3_10', answeredBy: 'evaluator', answeredAt: '2026-02-20T14:01:00Z' },
      { questionId: 'nit-gen-003', answer: '51_200', answeredBy: 'evaluator', answeredAt: '2026-02-20T14:02:00Z' },
      { questionId: 'nit-gov-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:03:00Z' },
      { questionId: 'nit-gov-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:04:00Z' },
      { questionId: 'nit-gov-003', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:05:00Z' },
      { questionId: 'nit-gov-004', answer: false, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:06:00Z' },
      { questionId: 'nit-sec-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:07:00Z' },
      { questionId: 'nit-sec-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:08:00Z' },
      { questionId: 'nit-sec-003', answer: false, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:09:00Z' },
      { questionId: 'nit-dp-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:10:00Z' },
      { questionId: 'nit-dp-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-02-20T14:11:00Z' },
    ],
    collectedDocuments: [
      { documentId: 'iso9001-cert', fileName: 'LogiTrans_ISO9001_2025.pdf', uploadedAt: '2026-02-18', verified: true },
      { documentId: 'insurance-rc', fileName: 'LogiTrans_RC_Pro.pdf', uploadedAt: '2026-02-18', verified: true },
      { documentId: 'contract', fileName: 'LogiTrans_Contrat_2024.pdf', uploadedAt: '2026-02-18', verified: false },
    ],
  },

  // ── 4. ShadowTech Offshore — Sanctioned entity, critical risk ─────────
  {
    id: SUPPLIER_IDS.shadowtech,
    name: 'ShadowTech Offshore Ltd',
    isIT: true,
    sector: 'it',
    scenario: 'new',
    serviceType: 'managed_services',
    industry: 'Services IT Managés',
    country: 'Émirats Arabes Unis',
    size: 'pme',
    website: 'https://shadowtech-offshore.example.com',
    contactName: 'Ahmad Al-Rashid',
    contactEmail: 'ahmad@shadowtech.example.com',
    notes: '⚠️ SANCTIONNÉ — Correspondance OFAC SDN confirmée. Toute relation commerciale suspendue.',
    serviceDescription: 'Services IT managés — infogérance et support',
    businessImpact: {
      essentialToContinuity: false,
      interruptionImpactLevel: 'minor',
      financialImpactLevel: 'low',
      revenueDependencyPercent: 2,
    },
    dataAccess: {
      accessToCustomerData: false,
      customerDataTypes: [],
      customerDataVolume: null,
      accessToFinancialData: false,
      financialDataTypes: [],
      accessToConfidentialData: false,
      confidentialDataTypes: [],
      crossBorderDataTransfer: false,
      dataProcessingLocation: 'supplier_premises',
    },
    systemAccess: {
      hasNetworkAccess: false,
      networkAccessType: [],
      hasVpnAccess: false,
      vpnAccessLevel: null,
      hasSystemIntegration: false,
      hasApiIntegration: false,
      integrationTypes: [],
      hasAdminAccess: false,
      accessToProductionSystems: false,
    },
    operationalDependency: {
      isSingleSourceSupplier: false,
      alternativesAvailable: true,
      numberOfAlternatives: 10,
      replacementTimeWeeks: 2,
      replacementComplexity: 'low',
      exitClauseExists: true,
      transitionPlanExists: true,
    },
    regulatoryCompliance: {
      applicableRegulations: [],
      supplierCertifications: ['iso27001'],
      certificationsVerified: true,
      legalImpactInCaseOfIncident: 'low',
      auditRightsInContract: true,
    },
    questionnaireScore: 95,
    docScore: 90,
    sanctionsScore: 3,
    sanctionsOverride: true,
    categoryBreakdown: {
      iss_governance: { score: 100, answeredCount: 8, totalCount: 8 },
      operational_security: { score: 95, answeredCount: 5, totalCount: 5 },
      data_protection: { score: 90, answeredCount: 4, totalCount: 4 },
      incident_management: { score: 100, answeredCount: 3, totalCount: 3 },
      business_continuity: { score: 90, answeredCount: 3, totalCount: 3 },
      general: { score: 95, answeredCount: 3, totalCount: 3 },
    },
    questionnaireResponses: [
      { questionId: 'gen-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:00:00Z' },
      { questionId: 'gen-002', answer: 'more_10', answeredBy: 'evaluator', answeredAt: '2026-03-05T08:01:00Z' },
      { questionId: 'gov-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:02:00Z' },
      { questionId: 'gov-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:03:00Z' },
      { questionId: 'gov-003', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:04:00Z' },
      { questionId: 'gov-004', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:05:00Z' },
      { questionId: 'sec-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:06:00Z' },
      { questionId: 'sec-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:07:00Z' },
      { questionId: 'dp-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:08:00Z' },
      { questionId: 'dp-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:09:00Z' },
      { questionId: 'inc-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:10:00Z' },
      { questionId: 'bc-001', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-05T08:11:00Z' },
    ],
    collectedDocuments: [
      { documentId: 'iso27001-cert', fileName: 'ShadowTech_ISO27001.pdf', uploadedAt: '2026-03-04', verified: true },
      { documentId: 'pentest-report', fileName: 'ShadowTech_PenTest.pdf', uploadedAt: '2026-03-04', verified: true },
      { documentId: 'dpa-agreement', fileName: 'ShadowTech_DPA.pdf', uploadedAt: '2026-03-04', verified: true },
    ],
  },

  // ── 5. MedSecure Health — IT health-data processor, very high risk ────
  {
    id: SUPPLIER_IDS.medsecure,
    name: 'MedSecure Health Systems',
    isIT: true,
    sector: 'it',
    scenario: 'new',
    serviceType: 'data_processing',
    industry: 'HealthTech',
    country: 'États-Unis',
    size: 'startup',
    website: 'https://medsecure-health.example.com',
    contactName: 'Sarah Johnson',
    contactEmail: 'sarah.johnson@medsecure.example.com',
    notes: 'Plateforme SaaS santé traitant des données médicales. Startup sans certifications. Risque critique.',
    serviceDescription: 'Plateforme de traitement de données de santé — dossiers médicaux et analytics',
    businessImpact: {
      essentialToContinuity: true,
      interruptionImpactLevel: 'total',
      financialImpactLevel: 'critical',
      revenueDependencyPercent: 55,
    },
    dataAccess: {
      accessToCustomerData: true,
      customerDataTypes: ['health', 'financial', 'personal'],
      customerDataVolume: 'high',
      accessToFinancialData: true,
      financialDataTypes: ['transactions', 'payroll'],
      accessToConfidentialData: true,
      confidentialDataTypes: ['intellectual_property', 'trade_secrets'],
      crossBorderDataTransfer: true,
      dataProcessingLocation: 'unknown',
    },
    systemAccess: {
      hasNetworkAccess: true,
      networkAccessType: ['lan'],
      hasVpnAccess: true,
      vpnAccessLevel: 'full',
      hasSystemIntegration: true,
      hasApiIntegration: true,
      integrationTypes: ['database', 'erp', 'api'],
      hasAdminAccess: true,
      accessToProductionSystems: true,
    },
    operationalDependency: {
      isSingleSourceSupplier: true,
      alternativesAvailable: false,
      numberOfAlternatives: null,
      replacementTimeWeeks: 36,
      replacementComplexity: 'very_high',
      exitClauseExists: false,
      transitionPlanExists: false,
    },
    regulatoryCompliance: {
      applicableRegulations: ['gdpr', 'hipaa', 'pci_dss', 'sox'],
      supplierCertifications: [],
      certificationsVerified: false,
      legalImpactInCaseOfIncident: 'critical',
      auditRightsInContract: false,
    },
    questionnaireScore: 8,
    docScore: 90,
    sanctionsScore: 85,
    sanctionsOverride: false,
    categoryBreakdown: {
      iss_governance: { score: 0, answeredCount: 5, totalCount: 8 },
      operational_security: { score: 0, answeredCount: 3, totalCount: 5 },
      data_protection: { score: 0, answeredCount: 2, totalCount: 4 },
      incident_management: { score: 33, answeredCount: 1, totalCount: 3 },
      business_continuity: { score: 0, answeredCount: 2, totalCount: 3 },
      general: { score: 10, answeredCount: 2, totalCount: 3 },
    },
    questionnaireResponses: [
      { questionId: 'gen-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:00:00Z' },
      { questionId: 'gen-002', answer: 'less_1', answeredBy: 'evaluator', answeredAt: '2026-03-08T11:01:00Z' },
      { questionId: 'gov-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:02:00Z' },
      { questionId: 'gov-002', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:03:00Z' },
      { questionId: 'gov-003', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:04:00Z' },
      { questionId: 'gov-004', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:05:00Z' },
      { questionId: 'sec-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:06:00Z' },
      { questionId: 'sec-002', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:07:00Z' },
      { questionId: 'dp-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:08:00Z' },
      { questionId: 'dp-002', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:09:00Z' },
      { questionId: 'inc-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:10:00Z' },
      { questionId: 'inc-002', answer: true, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:11:00Z' },
      { questionId: 'bc-001', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:12:00Z' },
      { questionId: 'bc-002', answer: false, answeredBy: 'evaluator', answeredAt: '2026-03-08T11:13:00Z' },
    ],
    collectedDocuments: [
      { documentId: 'baa-agreement', fileName: 'MedSecure_BAA_HIPAA.pdf', uploadedAt: '2026-03-07', verified: true },
      { documentId: 'dpa-agreement', fileName: 'MedSecure_DPA_GDPR.pdf', uploadedAt: '2026-03-07', verified: true },
      { documentId: 'insurance-cyber', fileName: 'MedSecure_CyberInsurance.pdf', uploadedAt: '2026-03-07', verified: true },
      { documentId: 'architecture-doc', fileName: 'MedSecure_Architecture.pdf', uploadedAt: '2026-03-07', verified: false },
    ],
  },
];

// ============================================
// BUILD FULL EvaluationData FOR EACH SUPPLIER
// ============================================

function buildEvaluationData(s: SupplierProfile) {
  const critScore = calcCriticality(
    s.businessImpact, s.dataAccess, s.systemAccess,
    s.operationalDependency, s.regulatoryCompliance, s.sector
  );

  const compositeScore = calcComposite(
    s.questionnaireScore, critScore, s.docScore, s.sanctionsScore,
    s.sector, 100, s.sanctionsOverride, s.categoryBreakdown,
  );

  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    supplierId: s.id,
    clientId: CLIENT_ID,
    evaluatorId: EVALUATOR_ID,
    createdAt: now,
    updatedAt: now,
    createdBy: EVALUATOR_ID,
    status: 'completed',
    supplierName: s.name,
    clientName: 'ACME Corporation',
    consultantName: 'Demo Consultant',
    supplierScenario: s.scenario,
    supplierSector: s.sector,
    serviceSelection: {
      serviceType: s.serviceType,
      serviceDescription: s.serviceDescription,
      geographicScope: s.country === 'France' ? 'national' : 'international',
      contractValue: s.sector === 'it' ? 150000 : 45000,
      contractDuration: 24,
    },
    collectedDocuments: s.collectedDocuments,
    missingDocuments: [],
    questionnaireResponses: s.questionnaireResponses,
    unansweredQuestions: [],
    businessImpact: s.businessImpact,
    dataAccess: s.dataAccess,
    systemAccess: s.systemAccess,
    operationalDependency: s.operationalDependency,
    regulatoryCompliance: s.regulatoryCompliance,
    criticalityScore: critScore,
    compositeRiskScore: compositeScore,
    reviewNotes: s.sanctionsOverride
      ? 'Fournisseur sanctionné — évaluation terminée avec blocage'
      : `Évaluation complète pour ${s.name}. Niveau de risque: ${compositeScore.criticalityLevel}`,
    approved: !s.sanctionsOverride && compositeScore.criticalityLevel !== 'critical',
    approvalNotes: s.sanctionsOverride
      ? 'Rejeté automatiquement — correspondance sanctions'
      : compositeScore.criticalityLevel === 'critical'
        ? 'Rejeté — risque critique, plan de mitigation requis'
        : 'Approuvé',
  };
}

// ============================================
// MAIN: Seed the database
// ============================================

async function main() {
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║   TPRM Seed — Populating test data              ║');
  console.log('╚══════════════════════════════════════════════════╝\n');

  // 1. Get or use a real user ID (first auth user)
  console.log('1. Looking up evaluator user...');
  const { data: users, error: usersError } = await supabase.auth.admin.listUsers();
  if (usersError) {
    console.error('   Error fetching users:', usersError.message);
    process.exit(1);
  }

  let evaluatorId: string;
  let evaluatorEmail: string;
  if (users.users.length > 0) {
    evaluatorId = users.users[0].id;
    evaluatorEmail = users.users[0].email || 'demo@example.com';
    console.log(`   Using existing user: ${evaluatorEmail} (${evaluatorId})`);
  } else {
    console.error('   No users found in auth. Please sign up first, then re-run.');
    process.exit(1);
  }

  // 2. Upsert the client
  console.log('\n2. Creating client "ACME Corporation"...');
  const { error: clientError } = await supabase
    .from('clients')
    .upsert({
      id: CLIENT_ID,
      name: 'ACME Corporation',
      consultant_id: evaluatorId,
      industry: 'Technologie',
      country: 'France',
      contact_name: 'Pierre Durand',
      contact_email: 'pierre.durand@acme.example.com',
      size: 'grande_entreprise',
      notes: 'Client de démonstration pour tests TPRM',
    }, { onConflict: 'id' });

  if (clientError) {
    console.error('   Client creation error:', clientError.message);
    process.exit(1);
  }
  console.log('   ✓ Client created/updated');

  // 3. Clean up any existing test suppliers with these IDs
  const supplierIds = Object.values(SUPPLIER_IDS);

  console.log('\n3. Cleaning existing test evaluations...');
  const { error: cleanEvalError } = await supabase
    .from('tprm_evaluations')
    .delete()
    .in('supplier_id', supplierIds);
  if (cleanEvalError) console.warn('   Warning cleaning evaluations:', cleanEvalError.message);

  const { error: cleanSupplierError } = await supabase
    .from('suppliers')
    .delete()
    .in('id', supplierIds);
  if (cleanSupplierError) console.warn('   Warning cleaning suppliers:', cleanSupplierError.message);
  console.log('   ✓ Cleaned up');

  // 4. Insert suppliers
  console.log('\n4. Creating 5 test suppliers...');
  for (const s of suppliers) {
    const { error } = await supabase.from('suppliers').insert({
      id: s.id,
      client_id: CLIENT_ID,
      name: s.name,
      supplier_type: s.scenario as 'new' | 'existing' | 'referenced',
      is_it_supplier: s.isIT,
      industry: s.industry,
      country: s.country,
      size: s.size,
      website: s.website,
      contact_name: s.contactName,
      contact_email: s.contactEmail,
      notes: s.notes,
      status: s.sanctionsOverride ? 'rejected' : 'approved',
      non_it_category: s.isIT ? null : (s.serviceType === 'logistics_transport' ? 'logistics' : s.serviceType === 'equipment' ? 'equipment' : 'services'),
    });

    if (error) {
      console.error(`   Error creating supplier "${s.name}":`, error.message);
      continue;
    }
    console.log(`   ✓ ${s.name} (${s.sector}, ${s.scenario})`);
  }

  // 5. Insert TPRM evaluations with full evaluation data
  console.log('\n5. Creating completed TPRM evaluations...');
  for (const s of suppliers) {
    const evalData = buildEvaluationData(s);
    // Override evaluator ID with the real auth user
    evalData.evaluatorId = evaluatorId;
    evalData.createdBy = evaluatorId;
    evalData.consultantName = evaluatorEmail;

    const dbStatus = s.sanctionsOverride ? 'rejected'
      : evalData.approved ? 'approved'
        : 'completed';

    const { error } = await supabase.from('tprm_evaluations').insert({
      supplier_id: s.id,
      client_id: CLIENT_ID,
      evaluator_id: evaluatorId,
      current_step: 'review',
      evaluation_data: evalData as any,
      status: dbStatus,
      overall_score: evalData.compositeRiskScore?.overallScore ?? null,
      criticality_level: evalData.compositeRiskScore?.criticalityLevel ?? null,
    });

    if (error) {
      console.error(`   Error creating evaluation for "${s.name}":`, error.message);
      continue;
    }

    const score = evalData.compositeRiskScore;
    console.log(
      `   ✓ ${s.name.padEnd(28)} Score: ${String(score?.overallScore ?? '?').padStart(3)} | ` +
      `${(score?.criticalityLevel ?? '?').padEnd(8)} | ${score?.monitoringFrequency ?? '?'} | ` +
      `Conf: ${score?.confidence.level ?? '?'}`
    );
  }

  // 6. Insert supplier assessments (old system) for backward compatibility with the dashboard
  console.log('\n6. Creating supplier_assessments for dashboard compatibility...');
  for (const s of suppliers) {
    const evalData = buildEvaluationData(s);
    const composite = evalData.compositeRiskScore;
    if (!composite) continue;

    const { error } = await supabase.from('supplier_assessments').insert({
      supplier_id: s.id,
      assessment_type: 'initial',
      assessed_by: evaluatorId,
      assessed_at: new Date().toISOString(),
      status: s.sanctionsOverride ? 'rejected' : evalData.approved ? 'approved' : 'completed',
      overall_score: composite.overallScore,
      criticality_level: composite.criticalityLevel === 'critical' ? 'very_high'
        : composite.criticalityLevel === 'low' ? 'low'
        : composite.criticalityLevel === 'medium' ? 'medium'
        : composite.criticalityLevel === 'high' ? 'high'
        : 'medium',
      business_criticality: composite.criticalityLevel === 'critical' ? 'very_high' : composite.criticalityLevel,
      has_sensitive_data_access: s.dataAccess.accessToCustomerData || s.dataAccess.accessToFinancialData,
      has_critical_system_access: s.systemAccess.hasAdminAccess || s.systemAccess.accessToProductionSystems,
      has_iso27001: s.regulatoryCompliance.supplierCertifications?.includes('iso27001') || false,
      has_soc2: s.regulatoryCompliance.supplierCertifications?.includes('soc2') || false,
      dependency_level: s.operationalDependency.isSingleSourceSupplier ? 'mono_supplier' : 'medium',
      compliance_score: composite.pillarScores.documentCompliance,
      security_policy_score: composite.pillarScores.questionnaireMaturity,
      threat_intel_score: composite.pillarScores.sanctionsIntelligence,
      continuity_score: composite.pillarScores.criticalityExposure,
      recommendations: composite.recommendations,
    });

    if (error) {
      console.error(`   Error creating assessment for "${s.name}":`, error.message);
      continue;
    }
    console.log(`   ✓ ${s.name}`);
  }

  console.log('\n════════════════════════════════════════════════════');
  console.log('  Seed completed successfully!');
  console.log('  5 suppliers + 5 evaluations + 5 assessments created.');
  console.log('  Open the app to visualize the results.');
  console.log('════════════════════════════════════════════════════\n');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
