import { describe, it, expect } from 'vitest';
import {
    computeQuestionnaireScore,
    computeCriticalityExposureScore,
    computeDocumentComplianceScore,
    computeSanctionsScore,
    computeCompositeRiskScore,
} from '@/services/riskCalculator';
import type {
    QuestionnaireQuestion,
    QuestionnaireResponse,
    RequiredDocument,
    CollectedDocument,
    CriticalityScore,
    EvaluationData,
} from '@/types/evaluation';
import { createInitialEvaluationData } from '@/types/evaluation';

// ============================================
// HELPERS
// ============================================

function makeBooleanQuestion(id: string, category: string, riskWeight: number): QuestionnaireQuestion {
    return {
        id,
        category,
        question: `Question ${id}`,
        questionFr: `Question ${id} (FR)`,
        type: 'boolean',
        required: true,
        forSupplierTypes: ['new', 'referenced', 'existing'],
        forSectors: ['it'],
        riskWeight,
    };
}

function makeResponse(questionId: string, answer: string | boolean): QuestionnaireResponse {
    return {
        questionId,
        answer,
        answeredBy: 'test',
        answeredAt: new Date().toISOString(),
    };
}

function makeRequiredDoc(id: string, mandatory: boolean): RequiredDocument {
    return {
        id,
        name: `Doc ${id}`,
        nameFr: `Doc ${id} (FR)`,
        description: `Description ${id}`,
        descriptionFr: `Description ${id} (FR)`,
        mandatory,
        forSupplierTypes: ['new', 'referenced', 'existing'],
        forSectors: ['it'],
        forCriticalityLevels: ['critical', 'high', 'medium', 'low'],
    };
}

function makeCollectedDoc(documentId: string, verified: boolean = false): CollectedDocument {
    return {
        documentId,
        fileName: `file_${documentId}.pdf`,
        uploadedAt: new Date().toISOString(),
        verified,
    };
}

function makeCriticalityScore(overallScore: number): CriticalityScore {
    return {
        dimensionScores: {
            businessImpact: overallScore,
            dataAccess: overallScore,
            systemAccess: overallScore,
            operationalDependency: overallScore,
            regulatoryCompliance: overallScore,
        },
        overallScore,
        criticalityLevel: overallScore >= 75 ? 'critical' : overallScore >= 50 ? 'high' : overallScore >= 25 ? 'medium' : 'low',
        riskFactors: overallScore >= 50 ? ['Facteur de risque test'] : [],
        mitigatingFactors: overallScore < 50 ? ['Facteur atténuant test'] : [],
        recommendations: ['Recommandation test'],
    };
}

// ============================================
// PILLAR 1: QUESTIONNAIRE SCORE
// ============================================

