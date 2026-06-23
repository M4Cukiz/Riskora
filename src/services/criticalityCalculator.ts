// ============================================
// TPRM Criticality Calculator - Riskora
// ============================================

import {
  CriticalityLevel,
  CriticalityScore,
  BusinessImpactAssessment,
  DataAccessAssessment,
  SystemAccessAssessment,
  OperationalDependencyAssessment,
  RegulatoryComplianceAssessment,
  SupplierSector,
} from '@/types/evaluation';

// ============================================
// SOFT-CAP UTILITY (Improvement 1: fix ceiling compression)
// ============================================

/**
 * Soft-cap function: linear below threshold, asymptotically approaches 100 above.
 * Prevents ceiling compression where very different raw scores all map to 100.
 */
export function softCap(rawScore: number, threshold: number = 70): number {
  if (rawScore <= 0) return 0;
  if (rawScore <= threshold) return Math.round(rawScore);
  const excess = rawScore - threshold;
  const headroom = 100 - threshold;
  const tapered = headroom * (1 - Math.exp(-excess / headroom));
  return Math.round(threshold + tapered);
}

// ============================================
// SCORING WEIGHTS (Improvement 5: sector-adaptive)
// ============================================

const DEFAULT_WEIGHTS = {
  businessImpact: 0.25,
  dataAccess: 0.25,
  systemAccess: 0.15,
  operationalDependency: 0.20,
  regulatoryCompliance: 0.15,
};

const IT_WEIGHTS = {
  businessImpact: 0.20,
  dataAccess: 0.30,
  systemAccess: 0.20,
  operationalDependency: 0.15,
  regulatoryCompliance: 0.15,
};

const NON_IT_WEIGHTS = {
  businessImpact: 0.30,
  dataAccess: 0.15,
  systemAccess: 0.10,
  operationalDependency: 0.25,
  regulatoryCompliance: 0.20,
};

function getWeightsForSector(sector?: SupplierSector | null) {
  if (sector === 'it') return IT_WEIGHTS;
  if (sector === 'non-it') return NON_IT_WEIGHTS;
  return DEFAULT_WEIGHTS;
}

// ============================================
// BUSINESS IMPACT SCORING
// ============================================

export function calculateBusinessImpactScore(
  assessment: BusinessImpactAssessment
): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  // Essential to business continuity (0-30 points)
  if (assessment.essentialToContinuity === true) {
    score += 30;
    factors.push('Supplier essential to business continuity');
  } else if (assessment.essentialToContinuity === false) {
    score += 5;
  }

  // Interruption impact (0-30 points)
  switch (assessment.interruptionImpactLevel) {
    case 'total':
      score += 30;
      factors.push('Interruption would cause a total halt of operations');
      break;
    case 'major':
      score += 22;
      factors.push('Interruption would cause a major impact');
      break;
    case 'moderate':
      score += 15;
      break;
    case 'minor':
      score += 5;
      break;
  }

  // Financial impact (0-25 points)
  switch (assessment.financialImpactLevel) {
    case 'critical':
      score += 25;
      factors.push('Critical financial impact (>1M€)');
      break;
    case 'high':
      score += 18;
      factors.push('High financial impact');
      break;
    case 'medium':
      score += 10;
      break;
    case 'low':
      score += 3;
      break;
  }

  // Revenue dependency (0-15 points)
  if (assessment.revenueDependencyPercent !== undefined) {
    if (assessment.revenueDependencyPercent > 50) {
      score += 15;
      factors.push(`High revenue dependency (${assessment.revenueDependencyPercent}%)`);
    } else if (assessment.revenueDependencyPercent > 25) {
      score += 10;
    } else if (assessment.revenueDependencyPercent > 10) {
      score += 5;
    } else {
      score += 2;
    }
  }

  return { score: softCap(score), factors };
}

// ============================================
// DATA ACCESS SCORING
// ============================================

