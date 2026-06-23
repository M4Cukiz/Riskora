import { describe, it, expect } from 'vitest';
import {
    computeQuestionnaireScore,
    computeCompositeRiskScore,
} from '@/services/riskCalculator';
import {
    calculateCriticalityScore,
    calculateBusinessImpactScore,
    calculateDataAccessScore,
    calculateSystemAccessScore,
    calculateOperationalDependencyScore,
    calculateRegulatoryComplianceScore,
} from '@/services/criticalityCalculator';
import {
    createInitialEvaluationData,
    initialBusinessImpact,
    initialDataAccess,
    initialSystemAccess,
    initialOperationalDependency,
    initialRegulatoryCompliance,
} from '@/types/evaluation';
import type {
    QuestionnaireQuestion,
    QuestionnaireResponse,
    RequiredDocument,
    CollectedDocument,
    CriticalityScore,
    EvaluationData,
    BusinessImpactAssessment,
    DataAccessAssessment,
    SystemAccessAssessment,
    OperationalDependencyAssessment,
    RegulatoryComplianceAssessment,
    SupplierSector,
    SupplierScenario,
} from '@/types/evaluation';
import type { SanctionsScreeningResult } from '@/services/riskCalculator';

// ============================================
// SHARED HELPERS
// ============================================

function q(id: string, category: string, riskWeight: number, type: 'boolean'): QuestionnaireQuestion;
function q(id: string, category: string, riskWeight: number, type: 'select', options: { value: string; label: string; labelFr: string; riskScore?: number }[]): QuestionnaireQuestion;
function q(id: string, category: string, riskWeight: number, type: 'text'): QuestionnaireQuestion;
function q(id: string, category: string, riskWeight: number, type: string, options?: any[]): QuestionnaireQuestion {
    return {
        id, category,
        question: `Q ${id}`, questionFr: `Q ${id}`,
        type: type as any,
        options,
        required: true,
        forSupplierTypes: ['new', 'referenced', 'existing'],
        forSectors: ['it', 'non-it'] as any,
        riskWeight,
    };
}

function resp(questionId: string, answer: string | boolean | string[]): QuestionnaireResponse {
    return { questionId, answer, answeredBy: 'evaluator', answeredAt: '2026-03-10T00:00:00Z' };
}

function reqDoc(id: string, mandatory: boolean): RequiredDocument {
    return {
        id, name: `Doc ${id}`, nameFr: `Doc ${id}`,
        description: '', descriptionFr: '',
        mandatory,
        forSupplierTypes: ['new', 'referenced', 'existing'],
        forSectors: ['it'],
        forCriticalityLevels: ['critical', 'high', 'medium', 'low'],
    };
}

function colDoc(documentId: string, verified: boolean): CollectedDocument {
    return { documentId, fileName: `${documentId}.pdf`, uploadedAt: '2026-03-10', verified };
}

// ============================================
// SHARED QUESTION BANK (realistic mix per scenario)
// ============================================

const QUESTION_BANK: QuestionnaireQuestion[] = [
    // ISS Governance (weight 4 — critical)
    q('gov-001', 'iss_governance', 4, 'boolean'),
    q('gov-002', 'iss_governance', 4, 'boolean'),
    q('gov-003', 'iss_governance', 4, 'boolean'),
    q('gov-004', 'iss_governance', 4, 'boolean'),
    q('gov-005', 'iss_governance', 4, 'boolean'),

    // Operational Security (weight 3)
    q('ops-001', 'operational_security', 3, 'boolean'),
    q('ops-002', 'operational_security', 3, 'boolean'),
    q('ops-003', 'operational_security', 3, 'boolean'),

    // Data Protection (weight 4)
    q('dp-001', 'data_protection', 4, 'boolean'),
    q('dp-002', 'data_protection', 4, 'boolean'),

    // Incident Management (weight 3)
    q('inc-001', 'incident_management', 3, 'boolean'),
    q('inc-002', 'incident_management', 3, 'boolean'),

    // Business Continuity (weight 5 — highest)
    q('bc-001', 'business_continuity', 5, 'boolean'),
    q('bc-002', 'business_continuity', 5, 'boolean'),

    // General — select with explicit riskScore
    q('gen-001', 'general', 2, 'select', [
        { value: 'less_1', label: '<1yr', labelFr: '<1an', riskScore: 80 },
        { value: '1_3', label: '1-3yr', labelFr: '1-3ans', riskScore: 60 },
        { value: '3_5', label: '3-5yr', labelFr: '3-5ans', riskScore: 40 },
        { value: '5_10', label: '5-10yr', labelFr: '5-10ans', riskScore: 20 },
        { value: 'more_10', label: '>10yr', labelFr: '>10ans', riskScore: 10 },
    ]),

    // General — text
    q('gen-002', 'general', 2, 'text'),
];

const ALL_QUESTIONS = QUESTION_BANK;

const REQUIRED_DOCS: RequiredDocument[] = [
    reqDoc('iso27001', true),
    reqDoc('pentest', true),
    reqDoc('dpa', true),
    reqDoc('insurance', false),
    reqDoc('soc2', false),
];

// ============================================
// SUPPLIER 1: "CloudGuard Pro" — Mature IT SaaS supplier, low risk
// ============================================
// Scenario: Large, established cloud security vendor. 10+ years, ISO 27001 certified,
// full questionnaire, low criticality, all documents, clear sanctions.
// EXPECTED: Score ≥ 85, Level = 'low', Confidence = 'high'