describe('computeQuestionnaireScore', () => {
    it('returns neutral score when no questions are applicable', () => {
        const result = computeQuestionnaireScore([], []);
        expect(result.overallScore).toBe(50);
    });

    it('returns 0 when all boolean questions answered false', () => {
        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 4),
            makeBooleanQuestion('q2', 'iss_governance', 4),
            makeBooleanQuestion('q3', 'operational_security', 3),
        ];
        const responses = [
            makeResponse('q1', false),
            makeResponse('q2', false),
            makeResponse('q3', false),
        ];
        const result = computeQuestionnaireScore(responses, questions);
        expect(result.overallScore).toBe(0);
    });

    it('returns 100 when all boolean questions answered true', () => {
        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 4),
            makeBooleanQuestion('q2', 'iss_governance', 4),
            makeBooleanQuestion('q3', 'operational_security', 3),
        ];
        const responses = [
            makeResponse('q1', true),
            makeResponse('q2', true),
            makeResponse('q3', true),
        ];
        const result = computeQuestionnaireScore(responses, questions);
        expect(result.overallScore).toBe(100);
    });

    it('computes weighted partial score correctly', () => {
        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 5), // max 100pts
            makeBooleanQuestion('q2', 'iss_governance', 1), // max 20pts
        ];
        // Only low-weight question answered true → score should be low
        const responses = [
            makeResponse('q1', false),
            makeResponse('q2', true),
        ];
        const result = computeQuestionnaireScore(responses, questions);
        // earned: 20 / max: 120 = 17%
        expect(result.overallScore).toBeGreaterThanOrEqual(15);
        expect(result.overallScore).toBeLessThanOrEqual(20);
    });

    it('produces category breakdown', () => {
        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 4),
            makeBooleanQuestion('q2', 'operational_security', 3),
        ];
        const responses = [
            makeResponse('q1', true),
            makeResponse('q2', false),
        ];
        const result = computeQuestionnaireScore(responses, questions);
        expect(result.categoryBreakdown).toHaveProperty('iss_governance');
        expect(result.categoryBreakdown).toHaveProperty('operational_security');
        expect(result.categoryBreakdown['iss_governance'].score).toBe(100);
        expect(result.categoryBreakdown['operational_security'].score).toBe(0);
    });

    it('handles unanswered questions with missing data penalty', () => {
        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 4),
            makeBooleanQuestion('q2', 'iss_governance', 4),
        ];
        const responses = [makeResponse('q1', true)]; // q2 unanswered
        const result = computeQuestionnaireScore(responses, questions);
        // raw = 50% (80/160), answerRate = 0.5
        // Enhanced penalty: 1 - 0.5 * (1 - 0.5) = 0.75 → 50 * 0.75 = 37.5 → 38
        expect(result.overallScore).toBe(38);
    });

    it('generates findings for low answer rate', () => {
        const questions = Array.from({ length: 10 }, (_, i) =>
            makeBooleanQuestion(`q${i}`, 'iss_governance', 3)
        );
        const responses = [makeResponse('q0', true)]; // 10% rate
        const result = computeQuestionnaireScore(responses, questions);
        expect(result.findings.some(f => f.includes('faible'))).toBe(true);
    });

    it('uses explicit riskScore from select options when available', () => {
        const question: QuestionnaireQuestion = {
            id: 'sel1',
            category: 'general',
            question: 'How long?',
            questionFr: 'Combien de temps?',
            type: 'select',
            options: [
                { value: 'less_1', label: 'Less than 1 year', labelFr: '<1 an', riskScore: 80 },
                { value: 'more_10', label: 'More than 10 years', labelFr: '>10 ans', riskScore: 10 },
            ],
            required: true,
            forSupplierTypes: ['new'],
            forSectors: ['it'],
            riskWeight: 3,
        };

        // High-risk option (riskScore: 80) → maturity = (100-80)/100 = 20%
        const highRisk = computeQuestionnaireScore(
            [makeResponse('sel1', 'less_1')],
            [question]
        );
        // Low-risk option (riskScore: 10) → maturity = (100-10)/100 = 90%
        const lowRisk = computeQuestionnaireScore(
            [makeResponse('sel1', 'more_10')],
            [question]
        );

        expect(lowRisk.overallScore).toBeGreaterThan(highRisk.overallScore);
        expect(lowRisk.overallScore).toBeGreaterThanOrEqual(85);
        expect(highRisk.overallScore).toBeLessThanOrEqual(25);
    });

    it('applies missing data penalty proportional to unanswered rate', () => {
        const questions = Array.from({ length: 10 }, (_, i) =>
            makeBooleanQuestion(`q${i}`, 'iss_governance', 3)
        );
        // Only 2 of 10 answered → answerRate = 0.2, penalty = 1 - 0.2*0.8 = 0.84
        const responses = [makeResponse('q0', true), makeResponse('q1', true)];
        const result = computeQuestionnaireScore(responses, questions);

        // Raw = (60+60)/(10*60) = 120/600 = 20%. With penalty 0.84 → ~17
        expect(result.overallScore).toBeLessThan(20);
        expect(result.overallScore).toBeGreaterThan(10);
    });
});

// ============================================
// PILLAR 2: CRITICALITY EXPOSURE
// ============================================

describe('computeCriticalityExposureScore', () => {
    it('returns neutral when no criticality assessment', () => {
        const result = computeCriticalityExposureScore(null);
        expect(result.score).toBe(50);
    });

    it('inverts criticality score correctly', () => {
        const crit = makeCriticalityScore(80); // high criticality
        const result = computeCriticalityExposureScore(crit);
        expect(result.score).toBe(20); // 100 - 80 = low safety
    });

    it('high safety for low criticality', () => {
        const crit = makeCriticalityScore(10); // low criticality
        const result = computeCriticalityExposureScore(crit);
        expect(result.score).toBe(90); // 100 - 10 = high safety
    });
});

// ============================================
// PILLAR 3: DOCUMENT COMPLIANCE
// ============================================