export function calculateDataAccessScore(
  assessment: DataAccessAssessment
): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  // Customer data access (0-30 points)
  if (assessment.accessToCustomerData === true) {
    score += 15;
    
    if (assessment.customerDataTypes.includes('health')) {
      score += 10;
      factors.push('Access to health data');
    }
    if (assessment.customerDataTypes.includes('financial')) {
      score += 8;
      factors.push('Access to customer financial data');
    }
    if (assessment.customerDataTypes.includes('personal')) {
      score += 5;
      factors.push('Access to personal data');
    }

    if (assessment.customerDataVolume === 'high') {
      score += 5;
      factors.push('High volume of customer data');
    }
  }

  // Financial data access (0-25 points)
  if (assessment.accessToFinancialData === true) {
    score += 10;

    if (assessment.financialDataTypes.includes('transactions')) {
      score += 8;
      factors.push('Access to transaction data');
    }
    if (assessment.financialDataTypes.includes('accounts')) {
      score += 7;
    }
    if (assessment.financialDataTypes.includes('payroll')) {
      score += 7;
      factors.push('Access to payroll data');
    }
  }

  // Confidential data access (0-25 points)
  if (assessment.accessToConfidentialData === true) {
    score += 10;

    if (assessment.confidentialDataTypes.includes('intellectual_property')) {
      score += 8;
      factors.push('Access to intellectual property');
    }
    if (assessment.confidentialDataTypes.includes('trade_secrets')) {
      score += 8;
      factors.push('Access to trade secrets');
    }
    if (assessment.confidentialDataTypes.includes('strategy')) {
      score += 5;
      factors.push('Access to strategic data');
    }
  }

  // Cross-border transfer (0-10 points)
  if (assessment.crossBorderDataTransfer === true) {
    score += 10;
    factors.push('Cross-border data transfer');
  }

  // Data location risk (0-10 points)
  if (assessment.dataProcessingLocation === 'unknown') {
    score += 10;
    factors.push('Unknown data processing location');
  } else if (assessment.dataProcessingLocation === 'cloud') {
    score += 5;
  }

  return { score: softCap(score), factors };
}

// ============================================
// SYSTEM ACCESS SCORING
// ============================================

export function calculateSystemAccessScore(
  assessment: SystemAccessAssessment
): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  // Network access (0-25 points)
  if (assessment.hasNetworkAccess === true) {
    score += 10;
    
    if (assessment.networkAccessType.includes('lan')) {
      score += 10;
      factors.push('Direct access to local network (LAN)');
    }
    if (assessment.networkAccessType.includes('dedicated_link')) {
      score += 5;
    }
  }

  // VPN access (0-25 points)
  if (assessment.hasVpnAccess === true) {
    score += 10;
    
    if (assessment.vpnAccessLevel === 'full') {
      score += 15;
      factors.push('Full VPN access');
    } else if (assessment.vpnAccessLevel === 'restricted') {
      score += 8;
    } else if (assessment.vpnAccessLevel === 'specific_resources') {
      score += 5;
    }
  }

  // System integration (0-25 points)
  if (assessment.hasSystemIntegration === true) {
    score += 10;
    
    if (assessment.integrationTypes.includes('database')) {
      score += 10;
      factors.push('Direct integration with the database');
    }
    if (assessment.integrationTypes.includes('erp')) {
      score += 8;
      factors.push('Integration with the ERP');
    }
    if (assessment.integrationTypes.includes('api')) {
      score += 5;
    }
  }

  // Admin access (0-15 points)
  if (assessment.hasAdminAccess === true) {
    score += 15;
    factors.push('Administrator access to systems');
  }

  // Production systems (0-10 points)
  if (assessment.accessToProductionSystems === true) {
    score += 10;
    factors.push('Access to production systems');
  }

  return { score: softCap(score), factors };
}

// ============================================
// OPERATIONAL DEPENDENCY SCORING
// ============================================

export function calculateOperationalDependencyScore(
  assessment: OperationalDependencyAssessment
): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  // Single source supplier (0-30 points)
  if (assessment.isSingleSourceSupplier === true) {
    score += 30;
    factors.push('Single source supplier (mono-source)');
  }

  // Alternatives availability (0-25 points)
  if (assessment.alternativesAvailable === false) {
    score += 25;
    factors.push('No alternative available on the market');
  } else if (assessment.numberOfAlternatives !== null) {
    if (assessment.numberOfAlternatives === 1) {
      score += 15;
      factors.push('Only one alternative available');
    } else if (assessment.numberOfAlternatives <= 3) {
      score += 8;
    } else {
      score += 3;
    }
  }

  // Replacement time (0-25 points)
  if (assessment.replacementTimeWeeks !== null) {
    if (assessment.replacementTimeWeeks > 24) {
      score += 25;
      factors.push('Replacement time > 6 months');
    } else if (assessment.replacementTimeWeeks > 12) {
      score += 18;
      factors.push('Replacement time 3-6 months');
    } else if (assessment.replacementTimeWeeks > 4) {
      score += 10;
    } else {
      score += 5;
    }
  }

  // Replacement complexity (0-10 points)
  switch (assessment.replacementComplexity) {
    case 'very_high':
      score += 10;
      factors.push('Very high replacement complexity');
      break;
    case 'high':
      score += 7;
      break;
    case 'medium':
      score += 4;
      break;
    case 'low':
      score += 1;
      break;
  }

  // Exit clause & transition plan (0-10 points)
  if (assessment.exitClauseExists === false) {
    score += 5;
    factors.push('No exit clause in the contract');
  }
  if (assessment.transitionPlanExists === false) {
    score += 5;
    factors.push('No transition plan defined');
  }

  return { score: softCap(score), factors };
}