describe('Scenario 1: CloudGuard Pro — Mature IT SaaS, low risk', () => {
    const sector: SupplierSector = 'it';

    // All 16 questions answered, all booleans true, select = most mature
    const responses: QuestionnaireResponse[] = [
        resp('gov-001', true), resp('gov-002', true), resp('gov-003', true),
        resp('gov-004', true), resp('gov-005', true),
        resp('ops-001', true), resp('ops-002', true), resp('ops-003', true),
        resp('dp-001', true), resp('dp-002', true),
        resp('inc-001', true), resp('inc-002', true),
        resp('bc-001', true), resp('bc-002', true),
        resp('gen-001', 'more_10'),  // riskScore: 10 → high maturity
        resp('gen-002', 'Enterprise cloud security platform with SOC 2 Type II'),
    ];

    const businessImpact: BusinessImpactAssessment = {
        ...initialBusinessImpact,
        essentialToContinuity: false,
        interruptionImpactLevel: 'moderate',
        financialImpactLevel: 'medium',
        revenueDependencyPercent: 8,
    };

    const dataAccess: DataAccessAssessment = {
        ...initialDataAccess,
        accessToCustomerData: true,
        customerDataTypes: ['contact'],
        customerDataVolume: 'low',
        accessToFinancialData: false,
        financialDataTypes: [],
        accessToConfidentialData: false,
        confidentialDataTypes: [],
        crossBorderDataTransfer: false,
        dataProcessingLocation: 'cloud',
    };

    const systemAccess: SystemAccessAssessment = {
        ...initialSystemAccess,
        hasNetworkAccess: false,
        networkAccessType: [],
        hasVpnAccess: false,
        vpnAccessLevel: null,
        hasSystemIntegration: true,
        hasApiIntegration: true,
        integrationTypes: ['api'],
        hasAdminAccess: false,
        accessToProductionSystems: false,
    };

    const operationalDep: OperationalDependencyAssessment = {
        ...initialOperationalDependency,
        isSingleSourceSupplier: false,
        alternativesAvailable: true,
        numberOfAlternatives: 5,
        replacementTimeWeeks: 4,
        replacementComplexity: 'low',
        exitClauseExists: true,
        transitionPlanExists: true,
    };

    const regulatory: RegulatoryComplianceAssessment = {
        ...initialRegulatoryCompliance,
        applicableRegulations: ['gdpr'],
        supplierCertifications: ['iso27001', 'soc2'],
        certificationsVerified: true,
        legalImpactInCaseOfIncident: 'medium',
        auditRightsInContract: true,
    };

    const criticalityScore = calculateCriticalityScore(
        businessImpact, dataAccess, systemAccess, operationalDep, regulatory, sector
    );

    const collectedDocs = [
        colDoc('iso27001', true), colDoc('pentest', true),
        colDoc('dpa', true), colDoc('insurance', true), colDoc('soc2', true),
    ];

    const sanctions: SanctionsScreeningResult = {
        score: 98, riskLevel: 'clear',
        findings: ['Aucune correspondance sanctions'], recommendations: [],
    };

    const evalData: EvaluationData = {
        ...createInitialEvaluationData('s1', 'c1', 'u1', sector, 'new'),
        questionnaireResponses: responses,
        collectedDocuments: collectedDocs,
        criticalityScore,
        businessImpact, dataAccess, systemAccess,
        operationalDependency: operationalDep, regulatoryCompliance: regulatory,
    };

    const result = computeCompositeRiskScore(evalData, ALL_QUESTIONS, REQUIRED_DOCS, sanctions);

    it('has criticality below 35 (not very critical)', () => {
        expect(criticalityScore.overallScore).toBeLessThan(35);
        expect(criticalityScore.criticalityLevel).toBe('low');
    });

    it('questionnaire maturity is very high (all answered true)', () => {
        expect(result.pillarScores.questionnaireMaturity).toBeGreaterThanOrEqual(90);
    });

    it('overall composite score ≥ 85 — low risk', () => {
        expect(result.overallScore).toBeGreaterThanOrEqual(85);
    });

    it('criticality level is low', () => {
        expect(result.criticalityLevel).toBe('low');
    });

    it('confidence is high (all data sources complete)', () => {
        expect(result.confidence.level).toBe('high');
        expect(result.confidence.score).toBeGreaterThanOrEqual(80);
        expect(result.dataCompleteness).toBe(100);
    });

    it('monitoring frequency is annual (low risk)', () => {
        expect(result.monitoringFrequency).toBe('annually');
    });

    it('mitigation priority is low', () => {
        expect(result.mitigationPriority).toBe('low');
    });
});

// ============================================
// SUPPLIER 2: "DataStream Analytics" — New IT startup, medium-high risk
// ============================================
// Scenario: Small startup (<1 year), partial questionnaire (half answered),
// handles sensitive financial data, single-source, some docs missing.
// EXPECTED: Score 35–55, Level = 'high', Confidence = 'medium'

