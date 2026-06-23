import { describe, it, expect } from 'vitest';
import {
    softCap,
    calculateBusinessImpactScore,
    calculateDataAccessScore,
    calculateSystemAccessScore,
    calculateOperationalDependencyScore,
    calculateRegulatoryComplianceScore,
    calculateCriticalityScore,
} from '@/services/criticalityCalculator';
import {
    initialBusinessImpact,
    initialDataAccess,
    initialSystemAccess,
    initialOperationalDependency,
    initialRegulatoryCompliance,
} from '@/types/evaluation';
import type {
    BusinessImpactAssessment,
    DataAccessAssessment,
    SystemAccessAssessment,
    OperationalDependencyAssessment,
    RegulatoryComplianceAssessment,
} from '@/types/evaluation';

// ============================================
// SOFT CAP UTILITY
// ============================================

describe('softCap', () => {
    it('returns 0 for score 0', () => {
        expect(softCap(0)).toBe(0);
    });

    it('is linear below threshold', () => {
        expect(softCap(30)).toBe(30);
        expect(softCap(50)).toBe(50);
        expect(softCap(70)).toBe(70);
    });

    it('compresses scores above threshold but stays below 100', () => {
        const at100 = softCap(100);
        const at130 = softCap(130);
        const at150 = softCap(150);

        expect(at100).toBeGreaterThan(70);
        expect(at100).toBeLessThan(100);
        expect(at130).toBeGreaterThan(at100);
        expect(at150).toBeGreaterThan(at130);
        expect(at150).toBeLessThanOrEqual(100);
    });

    it('preserves ordering for different raw scores', () => {
        expect(softCap(80)).toBeLessThan(softCap(100));
        expect(softCap(100)).toBeLessThan(softCap(150));
        expect(softCap(150)).toBeLessThan(softCap(250));
    });

    it('never exceeds 100', () => {
        expect(softCap(500)).toBeLessThanOrEqual(100);
        expect(softCap(1000)).toBeLessThanOrEqual(100);
    });

    it('handles negative input', () => {
        expect(softCap(-10)).toBe(0);
    });
});

// ============================================
// BUSINESS IMPACT SCORING
// ============================================

describe('calculateBusinessImpactScore', () => {
    it('returns low score for minimal impact', () => {
        const assessment: BusinessImpactAssessment = {
            ...initialBusinessImpact,
            essentialToContinuity: false,
            interruptionImpactLevel: 'minor',
            financialImpactLevel: 'low',
        };
        const result = calculateBusinessImpactScore(assessment);
        expect(result.score).toBeLessThan(30);
    });

    it('returns high score for critical business impact', () => {
        const assessment: BusinessImpactAssessment = {
            ...initialBusinessImpact,
            essentialToContinuity: true,
            interruptionImpactLevel: 'total',
            financialImpactLevel: 'critical',
            revenueDependencyPercent: 60,
        };
        const result = calculateBusinessImpactScore(assessment);
        expect(result.score).toBeGreaterThanOrEqual(70);
        expect(result.factors.length).toBeGreaterThan(0);
    });
});

// ============================================
// DATA ACCESS SCORING
// ============================================

describe('calculateDataAccessScore', () => {
    it('returns 0 for no data access', () => {
        const assessment: DataAccessAssessment = {
            ...initialDataAccess,
            accessToCustomerData: false,
            accessToFinancialData: false,
            accessToConfidentialData: false,
            crossBorderDataTransfer: false,
        };
        const result = calculateDataAccessScore(assessment);
        expect(result.score).toBe(0);
    });

    it('scores high for extensive data access', () => {
        const assessment: DataAccessAssessment = {
            ...initialDataAccess,
            accessToCustomerData: true,
            customerDataTypes: ['health', 'financial', 'personal'],
            customerDataVolume: 'high',
            accessToFinancialData: true,
            financialDataTypes: ['transactions', 'accounts', 'payroll'],
            accessToConfidentialData: true,
            confidentialDataTypes: ['intellectual_property', 'trade_secrets', 'strategy'],
            crossBorderDataTransfer: true,
            dataProcessingLocation: 'unknown',
        };
        const result = calculateDataAccessScore(assessment);
        // With softCap, very high raw scores are compressed but still high
        expect(result.score).toBeGreaterThanOrEqual(85);
    });
});

// ============================================
// CROSS-DIMENSION RISK MULTIPLIERS
// ============================================