// ============================================
// REGULATORY COMPLIANCE SCORING
// ============================================

export function calculateRegulatoryComplianceScore(
  assessment: RegulatoryComplianceAssessment
): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  // High-impact regulations (0-40 points)
  const highImpactRegulations = ['gdpr', 'pci_dss', 'hipaa', 'sox'];
  const applicableHighImpact = assessment.applicableRegulations.filter(r =>
    highImpactRegulations.includes(r)
  );
  
  if (applicableHighImpact.length > 0) {
    score += 10 * Math.min(applicableHighImpact.length, 4);
    factors.push(`Subject to ${applicableHighImpact.length} high-impact regulation(s)`);
  }

  // Certifications not verified (0-20 points)
  if (assessment.supplierCertifications.length > 0 && assessment.certificationsVerified === false) {
    score += 15;
    factors.push('Supplier certifications not verified');
  } else if (assessment.supplierCertifications.length === 0) {
    score += 10;
    factors.push('No security certification');
  }

  // Legal impact (0-25 points)
  switch (assessment.legalImpactInCaseOfIncident) {
    case 'critical':
      score += 25;
      factors.push('Critical legal impact in case of incident');
      break;
    case 'high':
      score += 18;
      factors.push('High legal impact in case of incident');
      break;
    case 'medium':
      score += 10;
      break;
    case 'low':
      score += 3;
      break;
  }

  // Audit rights (0-15 points)
  if (assessment.auditRightsInContract === false) {
    score += 15;
    factors.push('No audit rights in the contract');
  }

  return { score: softCap(score), factors };
}

// ============================================
// OVERALL CRITICALITY CALCULATION
// ============================================

export function calculateCriticalityScore(
  businessImpact: BusinessImpactAssessment,
  dataAccess: DataAccessAssessment,
  systemAccess: SystemAccessAssessment,
  operationalDependency: OperationalDependencyAssessment,
  regulatoryCompliance: RegulatoryComplianceAssessment,
  sector?: SupplierSector | null
): CriticalityScore {
  // Calculate individual scores
  const business = calculateBusinessImpactScore(businessImpact);
  const data = calculateDataAccessScore(dataAccess);
  const system = calculateSystemAccessScore(systemAccess);
  const dependency = calculateOperationalDependencyScore(operationalDependency);
  const regulatory = calculateRegulatoryComplianceScore(regulatoryCompliance);

  // Improvement 5: Sector-adaptive weights
  const weights = getWeightsForSector(sector);

  // Calculate weighted overall score
  const weightedScore =
    business.score * weights.businessImpact +
    data.score * weights.dataAccess +
    system.score * weights.systemAccess +
    dependency.score * weights.operationalDependency +
    regulatory.score * weights.regulatoryCompliance;

  // Enhancement 3: Continuous cross-dimension risk amplification.
  // Replaces the 4 discrete steps (1.00 / 1.10 / 1.15 / 1.20) with a smooth curve:
  //   each elevated dimension (score ≥ 70) beyond the first adds 7% amplification.
  //   0-1 high dims → 1.00;  2 → 1.07;  3 → 1.14;  4 → 1.21;  5 → 1.28
  // This prevents abrupt score jumps when crossing integer thresholds.
  const dimensionScoresArr = [business.score, data.score, system.score, dependency.score, regulatory.score];
  const highDimensionCount = dimensionScoresArr.filter(s => s >= 70).length;
  const crossDimensionMultiplier = highDimensionCount >= 2
    ? 1 + (highDimensionCount - 1) * 0.07
    : 1.0;

  const overallScore = Math.min(100, Math.round(weightedScore * crossDimensionMultiplier));

  // Determine criticality level
  let criticalityLevel: CriticalityLevel;
  if (overallScore >= 75) {
    criticalityLevel = 'critical';
  } else if (overallScore >= 50) {
    criticalityLevel = 'high';
  } else if (overallScore >= 25) {
    criticalityLevel = 'medium';
  } else {
    criticalityLevel = 'low';
  }

  // Collect all risk factors
  const riskFactors = [
    ...business.factors,
    ...data.factors,
    ...system.factors,
    ...dependency.factors,
    ...regulatory.factors,
  ];

  // Generate mitigating factors
  const mitigatingFactors: string[] = [];
  
  if (operationalDependency.alternativesAvailable === true &&
      (operationalDependency.numberOfAlternatives || 0) > 3) {
    mitigatingFactors.push('Several alternatives available on the market');
  }
  if (operationalDependency.transitionPlanExists === true) {
    mitigatingFactors.push('Existing transition plan');
  }
  if (regulatoryCompliance.certificationsVerified === true) {
    mitigatingFactors.push('Certifications verified');
  }
  if (regulatoryCompliance.auditRightsInContract === true) {
    mitigatingFactors.push('Contractual audit rights');
  }
  if (systemAccess.hasAdminAccess === false) {
    mitigatingFactors.push('No administrator access');
  }

  // Generate recommendations based on score
  const recommendations = generateRecommendations(
    criticalityLevel,
    business.score,
    data.score,
    system.score,
    dependency.score,
    regulatory.score
  );

  return {
    dimensionScores: {
      businessImpact: business.score,
      dataAccess: data.score,
      systemAccess: system.score,
      operationalDependency: dependency.score,
      regulatoryCompliance: regulatory.score,
    },
    overallScore,
    criticalityLevel,
    riskFactors,
    mitigatingFactors,
    recommendations,
  };
}