describe('computeDocumentComplianceScore', () => {
    it('returns 100 when no docs required', () => {
        const result = computeDocumentComplianceScore([], []);
        expect(result.score).toBe(100);
    });

    it('returns high score when all mandatory docs collected', () => {
        const required = [makeRequiredDoc('d1', true), makeRequiredDoc('d2', true)];
        const collected = [makeCollectedDoc('d1'), makeCollectedDoc('d2')];
        const result = computeDocumentComplianceScore(collected, required);
        expect(result.score).toBeGreaterThanOrEqual(80);
    });

    it('penalizes missing mandatory docs', () => {
        const required = [makeRequiredDoc('d1', true), makeRequiredDoc('d2', true)];
        const collected = [makeCollectedDoc('d1')]; // d2 missing
        const result = computeDocumentComplianceScore(collected, required);
        expect(result.score).toBeLessThan(80);
        expect(result.findings.some(f => f.includes('manquant'))).toBe(true);
    });

    it('gives bonus for verified docs', () => {
        // Use 2 mandatory + 1 optional. Collect only mandatory → base ~80 (80% mandatory + 0% optional)
        const required = [makeRequiredDoc('d1', true), makeRequiredDoc('d2', true), makeRequiredDoc('d3', false)];
        const unverified = [makeCollectedDoc('d1', false), makeCollectedDoc('d2', false)];
        const verified = [makeCollectedDoc('d1', true), makeCollectedDoc('d2', true)];
        const scoreUnverified = computeDocumentComplianceScore(unverified, required).score;
        const scoreVerified = computeDocumentComplianceScore(verified, required).score;
        expect(scoreVerified).toBeGreaterThanOrEqual(scoreUnverified);
    });
});

// ============================================
// PILLAR 4: SANCTIONS
// ============================================

describe('computeSanctionsScore', () => {
    it('returns 40 (below neutral) when not screened — unknown ≠ safe', () => {
        const result = computeSanctionsScore(null);
        expect(result.score).toBe(40);
    });

    it('returns provided score when screened', () => {
        const result = computeSanctionsScore({
            score: 95,
            riskLevel: 'clear',
            findings: ['Aucune correspondance'],
            recommendations: [],
        });
        expect(result.score).toBe(95);
    });
});

// ============================================
// COMPOSITE SCORING
// ============================================

