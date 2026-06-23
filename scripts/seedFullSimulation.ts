/**
 * seedFullSimulation.ts
 *
 * End-to-end TPRM simulation for client: ibtissam.benabid-etu@etu.univh2c.ma
 * 10 suppliers × full evaluation journey — realistic enterprise-grade demo dataset.
 *
 * Usage:  npx tsx scripts/seedFullSimulation.ts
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

const TARGET_EMAIL = 'ibtissam.benabid-etu@etu.univh2c.ma';

// ── Deterministic UUIDs ──────────────────────────────────────────────────────
function seedUUID(name: string): string {
  const hash = crypto.createHash('sha256').update(`seed-sim-2026-${name}`).digest('hex');
  return [hash.slice(0,8), hash.slice(8,12), '4'+hash.slice(13,16), '8'+hash.slice(17,20), hash.slice(20,32)].join('-');
}

const CLIENT_ID   = seedUUID('client-univh2c');
const EVALUATOR_ID = seedUUID('evaluator-univh2c'); // replaced at runtime

const SID = {
  nimbus:    seedUUID('supplier-nimbuscloud'),
  talentflow:seedUUID('supplier-talentflow'),
  securepay: seedUUID('supplier-securepay'),
  cogniai:   seedUUID('supplier-cogniai'),
  brightreach:seedUUID('supplier-brightreach'),
  swiftlogix:seedUUID('supplier-swiftlogix'),
  medvault:  seedUUID('supplier-medvault'),
  indieforce:seedUUID('supplier-indieforce'),
  cybershield:seedUUID('supplier-cybershield'),
  codecraft:  seedUUID('supplier-codecraft'),
};

// ── Scoring engine (mirrors riskCalculator.ts) ───────────────────────────────
function softCap(raw: number): number {
  if (raw <= 70) return raw;
  return Math.round(70 + 30 * (1 - Math.exp(-(raw - 70) / 40)));
}
function clamp(v: number, min = 0, max = 100) { return Math.max(min, Math.min(max, v)); }

function calcBizImpact(d: any): number {
  let p = d.essentialToContinuity ? 30 : 5;
  const im: Record<string,number> = { none:5, minor:15, moderate:22, major:30, total:30 };
  p += im[d.interruptionImpactLevel] ?? 0;
  const fm: Record<string,number> = { negligible:3, low:10, medium:18, high:25, critical:25 };
  p += fm[d.financialImpactLevel] ?? 0;
  const r = d.revenueDependencyPercent ?? 0;
  p += r>30?15:r>15?10:r>5?5:2;
  return softCap(p);
}

function calcDataAccess(d: any): number {
  let p = 0;
  if (d.accessToCustomerData) {
    p += 15;
    const t = d.customerDataTypes || [];
    if (t.includes('health')) p+=10; if (t.includes('financial')) p+=8;
    if (t.includes('personal')) p+=5; if (t.includes('contact')) p+=3;
    const v: Record<string,number> = { low:3, medium:5, high:10 };
    p += v[d.customerDataVolume] ?? 0;
  }
  if (d.accessToFinancialData) { p+=10; const ft=d.financialDataTypes||[]; if(ft.includes('transactions'))p+=8; if(ft.includes('payroll'))p+=7; if(ft.includes('accounts'))p+=7; }
  if (d.accessToConfidentialData) { p+=10; const ct=d.confidentialDataTypes||[]; if(ct.includes('intellectual_property'))p+=8; if(ct.includes('trade_secrets'))p+=8; }
  if (d.crossBorderDataTransfer) p+=10;
  const lm: Record<string,number> = { supplier_premises:0, cloud:5, unknown:10 };
  p += lm[d.dataProcessingLocation] ?? 0;
  return softCap(p);
}

function calcSystemAccess(d: any): number {
  let p = 0;
  if (d.hasNetworkAccess) { p+=10; const nt=d.networkAccessType||[]; if(nt.includes('lan'))p+=10; if(nt.includes('vpn'))p+=5; }
  if (d.hasVpnAccess) { p+=10; if(d.vpnAccessLevel==='full')p+=10; else if(d.vpnAccessLevel==='restricted')p+=5; }
  if (d.hasSystemIntegration) p+=10;
  if (d.hasApiIntegration) p+=5;
  const it=d.integrationTypes||[]; if(it.includes('database'))p+=10; if(it.includes('erp'))p+=8; if(it.includes('api'))p+=5;
  if (d.hasAdminAccess) p+=15;
  if (d.accessToProductionSystems) p+=10;
  return softCap(p);
}

function calcOpDep(d: any): number {
  let p = 0;
  if (d.isSingleSourceSupplier) p+=30;
  if (d.alternativesAvailable) { const n=d.numberOfAlternatives??0; p+=n>=5?3:n>=3?8:n>=1?15:25; } else p+=25;
  const w=d.replacementTimeWeeks??0; p+=w>24?25:w>12?20:w>4?10:5;
  const cm: Record<string,number> = { low:1, medium:5, high:8, very_high:10 };
  p += cm[d.replacementComplexity] ?? 0;
  if (!d.exitClauseExists) p+=5;
  if (!d.transitionPlanExists) p+=5;
  return softCap(p);
}

function calcRegulatory(d: any): number {
  let p = 0;
  const hi = ['gdpr','hipaa','pci_dss','sox','dora'];
  (d.applicableRegulations||[]).forEach((r: string) => { if(hi.includes(r)) p+=10; });
  const certs = d.supplierCertifications||[];
  if (certs.includes('iso27001')) p+=10; if (certs.includes('soc2')) p+=5;
  if (certs.length>0 && d.certificationsVerified) p-=15; else if (certs.length>0) p-=5;
  const lm: Record<string,number> = { negligible:3, low:8, medium:15, high:25, critical:25 };
  p += lm[d.legalImpactInCaseOfIncident] ?? 0;
  if (d.auditRightsInContract) p-=15;
  return softCap(Math.max(0,p));
}

const IT_W  = { biz:0.20, data:0.30, sys:0.20, ops:0.15, reg:0.15 };
const NIT_W = { biz:0.30, data:0.15, sys:0.10, ops:0.25, reg:0.20 };

function calcCriticality(biz:any, data:any, sys:any, ops:any, reg:any, sector:string) {
  const b=calcBizImpact(biz), d=calcDataAccess(data), s=calcSystemAccess(sys), o=calcOpDep(ops), r=calcRegulatory(reg);
  const w = sector==='it'?IT_W:NIT_W;
  let weighted = b*w.biz + d*w.data + s*w.sys + o*w.ops + r*w.reg;
  const hi=[b,d,s,o,r].filter(x=>x>=70).length;
  if (hi>=4) weighted*=1.20; else if (hi>=3) weighted*=1.15; else if (hi>=2) weighted*=1.10;
  const overall = clamp(Math.round(weighted));
  const level = overall>=80?'critical':overall>=60?'high':overall>=40?'medium':'low';
  return { dimensionScores:{businessImpact:b,dataAccess:d,systemAccess:s,operationalDependency:o,regulatoryCompliance:r}, overallScore:overall, criticalityLevel:level, riskFactors:[], mitigatingFactors:[], recommendations:[] };
}

function calcComposite(qScore:number, crit:any, docScore:number, sanScore:number, sector:string, sanOverride:boolean, catBreak:any) {
  const w = sector==='it'?{q:0.40,c:0.25,d:0.15,s:0.20}:{q:0.30,c:0.30,d:0.20,s:0.20};
  const critExp = 100 - crit.overallScore;
  let overall = Math.round(qScore*w.q + critExp*w.c + docScore*w.d + sanScore*w.s);
  if (sanOverride) overall = Math.min(overall,10);
  overall = clamp(overall);
  const level = overall>=80?'low':overall>=60?'medium':overall>=40?'high':'critical';
  return {
    overallScore: overall, criticalityLevel: level,
    pillarScores: { questionnaireMaturity:qScore, criticalityExposure:critExp, documentCompliance:docScore, sanctionsIntelligence:sanScore },
    pillarWeights: w, categoryBreakdown: catBreak,
    findings: [], recommendations: [],
    mitigationPriority: level==='low'?'low':level==='medium'?'medium':level==='high'?'high':'critical',
    monitoringFrequency: level==='critical'?'monthly':level==='high'?'quarterly':level==='medium'?'semi-annually':'annually',
    dataCompleteness: 100, confidence: { level:'high', score:85, factors:[] },
  };
}

// ── Supplier Profiles ────────────────────────────────────────────────────────

interface SP {
  id: string; name: string; isIT: boolean; sector: 'it'|'non-it';
  scenario: 'new'|'existing'|'referenced'; serviceType: string;
  industry: string; country: string; size: string; website: string;
  contactName: string; contactEmail: string; notes: string; serviceDescription: string;
  supplierStatus: 'pending'|'approved'|'rejected'|'under_review';
  evalStatus: 'in_progress'|'pending_questionnaire'|'completed'|'approved'|'rejected';
  createdAt: string; evaluatedAt: string;
  businessImpact: any; dataAccess: any; systemAccess: any;
  operationalDependency: any; regulatoryCompliance: any;
  questionnaireScore: number; docScore: number; sanctionsScore: number; sanctionsOverride: boolean;
  categoryBreakdown: Record<string,{score:number;answeredCount:number;totalCount:number}>;
  questionnaireResponses: any[]; collectedDocuments: any[];
  nonItCategory?: 'logistics'|'equipment'|'services'|'other';
}

const suppliers: SP[] = [

// ═══════════════════════════════════════════════════════════════════════════
// 1. NimbusCloud Technologies — Cloud IaaS / Hosting (HIGH risk, IT, new)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.nimbus,
  name: 'NimbusCloud Technologies',
  isIT: true, sector: 'it', scenario: 'new',
  serviceType: 'cloud_iaas',
  industry: 'Cloud Computing',
  country: 'Allemagne',
  size: 'grande_entreprise',
  website: 'https://nimbuscloud-tech.example.de',
  contactName: 'Klaus Hartmann',
  contactEmail: 'k.hartmann@nimbuscloud.example.de',
  notes: 'Fournisseur IaaS hébergeant les environnements de production. ISO 27001 certifié mais SOC 2 Type II non disponible. Transferts de données UE–USA non couverts par BCR.',
  serviceDescription: 'Infrastructure cloud dédiée — hébergement serveurs, stockage objet, CDN, réseaux privés virtuels',
  supplierStatus: 'approved', evalStatus: 'approved',
  createdAt: '2026-01-08T09:00:00Z', evaluatedAt: '2026-02-14T16:30:00Z',
  businessImpact: { essentialToContinuity:true, interruptionImpactLevel:'total', financialImpactLevel:'critical', revenueDependencyPercent:80 },
  dataAccess: { accessToCustomerData:true, customerDataTypes:['personal','contact','financial'], customerDataVolume:'high', accessToFinancialData:true, financialDataTypes:['transactions','accounts'], accessToConfidentialData:true, confidentialDataTypes:['intellectual_property'], crossBorderDataTransfer:true, dataProcessingLocation:'cloud' },
  systemAccess: { hasNetworkAccess:true, networkAccessType:['lan','vpn'], hasVpnAccess:true, vpnAccessLevel:'full', hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['api','database'], hasAdminAccess:true, accessToProductionSystems:true },
  operationalDependency: { isSingleSourceSupplier:true, alternativesAvailable:true, numberOfAlternatives:2, replacementTimeWeeks:24, replacementComplexity:'very_high', exitClauseExists:true, transitionPlanExists:false },
  regulatoryCompliance: { applicableRegulations:['gdpr','dora'], supplierCertifications:['iso27001'], certificationsVerified:true, legalImpactInCaseOfIncident:'critical', auditRightsInContract:true },
  questionnaireScore: 62, docScore: 70, sanctionsScore: 90, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:75, answeredCount:7, totalCount:8 },
    operational_security: { score:60, answeredCount:4, totalCount:5 },
    data_protection:      { score:50, answeredCount:3, totalCount:4 },
    incident_management:  { score:67, answeredCount:2, totalCount:3 },
    business_continuity:  { score:67, answeredCount:2, totalCount:3 },
    general:              { score:70, answeredCount:3, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:00:00Z' },
    { questionId:'gen-002', answer:'more_10',   answeredBy:'evaluator', answeredAt:'2026-02-10T10:01:00Z' },
    { questionId:'gen-003', answer:'1001_5000', answeredBy:'evaluator', answeredAt:'2026-02-10T10:02:00Z' },
    { questionId:'gov-001', answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:03:00Z' },
    { questionId:'gov-002', answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:04:00Z' },
    { questionId:'gov-003', answer:false,       answeredBy:'evaluator', answeredAt:'2026-02-10T10:05:00Z' },
    { questionId:'gov-004', answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:06:00Z' },
    { questionId:'sec-001', answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:07:00Z' },
    { questionId:'sec-002', answer:false,       answeredBy:'evaluator', answeredAt:'2026-02-10T10:08:00Z' },
    { questionId:'dp-001',  answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:09:00Z' },
    { questionId:'dp-002',  answer:false,       answeredBy:'evaluator', answeredAt:'2026-02-10T10:10:00Z' },
    { questionId:'inc-001', answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:11:00Z' },
    { questionId:'bc-001',  answer:true,        answeredBy:'evaluator', answeredAt:'2026-02-10T10:12:00Z' },
    { questionId:'bc-002',  answer:false,       answeredBy:'evaluator', answeredAt:'2026-02-10T10:13:00Z' },
  ],
  collectedDocuments: [
    { documentId:'iso27001-cert',   fileName:'NimbusCloud_ISO27001_2025.pdf',        uploadedAt:'2026-02-05', verified:true  },
    { documentId:'dpa-agreement',   fileName:'NimbusCloud_DPA_GDPR_v2.pdf',          uploadedAt:'2026-02-06', verified:true  },
    { documentId:'architecture-doc',fileName:'NimbusCloud_Infrastructure_Arch.pdf',  uploadedAt:'2026-02-07', verified:false },
    { documentId:'pentest-report',  fileName:'NimbusCloud_PenTest_2025_Q3.pdf',      uploadedAt:'2026-02-08', verified:true  },
    { documentId:'bcp-plan',        fileName:'NimbusCloud_BCP_2025.pdf',             uploadedAt:'2026-02-09', verified:false },
    { documentId:'insurance-cyber', fileName:'NimbusCloud_CyberInsurance_2026.pdf',  uploadedAt:'2026-02-09', verified:true  },
    { documentId:'dataflow-diag',   fileName:'NimbusCloud_DataFlow_EU_USA.pdf',      uploadedAt:'2026-02-10', verified:false },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 2. TalentFlow HR Solutions — SaaS HR Platform (MEDIUM risk, IT, existing)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.talentflow,
  name: 'TalentFlow HR Solutions',
  isIT: true, sector: 'it', scenario: 'existing',
  serviceType: 'cloud_saas',
  industry: 'RH & Gestion des Talents',
  country: 'Irlande',
  size: 'eti',
  website: 'https://talentflow-hr.example.ie',
  contactName: 'Siobhán Murphy',
  contactEmail: 's.murphy@talentflow.example.ie',
  notes: 'Plateforme SaaS RH utilisée depuis 2022. ISO 27001 + SOC 2 Type II confirmés. Renouvellement annuel. Données salariales et RH traitées en Irlande.',
  serviceDescription: 'Gestion RH intégrée — recrutement, paie, gestion de la performance, formation',
  supplierStatus: 'approved', evalStatus: 'approved',
  createdAt: '2025-11-15T08:00:00Z', evaluatedAt: '2025-12-20T14:00:00Z',
  businessImpact: { essentialToContinuity:false, interruptionImpactLevel:'moderate', financialImpactLevel:'medium', revenueDependencyPercent:10 },
  dataAccess: { accessToCustomerData:false, customerDataTypes:[], customerDataVolume:null, accessToFinancialData:true, financialDataTypes:['payroll','accounts'], accessToConfidentialData:false, confidentialDataTypes:[], crossBorderDataTransfer:false, dataProcessingLocation:'cloud' },
  systemAccess: { hasNetworkAccess:false, networkAccessType:[], hasVpnAccess:false, vpnAccessLevel:null, hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['api'], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:4, replacementTimeWeeks:8, replacementComplexity:'medium', exitClauseExists:true, transitionPlanExists:true },
  regulatoryCompliance: { applicableRegulations:['gdpr'], supplierCertifications:['iso27001','soc2'], certificationsVerified:true, legalImpactInCaseOfIncident:'medium', auditRightsInContract:true },
  questionnaireScore: 91, docScore: 95, sanctionsScore: 97, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:100, answeredCount:8, totalCount:8 },
    operational_security: { score:90,  answeredCount:5, totalCount:5 },
    data_protection:      { score:85,  answeredCount:4, totalCount:4 },
    incident_management:  { score:100, answeredCount:3, totalCount:3 },
    business_continuity:  { score:90,  answeredCount:3, totalCount:3 },
    general:              { score:90,  answeredCount:3, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:00:00Z' },
    { questionId:'gen-002', answer:'more_10', answeredBy:'evaluator', answeredAt:'2025-12-10T09:01:00Z' },
    { questionId:'gen-003', answer:'201_1000',answeredBy:'evaluator', answeredAt:'2025-12-10T09:02:00Z' },
    { questionId:'gov-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:03:00Z' },
    { questionId:'gov-002', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:04:00Z' },
    { questionId:'gov-003', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:05:00Z' },
    { questionId:'gov-004', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:06:00Z' },
    { questionId:'sec-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:07:00Z' },
    { questionId:'sec-002', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:08:00Z' },
    { questionId:'dp-001',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:09:00Z' },
    { questionId:'dp-002',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:10:00Z' },
    { questionId:'inc-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:11:00Z' },
    { questionId:'bc-001',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:12:00Z' },
    { questionId:'bc-002',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-12-10T09:13:00Z' },
  ],
  collectedDocuments: [
    { documentId:'iso27001-cert',  fileName:'TalentFlow_ISO27001_Cert_2025.pdf',     uploadedAt:'2025-12-01', verified:true  },
    { documentId:'soc2-report',    fileName:'TalentFlow_SOC2_TypeII_2025.pdf',        uploadedAt:'2025-12-01', verified:true  },
    { documentId:'dpa-agreement',  fileName:'TalentFlow_DPA_GDPR_signed.pdf',         uploadedAt:'2025-12-02', verified:true  },
    { documentId:'pentest-report', fileName:'TalentFlow_PenTest_Annual_2025.pdf',     uploadedAt:'2025-12-03', verified:true  },
    { documentId:'bcp-plan',       fileName:'TalentFlow_BCP_ISO22301.pdf',            uploadedAt:'2025-12-04', verified:true  },
    { documentId:'insurance-cyber',fileName:'TalentFlow_CyberLiability_2026.pdf',    uploadedAt:'2025-12-04', verified:true  },
    { documentId:'nda-signed',     fileName:'TalentFlow_NDA_2022_renewed.pdf',        uploadedAt:'2025-12-05', verified:true  },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 3. SecurePay Global — Payment Processor (CRITICAL risk, IT, new)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.securepay,
  name: 'SecurePay Global S.A.',
  isIT: true, sector: 'it', scenario: 'new',
  serviceType: 'data_processing',
  industry: 'FinTech / Paiements',
  country: 'Luxembourg',
  size: 'eti',
  website: 'https://securepay-global.example.lu',
  contactName: 'Antoine Renard',
  contactEmail: 'a.renard@securepay.example.lu',
  notes: 'Processeur de paiements PCI-DSS Level 1. Traitement des transactions clients. Audit PCI récent (2024) mais rapport complet non partagé. Pas de SOC 2. Pénétration test daté de 18 mois.',
  serviceDescription: 'Traitement des paiements en ligne — passerelle API, tokenisation, gestion des fraudes, rapprochement',
  supplierStatus: 'rejected', evalStatus: 'rejected',
  createdAt: '2026-01-20T10:00:00Z', evaluatedAt: '2026-03-05T11:00:00Z',
  businessImpact: { essentialToContinuity:true, interruptionImpactLevel:'total', financialImpactLevel:'critical', revenueDependencyPercent:60 },
  dataAccess: { accessToCustomerData:true, customerDataTypes:['financial','personal','contact'], customerDataVolume:'high', accessToFinancialData:true, financialDataTypes:['transactions','accounts'], accessToConfidentialData:false, confidentialDataTypes:[], crossBorderDataTransfer:true, dataProcessingLocation:'cloud' },
  systemAccess: { hasNetworkAccess:false, networkAccessType:[], hasVpnAccess:false, vpnAccessLevel:null, hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['api'], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:true, alternativesAvailable:true, numberOfAlternatives:2, replacementTimeWeeks:16, replacementComplexity:'high', exitClauseExists:true, transitionPlanExists:false },
  regulatoryCompliance: { applicableRegulations:['gdpr','pci_dss','dora'], supplierCertifications:['pci_dss'], certificationsVerified:true, legalImpactInCaseOfIncident:'critical', auditRightsInContract:false },
  questionnaireScore: 45, docScore: 55, sanctionsScore: 88, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:50, answeredCount:5, totalCount:8 },
    operational_security: { score:40, answeredCount:2, totalCount:5 },
    data_protection:      { score:50, answeredCount:2, totalCount:4 },
    incident_management:  { score:33, answeredCount:1, totalCount:3 },
    business_continuity:  { score:33, answeredCount:1, totalCount:3 },
    general:              { score:67, answeredCount:2, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:true,       answeredBy:'evaluator', answeredAt:'2026-02-25T09:00:00Z' },
    { questionId:'gen-002', answer:'3_10',     answeredBy:'evaluator', answeredAt:'2026-02-25T09:01:00Z' },
    { questionId:'gen-003', answer:'51_200',   answeredBy:'evaluator', answeredAt:'2026-02-25T09:02:00Z' },
    { questionId:'gov-001', answer:true,       answeredBy:'evaluator', answeredAt:'2026-02-25T09:03:00Z' },
    { questionId:'gov-002', answer:false,      answeredBy:'evaluator', answeredAt:'2026-02-25T09:04:00Z' },
    { questionId:'gov-003', answer:false,      answeredBy:'evaluator', answeredAt:'2026-02-25T09:05:00Z' },
    { questionId:'gov-004', answer:true,       answeredBy:'evaluator', answeredAt:'2026-02-25T09:06:00Z' },
    { questionId:'sec-001', answer:true,       answeredBy:'evaluator', answeredAt:'2026-02-25T09:07:00Z' },
    { questionId:'sec-002', answer:false,      answeredBy:'evaluator', answeredAt:'2026-02-25T09:08:00Z' },
    { questionId:'dp-001',  answer:true,       answeredBy:'evaluator', answeredAt:'2026-02-25T09:09:00Z' },
    { questionId:'dp-002',  answer:false,      answeredBy:'evaluator', answeredAt:'2026-02-25T09:10:00Z' },
    { questionId:'inc-001', answer:true,       answeredBy:'evaluator', answeredAt:'2026-02-25T09:11:00Z' },
    { questionId:'bc-001',  answer:false,      answeredBy:'evaluator', answeredAt:'2026-02-25T09:12:00Z' },
  ],
  collectedDocuments: [
    { documentId:'pci-dss-cert',    fileName:'SecurePay_PCI_DSS_L1_Certificate.pdf',     uploadedAt:'2026-02-20', verified:true  },
    { documentId:'dpa-agreement',   fileName:'SecurePay_DPA_GDPR_v1.pdf',                 uploadedAt:'2026-02-21', verified:true  },
    { documentId:'contract',        fileName:'SecurePay_MSA_Draft_2026.pdf',               uploadedAt:'2026-02-22', verified:false },
    { documentId:'dataflow-diag',   fileName:'SecurePay_Payment_DataFlow.pdf',             uploadedAt:'2026-02-23', verified:false },
    { documentId:'insurance-cyber', fileName:'SecurePay_CyberInsurance_Summary.pdf',      uploadedAt:'2026-02-24', verified:false },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 4. CogniAI Labs — AI Vendor / ML Data Processing (HIGH risk, IT, new)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.cogniai,
  name: 'CogniAI Labs Inc.',
  isIT: true, sector: 'it', scenario: 'new',
  serviceType: 'data_processing',
  industry: 'Intelligence Artificielle',
  country: 'États-Unis',
  size: 'startup',
  website: 'https://cogniai-labs.example.com',
  contactName: 'Priya Sharma',
  contactEmail: 'priya.sharma@cogniai.example.com',
  notes: 'Startup IA fournissant des modèles de scoring crédit et détection de fraude. Données clients traitées via API. Aucune certification ISO/SOC. DPIA non réalisée. Transfert de données USA sans mécanisme de transfert valide.',
  serviceDescription: 'Plateforme IA — modèles prédictifs, scoring crédit, détection fraude, analyse comportementale',
  supplierStatus: 'rejected', evalStatus: 'rejected',
  createdAt: '2026-02-01T09:00:00Z', evaluatedAt: '2026-03-18T15:00:00Z',
  businessImpact: { essentialToContinuity:false, interruptionImpactLevel:'major', financialImpactLevel:'high', revenueDependencyPercent:25 },
  dataAccess: { accessToCustomerData:true, customerDataTypes:['financial','personal'], customerDataVolume:'high', accessToFinancialData:true, financialDataTypes:['transactions'], accessToConfidentialData:true, confidentialDataTypes:['trade_secrets'], crossBorderDataTransfer:true, dataProcessingLocation:'unknown' },
  systemAccess: { hasNetworkAccess:false, networkAccessType:[], hasVpnAccess:false, vpnAccessLevel:null, hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['api'], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:3, replacementTimeWeeks:12, replacementComplexity:'high', exitClauseExists:true, transitionPlanExists:false },
  regulatoryCompliance: { applicableRegulations:['gdpr'], supplierCertifications:[], certificationsVerified:false, legalImpactInCaseOfIncident:'high', auditRightsInContract:true },
  questionnaireScore: 35, docScore: 40, sanctionsScore: 85, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:38, answeredCount:4, totalCount:8 },
    operational_security: { score:40, answeredCount:2, totalCount:5 },
    data_protection:      { score:25, answeredCount:1, totalCount:4 },
    incident_management:  { score:33, answeredCount:1, totalCount:3 },
    business_continuity:  { score:33, answeredCount:1, totalCount:3 },
    general:              { score:33, answeredCount:1, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-10T10:00:00Z' },
    { questionId:'gen-002', answer:'less_1', answeredBy:'evaluator', answeredAt:'2026-03-10T10:01:00Z' },
    { questionId:'gov-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-10T10:02:00Z' },
    { questionId:'gov-002', answer:true,     answeredBy:'evaluator', answeredAt:'2026-03-10T10:03:00Z' },
    { questionId:'gov-003', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-10T10:04:00Z' },
    { questionId:'sec-001', answer:true,     answeredBy:'evaluator', answeredAt:'2026-03-10T10:05:00Z' },
    { questionId:'sec-002', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-10T10:06:00Z' },
    { questionId:'dp-001',  answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-10T10:07:00Z' },
    { questionId:'inc-001', answer:true,     answeredBy:'evaluator', answeredAt:'2026-03-10T10:08:00Z' },
    { questionId:'bc-001',  answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-10T10:09:00Z' },
  ],
  collectedDocuments: [
    { documentId:'dpa-agreement',  fileName:'CogniAI_DPA_GDPR_draft.pdf',            uploadedAt:'2026-03-05', verified:false },
    { documentId:'security-policy',fileName:'CogniAI_InfoSec_Policy_v1.pdf',         uploadedAt:'2026-03-06', verified:false },
    { documentId:'dataflow-diag',  fileName:'CogniAI_DataProcessing_Architecture.pdf',uploadedAt:'2026-03-07', verified:false },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 5. BrightReach Marketing — Marketing Agency (MEDIUM risk, Non-IT, referenced)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.brightreach,
  name: 'BrightReach Marketing Group',
  isIT: false, sector: 'non-it', scenario: 'referenced',
  serviceType: 'marketing_pr',
  industry: 'Marketing & Communication',
  country: 'France',
  size: 'pme',
  website: 'https://brightreach-group.example.fr',
  contactName: 'Camille Leblanc',
  contactEmail: 'c.leblanc@brightreach.example.fr',
  notes: 'Agence marketing gérant les campagnes digitales. Accès aux données analytics et base email clients. Référencée par deux partenaires. RGPD correctement adressé via DPA.',
  serviceDescription: 'Marketing digital — campagnes emailing, SEA/SEO, gestion réseaux sociaux, analytics',
  supplierStatus: 'approved', evalStatus: 'approved',
  createdAt: '2025-10-01T08:00:00Z', evaluatedAt: '2025-11-10T14:00:00Z',
  nonItCategory: 'services',
  businessImpact: { essentialToContinuity:false, interruptionImpactLevel:'minor', financialImpactLevel:'low', revenueDependencyPercent:5 },
  dataAccess: { accessToCustomerData:true, customerDataTypes:['contact','personal'], customerDataVolume:'medium', accessToFinancialData:false, financialDataTypes:[], accessToConfidentialData:false, confidentialDataTypes:[], crossBorderDataTransfer:false, dataProcessingLocation:'cloud' },
  systemAccess: { hasNetworkAccess:false, networkAccessType:[], hasVpnAccess:false, vpnAccessLevel:null, hasSystemIntegration:false, hasApiIntegration:true, integrationTypes:['api'], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:5, replacementTimeWeeks:4, replacementComplexity:'low', exitClauseExists:true, transitionPlanExists:true },
  regulatoryCompliance: { applicableRegulations:['gdpr'], supplierCertifications:[], certificationsVerified:false, legalImpactInCaseOfIncident:'low', auditRightsInContract:true },
  questionnaireScore: 76, docScore: 72, sanctionsScore: 50, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:80, answeredCount:4, totalCount:5 },
    operational_security: { score:67, answeredCount:2, totalCount:3 },
    data_protection:      { score:75, answeredCount:3, totalCount:4 },
    incident_management:  { score:67, answeredCount:2, totalCount:3 },
    general:              { score:80, answeredCount:4, totalCount:5 },
  },
  questionnaireResponses: [
    { questionId:'nit-gen-001', answer:true,    answeredBy:'evaluator', answeredAt:'2025-11-01T09:00:00Z' },
    { questionId:'nit-gen-002', answer:'1_3',   answeredBy:'evaluator', answeredAt:'2025-11-01T09:01:00Z' },
    { questionId:'nit-gen-003', answer:'21_50', answeredBy:'evaluator', answeredAt:'2025-11-01T09:02:00Z' },
    { questionId:'nit-gov-001', answer:true,    answeredBy:'evaluator', answeredAt:'2025-11-01T09:03:00Z' },
    { questionId:'nit-gov-002', answer:true,    answeredBy:'evaluator', answeredAt:'2025-11-01T09:04:00Z' },
    { questionId:'nit-gov-003', answer:false,   answeredBy:'evaluator', answeredAt:'2025-11-01T09:05:00Z' },
    { questionId:'nit-sec-001', answer:true,    answeredBy:'evaluator', answeredAt:'2025-11-01T09:06:00Z' },
    { questionId:'nit-sec-002', answer:false,   answeredBy:'evaluator', answeredAt:'2025-11-01T09:07:00Z' },
    { questionId:'nit-dp-001',  answer:true,    answeredBy:'evaluator', answeredAt:'2025-11-01T09:08:00Z' },
    { questionId:'nit-dp-002',  answer:true,    answeredBy:'evaluator', answeredAt:'2025-11-01T09:09:00Z' },
    { questionId:'nit-dp-003',  answer:false,   answeredBy:'evaluator', answeredAt:'2025-11-01T09:10:00Z' },
  ],
  collectedDocuments: [
    { documentId:'dpa-agreement',  fileName:'BrightReach_DPA_RGPD_signed.pdf',          uploadedAt:'2025-10-25', verified:true  },
    { documentId:'nda-signed',     fileName:'BrightReach_NDA_2025.pdf',                  uploadedAt:'2025-10-25', verified:true  },
    { documentId:'contract',       fileName:'BrightReach_Contrat_Prestation_2025.pdf',   uploadedAt:'2025-10-26', verified:true  },
    { documentId:'insurance-rc',   fileName:'BrightReach_RC_Professionnelle_2025.pdf',   uploadedAt:'2025-10-26', verified:true  },
    { documentId:'security-policy',fileName:'BrightReach_Politique_Securite_SI.pdf',    uploadedAt:'2025-10-28', verified:false },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 6. SwiftLogix GmbH — Logistics Provider (MEDIUM risk, Non-IT, existing)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.swiftlogix,
  name: 'SwiftLogix GmbH',
  isIT: false, sector: 'non-it', scenario: 'existing',
  serviceType: 'logistics_transport',
  industry: 'Logistique & Transport',
  country: 'Allemagne',
  size: 'pme',
  website: 'https://swiftlogix.example.de',
  contactName: 'Hans Weber',
  contactEmail: 'h.weber@swiftlogix.example.de',
  notes: 'Prestataire logistique gérant les livraisons B2B. ISO 9001 certifié. Aucun accès aux systèmes informatiques. Dépendance modérée — 3 alternatives identifiées.',
  serviceDescription: 'Transport de marchandises — livraisons B2B nationales et transfrontalières UE',
  supplierStatus: 'approved', evalStatus: 'approved',
  createdAt: '2025-09-10T08:00:00Z', evaluatedAt: '2025-10-15T10:00:00Z',
  nonItCategory: 'logistics',
  businessImpact: { essentialToContinuity:true, interruptionImpactLevel:'moderate', financialImpactLevel:'medium', revenueDependencyPercent:18 },
  dataAccess: { accessToCustomerData:false, customerDataTypes:[], customerDataVolume:null, accessToFinancialData:false, financialDataTypes:[], accessToConfidentialData:false, confidentialDataTypes:[], crossBorderDataTransfer:false, dataProcessingLocation:'supplier_premises' },
  systemAccess: { hasNetworkAccess:false, networkAccessType:[], hasVpnAccess:false, vpnAccessLevel:null, hasSystemIntegration:false, hasApiIntegration:false, integrationTypes:[], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:3, replacementTimeWeeks:6, replacementComplexity:'medium', exitClauseExists:true, transitionPlanExists:true },
  regulatoryCompliance: { applicableRegulations:[], supplierCertifications:['iso9001'], certificationsVerified:true, legalImpactInCaseOfIncident:'low', auditRightsInContract:true },
  questionnaireScore: 82, docScore: 78, sanctionsScore: 50, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:80, answeredCount:4, totalCount:5 },
    operational_security: { score:83, answeredCount:5, totalCount:6 },
    data_protection:      { score:75, answeredCount:3, totalCount:4 },
    incident_management:  { score:80, answeredCount:4, totalCount:5 },
    general:              { score:90, answeredCount:5, totalCount:5 },
  },
  questionnaireResponses: [
    { questionId:'nit-gen-001', answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:00:00Z' },
    { questionId:'nit-gen-002', answer:'3_10',  answeredBy:'evaluator', answeredAt:'2025-10-05T09:01:00Z' },
    { questionId:'nit-gen-003', answer:'51_200',answeredBy:'evaluator', answeredAt:'2025-10-05T09:02:00Z' },
    { questionId:'nit-gov-001', answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:03:00Z' },
    { questionId:'nit-gov-002', answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:04:00Z' },
    { questionId:'nit-gov-003', answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:05:00Z' },
    { questionId:'nit-sec-001', answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:06:00Z' },
    { questionId:'nit-sec-002', answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:07:00Z' },
    { questionId:'nit-dp-001',  answer:false,   answeredBy:'evaluator', answeredAt:'2025-10-05T09:08:00Z' },
    { questionId:'nit-dp-002',  answer:true,    answeredBy:'evaluator', answeredAt:'2025-10-05T09:09:00Z' },
  ],
  collectedDocuments: [
    { documentId:'iso9001-cert',  fileName:'SwiftLogix_ISO9001_Cert_2025.pdf',       uploadedAt:'2025-10-01', verified:true  },
    { documentId:'insurance-rc',  fileName:'SwiftLogix_RC_Transport_2025.pdf',        uploadedAt:'2025-10-01', verified:true  },
    { documentId:'contract',      fileName:'SwiftLogix_Contrat_Transport_2023.pdf',   uploadedAt:'2025-10-02', verified:true  },
    { documentId:'bcp-plan',      fileName:'SwiftLogix_PCA_Exploitation.pdf',         uploadedAt:'2025-10-03', verified:false },
    { documentId:'audit-report',  fileName:'SwiftLogix_Audit_Qualite_2024.pdf',       uploadedAt:'2025-10-04', verified:true  },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 7. MedVault Systems — Healthcare Data Processor (CRITICAL risk, IT, new)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.medvault,
  name: 'MedVault Systems LLC',
  isIT: true, sector: 'it', scenario: 'new',
  serviceType: 'data_processing',
  industry: 'HealthTech',
  country: 'États-Unis',
  size: 'startup',
  website: 'https://medvault-systems.example.com',
  contactName: 'Dr. Rachel Kim',
  contactEmail: 'r.kim@medvault.example.com',
  notes: '⚠️ RISQUE CRITIQUE — Traitement de données de santé HIPAA. Aucune certification. Pas de DPIA. Transferts US–UE non encadrés. Accès admin aux systèmes internes. Rejeté en attente de plan de remédiation.',
  serviceDescription: 'Plateforme de traitement de données de santé — dossiers médicaux électroniques, analytics cliniques',
  supplierStatus: 'rejected', evalStatus: 'rejected',
  createdAt: '2026-02-15T09:00:00Z', evaluatedAt: '2026-04-02T17:00:00Z',
  businessImpact: { essentialToContinuity:true, interruptionImpactLevel:'total', financialImpactLevel:'critical', revenueDependencyPercent:45 },
  dataAccess: { accessToCustomerData:true, customerDataTypes:['health','personal','financial'], customerDataVolume:'high', accessToFinancialData:true, financialDataTypes:['transactions'], accessToConfidentialData:true, confidentialDataTypes:['intellectual_property','trade_secrets'], crossBorderDataTransfer:true, dataProcessingLocation:'unknown' },
  systemAccess: { hasNetworkAccess:true, networkAccessType:['lan','vpn'], hasVpnAccess:true, vpnAccessLevel:'full', hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['database','api','erp'], hasAdminAccess:true, accessToProductionSystems:true },
  operationalDependency: { isSingleSourceSupplier:true, alternativesAvailable:false, numberOfAlternatives:null, replacementTimeWeeks:36, replacementComplexity:'very_high', exitClauseExists:false, transitionPlanExists:false },
  regulatoryCompliance: { applicableRegulations:['gdpr','hipaa','sox'], supplierCertifications:[], certificationsVerified:false, legalImpactInCaseOfIncident:'critical', auditRightsInContract:false },
  questionnaireScore: 8, docScore: 30, sanctionsScore: 88, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:0,  answeredCount:5, totalCount:8 },
    operational_security: { score:20, answeredCount:3, totalCount:5 },
    data_protection:      { score:0,  answeredCount:2, totalCount:4 },
    incident_management:  { score:33, answeredCount:1, totalCount:3 },
    business_continuity:  { score:0,  answeredCount:2, totalCount:3 },
    general:              { score:0,  answeredCount:2, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:00:00Z' },
    { questionId:'gen-002', answer:'less_1', answeredBy:'evaluator', answeredAt:'2026-03-20T10:01:00Z' },
    { questionId:'gov-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:02:00Z' },
    { questionId:'gov-002', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:03:00Z' },
    { questionId:'gov-003', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:04:00Z' },
    { questionId:'gov-004', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:05:00Z' },
    { questionId:'sec-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:06:00Z' },
    { questionId:'sec-002', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:07:00Z' },
    { questionId:'dp-001',  answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:08:00Z' },
    { questionId:'inc-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:09:00Z' },
    { questionId:'inc-002', answer:true,     answeredBy:'evaluator', answeredAt:'2026-03-20T10:10:00Z' },
    { questionId:'bc-001',  answer:false,    answeredBy:'evaluator', answeredAt:'2026-03-20T10:11:00Z' },
  ],
  collectedDocuments: [
    { documentId:'dpa-agreement',  fileName:'MedVault_DPA_Draft_Unsigned.pdf',        uploadedAt:'2026-03-15', verified:false },
    { documentId:'insurance-cyber',fileName:'MedVault_Cyber_Insurance_Certificate.pdf',uploadedAt:'2026-03-16', verified:false },
    { documentId:'security-policy',fileName:'MedVault_Security_Policy_v0.1.pdf',      uploadedAt:'2026-03-17', verified:false },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 8. IndieForce Contractors — Freelance Contractor Company (HIGH risk, Non-IT, new)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.indieforce,
  name: 'IndieForce Contractors SARL',
  isIT: false, sector: 'non-it', scenario: 'new',
  serviceType: 'consulting_services',
  industry: 'Services de Conseil',
  country: 'Maroc',
  size: 'startup',
  website: 'https://indieforce-contractors.example.ma',
  contactName: 'Yassine El-Amrani',
  contactEmail: 'y.elamrani@indieforce.example.ma',
  notes: 'Société de portage salarial gérant des freelances en mission. Accès aux locaux et aux réunions confidentielles. Pas de politique de sécurité formelle. Localisation hors UE — risque de transfert de données.',
  serviceDescription: 'Portage salarial et mise à disposition de consultants freelances spécialisés',
  supplierStatus: 'pending', evalStatus: 'in_progress',
  createdAt: '2026-03-01T09:00:00Z', evaluatedAt: '2026-04-10T12:00:00Z',
  nonItCategory: 'services',
  businessImpact: { essentialToContinuity:false, interruptionImpactLevel:'moderate', financialImpactLevel:'medium', revenueDependencyPercent:12 },
  dataAccess: { accessToCustomerData:false, customerDataTypes:[], customerDataVolume:null, accessToFinancialData:false, financialDataTypes:[], accessToConfidentialData:true, confidentialDataTypes:['trade_secrets','intellectual_property'], crossBorderDataTransfer:true, dataProcessingLocation:'unknown' },
  systemAccess: { hasNetworkAccess:true, networkAccessType:['vpn'], hasVpnAccess:true, vpnAccessLevel:'restricted', hasSystemIntegration:false, hasApiIntegration:false, integrationTypes:[], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:3, replacementTimeWeeks:8, replacementComplexity:'medium', exitClauseExists:true, transitionPlanExists:false },
  regulatoryCompliance: { applicableRegulations:['gdpr'], supplierCertifications:[], certificationsVerified:false, legalImpactInCaseOfIncident:'medium', auditRightsInContract:false },
  questionnaireScore: 42, docScore: 38, sanctionsScore: 50, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:40, answeredCount:3, totalCount:5 },
    operational_security: { score:33, answeredCount:2, totalCount:4 },
    data_protection:      { score:50, answeredCount:2, totalCount:4 },
    incident_management:  { score:33, answeredCount:1, totalCount:3 },
    general:              { score:50, answeredCount:3, totalCount:5 },
  },
  questionnaireResponses: [
    { questionId:'nit-gen-001', answer:true,    answeredBy:'evaluator', answeredAt:'2026-04-01T09:00:00Z' },
    { questionId:'nit-gen-002', answer:'1_3',   answeredBy:'evaluator', answeredAt:'2026-04-01T09:01:00Z' },
    { questionId:'nit-gen-003', answer:'1_20',  answeredBy:'evaluator', answeredAt:'2026-04-01T09:02:00Z' },
    { questionId:'nit-gov-001', answer:false,   answeredBy:'evaluator', answeredAt:'2026-04-01T09:03:00Z' },
    { questionId:'nit-gov-002', answer:true,    answeredBy:'evaluator', answeredAt:'2026-04-01T09:04:00Z' },
    { questionId:'nit-gov-003', answer:false,   answeredBy:'evaluator', answeredAt:'2026-04-01T09:05:00Z' },
    { questionId:'nit-sec-001', answer:false,   answeredBy:'evaluator', answeredAt:'2026-04-01T09:06:00Z' },
    { questionId:'nit-sec-002', answer:true,    answeredBy:'evaluator', answeredAt:'2026-04-01T09:07:00Z' },
    { questionId:'nit-dp-001',  answer:true,    answeredBy:'evaluator', answeredAt:'2026-04-01T09:08:00Z' },
    { questionId:'nit-dp-002',  answer:false,   answeredBy:'evaluator', answeredAt:'2026-04-01T09:09:00Z' },
  ],
  collectedDocuments: [
    { documentId:'nda-signed',     fileName:'IndieForce_NDA_Confidentialite.pdf',       uploadedAt:'2026-03-20', verified:true  },
    { documentId:'contract',       fileName:'IndieForce_Contrat_Portage_2026.pdf',       uploadedAt:'2026-03-20', verified:false },
    { documentId:'insurance-rc',   fileName:'IndieForce_RC_Pro_Certificate.pdf',         uploadedAt:'2026-03-22', verified:false },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 9. CyberShield MSSP — Cybersecurity MSSP (LOW risk, IT, existing)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.cybershield,
  name: 'CyberShield MSSP S.A.S.',
  isIT: true, sector: 'it', scenario: 'existing',
  serviceType: 'cybersecurity',
  industry: 'Cybersécurité Managée',
  country: 'France',
  size: 'eti',
  website: 'https://cybershield-mssp.example.fr',
  contactName: 'Thierry Blanc',
  contactEmail: 't.blanc@cybershield.example.fr',
  notes: 'MSSP gérant le SOC 24/7. Partenaire stratégique depuis 2020. ISO 27001 + ISO 27035 + PASSI certifié. Audit annuel réalisé. Faible risque résiduel.',
  serviceDescription: 'SOC managé 24/7 — surveillance SIEM, réponse aux incidents, threat intelligence, tests de pénétration',
  supplierStatus: 'approved', evalStatus: 'approved',
  createdAt: '2025-07-01T08:00:00Z', evaluatedAt: '2025-08-20T10:00:00Z',
  businessImpact: { essentialToContinuity:false, interruptionImpactLevel:'moderate', financialImpactLevel:'medium', revenueDependencyPercent:8 },
  dataAccess: { accessToCustomerData:false, customerDataTypes:[], customerDataVolume:null, accessToFinancialData:false, financialDataTypes:[], accessToConfidentialData:true, confidentialDataTypes:['intellectual_property'], crossBorderDataTransfer:false, dataProcessingLocation:'cloud' },
  systemAccess: { hasNetworkAccess:true, networkAccessType:['vpn'], hasVpnAccess:true, vpnAccessLevel:'restricted', hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['api'], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:3, replacementTimeWeeks:8, replacementComplexity:'medium', exitClauseExists:true, transitionPlanExists:true },
  regulatoryCompliance: { applicableRegulations:['gdpr'], supplierCertifications:['iso27001'], certificationsVerified:true, legalImpactInCaseOfIncident:'medium', auditRightsInContract:true },
  questionnaireScore: 97, docScore: 98, sanctionsScore: 99, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:100, answeredCount:8, totalCount:8 },
    operational_security: { score:100, answeredCount:5, totalCount:5 },
    data_protection:      { score:90,  answeredCount:4, totalCount:4 },
    incident_management:  { score:100, answeredCount:3, totalCount:3 },
    business_continuity:  { score:100, answeredCount:3, totalCount:3 },
    general:              { score:95,  answeredCount:3, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:00:00Z' },
    { questionId:'gen-002', answer:'more_10', answeredBy:'evaluator', answeredAt:'2025-08-10T09:01:00Z' },
    { questionId:'gen-003', answer:'201_1000',answeredBy:'evaluator', answeredAt:'2025-08-10T09:02:00Z' },
    { questionId:'gov-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:03:00Z' },
    { questionId:'gov-002', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:04:00Z' },
    { questionId:'gov-003', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:05:00Z' },
    { questionId:'gov-004', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:06:00Z' },
    { questionId:'sec-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:07:00Z' },
    { questionId:'sec-002', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:08:00Z' },
    { questionId:'dp-001',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:09:00Z' },
    { questionId:'dp-002',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:10:00Z' },
    { questionId:'inc-001', answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:11:00Z' },
    { questionId:'bc-001',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:12:00Z' },
    { questionId:'bc-002',  answer:true,      answeredBy:'evaluator', answeredAt:'2025-08-10T09:13:00Z' },
  ],
  collectedDocuments: [
    { documentId:'iso27001-cert',   fileName:'CyberShield_ISO27001_Cert_2025.pdf',      uploadedAt:'2025-08-01', verified:true  },
    { documentId:'pentest-report',  fileName:'CyberShield_PenTest_Report_2025.pdf',      uploadedAt:'2025-08-02', verified:true  },
    { documentId:'soc2-report',     fileName:'CyberShield_SOC2_TypeI_2025.pdf',          uploadedAt:'2025-08-02', verified:true  },
    { documentId:'dpa-agreement',   fileName:'CyberShield_DPA_GDPR_signed.pdf',          uploadedAt:'2025-08-03', verified:true  },
    { documentId:'bcp-plan',        fileName:'CyberShield_BCP_ISO22301_2025.pdf',        uploadedAt:'2025-08-04', verified:true  },
    { documentId:'insurance-cyber', fileName:'CyberShield_CyberLiability_2026.pdf',     uploadedAt:'2025-08-04', verified:true  },
    { documentId:'audit-report',    fileName:'CyberShield_Audit_PASSI_2025.pdf',         uploadedAt:'2025-08-05', verified:true  },
    { documentId:'nda-signed',      fileName:'CyberShield_NDA_Long_Term_2020.pdf',       uploadedAt:'2025-08-05', verified:true  },
  ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 10. CodeCraft Offshore — Offshore Dev Agency (HIGH risk, IT, new)
// ═══════════════════════════════════════════════════════════════════════════
{
  id: SID.codecraft,
  name: 'CodeCraft Offshore S.R.L.',
  isIT: true, sector: 'it', scenario: 'new',
  serviceType: 'managed_services',
  industry: 'Développement Logiciel Offshore',
  country: 'Roumanie',
  size: 'pme',
  website: 'https://codecraft-offshore.example.ro',
  contactName: 'Andrei Popescu',
  contactEmail: 'a.popescu@codecraft.example.ro',
  notes: 'Agence de développement offshore. Accès au dépôt de code source et aux environnements de dev/staging. Pas de tests de pénétration. MFA non activé sur les accès VPN. Politique de sécurité sommaire.',
  serviceDescription: 'Développement logiciel offshore — équipes dédiées, maintenance applicative, intégration CI/CD',
  supplierStatus: 'pending', evalStatus: 'pending_questionnaire',
  createdAt: '2026-03-10T09:00:00Z', evaluatedAt: '2026-05-01T14:00:00Z',
  businessImpact: { essentialToContinuity:false, interruptionImpactLevel:'major', financialImpactLevel:'high', revenueDependencyPercent:22 },
  dataAccess: { accessToCustomerData:false, customerDataTypes:[], customerDataVolume:null, accessToFinancialData:false, financialDataTypes:[], accessToConfidentialData:true, confidentialDataTypes:['intellectual_property','trade_secrets'], crossBorderDataTransfer:true, dataProcessingLocation:'unknown' },
  systemAccess: { hasNetworkAccess:true, networkAccessType:['vpn'], hasVpnAccess:true, vpnAccessLevel:'restricted', hasSystemIntegration:true, hasApiIntegration:true, integrationTypes:['api'], hasAdminAccess:false, accessToProductionSystems:false },
  operationalDependency: { isSingleSourceSupplier:false, alternativesAvailable:true, numberOfAlternatives:2, replacementTimeWeeks:12, replacementComplexity:'high', exitClauseExists:true, transitionPlanExists:false },
  regulatoryCompliance: { applicableRegulations:['gdpr'], supplierCertifications:[], certificationsVerified:false, legalImpactInCaseOfIncident:'high', auditRightsInContract:true },
  questionnaireScore: 40, docScore: 42, sanctionsScore: 78, sanctionsOverride: false,
  categoryBreakdown: {
    iss_governance:       { score:38, answeredCount:4, totalCount:8 },
    operational_security: { score:40, answeredCount:2, totalCount:5 },
    data_protection:      { score:50, answeredCount:2, totalCount:4 },
    incident_management:  { score:33, answeredCount:1, totalCount:3 },
    business_continuity:  { score:33, answeredCount:1, totalCount:3 },
    general:              { score:50, answeredCount:2, totalCount:3 },
  },
  questionnaireResponses: [
    { questionId:'gen-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:00:00Z' },
    { questionId:'gen-002', answer:'1_3',    answeredBy:'evaluator', answeredAt:'2026-04-20T10:01:00Z' },
    { questionId:'gen-003', answer:'21_50',  answeredBy:'evaluator', answeredAt:'2026-04-20T10:02:00Z' },
    { questionId:'gov-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:03:00Z' },
    { questionId:'gov-002', answer:true,     answeredBy:'evaluator', answeredAt:'2026-04-20T10:04:00Z' },
    { questionId:'gov-003', answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:05:00Z' },
    { questionId:'gov-004', answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:06:00Z' },
    { questionId:'sec-001', answer:true,     answeredBy:'evaluator', answeredAt:'2026-04-20T10:07:00Z' },
    { questionId:'sec-002', answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:08:00Z' },
    { questionId:'dp-001',  answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:09:00Z' },
    { questionId:'dp-002',  answer:true,     answeredBy:'evaluator', answeredAt:'2026-04-20T10:10:00Z' },
    { questionId:'inc-001', answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:11:00Z' },
    { questionId:'bc-001',  answer:false,    answeredBy:'evaluator', answeredAt:'2026-04-20T10:12:00Z' },
  ],
  collectedDocuments: [
    { documentId:'nda-signed',     fileName:'CodeCraft_NDA_IP_Protection.pdf',          uploadedAt:'2026-04-01', verified:true  },
    { documentId:'contract',       fileName:'CodeCraft_MSA_Development_2026.pdf',        uploadedAt:'2026-04-02', verified:false },
    { documentId:'security-policy',fileName:'CodeCraft_Security_Policy_Draft.pdf',      uploadedAt:'2026-04-03', verified:false },
    { documentId:'architecture-doc',fileName:'CodeCraft_Dev_Environment_Overview.pdf',  uploadedAt:'2026-04-04', verified:false },
  ],
},
];

// ── Document enrichment ───────────────────────────────────────────────────────
// Maps documentId → expiry date (for certificates/insurance)
const DOC_EXPIRY: Record<string, string> = {
  'iso27001-cert':  '2026-11-30',
  'soc2-report':    '2026-10-31',
  'pci-dss-cert':   '2026-12-31',
  'iso9001-cert':   '2026-09-30',
  'insurance-cyber':'2026-12-31',
  'insurance-rc':   '2026-06-30',
};

// Maps documentId → realistic file size in bytes
const DOC_SIZE: Record<string, number> = {
  'iso27001-cert':   1_842_340,
  'soc2-report':     4_215_800,
  'pentest-report':  2_340_120,
  'dpa-agreement':     892_450,
  'bcp-plan':        1_563_200,
  'insurance-cyber':   654_100,
  'insurance-rc':      543_700,
  'architecture-doc':3_215_600,
  'dataflow-diag':   2_103_400,
  'contract':        1_204_500,
  'nda-signed':        452_300,
  'security-policy':   781_200,
  'audit-report':    1_890_600,
  'pci-dss-cert':    1_231_400,
  'iso9001-cert':      981_200,
  'baa-agreement':   1_102_300,
};

const DOC_NOTES: Record<string, (verified: boolean) => string> = {
  'iso27001-cert':    v => v ? 'Certification vérifiée — accréditation UKAS/COFRAC valide.'                     : 'En attente de vérification auprès de l\'organisme accrédité.',
  'soc2-report':      v => v ? 'Rapport SOC 2 Type II — période d\'audit complète validée.'                      : 'Rapport reçu, vérification par l\'équipe audit interne en cours.',
  'pentest-report':   v => v ? 'Test d\'intrusion réalisé par prestataire PASSI certifié — rapport complet.'     : 'Rapport reçu, analyse des findings en cours.',
  'dpa-agreement':    v => v ? 'DPA signé, conforme RGPD Art. 28 — version finale archivée.'                    : 'Version préliminaire — signature du fournisseur en attente.',
  'bcp-plan':         v => v ? 'Plan de continuité validé et testé annuellement (exercice de crise réalisé).'   : 'Document draft — validation par le RSSI en cours.',
  'insurance-cyber':  v => v ? 'Police cyber vérifiée — couverture €5M, sinistres inclus.'                      : 'À vérifier directement auprès de l\'assureur.',
  'insurance-rc':     v => v ? 'RC Pro vérifiée et en cours de validité — montant de couverture conforme.'      : 'À confirmer — copie certifiée conforme non reçue.',
  'architecture-doc': v => v ? 'Architecture technique validée par l\'équipe sécurité.'                         : 'Document reçu, analyse architecture en cours.',
  'dataflow-diag':    v => v ? 'Flux de données documentés et validés conformité RGPD.'                         : 'Diagramme reçu, vérification RGPD des flux hors UE en cours.',
  'contract':         v => v ? 'Contrat cadre signé par les deux parties — archivé.'                            : 'En cours de révision par le service juridique.',
  'nda-signed':       v => v ? 'NDA signé par les deux parties — durée 5 ans.'                                  : 'À compléter et signer — relance envoyée.',
  'security-policy':  v => v ? 'Politique SI validée par le RSSI — applicable à toutes les équipes.'            : 'Version préliminaire — en attente d\'approbation direction.',
  'audit-report':     v => v ? 'Rapport d\'audit tiers validé — pas d\'écart critique détecté.'                 : 'Rapport partiel reçu — rapport complet en attente.',
  'pci-dss-cert':     v => v ? 'Certification PCI-DSS Level 1 — rapport QSA validé.'                           : 'Rapport QSA non transmis — relance en cours.',
  'iso9001-cert':     v => v ? 'Certification ISO 9001:2015 vérifiée — scope de certification confirmé.'        : 'Confirmation du périmètre de certification en attente.',
  'baa-agreement':    v => v ? 'Business Associate Agreement HIPAA signé et conforme.'                          : 'BAA en cours de négociation avec le service juridique.',
};

function enrichDoc(doc: { documentId: string; fileName: string; uploadedAt: string; verified: boolean }, uploaderEmail: string) {
  const notesFn = DOC_NOTES[doc.documentId];
  return {
    ...doc,
    fileType: 'application/pdf',
    fileSize: DOC_SIZE[doc.documentId] ?? 820_000,
    uploadedBy: uploaderEmail,
    ...(DOC_EXPIRY[doc.documentId] ? { expiryDate: DOC_EXPIRY[doc.documentId] } : {}),
    notes: notesFn ? notesFn(doc.verified) : (doc.verified ? 'Document validé.' : 'En attente de validation.'),
    ...(doc.verified ? { verifiedBy: uploaderEmail } : {}),
  };
}

// ── Build evaluation_data ─────────────────────────────────────────────────────
function buildEvalData(s: SP, evaluatorId: string, evaluatorEmail: string) {
  const crit = calcCriticality(s.businessImpact, s.dataAccess, s.systemAccess, s.operationalDependency, s.regulatoryCompliance, s.sector);
  const composite = calcComposite(s.questionnaireScore, crit, s.docScore, s.sanctionsScore, s.sector, s.sanctionsOverride, s.categoryBreakdown);
  const approved = !s.sanctionsOverride && composite.criticalityLevel !== 'critical';
  return {
    id: crypto.randomUUID(), supplierId: s.id, clientId: CLIENT_ID,
    evaluatorId, createdAt: s.createdAt, updatedAt: s.evaluatedAt,
    createdBy: evaluatorId, status: s.evalStatus,
    supplierName: s.name, clientName: 'Université Hassan II — Direction Informatique',
    consultantName: TARGET_EMAIL,
    supplierScenario: s.scenario, supplierSector: s.sector,
    serviceSelection: {
      serviceType: s.serviceType, serviceDescription: s.serviceDescription,
      geographicScope: ['France','Irlande','Luxembourg'].includes(s.country) ? 'national' : 'international',
      contractValue: s.sector==='it' ? 120000 : 35000, contractDuration: 24,
    },
    collectedDocuments: s.collectedDocuments.map(d => enrichDoc(d, evaluatorEmail)), missingDocuments: [],
    questionnaireResponses: s.questionnaireResponses, unansweredQuestions: [],
    businessImpact: s.businessImpact, dataAccess: s.dataAccess,
    systemAccess: s.systemAccess, operationalDependency: s.operationalDependency,
    regulatoryCompliance: s.regulatoryCompliance,
    criticalityScore: crit, compositeRiskScore: composite,
    reviewNotes: s.notes,
    approved,
    approvalNotes: s.sanctionsOverride ? 'Rejeté — correspondance sanctions'
      : !approved ? 'Rejeté — risque critique, plan de remédiation requis'
      : `Approuvé — ${composite.criticalityLevel} risk`,
    crit, composite,
  };
}

// ── Remediation actions per supplier ─────────────────────────────────────────
function remediationActions(s: SP, evalId: string, createdBy: string) {
  const base = { evaluation_id: evalId, supplier_id: s.id, created_by: createdBy };
  const actions: any[] = [];

  if (s.questionnaireScore < 50) {
    actions.push({ ...base, title:'Compléter le questionnaire de sécurité', description:'Le fournisseur n\'a pas répondu à toutes les questions de maturité sécurité. Relancer via portail.', source_pillar:'questionnaire', source_finding:'Score de maturité questionnaire faible', status:'open', priority:'high', assigned_to:'Équipe Sécurité', due_date:'2026-06-30', created_at: s.evaluatedAt });
  }
  if (!s.regulatoryCompliance.supplierCertifications?.includes('iso27001')) {
    actions.push({ ...base, title:'Demander certification ISO 27001', description:'Le fournisseur n\'est pas certifié ISO 27001. Demander un calendrier de certification ou un rapport d\'audit équivalent.', source_pillar:'documents', source_finding:'Absence de certification ISO 27001', status:'open', priority: s.questionnaireScore < 30 ? 'critical' : 'medium', assigned_to:'Responsable Achats', due_date:'2026-09-30', created_at: s.evaluatedAt });
  }
  if (!s.systemAccess.hasVpnAccess && s.systemAccess.hasNetworkAccess) {
    actions.push({ ...base, title:'Mettre en place MFA sur les accès réseau', description:'L\'accès réseau sans MFA représente un risque d\'intrusion. Imposer l\'authentification multifacteur.', source_pillar:'questionnaire', source_finding:'MFA absent sur accès VPN', status:'in_progress', priority:'high', assigned_to:'DSI', due_date:'2026-07-15', created_at: s.evaluatedAt });
  }
  if (s.dataAccess.crossBorderDataTransfer && !s.regulatoryCompliance.auditRightsInContract) {
    actions.push({ ...base, title:'Encadrer les transferts de données hors UE', description:'Des transferts de données hors UE ont été identifiés sans mécanisme de transfert valide (BCR/SCC). Mettre en conformité RGPD.', source_pillar:'criticality', source_finding:'Transfert de données transfrontalier non encadré', status:'open', priority:'critical', assigned_to:'DPO / Juridique', due_date:'2026-06-15', created_at: s.evaluatedAt });
  }
  if (s.docScore < 50) {
    actions.push({ ...base, title:'Collecter les documents manquants', description:`Score de conformité documentaire insuffisant (${s.docScore}/100). Relancer le fournisseur pour obtenir les documents requis.`, source_pillar:'documents', source_finding:'Conformité documentaire insuffisante', status:'open', priority:'medium', assigned_to:'Responsable Fournisseurs', due_date:'2026-07-01', created_at: s.evaluatedAt });
  }
  if (s.operationalDependency.isSingleSourceSupplier) {
    actions.push({ ...base, title:'Identifier des alternatives fournisseurs', description:'Ce fournisseur est le seul source disponible. Initier une analyse de marché pour identifier des alternatives afin de réduire la dépendance opérationnelle.', source_pillar:'criticality', source_finding:'Fournisseur unique sans plan de continuité', status:'open', priority:'medium', assigned_to:'Direction Achats', due_date:'2026-08-31', created_at: s.evaluatedAt });
  }
  return actions;
}

// ── Activity logs per supplier ────────────────────────────────────────────────
function activityLogs(s: SP, evalId: string, userEmail: string, userId: string) {
  return [
    { user_id:userId, user_email:userEmail, action:'supplier_created', entity_type:'supplier', entity_id:s.id, entity_name:s.name, details:{ scenario:s.scenario, sector:s.sector }, created_at:s.createdAt },
    { user_id:userId, user_email:userEmail, action:'evaluation_started', entity_type:'tprm_evaluation', entity_id:evalId, entity_name:s.name, details:{ step:'service-selection' }, created_at:s.createdAt },
    { user_id:userId, user_email:userEmail, action:'questionnaire_completed', entity_type:'tprm_evaluation', entity_id:evalId, entity_name:s.name, details:{ questionnaireScore:s.questionnaireScore, answeredCount:s.questionnaireResponses.length }, created_at:s.evaluatedAt },
    { user_id:userId, user_email:userEmail, action:'documents_collected', entity_type:'tprm_evaluation', entity_id:evalId, entity_name:s.name, details:{ documentCount:s.collectedDocuments.length, verifiedCount:s.collectedDocuments.filter((d:any)=>d.verified).length }, created_at:s.evaluatedAt },
    { user_id:userId, user_email:userEmail, action:'evaluation_completed', entity_type:'tprm_evaluation', entity_id:evalId, entity_name:s.name, details:{ overallScore:s.questionnaireScore, status:s.evalStatus }, created_at:s.evaluatedAt },
  ];
}

// ── Notifications per supplier ────────────────────────────────────────────────
function notifications(s: SP, userId: string) {
  const notifs: any[] = [];
  if (s.evalStatus === 'rejected') {
    notifs.push({ user_id:userId, title:`❌ Fournisseur rejeté — ${s.name}`, message:`L'évaluation de ${s.name} a été rejetée suite à la détection d'un risque critique. Un plan de remédiation est requis avant tout engagement.`, is_read:false, created_at:s.evaluatedAt });
  }
  if (s.evalStatus === 'approved') {
    notifs.push({ user_id:userId, title:`✅ Fournisseur approuvé — ${s.name}`, message:`L'évaluation de ${s.name} est terminée et approuvée. Niveau de risque : ${s.questionnaireScore>=80?'faible':'modéré'}.`, is_read:true, created_at:s.evaluatedAt });
  }
  if (s.questionnaireScore < 40) {
    notifs.push({ user_id:userId, title:`⚠️ Score faible — ${s.name}`, message:`Le score de maturité sécurité de ${s.name} est de ${s.questionnaireScore}/100. Des actions correctives sont nécessaires.`, is_read:false, created_at:s.evaluatedAt });
  }
  if (s.dataAccess.crossBorderDataTransfer) {
    notifs.push({ user_id:userId, title:`🌍 Transfert de données — ${s.name}`, message:`Des transferts de données hors UE ont été identifiés avec ${s.name}. Vérifier la conformité RGPD.`, is_read:false, created_at:s.evaluatedAt });
  }
  return notifs;
}

// ── Supplier intelligence ─────────────────────────────────────────────────────
function supplierIntelligence(s: SP) {
  const intel: any[] = [
    { supplier_id:s.id, source:'web_crawl', data_type:'company_profile', title:`Profil entreprise — ${s.name}`, content:`${s.name} est une société spécialisée dans ${s.industry}, basée en ${s.country}. Elle emploie environ ${s.size==='startup'?'<50':s.size==='pme'?'50-250':s.size==='eti'?'250-5000':'>5000'} collaborateurs. Site web : ${s.website}`, confidence_score:0.85, collected_at:s.createdAt, metadata:{ sector:s.sector, country:s.country } },
    { supplier_id:s.id, source:'regulatory_db', data_type:'certification_check', title:`Vérification certifications — ${s.name}`, content:`Certifications déclarées : ${s.regulatoryCompliance.supplierCertifications?.join(', ')||'aucune'}. Statut de vérification : ${s.regulatoryCompliance.certificationsVerified?'confirmé':'non vérifié'}.`, confidence_score:s.regulatoryCompliance.certificationsVerified?0.95:0.50, collected_at:s.createdAt, metadata:{ certifications:s.regulatoryCompliance.supplierCertifications } },
  ];
  if (s.sanctionsScore < 70) {
    intel.push({ supplier_id:s.id, source:'sanctions_screening', data_type:'sanctions_check', title:`Screening sanctions — ${s.name}`, content:`Correspondances potentielles détectées dans les listes de sanctions internationales. Score de risque sanctions : ${s.sanctionsScore}/100. Vérification manuelle recommandée.`, confidence_score:0.80, collected_at:s.evaluatedAt, metadata:{ sanctionsScore:s.sanctionsScore } });
  }
  if (s.dataAccess.crossBorderDataTransfer) {
    intel.push({ supplier_id:s.id, source:'gdpr_assessment', data_type:'compliance_check', title:`Transferts données hors UE — ${s.name}`, content:`Transferts de données personnelles vers ${s.country} identifiés. Mécanisme de transfert requis (SCC ou BCR). Statut : ${s.regulatoryCompliance.certificationsVerified?'encadré':'non encadré'}.`, confidence_score:0.90, collected_at:s.evaluatedAt, metadata:{ destinationCountry:s.country, gdprCompliant:s.regulatoryCompliance.certificationsVerified } });
  }
  return intel;
}

// ── Risk score history — multiple snapshots per supplier for trend charts ─────
// Each entry: [weeksBeforeEval, inherentScore, residualScore, openActions, resolvedActions]
const SCORE_TIMELINE: Record<string, Array<[number, number, number, number, number]>> = {
  [SID.nimbus]:      [[18,42,38,6,0],[12,52,47,5,1],[6,61,55,4,2],[0,76,66,3,3]],
  [SID.talentflow]:  [[24,76,73,2,1],[12,80,78,1,2],[0,87,85,0,3]],
  [SID.securepay]:   [[16,62,56,5,0],[10,50,44,5,1],[4,42,38,6,1],[0,38,35,7,1]],
  [SID.cogniai]:     [[14,55,50,4,0],[7,41,36,5,1],[0,32,30,6,1]],
  [SID.brightreach]: [[12,62,58,3,0],[6,68,64,2,1],[0,75,73,1,2]],
  [SID.swiftlogix]:  [[20,68,64,2,0],[10,74,70,1,1],[0,80,78,0,2]],
  [SID.medvault]:    [[12,28,22,7,0],[6,20,16,7,0],[0,17,15,8,0]],
  [SID.indieforce]:  [[8,48,42,4,0],[0,52,47,4,0]],
  [SID.cybershield]: [[24,84,82,1,1],[12,89,87,0,2],[0,94,92,0,3]],
  [SID.codecraft]:   [[8,45,40,5,0],[0,48,43,5,0]],
};

function critFromScore(s: number) {
  return s >= 80 ? 'low' : s >= 60 ? 'medium' : s >= 40 ? 'high' : 'critical';
}

function riskHistory(s: SP, evalId: string, evalData: any) {
  const composite = evalData.composite;
  const timeline = SCORE_TIMELINE[s.id] ?? [[0, composite.overallScore + 10, composite.overallScore, 1, 0]];
  const evalMs = new Date(s.evaluatedAt).getTime();

  return timeline.map(([weeksBack, inherent, residual, open, resolved]) => {
    const recordedAt = new Date(evalMs - weeksBack * 7 * 24 * 60 * 60 * 1000).toISOString();
    const level = critFromScore(residual);
    return {
      supplier_id: s.id,
      evaluation_id: weeksBack === 0 ? evalId : null,
      inherent_score: inherent,
      residual_score: residual,
      criticality_level: level,
      pillar_scores: weeksBack === 0
        ? composite.pillarScores
        : {
            questionnaireMaturity: Math.max(5, composite.pillarScores.questionnaireMaturity - weeksBack * 1.2),
            criticalityExposure:   Math.max(5, composite.pillarScores.criticalityExposure   - weeksBack * 0.5),
            documentCompliance:    Math.max(5, composite.pillarScores.documentCompliance    - weeksBack * 1.0),
            sanctionsIntelligence: composite.pillarScores.sanctionsIntelligence,
          },
      data_completeness: weeksBack === 0 ? 100 : Math.max(40, 100 - weeksBack * 3),
      confidence_level: weeksBack === 0 ? 'high' : weeksBack <= 6 ? 'medium' : 'low',
      open_actions_count: open,
      resolved_actions_count: resolved,
      recorded_at: recordedAt,
    };
  });
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  TPRM Full Simulation — 10 Suppliers                        ║');
  console.log(`║  Client: ${TARGET_EMAIL}  ║`);
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  // 1. Find the target user
  console.log('1. Looking up target user...');
  const { data: users, error: usersError } = await supabase.auth.admin.listUsers();
  if (usersError) { console.error('Error fetching users:', usersError.message); process.exit(1); }

  const targetUser = users.users.find(u => u.email === TARGET_EMAIL) || users.users[0];
  if (!targetUser) { console.error('No users found. Please sign up first.'); process.exit(1); }

  const evaluatorId = targetUser.id;
  const evaluatorEmail = targetUser.email || TARGET_EMAIL;
  console.log(`   ✓ Using user: ${evaluatorEmail} (${evaluatorId})`);

  // 2. Upsert client
  console.log('\n2. Creating client...');
  const { error: clientErr } = await supabase.from('clients').upsert({
    id: CLIENT_ID,
    consultant_id: evaluatorId,
    assigned_consultant_id: evaluatorId,
    auth_user_id: evaluatorId,
    name: 'Université Hassan II — Direction du Numérique',
    industry: 'Enseignement supérieur & Recherche',
    size: 'grande_entreprise',
    country: 'Maroc',
    contact_name: 'Ibtissam Benabid',
    contact_email: TARGET_EMAIL,
    notes: 'Client de démonstration TPRM — simulation complète 10 fournisseurs',
    service_scenario: 'full_managed',
    max_evaluations: 20,
    onboarding_completed: true,
  }, { onConflict: 'id' });
  if (clientErr) { console.error('Client error:', clientErr.message); process.exit(1); }
  console.log('   ✓ Client created');

  // 2b. Upsert consultant profile (needed for "Votre consultant" card in the dashboard)
  const { error: profileErr } = await supabase.from('profiles').upsert({
    user_id: evaluatorId,
    full_name: 'Ibtissam Benabid',
    email: evaluatorEmail,
    is_active: true,
  }, { onConflict: 'user_id' });
  if (profileErr) console.warn('   ⚠ Profile upsert warning:', profileErr.message);
  else console.log('   ✓ Consultant profile upserted');

  // 3. Clean existing simulation data
  console.log('\n3. Cleaning previous simulation data...');
  const allIds = Object.values(SID);
  await supabase.from('tprm_evaluations').delete().in('supplier_id', allIds);
  await supabase.from('supplier_assessments').delete().in('supplier_id', allIds);
  await supabase.from('questionnaire_responses').delete().in('supplier_id', allIds);
  await supabase.from('supplier_intelligence').delete().in('supplier_id', allIds);
  await supabase.from('remediation_actions').delete().in('supplier_id', allIds);
  await supabase.from('risk_score_history').delete().in('supplier_id', allIds);
  await supabase.from('suppliers').delete().in('id', allIds);
  console.log('   ✓ Cleaned');

  // 4. Insert suppliers — ordered so "first 5" on the dashboard shows a meaningful mix
  // Dashboard reads suppliers ordered by DB insertion order (no explicit ORDER BY).
  // We insert: approved first, then pending, then rejected — so the list shows variety.
  const insertOrder = [
    ...suppliers.filter(s => s.supplierStatus === 'approved'),
    ...suppliers.filter(s => s.supplierStatus === 'pending'),
    ...suppliers.filter(s => s.supplierStatus === 'rejected'),
  ];
  console.log('\n4. Creating 10 suppliers...');
  for (const s of insertOrder) {
    const { error } = await supabase.from('suppliers').insert({
      id: s.id, client_id: CLIENT_ID,
      name: s.name, website: s.website,
      industry: s.industry, country: s.country, size: s.size,
      supplier_type: s.scenario,
      is_it_supplier: s.isIT,
      non_it_category: s.nonItCategory || null,
      contact_name: s.contactName, contact_email: s.contactEmail,
      status: s.supplierStatus, notes: s.notes,
      created_at: s.createdAt, updated_at: s.evaluatedAt,
    });
    if (error) { console.error(`   ✗ ${s.name}:`, error.message); continue; }
    console.log(`   ✓ ${s.name.padEnd(35)} [${s.sector.padEnd(6)}] ${s.supplierStatus}`);
  }

  // 5. Insert evaluations + assessments + questionnaires
  console.log('\n5. Creating evaluations...');
  const evalIdMap: Record<string,string> = {};
  const allEvalData: Record<string, any> = {};

  for (const s of suppliers) {
    const evalData = buildEvalData(s, evaluatorId, evaluatorEmail);
    const evalId = crypto.randomUUID();
    evalIdMap[s.id] = evalId;
    allEvalData[s.id] = evalData;

    // tprm_evaluations
    const { error: evalErr } = await supabase.from('tprm_evaluations').insert({
      id: evalId, supplier_id: s.id, client_id: CLIENT_ID, evaluator_id: evaluatorId,
      current_step: (s.evalStatus === 'in_progress') ? 'questionnaire'
                  : (s.evalStatus === 'pending_questionnaire') ? 'document-upload'
                  : 'review',
      evaluation_data: evalData as Record<string, unknown>,
      status: s.evalStatus,
      overall_score: evalData.composite.overallScore,
      criticality_level: evalData.composite.criticalityLevel,
      created_at: s.createdAt, updated_at: s.evaluatedAt,
    });
    if (evalErr) { console.error(`   ✗ Eval ${s.name}:`, evalErr.message); continue; }

    // supplier_assessments
    const c = evalData.composite;
    await supabase.from('supplier_assessments').insert({
      supplier_id: s.id, assessment_type: 'initial',
      assessed_by: evaluatorId, assessed_at: s.evaluatedAt,
      status: s.evalStatus,
      overall_score: c.overallScore,
      criticality_level: c.criticalityLevel==='critical'?'very_high':c.criticalityLevel,
      business_criticality: c.criticalityLevel==='critical'?'very_high':c.criticalityLevel,
      has_sensitive_data_access: s.dataAccess.accessToCustomerData||s.dataAccess.accessToFinancialData,
      has_critical_system_access: s.systemAccess.hasAdminAccess||s.systemAccess.accessToProductionSystems,
      has_iso27001: s.regulatoryCompliance.supplierCertifications?.includes('iso27001')||false,
      has_soc2: s.regulatoryCompliance.supplierCertifications?.includes('soc2')||false,
      dependency_level: s.operationalDependency.isSingleSourceSupplier?'mono_supplier':'medium',
      compliance_score: c.pillarScores.documentCompliance,
      security_policy_score: c.pillarScores.questionnaireMaturity,
      threat_intel_score: c.pillarScores.sanctionsIntelligence,
      continuity_score: c.pillarScores.criticalityExposure,
      recommendations: c.recommendations,
      created_at: s.createdAt, updated_at: s.evaluatedAt,
    });

    // questionnaire_responses
    await supabase.from('questionnaire_responses').insert({
      supplier_id: s.id, questionnaire_type: s.isIT?'it_security':'non_it_operational',
      responses: Object.fromEntries(s.questionnaireResponses.map((r: { questionId: string; answer: unknown }) => [r.questionId, r.answer])),
      submitted_by: evaluatorEmail,
      submitted_at: ['in_progress','pending_questionnaire'].includes(s.evalStatus) ? null : s.evaluatedAt,
      status: ['in_progress','pending_questionnaire'].includes(s.evalStatus) ? 'pending' : 'completed',
      supplier_sector: s.sector, supplier_scenario: s.scenario,
      service_type: s.serviceType, tprm_evaluation_id: evalId,
      created_at: s.createdAt, updated_at: s.evaluatedAt,
    });

    const scoreLabel = String(c.overallScore).padStart(3);
    console.log(`   ✓ ${s.name.padEnd(35)} Score: ${scoreLabel} | ${c.criticalityLevel.padEnd(8)} | ${c.monitoringFrequency}`);
  }

  // 6. Insert remediation actions
  console.log('\n6. Creating remediation actions...');
  let totalActions = 0;
  for (const s of suppliers) {
    const evalId = evalIdMap[s.id];
    const actions = remediationActions(s, evalId, evaluatorId);
    for (const a of actions) {
      await supabase.from('remediation_actions').insert(a);
    }
    totalActions += actions.length;
    if (actions.length > 0) console.log(`   ✓ ${s.name.padEnd(35)} ${actions.length} action(s)`);
  }
  console.log(`   Total: ${totalActions} remediation actions`);

  // 7. Insert supplier intelligence
  console.log('\n7. Creating supplier intelligence...');
  let totalIntel = 0;
  for (const s of suppliers) {
    const intel = supplierIntelligence(s);
    for (const i of intel) {
      await supabase.from('supplier_intelligence').insert(i);
    }
    totalIntel += intel.length;
  }
  console.log(`   Total: ${totalIntel} intelligence records`);

  // 8. Insert risk score history
  console.log('\n8. Creating risk score history...');
  for (const s of suppliers) {
    const evalId = evalIdMap[s.id];
    const history = riskHistory(s, evalId, allEvalData[s.id]);
    for (const h of history) {
      await supabase.from('risk_score_history').insert(h);
    }
  }
  console.log(`   Total: ${suppliers.length} score snapshots`);

  // 9. Insert activity logs
  console.log('\n9. Creating activity logs...');
  let totalLogs = 0;
  for (const s of suppliers) {
    const evalId = evalIdMap[s.id];
    const logs = activityLogs(s, evalId, evaluatorEmail, evaluatorId);
    for (const l of logs) {
      await supabase.from('activity_logs').insert(l);
    }
    totalLogs += logs.length;
  }
  console.log(`   Total: ${totalLogs} activity log entries`);

  // 10. Insert notifications
  console.log('\n10. Creating notifications...');
  let totalNotifs = 0;
  for (const s of suppliers) {
    const notifs = notifications(s, evaluatorId);
    for (const n of notifs) {
      await supabase.from('notifications').insert(n);
    }
    totalNotifs += notifs.length;
  }
  console.log(`   Total: ${totalNotifs} notifications`);

  // ── Summary ──────────────────────────────────────────────────────────────
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  SIMULATION COMPLETE                                         ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log(`║  Suppliers:            ${String(suppliers.length).padEnd(5)}                               ║`);
  console.log(`║  Evaluations:          ${String(suppliers.length).padEnd(5)}                               ║`);
  console.log(`║  Remediation actions:  ${String(totalActions).padEnd(5)}                               ║`);
  console.log(`║  Intelligence records: ${String(totalIntel).padEnd(5)}                               ║`);
  console.log(`║  Activity logs:        ${String(totalLogs).padEnd(5)}                               ║`);
  console.log(`║  Notifications:        ${String(totalNotifs).padEnd(5)}                               ║`);
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log('║  Risk distribution:                                          ║');
  const dist: Record<string,number> = {};
  for (const s of suppliers) {
    const c = allEvalData[s.id]?.composite;
    if (c) { dist[c.criticalityLevel] = (dist[c.criticalityLevel]||0)+1; }
  }
  for (const [level, count] of Object.entries(dist)) {
    console.log(`║    ${level.padEnd(10)} : ${count} supplier(s)${' '.repeat(35-level.length)}║`);
  }
  console.log('╚══════════════════════════════════════════════════════════════╝\n');
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