// ============================================
// RECOMMENDATIONS GENERATOR
// ============================================

function generateRecommendations(
  level: CriticalityLevel,
  businessScore: number,
  dataScore: number,
  systemScore: number,
  dependencyScore: number,
  regulatoryScore: number
): string[] {
  const recommendations: string[] = [];

  // Level-based recommendations
  switch (level) {
    case 'critical':
      recommendations.push('Require a full security audit before contracting');
      recommendations.push('Set up monthly monitoring of risk indicators');
      recommendations.push('Develop a detailed and tested exit plan');
      break;
    case 'high':
      recommendations.push('Conduct an in-depth assessment every 6 months');
      recommendations.push('Require quarterly security reports');
      break;
    case 'medium':
      recommendations.push('Annual assessment recommended');
      recommendations.push('Keep documentation up to date');
      break;
    case 'low':
      recommendations.push('Biennial assessment sufficient');
      break;
  }

  // Score-specific recommendations
  if (businessScore >= 70) {
    recommendations.push('Identify and qualify alternative suppliers');
    recommendations.push('Develop a specific continuity plan');
  }

  if (dataScore >= 70) {
    recommendations.push('Verify data encryption measures');
    recommendations.push('Require an enhanced DPA (Data Processing Agreement)');
    recommendations.push('Conduct a data protection audit');
  }

  if (systemScore >= 70) {
    recommendations.push('Restrict access to the strict minimum necessary');
    recommendations.push('Set up access monitoring');
    recommendations.push('Require multi-factor authentication');
  }

  if (dependencyScore >= 70) {
    recommendations.push('Diversify sourcing channels');
    recommendations.push('Negotiate favorable exit clauses');
    recommendations.push('Build strategic stockpiles if applicable');
  }

  if (regulatoryScore >= 70) {
    recommendations.push('Verify all certifications and their validity');
    recommendations.push('Include audit clauses in the contract');
    recommendations.push('Document regulatory compliance');
  }

  return [...new Set(recommendations)]; // Remove duplicates
}

// ============================================
// CRITICALITY LEVEL HELPERS
// ============================================

export const criticalityLevelConfig = {
  critical: {
    label: 'Critical',
    color: 'bg-red-500',
    textColor: 'text-red-700',
    bgLight: 'bg-red-50',
    borderColor: 'border-red-500',
    description: 'Very high risk requiring immediate attention',
    reviewFrequency: 'Monthly',
    approvalRequired: 'Senior management',
  },
  high: {
    label: 'High',
    color: 'bg-orange-500',
    textColor: 'text-orange-700',
    bgLight: 'bg-orange-50',
    borderColor: 'border-orange-500',
    description: 'Significant risk requiring close monitoring',
    reviewFrequency: 'Quarterly',
    approvalRequired: 'Risk management',
  },
  medium: {
    label: 'Medium',
    color: 'bg-yellow-500',
    textColor: 'text-yellow-700',
    bgLight: 'bg-yellow-50',
    borderColor: 'border-yellow-500',
    description: 'Moderate risk with standard monitoring',
    reviewFrequency: 'Semi-annual',
    approvalRequired: 'Manager',
  },
  low: {
    label: 'Low',
    color: 'bg-green-500',
    textColor: 'text-green-700',
    bgLight: 'bg-green-50',
    borderColor: 'border-green-500',
    description: 'Limited risk with periodic monitoring',
    reviewFrequency: 'Annual',
    approvalRequired: 'Project team',
  },
};

export function getCriticalityConfig(level: CriticalityLevel) {
  return criticalityLevelConfig[level];
}