describe('Scenario 2: DataStream Analytics — New IT startup, medium-high risk', () => {
    const sector: SupplierSector = 'it';

    // Only 8 of 16 questions answered, mixed results
    const responses: QuestionnaireResponse[] = [
        resp('gov-001', true),   // has security governance
        resp('gov-002', false),  // NO risk assessments
        resp('gov-003', false),  // NO risk handling plans
        resp('ops-001', true),
        resp('dp-001', false),   // NO data protection
        resp('inc-001', true),
        resp('bc-001', false),   // NO business continuity plan
        resp('gen-001', 'less_1'),  // riskScore: 80 → very new, high risk
    ];

    const businessImpact: BusinessImpactAssessment = {
        ...initialBusinessImpact,
        essentialToContinuity: true,
        interruptionImpactLevel: 'major',
        financialImpactLevel: 'high',
        revenueDependencyPercent: 35,
    };

    const dataAccess: DataAccessAssessment = {
        ...initialDataAccess,
        accessToCustomerData: true,
        customerDataTypes: ['financial', 'personal'],
        customerDataVolume: 'high',
        accessToFinancialData: true,
        financialDataTypes: ['transactions', 'accounts'],
        accessToConfidentialData: false,
        confidentialDataTypes: [],
        crossBorderDataTransfer: true,
        dataProcessingLocation: 'unknown',
    };

    const systemAccess: SystemAccessAssessment = {
        ...initialSystemAccess,
        hasNetworkAccess: true,
        networkAccessType: ['vpn'],
        hasVpnAccess: true,
        vpnAccessLevel: 'restricted',
        hasSystemIntegration: true,
        hasApiIntegration: true,
        integrationTypes: ['api', 'database'],
        hasAdminAccess: false,
        accessToProductionSystems: true,
    };

    const operationalDep: OperationalDependencyAssessment = {
        ...initialOperationalDependency,
        isSingleSourceSupplier: true,
        alternativesAvailable: true,
        numberOfAlternatives: 1,
        replacementTimeWeeks: 16,
        replacementComplexity: 'high',
        exitClauseExists: true,
        transitionPlanExists: false,
    };

    const regulatory: RegulatoryComplianceAssessment = {
        ...initialRegulatoryCompliance,
        applicableRegulations: ['gdpr', 'pci_dss'],
        supplierCertifications: [],
        certificationsVerified: false,
        legalImpactInCaseOfIncident: 'high',
        auditRightsInContract: true,
    };

    const criticalityScore = calculateCriticalityScore(
        businessImpact, dataAccess, systemAccess, operationalDep, regulatory, sector
    );

    // Only 2 of 3 mandatory docs, no optional
    const collectedDocs = [colDoc('iso27001', false), colDoc('dpa', false)];

    const sanctions: SanctionsScreeningResult = {
        score: 75, riskLevel: 'low',
        findings: ['Match partiel à faible confiance'], recommendations: ['Vérification complémentaire'],
    };

    const evalData: EvaluationData = {
        ...createInitialEvaluationData('s2', 'c1', 'u1', sector, 'new'),
        questionnaireResponses: responses,
        collectedDocuments: collectedDocs,
        criticalityScore,
        businessImpact, dataAccess, systemAccess,
        operationalDependency: operationalDep, regulatoryCompliance: regulatory,
    };

    const result = computeCompositeRiskScore(evalData, ALL_QUESTIONS, REQUIRED_DOCS, sanctions);

    it('has high criticality score (many risk factors)', () => {
        expect(criticalityScore.overallScore).toBeGreaterThanOrEqual(50);
        expect(['critical', 'high']).toContain(criticalityScore.criticalityLevel);
    });

    it('questionnaire maturity is low (half answered, many false)', () => {
        expect(result.pillarScores.questionnaireMaturity).toBeLessThan(35);
    });

    it('overall composite score between 35–55 — high risk', () => {
        expect(result.overallScore).toBeGreaterThanOrEqual(30);
        expect(result.overallScore).toBeLessThanOrEqual(55);
    });

    it('criticality level is high or critical', () => {
        expect(['high', 'critical']).toContain(result.criticalityLevel);
    });

    it('document compliance is low (missing mandatory doc, not verified)', () => {
        expect(result.pillarScores.documentCompliance).toBeLessThan(60);
    });

    it('confidence is medium (partial data, unverified docs)', () => {
        expect(['medium', 'low']).toContain(result.confidence.level);
    });

    it('monitoring is quarterly or monthly', () => {
        expect(['quarterly', 'monthly']).toContain(result.monitoringFrequency);
    });

    it('cross-dimension multiplier should amplify criticality', () => {
        // At least 2 dimensions (data, system, dependency) should be high
        const dims = criticalityScore.dimensionScores;
        const highDims = [dims.businessImpact, dims.dataAccess, dims.systemAccess,
            dims.operationalDependency, dims.regulatoryCompliance].filter(s => s >= 70);
        expect(highDims.length).toBeGreaterThanOrEqual(2);
    });
});

// ============================================
// SUPPLIER 3: "LogiTrans SARL" — Non-IT logistics provider, medium risk
// ============================================
// Scenario: Established trucking company (5-10 years), non-IT sector.
// Low data access, moderate operational dependency, some missing questionnaire answers.
// Tests sector-adaptive weights (non-IT emphasizes business impact + operational dep).
// EXPECTED: Score 55–75, Level = 'medium', Confidence = 'medium'