describe('calculateCriticalityScore - cross-dimension multipliers', () => {
    it('amplifies score when multiple dimensions are high risk', () => {
        // All high-risk assessments
        const highBusiness: BusinessImpactAssessment = {
            ...initialBusinessImpact,
            essentialToContinuity: true,
            interruptionImpactLevel: 'total',
            financialImpactLevel: 'critical',
            revenueDependencyPercent: 60,
        };
        const highData: DataAccessAssessment = {
            ...initialDataAccess,
            accessToCustomerData: true,
            customerDataTypes: ['health', 'financial', 'personal'],
            customerDataVolume: 'high',
            accessToFinancialData: true,
            financialDataTypes: ['transactions', 'payroll'],
            crossBorderDataTransfer: true,
            dataProcessingLocation: 'unknown',
        };
        const highSystem: SystemAccessAssessment = {
            ...initialSystemAccess,
            hasNetworkAccess: true,
            networkAccessType: ['lan'],
            hasVpnAccess: true,
            vpnAccessLevel: 'full',
            hasAdminAccess: true,
            accessToProductionSystems: true,
        };
        const highDependency: OperationalDependencyAssessment = {
            ...initialOperationalDependency,
            isSingleSourceSupplier: true,
            alternativesAvailable: false,
            replacementTimeWeeks: 30,
            replacementComplexity: 'very_high',
            exitClauseExists: false,
            transitionPlanExists: false,
        };
        const highRegulatory: RegulatoryComplianceAssessment = {
            ...initialRegulatoryCompliance,
            applicableRegulations: ['gdpr', 'pci_dss', 'hipaa'],
            supplierCertifications: [],
            legalImpactInCaseOfIncident: 'critical',
            auditRightsInContract: false,
        };

        const score = calculateCriticalityScore(
            highBusiness, highData, highSystem, highDependency, highRegulatory
        );

        expect(score.overallScore).toBeGreaterThanOrEqual(80);
        expect(score.criticalityLevel).toBe('critical');
        expect(score.riskFactors.length).toBeGreaterThan(5);
    });

    it('does not amplify when only one dimension is high', () => {
        const score = calculateCriticalityScore(
            {
                ...initialBusinessImpact,
                essentialToContinuity: true,
                interruptionImpactLevel: 'total',
                financialImpactLevel: 'critical',
                revenueDependencyPercent: 60,
            },
            { ...initialDataAccess, accessToCustomerData: false, accessToFinancialData: false, accessToConfidentialData: false },
            { ...initialSystemAccess, hasNetworkAccess: false, hasVpnAccess: false, hasSystemIntegration: false, hasAdminAccess: false },
            { ...initialOperationalDependency, isSingleSourceSupplier: false, alternativesAvailable: true, numberOfAlternatives: 5, replacementComplexity: 'low' },
            { ...initialRegulatoryCompliance, applicableRegulations: [], supplierCertifications: ['iso27001'], certificationsVerified: true, auditRightsInContract: true, legalImpactInCaseOfIncident: 'low' },
        );

        // Only businessImpact is high, no cross-dimension amplification
        expect(score.overallScore).toBeLessThan(50);
    });
});

// ============================================
// SECTOR-ADAPTIVE WEIGHTS
// ============================================

describe('calculateCriticalityScore - sector-adaptive weights', () => {
    const lowBusiness: BusinessImpactAssessment = {
        ...initialBusinessImpact,
        essentialToContinuity: false,
        interruptionImpactLevel: 'minor',
        financialImpactLevel: 'low',
    };
    const highData: DataAccessAssessment = {
        ...initialDataAccess,
        accessToCustomerData: true,
        customerDataTypes: ['health', 'financial'],
        customerDataVolume: 'high',
        accessToFinancialData: true,
        financialDataTypes: ['transactions', 'payroll'],
        crossBorderDataTransfer: true,
    };

    it('IT sector emphasizes data access more', () => {
        const itScore = calculateCriticalityScore(
            lowBusiness, highData, initialSystemAccess, initialOperationalDependency, initialRegulatoryCompliance, 'it'
        );
        const nonItScore = calculateCriticalityScore(
            lowBusiness, highData, initialSystemAccess, initialOperationalDependency, initialRegulatoryCompliance, 'non-it'
        );

        // IT weights data at 0.30 vs non-IT at 0.15, so IT should score higher
        expect(itScore.overallScore).toBeGreaterThan(nonItScore.overallScore);
    });

    it('non-IT sector emphasizes business impact more', () => {
        const highBusiness: BusinessImpactAssessment = {
            ...initialBusinessImpact,
            essentialToContinuity: true,
            interruptionImpactLevel: 'total',
            financialImpactLevel: 'critical',
        };
        const lowData: DataAccessAssessment = {
            ...initialDataAccess,
            accessToCustomerData: false,
            accessToFinancialData: false,
            accessToConfidentialData: false,
        };

        const itScore = calculateCriticalityScore(
            highBusiness, lowData, initialSystemAccess, initialOperationalDependency, initialRegulatoryCompliance, 'it'
        );
        const nonItScore = calculateCriticalityScore(
            highBusiness, lowData, initialSystemAccess, initialOperationalDependency, initialRegulatoryCompliance, 'non-it'
        );

        // non-IT weights business at 0.30 vs IT at 0.20
        expect(nonItScore.overallScore).toBeGreaterThan(itScore.overallScore);
    });

    it('uses default weights when no sector specified', () => {
        const defaultScore = calculateCriticalityScore(
            lowBusiness, highData, initialSystemAccess, initialOperationalDependency, initialRegulatoryCompliance
        );
        const nullSectorScore = calculateCriticalityScore(
            lowBusiness, highData, initialSystemAccess, initialOperationalDependency, initialRegulatoryCompliance, null
        );

        expect(defaultScore.overallScore).toBe(nullSectorScore.overallScore);
    });
});