describe('computeCompositeRiskScore', () => {
    it('computes a neutral score with empty evaluation data', () => {
        const evalData = createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new');
        const result = computeCompositeRiskScore(evalData, [], [], null);
        // No questionnaire data (50), no criticality (50), no docs required (100), no sanctions (40 — unscreened)
        // IT weights: 50*0.40 + 50*0.25 + 100*0.15 + 40*0.20 = 20 + 12.5 + 15 + 8 = 55.5 ≈ 56
        expect(result.overallScore).toBeGreaterThanOrEqual(48);
        expect(result.overallScore).toBeLessThanOrEqual(65);
        expect(result.dataCompleteness).toBe(25); // only docs pillar counts as complete (no docs required)
    });

    it('computes high score with good supplier data', () => {
        const evalData = {
            ...createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new'),
            criticalityScore: makeCriticalityScore(15), // low criticality = good
            questionnaireResponses: [
                makeResponse('q1', true),
                makeResponse('q2', true),
                makeResponse('q3', true),
            ],
            collectedDocuments: [makeCollectedDoc('d1', true), makeCollectedDoc('d2', true)],
        };

        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 4),
            makeBooleanQuestion('q2', 'iss_governance', 4),
            makeBooleanQuestion('q3', 'operational_security', 3),
        ];
        const requiredDocs = [makeRequiredDoc('d1', true), makeRequiredDoc('d2', true)];

        const result = computeCompositeRiskScore(evalData, questions, requiredDocs, {
            score: 95,
            riskLevel: 'clear',
            findings: ['Aucune correspondance sanctions'],
            recommendations: [],
        });

        expect(result.overallScore).toBeGreaterThanOrEqual(80);
        expect(result.criticalityLevel).toBe('low');
        expect(result.dataCompleteness).toBe(100);
    });

    it('forces very low score on critical sanctions match', () => {
        const evalData = {
            ...createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new'),
            criticalityScore: makeCriticalityScore(10),
            questionnaireResponses: [makeResponse('q1', true)],
            collectedDocuments: [makeCollectedDoc('d1', true)],
        };

        const questions = [makeBooleanQuestion('q1', 'iss_governance', 4)];
        const requiredDocs = [makeRequiredDoc('d1', true)];

        const result = computeCompositeRiskScore(evalData, questions, requiredDocs, {
            score: 5,
            riskLevel: 'critical',
            findings: ['Correspondance sanctions critique détectée'],
            recommendations: ['Bloquer immédiatement'],
        });

        expect(result.overallScore).toBeLessThanOrEqual(10);
        expect(result.criticalityLevel).toBe('critical');
    });

    it('tracks data completeness correctly', () => {
        const evalData = {
            ...createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new'),
            criticalityScore: makeCriticalityScore(30),
            questionnaireResponses: [makeResponse('q1', true)],
            // No documents collected, no sanctions
        };

        const result = computeCompositeRiskScore(
            evalData,
            [makeBooleanQuestion('q1', 'iss_governance', 4)],
            [makeRequiredDoc('d1', true)],
            null
        );

        // questionnaire: yes, criticality: yes, documents: no (required but not collected), sanctions: no
        expect(result.dataCompleteness).toBe(50);
    });

    it('generates monitoring frequency based on risk level', () => {
        const evalData = createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new');
        const result = computeCompositeRiskScore(evalData, [], [], null);
        expect(['monthly', 'quarterly', 'semi-annually', 'annually']).toContain(result.monitoringFrequency);
    });

    it('includes confidence score in result', () => {
        const evalData = createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new');
        const result = computeCompositeRiskScore(evalData, [], [], null);
        expect(result.confidence).toBeDefined();
        expect(result.confidence.level).toBeDefined();
        expect(result.confidence.score).toBeGreaterThanOrEqual(0);
        expect(result.confidence.score).toBeLessThanOrEqual(100);
        expect(result.confidence.factors.length).toBeGreaterThan(0);
    });

    it('reports high confidence when all data sources available', () => {
        const evalData = {
            ...createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new'),
            criticalityScore: makeCriticalityScore(15),
            questionnaireResponses: [
                makeResponse('q1', true),
                makeResponse('q2', true),
                makeResponse('q3', true),
            ],
            collectedDocuments: [makeCollectedDoc('d1', true), makeCollectedDoc('d2', true)],
        };
        const questions = [
            makeBooleanQuestion('q1', 'iss_governance', 4),
            makeBooleanQuestion('q2', 'iss_governance', 4),
            makeBooleanQuestion('q3', 'operational_security', 3),
        ];
        const result = computeCompositeRiskScore(evalData, questions,
            [makeRequiredDoc('d1', true), makeRequiredDoc('d2', true)],
            { score: 95, riskLevel: 'clear', findings: [], recommendations: [] }
        );

        expect(result.confidence.level).toBe('high');
        expect(result.confidence.score).toBeGreaterThanOrEqual(80);
    });

    it('reports low confidence when data is sparse', () => {
        const evalData = createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new');
        const result = computeCompositeRiskScore(evalData, [], [], null);
        expect(result.confidence.level).toBe('very_low');
        expect(result.confidence.score).toBeLessThan(40);
    });

    it('uses sector-adaptive weights for IT suppliers', () => {
        const itEvalData = {
            ...createInitialEvaluationData('s1', 'c1', 'u1', 'it', 'new'),
            criticalityScore: makeCriticalityScore(50),
            questionnaireResponses: [makeResponse('q1', true)],
            collectedDocuments: [makeCollectedDoc('d1', true)],
        };
        const nonItEvalData = {
            ...createInitialEvaluationData('s1', 'c1', 'u1', 'non-it', 'new'),
            criticalityScore: makeCriticalityScore(50),
            questionnaireResponses: [makeResponse('q1', true)],
            collectedDocuments: [makeCollectedDoc('d1', true)],
        };
        const questions = [makeBooleanQuestion('q1', 'iss_governance', 4)];
        const docs = [makeRequiredDoc('d1', true)];

        const itResult = computeCompositeRiskScore(itEvalData, questions, docs, null);
        const nonItResult = computeCompositeRiskScore(nonItEvalData, questions, docs, null);

        // Weights differ → scores should differ
        expect(itResult.pillarWeights.questionnaireMaturity).not.toBe(nonItResult.pillarWeights.questionnaireMaturity);
    });
});