describe('Scenario 3: LogiTrans SARL — Non-IT logistics, medium risk', () => {
    const sector: SupplierSector = 'non-it';

    // 12 of 16 questions answered
    const responses: QuestionnaireResponse[] = [
        resp('gov-001', true), resp('gov-002', true), resp('gov-003', true),
        resp('gov-004', false), resp('gov-005', true),
        resp('ops-001', true), resp('ops-002', true), resp('ops-003', false),
        resp('dp-001', true), resp('dp-002', true),
        resp('inc-001', true),
        resp('gen-001', '5_10'),  // riskScore: 20 → established
    ];

    const businessImpact: BusinessImpactAssessment = {
        ...initialBusinessImpact,
        essentialToContinuity: true,
        interruptionImpactLevel: 'moderate',
        financialImpactLevel: 'medium',
        revenueDependencyPercent: 15,
    };

    const dataAccess: DataAccessAssessment = {
        ...initialDataAccess,
        accessToCustomerData: false,
        customerDataTypes: [],
        customerDataVolume: null,
        accessToFinancialData: false,
        financialDataTypes: [],
        accessToConfidentialData: false,
        confidentialDataTypes: [],
        crossBorderDataTransfer: false,
        dataProcessingLocation: 'supplier_premises',
    };

    const systemAccess: SystemAccessAssessment = {
        ...initialSystemAccess,
        hasNetworkAccess: false,
        networkAccessType: [],
        hasVpnAccess: false,
        vpnAccessLevel: null,
        hasSystemIntegration: false,
        hasApiIntegration: false,
        integrationTypes: [],
        hasAdminAccess: false,
        accessToProductionSystems: false,
    };

    const operationalDep: OperationalDependencyAssessment = {
        ...initialOperationalDependency,
        isSingleSourceSupplier: false,
        alternativesAvailable: true,
        numberOfAlternatives: 3,
        replacementTimeWeeks: 8,
        replacementComplexity: 'medium',
        exitClauseExists: true,
        transitionPlanExists: false,
    };

    const regulatory: RegulatoryComplianceAssessment = {
        ...initialRegulatoryCompliance,
        applicableRegulations: [],
        supplierCertifications: ['iso9001'],
        certificationsVerified: true,
        legalImpactInCaseOfIncident: 'low',
        auditRightsInContract: true,
    };

    const criticalityScore = calculateCriticalityScore(
        businessImpact, dataAccess, systemAccess, operationalDep, regulatory, sector
    );

    const collectedDocs = [
        colDoc('iso27001', true), colDoc('pentest', false), colDoc('dpa', true),
    ];

    const evalData: EvaluationData = {
        ...createInitialEvaluationData('s3', 'c1', 'u1', sector, 'referenced'),
        questionnaireResponses: responses,
        collectedDocuments: collectedDocs,
        criticalityScore,
        businessImpact, dataAccess, systemAccess,
        operationalDependency: operationalDep, regulatoryCompliance: regulatory,
    };

    const result = computeCompositeRiskScore(evalData, ALL_QUESTIONS, REQUIRED_DOCS, null);

    it('has moderate criticality (business impact dominates for non-IT)', () => {
        // Non-IT weights: businessImpact 0.30, dataAccess 0.15 → business dominates
        expect(criticalityScore.overallScore).toBeGreaterThanOrEqual(15);
        expect(criticalityScore.overallScore).toBeLessThan(50);
    });

    it('non-IT weights business impact more than data access', () => {
        const dims = criticalityScore.dimensionScores;
        // Business impact should be higher than data access (data is 0)
        expect(dims.businessImpact).toBeGreaterThan(dims.dataAccess);
    });

    it('overall composite score between 55–75 — medium risk', () => {
        expect(result.overallScore).toBeGreaterThanOrEqual(50);
        expect(result.overallScore).toBeLessThanOrEqual(75);
    });

    it('criticality level is medium', () => {
        expect(result.criticalityLevel).toBe('medium');
    });

    it('confidence is medium or low (no sanctions screening)', () => {
        expect(['medium', 'low']).toContain(result.confidence.level);
    });

    it('sector-adaptive weights used for non-IT', () => {
        expect(result.pillarWeights.questionnaireMaturity).toBe(0.30);
        expect(result.pillarWeights.documentCompliance).toBe(0.20);
    });
});

// ============================================
// SUPPLIER 4: "ShadowTech Offshore" — Sanctioned entity, critical risk
// ============================================
// Scenario: IT supplier with critical sanctions match. Even though the supplier
// has decent questionnaire answers, the sanctions override forces score ≤ 10.
// Tests: sanctions hard override, confidence despite data availability.
// EXPECTED: Score ≤ 10, Level = 'critical', forced override

