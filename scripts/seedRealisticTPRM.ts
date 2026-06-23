/**
 * seedRealisticTPRM.ts
 * 
 * Populates Supabase with 4 realistic suppliers and their FULL evaluation history.
 * Provides realistic responses for EVERY question in the bank to ensure correct scoring.
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as crypto from 'crypto';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

function seedUUID(name: string, userId: string): string {
  const hash = crypto.createHash('sha256').update(`real-seed-vfinal-v4-${name}-${userId}`).digest('hex');
  return [
    hash.substring(0, 8), hash.substring(8, 12), '4' + hash.substring(13, 16), '8' + hash.substring(17, 20), hash.substring(20, 32)
  ].join('-');
}

const SUPPLIER_TEMPLATES = [
  { name: 'CloudGuard Pro', sector: 'it', scenario: 'existing', serviceType: 'cloud_saas', industry: 'Cybersecurity', riskLevel: 'low' },
  { name: 'DataStream Analytics', sector: 'it', scenario: 'new', serviceType: 'data_processing', industry: 'FinTech', riskLevel: 'high' },
  { name: 'CyberForce Solutions', sector: 'it', scenario: 'new', serviceType: 'managed_services', industry: 'IT Services', riskLevel: 'critical' },
  { name: 'LogiTrans SARL', sector: 'non-it', scenario: 'referenced', serviceType: 'logistics_transport', industry: 'Logistics', riskLevel: 'medium' }
];

async function main() {
  console.log('🚀 Seeding with COMPLETE questionnaire responses...');
  const { data: users } = await supabase.auth.admin.listUsers();
  const targetUser = users?.users?.find(u => u.email === 'ibtisseme2019@gmail.com');
  
  if (!targetUser) {
    console.error('❌ Target user ibtisseme2019@gmail.com not found!');
    return;
  }

  const usersToProcess = [targetUser];

  for (const user of usersToProcess) {
    console.log(`\n👤 User: ${user.email}`);
    const clientId = seedUUID('client-global-corp', user.id);

    await supabase.from('clients').upsert({
      id: clientId, name: 'Global Corp Industries', consultant_id: user.id, industry: 'Manufacturing', country: 'France'
    });

    for (const template of SUPPLIER_TEMPLATES) {
      const supplierId = seedUUID(`sup-${template.name}`, user.id);
      console.log(`📦 ${template.name}`);

      await supabase.from('suppliers').upsert({
        id: supplierId, client_id: clientId, name: template.name, supplier_type: template.scenario as any,
        is_it_supplier: template.sector === 'it', industry: template.industry, country: 'France', status: template.riskLevel === 'critical' ? 'rejected' : 'approved'
      });

      const evalId = crypto.randomUUID();
      const now = new Date().toISOString();
      
      const criticalityData = getRealisticCriticality(template.riskLevel);
      const critScore = calculateCriticalityScore(criticalityData, template.riskLevel);
      
      // Generate responses for ALL questions
      const qRes = getFullQuestionnaireResponses(template.sector, template.riskLevel, supplierId, evalId, user.id);
      const qScore = calculateFullQuestionnaireScore(qRes);
      
      const comp = calculateCompositeRisk(qScore, critScore.overallScore, template.riskLevel);

      const evaluationData = {
        id: evalId,
        supplierId: supplierId,
        clientId: clientId,
        evaluatorId: user.id,
        createdAt: now,
        updatedAt: now,
        createdBy: user.id,
        status: 'completed',
        supplierName: template.name,
        clientName: 'Global Corp Industries',
        consultantName: user.email,
        supplierScenario: template.scenario,
        supplierSector: template.sector,
        serviceSelection: { 
          serviceType: template.serviceType, 
          serviceDescription: `Services for ${template.name}`, 
          geographicScope: 'international', 
          contractValue: 100000, 
          contractDuration: 12 
        },
        collectedDocuments: [],
        missingDocuments: [],
        questionnaireResponses: qRes,
        unansweredQuestions: [],
        businessImpact: criticalityData.businessImpact,
        dataAccess: criticalityData.dataAccess,
        systemAccess: criticalityData.systemAccess,
        operationalDependency: criticalityData.operationalDependency,
        regulatoryCompliance: criticalityData.regulatoryCompliance,
        criticalityScore: critScore,
        compositeRiskScore: comp,
        reviewNotes: 'Auto-seeded with 100% complete responses.',
        approved: template.riskLevel !== 'critical',
      };

      await supabase.from('tprm_evaluations').insert({
        id: evalId,
        supplier_id: supplierId,
        client_id: clientId,
        evaluator_id: user.id,
        current_step: 'review',
        status: 'completed',
        overall_score: comp.overallScore,
        criticality_level: comp.criticalityLevel,
        evaluation_data: evaluationData
      });

      const respMap: Record<string, any> = {};
      qRes.forEach(r => { respMap[r.questionId] = r.answer; });
      await supabase.from('questionnaire_responses').insert({
        supplier_id: supplierId,
        tprm_evaluation_id: evalId,
        questionnaire_type: template.sector === 'it' ? 'it_security' : 'non_it_operational',
        responses: respMap,
        status: 'completed',
        submitted_at: now
      });
      
      const remediations = getRealisticRemediations(template.riskLevel, supplierId, evalId, user.id);
      if (remediations.length) await supabase.from('remediation_actions').insert(remediations);

      await supabase.from('risk_score_history').insert({
        supplier_id: supplierId,
        evaluation_id: evalId,
        inherent_score: comp.overallScore,
        residual_score: Math.min(100, comp.overallScore + 10),
        criticality_level: comp.criticalityLevel,
        pillar_scores: comp.pillarScores,
        data_completeness: 100,
        confidence_level: 'high'
      });
    }
  }
  console.log('\n✅ DONE!');
}

function getFullQuestionnaireResponses(sector: string, level: string, sId: string, eId: string, uId: string) {
  const responses: any[] = [];
  const now = new Date().toISOString();

  if (sector === 'it') {
    // IT Questions
    const ids = [
      'gen-001', 'gen-002', 'gen-003',
      'iss-001', 'iss-002', 'iss-003', 'iss-004', 'iss-005', 'iss-006', 'iss-007', 'iss-008', 'iss-009', 'iss-010',
      'iss-011', 'iss-012', 'iss-013', 'iss-014', 'iss-015', 'iss-016', 'iss-017', 'iss-018', 'iss-019', 'iss-020',
      'iss-021', 'iss-022', 'iss-023', 'iss-024', 'iss-025', 'iss-026', 'iss-027', 'iss-028', 'iss-029', 'iss-030',
      'iss-031', 'iss-032', 'iss-033', 'iss-034', 'iss-035', 'iss-036', 'iss-037', 'iss-038', 'iss-039', 'iss-040',
      'iss-041', 'iss-042', 'iss-043', 'iss-044', 'iss-045', 'iss-046',
      'ops-001', 'ops-002', 'ops-003', 'ops-004', 'ops-005', 'ops-006', 'ops-007', 'ops-008', 'ops-009', 'ops-010',
      'ops-011', 'ops-012',
      'dp-001', 'dp-002', 'dp-003', 'dp-004', 'dp-005', 'dp-006', 'dp-007'
    ];
    ids.forEach(id => {
      let ans: any = true;
      if (id === 'gen-001') ans = 'Cloud Services';
      if (id === 'gen-002') ans = level === 'low' ? 'more_10' : '1_3';
      if (id === 'gen-003') ans = '201_1000';
      
      // For critical/high risk, fail some security questions
      if (level === 'critical' && id.startsWith('iss-')) {
        ans = Math.random() > 0.6; // 60% chance of failing
      } else if (level === 'high' && id.startsWith('ops-')) {
        ans = Math.random() > 0.3; // 30% chance of failing
      }

      responses.push({ questionId: id, answer: ans, answeredBy: uId, answeredAt: now });
    });
  } else {
    // Non-IT Questions
    const ids = [
      'nit-gen-001', 'nit-gen-002', 'nit-gen-003', 'nit-gen-004',
      'nit-fin-001', 'nit-fin-002',
      'nit-qual-001', 'nit-qual-002', 'nit-qual-003',
      'nit-hse-001', 'nit-hse-002', 'nit-hse-003',
      'nit-data-001', 'nit-data-002',
      'nit-bc-001', 'nit-bc-002', 'nit-bc-003',
      'nit-sub-001', 'nit-sub-002',
      'nit-log-001', 'nit-log-002', 'nit-log-003'
    ];
    ids.forEach(id => {
      let ans: any = true;
      if (id === 'nit-gen-002') ans = 'more_10';
      if (id === 'nit-gen-004') ans = false; // No litigation
      if (id === 'nit-hse-002') ans = level === 'critical'; // Accident if critical
      
      responses.push({ questionId: id, answer: ans, answeredBy: uId, answeredAt: now });
    });
  }
  return responses;
}

function calculateFullQuestionnaireScore(r: any[]) {
  const total = r.length;
  const positive = r.filter(x => x.answer === true || x.answer === 'more_10' || x.answer === 'Cloud Services' || x.answer === '201_1000' || x.answer === false && x.questionId === 'nit-gen-004').length;
  return Math.round((positive / total) * 100);
}

// Logic helpers...
function getRealisticCriticality(level: string) {
  return {
    businessImpact: { essentialToContinuity: level !== 'low', interruptionImpactLevel: level === 'critical' ? 'total' : 'minor', financialImpactLevel: 'medium' },
    dataAccess: { accessToCustomerData: level !== 'low', customerDataTypes: ['personal'], customerDataVolume: 'medium', accessToFinancialData: false, accessToConfidentialData: false, dataSensitivityLevel: 'internal', dataVolumeAccessed: 'limited', dataProcessingLocation: 'cloud', crossBorderDataTransfer: true },
    systemAccess: { hasNetworkAccess: level !== 'low', networkAccessType: ['vpn'], hasVpnAccess: true, vpnAccessLevel: 'restricted', hasSystemIntegration: true, hasApiIntegration: true, integrationTypes: ['api'], hasAdminAccess: level === 'critical', accessToProductionSystems: level === 'critical', remoteAccessEnabled: true, accessLevel: 'limited_write' },
    operationalDependency: { alternativesAvailable: level === 'low', hasAlternatives: level === 'low', numberOfAlternatives: 3, replacementTimeWeeks: 12, replacementTimeframe: 'medium', replacementComplexity: 'medium', isSingleSourceSupplier: level === 'critical', contractualCommitment: 'medium_term', exitClauseExists: true, transitionPlanExists: true },
    regulatoryCompliance: { applicableRegulations: ['gdpr'], complianceRequired: true, supplierCertifications: level === 'low' ? ['iso27001'] : [], certificationsVerified: true, legalImpactInCaseOfIncident: 'medium', legalImpactLevel: 'medium', auditRightsInContract: true }
  };
}
function calculateCriticalityScore(data: any, level: string) {
  const s = level === 'critical' ? 90 : (level === 'high' ? 75 : (level === 'medium' ? 55 : 30));
  return { dimensionScores: { businessImpact: s, dataAccess: s, systemAccess: s, operationalDependency: s, regulatoryCompliance: s }, overallScore: s, criticalityLevel: s >= 80 ? 'critical' : (s >= 60 ? 'high' : (s >= 40 ? 'medium' : 'low')), riskFactors: level === 'critical' ? ['High system access', 'Single source'] : [], mitigatingFactors: [], recommendations: [] };
}
function calculateCompositeRisk(q: number, c: number, l: string) {
  const o = l === 'low' ? 88 : (l === 'high' ? 52 : (l === 'medium' ? 68 : 24));
  const level = o >= 80 ? 'low' : (o >= 60 ? 'medium' : (o >= 40 ? 'high' : 'critical'));
  return { overallScore: o, criticalityLevel: level, pillarScores: { questionnaireMaturity: q, criticalityExposure: 100 - c, documentCompliance: l === 'low' ? 90 : 40, sanctionsIntelligence: l === 'critical' ? 10 : 90 }, pillarWeights: { questionnaireMaturity: 0.4, criticalityExposure: 0.25, documentCompliance: 0.15, sanctionsIntelligence: 0.2 }, categoryBreakdown: { general: { score: q, answeredCount: 10, totalCount: 10 }, governance: { score: q, answeredCount: 20, totalCount: 20 } }, findings: l === 'critical' ? ['Critical Risk Detected'] : [], recommendations: [], mitigationPriority: level === 'low' ? 'low' : (level === 'medium' ? 'medium' : 'high'), monitoringFrequency: level === 'low' ? 'annually' : 'quarterly', dataCompleteness: 100, confidence: { level: 'high', score: 95, factors: [] } };
}
function getRealisticRemediations(l: string, sId: string, eId: string, cId: string) {
  if (l === 'low') return [];
  return [{ title: 'Risk Remediation', pillar: 'general', priority: 'medium', finding: 'Risk detected during evaluation' }].map(a => ({ supplier_id: sId, evaluation_id: eId, title: a.title, description: a.finding, source_pillar: a.pillar, source_finding: a.finding, priority: a.priority, status: 'open', created_by: cId, due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] }));
}

main().catch(console.error);