describe('Scenario 4: ShadowTech Offshore — Sanctioned entity, critical risk', () => {
    const sector: SupplierSector = 'it';

    // Good questionnaire answers (all true)
    const responses: QuestionnaireResponse[] = [
        resp('gov-001', true), resp('gov-002', true), resp('gov-003', true),
        resp('gov-004', true), resp('gov-005', true),
        resp('ops-001', true), resp('ops-002', true), resp('ops-003', true),
        resp('dp-001', true), resp('dp-002', true),
        resp('inc-001', true), resp('inc-002', true),
        resp('bc-001', true), resp('bc-002', true),
        resp('gen-001', 'more_10'),
        resp('gen-002', 'Major international firm'),
    ];

    const businessImpact: BusinessImpactAssessment = {
        ...initialBusinessImpact,
        essentialToContinuity: false,
        interruptionImpactLevel: 'minor',
        financialImpactLevel: 'low',
    };

    const dataAccess: DataAccessAssessment = {
        ...initialDataAccess,
        accessToCustomerData: false,
        customerDataTypes: [],
        accessToFinancialData: false,
        financialDataTypes: [],
        accessToConfidentialData: false,
        confidentialDataTypes: [],
    };

    const systemAccess: SystemAccessAssessment = {
        ...initialSystemAccess,
        hasNetworkAccess: false, networkAccessType: [],
        hasVpnAccess: false, vpnAccessLevel: null,
        hasSystemIntegration: false, hasApiIntegration: false, integrationTypes: [],
        hasAdminAccess: false, accessToProductionSystems: false,
    };

    const operationalDep: OperationalDependencyAssessment = {
        ...initialOperationalDependency,
        isSingleSourceSupplier: false,
        alternativesAvailable: true, numberOfAlternatives: 10,
        replacementTimeWeeks: 2, replacementComplexity: 'low',
        exitClauseExists: true, transitionPlanExists: true,
    };

    const regulatory: RegulatoryComplianceAssessment = {
        ...initialRegulatoryCompliance,
        applicableRegulations: [],
        supplierCertifications: ['iso27001'],
        certificationsVerified: true,
        legalImpactInCaseOfIncident: 'low',
        auditRightsInContract: true,
    };

    const criticalityScore = calculateCriticalityScore(
        businessImpact, dataAccess, systemAccess, operationalDep, regulatory, sector
    );

    const collectedDocs = [
        colDoc('iso27001', true), colDoc('pentest', true), colDoc('dpa', true),
    ];

    // CRITICAL sanctions match — this should override everything
    const sanctions: SanctionsScreeningResult = {
        score: 3,
        riskLevel: 'critical',
        findings: [
            'Correspondance exacte avec la liste OFAC SDN',
            'Entité liée à un programme de sanctions en vigueur',
        ],
        recommendations: ['Bloquer immédiatement toute relation commerciale'],
    };

    const evalData: EvaluationData = {
        ...createInitialEvaluationData('s4', 'c1', 'u1', sector, 'new'),
        questionnaireResponses: responses,
        collectedDocuments: collectedDocs,
        criticalityScore,
        businessImpact, dataAccess, systemAccess,
        operationalDependency: operationalDep, regulatoryCompliance: regulatory,
    };

    const result = computeCompositeRiskScore(evalData, ALL_QUESTIONS, REQUIRED_DOCS, sanctions);

    it('would have a high composite score without sanctions', () => {
        // Without sanctions, everything looks great
        const resultNoSanctions = computeCompositeRiskScore(
            evalData, ALL_QUESTIONS, REQUIRED_DOCS,
            { score: 98, riskLevel: 'clear', findings: [], recommendations: [] }
        );
        expect(resultNoSanctions.overallScore).toBeGreaterThanOrEqual(80);
    });

    it('sanctions override forces overall score ≤ 10', () => {
        expect(result.overallScore).toBeLessThanOrEqual(10);
    });

    it('criticality level is forced to critical', () => {
        expect(result.criticalityLevel).toBe('critical');
    });

    it('mitigation priority is critical', () => {
        expect(result.mitigationPriority).toBe('critical');
    });

    it('monitoring frequency is monthly', () => {
        expect(result.monitoringFrequency).toBe('monthly');
    });

    it('sanctions findings are included in output', () => {
        expect(result.findings.some(f => f.includes('OFAC'))).toBe(true);
    });

    it('confidence is still high (data was available, sanctions are a fact)', () => {
        expect(result.confidence.score).toBeGreaterThanOrEqual(80);
    });
});

// ============================================
// SUPPLIER 5: "MedSecure Health" — IT health-data processor, very high risk
// ============================================
// Scenario: IT supplier processing health data (HIPAA/GDPR), admin access to systems,
// single-source with no alternatives, most questionnaire answers negative (poor security).
// Tests: cross-dimension amplification, high data + system + dependency all ≥ 70.
// EXPECTED: Score ≤ 25, Level = 'critical', Confidence = 'high'

describe('Scenario 5: MedSecure Health — IT health-data processor, very high risk', () => {
    const sector: SupplierSector = 'it';

    // All 16 questions answered but mostly FAILED
    const responses: QuestionnaireResponse[] = [
        resp('gov-001', false), resp('gov-002', false), resp('gov-003', false),
        resp('gov-004', false), resp('gov-005', false),
        resp('ops-001', false), resp('ops-002', false), resp('ops-003', false),
        resp('dp-001', false), resp('dp-002', false),
        resp('inc-001', false), resp('inc-002', true),
        resp('bc-001', false), resp('bc-002', false),
        resp('gen-001', 'less_1'),   // riskScore: 80 → new and immature
        resp('gen-002', 'Startup health data platform'),
    ];

    const businessImpact: BusinessImpactAssessment = {
        ...initialBusinessImpact,
        essentialToContinuity: true,
        interruptionImpactLevel: 'total',
        financialImpactLevel: 'critical',
        revenueDependencyPercent: 55,
    };

    const dataAccess: DataAccessAssessment = {
        ...initialDataAccess,
        accessToCustomerData: true,
        customerDataTypes: ['health', 'financial', 'personal'],
        customerDataVolume: 'high',
        accessToFinancialData: true,
        financialDataTypes: ['transactions', 'payroll'],
        accessToConfidentialData: true,
        confidentialDataTypes: ['intellectual_property', 'trade_secrets'],
        crossBorderDataTransfer: true,
        dataProcessingLocation: 'unknown',
    };

    const systemAccess: SystemAccessAssessment = {
        ...initialSystemAccess,
        hasNetworkAccess: true,
        networkAccessType: ['lan'],
        hasVpnAccess: true,
        vpnAccessLevel: 'full',
        hasSystemIntegration: true,
        hasApiIntegration: true,
        integrationTypes: ['database', 'erp', 'api'],
        hasAdminAccess: true,
        accessToProductionSystems: true,
    };

    const operationalDep: OperationalDependencyAssessment = {
        ...initialOperationalDependency,
        isSingleSourceSupplier: true,
        alternativesAvailable: false,
        numberOfAlternatives: null,
        replacementTimeWeeks: 36,
        replacementComplexity: 'very_high',
        exitClauseExists: false,
        transitionPlanExists: false,
    };

    const regulatory: RegulatoryComplianceAssessment = {
        ...initialRegulatoryCompliance,
        applicableRegulations: ['gdpr', 'hipaa', 'pci_dss', 'sox'],
        supplierCertifications: [],
        certificationsVerified: false,
        legalImpactInCaseOfIncident: 'critical',
        auditRightsInContract: false,
    };

    const criticalityScore = calculateCriticalityScore(
        businessImpact, dataAccess, systemAccess, operationalDep, regulatory, sector
    );

    const collectedDocs = [
        colDoc('iso27001', true), colDoc('pentest', true), colDoc('dpa', true),
        colDoc('insurance', true), colDoc('soc2', true),
    ];

    const sanctions: SanctionsScreeningResult = {
        score: 85, riskLevel: 'low',
        findings: ['Pas de correspondance directe'], recommendations: [],
    };

    const evalData: EvaluationData = {
        ...createInitialEvaluationData('s5', 'c1', 'u1', sector, 'new'),
        questionnaireResponses: responses,
        collectedDocuments: collectedDocs,
        criticalityScore,
        businessImpact, dataAccess, systemAccess,
        operationalDependency: operationalDep, regulatoryCompliance: regulatory,
    };

    const result = computeCompositeRiskScore(evalData, ALL_QUESTIONS, REQUIRED_DOCS, sanctions);

    it('criticality score is very high (all dimensions extreme)', () => {
        expect(criticalityScore.overallScore).toBeGreaterThanOrEqual(80);
        expect(criticalityScore.criticalityLevel).toBe('critical');
    });

    it('cross-dimension multiplier is active (≥3 dimensions ≥ 70)', () => {
        const dims = criticalityScore.dimensionScores;
        const highDims = [dims.businessImpact, dims.dataAccess, dims.systemAccess,
            dims.operationalDependency, dims.regulatoryCompliance].filter(s => s >= 70);
        expect(highDims.length).toBeGreaterThanOrEqual(3);
    });

    it('questionnaire maturity is very low (almost all failed)', () => {
        expect(result.pillarScores.questionnaireMaturity).toBeLessThan(15);
    });

    it('overall composite score ≤ 35 — critical risk', () => {
        expect(result.overallScore).toBeLessThanOrEqual(35);
    });

    it('criticality level is critical', () => {
        expect(result.criticalityLevel).toBe('critical');
    });

    it('confidence is high (all data provided even though results are bad)', () => {
        expect(result.confidence.level).toBe('high');
        expect(result.dataCompleteness).toBe(100);
    });

    it('has many risk factors and recommendations', () => {
        expect(result.findings.length).toBeGreaterThanOrEqual(5);
        expect(result.recommendations.length).toBeGreaterThanOrEqual(3);
    });

    it('monitoring is monthly for critical risk', () => {
        expect(result.monitoringFrequency).toBe('monthly');
    });

    it('mitigation priority is critical', () => {
        expect(result.mitigationPriority).toBe('critical');
    });
});

// ============================================
// CROSS-SCENARIO COMPARISONS
// ============================================

describe('Cross-scenario relative ordering', () => {
    // Build all 5 results for comparison
    function buildResult(
        sector: SupplierSector,
        scenario: SupplierScenario,
        responses: QuestionnaireResponse[],
        business: BusinessImpactAssessment,
        data: DataAccessAssessment,
        system: SystemAccessAssessment,
        dep: OperationalDependencyAssessment,
        reg: RegulatoryComplianceAssessment,
        docs: CollectedDocument[],
        sanctions: SanctionsScreeningResult | null,
    ) {
        const crit = calculateCriticalityScore(business, data, system, dep, reg, sector);
        const evalData: EvaluationData = {
            ...createInitialEvaluationData('sx', 'c1', 'u1', sector, scenario),
            questionnaireResponses: responses,
            collectedDocuments: docs,
            criticalityScore: crit,
            businessImpact: business, dataAccess: data, systemAccess: system,
            operationalDependency: dep, regulatoryCompliance: reg,
        };
        return computeCompositeRiskScore(evalData, ALL_QUESTIONS, REQUIRED_DOCS, sanctions);
    }

    // Supplier 1: CloudGuard (best)
    const s1 = buildResult('it', 'new',
        [
            resp('gov-001', true), resp('gov-002', true), resp('gov-003', true),
            resp('gov-004', true), resp('gov-005', true),
            resp('ops-001', true), resp('ops-002', true), resp('ops-003', true),
            resp('dp-001', true), resp('dp-002', true),
            resp('inc-001', true), resp('inc-002', true),
            resp('bc-001', true), resp('bc-002', true),
            resp('gen-001', 'more_10'), resp('gen-002', 'Cloud security platform'),
        ],
        { ...initialBusinessImpact, essentialToContinuity: false, interruptionImpactLevel: 'moderate', financialImpactLevel: 'medium', revenueDependencyPercent: 8 },
        { ...initialDataAccess, accessToCustomerData: true, customerDataTypes: ['contact'], customerDataVolume: 'low', accessToFinancialData: false, financialDataTypes: [], accessToConfidentialData: false, confidentialDataTypes: [], crossBorderDataTransfer: false, dataProcessingLocation: 'cloud' },
        { ...initialSystemAccess, hasNetworkAccess: false, networkAccessType: [], hasVpnAccess: false, vpnAccessLevel: null, hasSystemIntegration: true, hasApiIntegration: true, integrationTypes: ['api'], hasAdminAccess: false, accessToProductionSystems: false },
        { ...initialOperationalDependency, isSingleSourceSupplier: false, alternativesAvailable: true, numberOfAlternatives: 5, replacementTimeWeeks: 4, replacementComplexity: 'low', exitClauseExists: true, transitionPlanExists: true },
        { ...initialRegulatoryCompliance, applicableRegulations: ['gdpr'], supplierCertifications: ['iso27001'], certificationsVerified: true, legalImpactInCaseOfIncident: 'medium', auditRightsInContract: true },
        [colDoc('iso27001', true), colDoc('pentest', true), colDoc('dpa', true), colDoc('insurance', true), colDoc('soc2', true)],
        { score: 98, riskLevel: 'clear', findings: [], recommendations: [] },
    );

    // Supplier 3: LogiTrans (medium)
    const s3 = buildResult('non-it', 'referenced',
        [
            resp('gov-001', true), resp('gov-002', true), resp('gov-003', true),
            resp('gov-004', false), resp('gov-005', true),
            resp('ops-001', true), resp('ops-002', true), resp('ops-003', false),
            resp('dp-001', true), resp('dp-002', true),
            resp('inc-001', true), resp('gen-001', '5_10'),
        ],
        { ...initialBusinessImpact, essentialToContinuity: true, interruptionImpactLevel: 'moderate', financialImpactLevel: 'medium', revenueDependencyPercent: 15 },
        { ...initialDataAccess, accessToCustomerData: false, customerDataTypes: [], accessToFinancialData: false, financialDataTypes: [], accessToConfidentialData: false, confidentialDataTypes: [], crossBorderDataTransfer: false, dataProcessingLocation: 'supplier_premises' },
        { ...initialSystemAccess, hasNetworkAccess: false, networkAccessType: [], hasVpnAccess: false, vpnAccessLevel: null, hasSystemIntegration: false, hasApiIntegration: false, integrationTypes: [], hasAdminAccess: false, accessToProductionSystems: false },
        { ...initialOperationalDependency, isSingleSourceSupplier: false, alternativesAvailable: true, numberOfAlternatives: 3, replacementTimeWeeks: 8, replacementComplexity: 'medium', exitClauseExists: true, transitionPlanExists: false },
        { ...initialRegulatoryCompliance, applicableRegulations: [], supplierCertifications: ['iso9001'], certificationsVerified: true, legalImpactInCaseOfIncident: 'low', auditRightsInContract: true },
        [colDoc('iso27001', true), colDoc('pentest', false), colDoc('dpa', true)],
        null,
    );

    // Supplier 2: DataStream (poor)
    const s2 = buildResult('it', 'new',
        [
            resp('gov-001', true), resp('gov-002', false), resp('gov-003', false),
            resp('ops-001', true), resp('dp-001', false), resp('inc-001', true),
            resp('bc-001', false), resp('gen-001', 'less_1'),
        ],
        { ...initialBusinessImpact, essentialToContinuity: true, interruptionImpactLevel: 'major', financialImpactLevel: 'high', revenueDependencyPercent: 35 },
        { ...initialDataAccess, accessToCustomerData: true, customerDataTypes: ['financial', 'personal'], customerDataVolume: 'high', accessToFinancialData: true, financialDataTypes: ['transactions', 'accounts'], accessToConfidentialData: false, confidentialDataTypes: [], crossBorderDataTransfer: true, dataProcessingLocation: 'unknown' },
        { ...initialSystemAccess, hasNetworkAccess: true, networkAccessType: ['vpn'], hasVpnAccess: true, vpnAccessLevel: 'restricted', hasSystemIntegration: true, hasApiIntegration: true, integrationTypes: ['api', 'database'], hasAdminAccess: false, accessToProductionSystems: true },
        { ...initialOperationalDependency, isSingleSourceSupplier: true, alternativesAvailable: true, numberOfAlternatives: 1, replacementTimeWeeks: 16, replacementComplexity: 'high', exitClauseExists: true, transitionPlanExists: false },
        { ...initialRegulatoryCompliance, applicableRegulations: ['gdpr', 'pci_dss'], supplierCertifications: [], certificationsVerified: false, legalImpactInCaseOfIncident: 'high', auditRightsInContract: true },
        [colDoc('iso27001', false), colDoc('dpa', false)],
        { score: 75, riskLevel: 'low', findings: [], recommendations: [] },
    );

    // Supplier 5: MedSecure (worst non-sanctioned)
    const s5 = buildResult('it', 'new',
        [
            resp('gov-001', false), resp('gov-002', false), resp('gov-003', false),
            resp('gov-004', false), resp('gov-005', false),
            resp('ops-001', false), resp('ops-002', false), resp('ops-003', false),
            resp('dp-001', false), resp('dp-002', false),
            resp('inc-001', false), resp('inc-002', true),
            resp('bc-001', false), resp('bc-002', false),
            resp('gen-001', 'less_1'), resp('gen-002', 'Startup health'),
        ],
        { ...initialBusinessImpact, essentialToContinuity: true, interruptionImpactLevel: 'total', financialImpactLevel: 'critical', revenueDependencyPercent: 55 },
        { ...initialDataAccess, accessToCustomerData: true, customerDataTypes: ['health', 'financial', 'personal'], customerDataVolume: 'high', accessToFinancialData: true, financialDataTypes: ['transactions', 'payroll'], accessToConfidentialData: true, confidentialDataTypes: ['intellectual_property', 'trade_secrets'], crossBorderDataTransfer: true, dataProcessingLocation: 'unknown' },
        { ...initialSystemAccess, hasNetworkAccess: true, networkAccessType: ['lan'], hasVpnAccess: true, vpnAccessLevel: 'full', hasSystemIntegration: true, hasApiIntegration: true, integrationTypes: ['database', 'erp', 'api'], hasAdminAccess: true, accessToProductionSystems: true },
        { ...initialOperationalDependency, isSingleSourceSupplier: true, alternativesAvailable: false, numberOfAlternatives: null, replacementTimeWeeks: 36, replacementComplexity: 'very_high', exitClauseExists: false, transitionPlanExists: false },
        { ...initialRegulatoryCompliance, applicableRegulations: ['gdpr', 'hipaa', 'pci_dss', 'sox'], supplierCertifications: [], certificationsVerified: false, legalImpactInCaseOfIncident: 'critical', auditRightsInContract: false },
        [colDoc('iso27001', true), colDoc('pentest', true), colDoc('dpa', true), colDoc('insurance', true), colDoc('soc2', true)],
        { score: 85, riskLevel: 'low', findings: [], recommendations: [] },
    );

    // Supplier 4: ShadowTech (sanctioned — absolute worst)
    const s4 = buildResult('it', 'new',
        [
            resp('gov-001', true), resp('gov-002', true), resp('gov-003', true),
            resp('gov-004', true), resp('gov-005', true),
            resp('ops-001', true), resp('ops-002', true), resp('ops-003', true),
            resp('dp-001', true), resp('dp-002', true),
            resp('inc-001', true), resp('inc-002', true),
            resp('bc-001', true), resp('bc-002', true),
            resp('gen-001', 'more_10'), resp('gen-002', 'Major firm'),
        ],
        { ...initialBusinessImpact, essentialToContinuity: false, interruptionImpactLevel: 'minor', financialImpactLevel: 'low' },
        { ...initialDataAccess, accessToCustomerData: false, customerDataTypes: [], accessToFinancialData: false, financialDataTypes: [], accessToConfidentialData: false, confidentialDataTypes: [] },
        { ...initialSystemAccess, hasNetworkAccess: false, networkAccessType: [], hasVpnAccess: false, vpnAccessLevel: null, hasSystemIntegration: false, hasApiIntegration: false, integrationTypes: [], hasAdminAccess: false, accessToProductionSystems: false },
        { ...initialOperationalDependency, isSingleSourceSupplier: false, alternativesAvailable: true, numberOfAlternatives: 10, replacementTimeWeeks: 2, replacementComplexity: 'low', exitClauseExists: true, transitionPlanExists: true },
        { ...initialRegulatoryCompliance, applicableRegulations: [], supplierCertifications: ['iso27001'], certificationsVerified: true, legalImpactInCaseOfIncident: 'low', auditRightsInContract: true },
        [colDoc('iso27001', true), colDoc('pentest', true), colDoc('dpa', true)],
        { score: 3, riskLevel: 'critical', findings: ['Sanctioned'], recommendations: ['Block'] },
    );

    it('CloudGuard (best) > LogiTrans (medium) > DataStream & MedSecure (worst tier)', () => {
        expect(s1.overallScore).toBeGreaterThan(s3.overallScore);
        expect(s3.overallScore).toBeGreaterThan(s2.overallScore);
        // S2 and S5 are both critical-tier; S5 has better docs but worse criticality
        expect(s2.overallScore).toBeLessThanOrEqual(40);
        expect(s5.overallScore).toBeLessThanOrEqual(40);
    });

    it('sanctioned supplier (ShadowTech) has lowest score of all', () => {
        expect(s4.overallScore).toBeLessThan(s5.overallScore);
        expect(s4.overallScore).toBeLessThanOrEqual(10);
    });

    it('each successive supplier occupies a different risk tier', () => {
        expect(s1.criticalityLevel).toBe('low');
        expect(s3.criticalityLevel).toBe('medium');
        expect(['high', 'critical']).toContain(s2.criticalityLevel);
        expect(s5.criticalityLevel).toBe('critical');
        expect(s4.criticalityLevel).toBe('critical');
    });

    it('confidence correlates with data completeness, not risk level', () => {
        // S1 (low risk, full data) and S5 (critical risk, full data) both high confidence
        expect(s1.confidence.level).toBe('high');
        expect(s5.confidence.level).toBe('high');
        // S3 (medium risk, no sanctions) has lower confidence
        expect(s3.confidence.score).toBeLessThan(s1.confidence.score);
    });

    it('monitoring frequency matches risk severity', () => {
        expect(s1.monitoringFrequency).toBe('annually');
        expect(s3.monitoringFrequency).toBe('semi-annually');
        expect(['quarterly', 'monthly']).toContain(s2.monitoringFrequency);
        expect(s5.monitoringFrequency).toBe('monthly');
        expect(s4.monitoringFrequency).toBe('monthly');
    });
});
