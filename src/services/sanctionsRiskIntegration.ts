import { getEntityScreeningHistory } from './sanctionsScreeningService';
import type { ScreeningRiskLevel } from '@/types/sanctions';

/**
 * Calculate compliance risk score based on sanctions screening results
 * Integrates with existing riskCalculator.ts
 */
export async function calculateSanctionsRiskScore(
  entityId: string,
  entityType: 'supplier' | 'client'
): Promise<{
  score: number;
  findings: string[];
  recommendations: string[];
  riskLevel: ScreeningRiskLevel;
}> {
  const findings: string[] = [];
  const recommendations: string[] = [];
  let score = 100; // Start with perfect score (100 = no risk)

  try {
    // Get screening history
    const screeningHistory = await getEntityScreeningHistory(entityId, entityType);

    if (screeningHistory.length === 0) {
      findings.push('⚠️ No sanctions screening performed');
      recommendations.push('Conduct sanctions screening immediately before onboarding');
      score = 50; // Significant penalty for not screening
      return { score, findings, recommendations, riskLevel: 'medium' };
    }

    // Get most recent screening
    const latestScreening = screeningHistory[0];
    const screeningAge = Date.now() - new Date(latestScreening.screening_date).getTime();
    const daysOld = screeningAge / (1000 * 60 * 60 * 24);

    // Check if screening is recent (within 90 days)
    if (daysOld > 90) {
      findings.push(`Sanctions screening is ${Math.floor(daysOld)} days old`);
      recommendations.push('Re-screen entity - sanctions lists are updated frequently');
      score -= 15;
    }

    // Analyze match status
    if (latestScreening.match_found) {
      if (latestScreening.false_positive && latestScreening.reviewed) {
        findings.push('✓ Previous match marked as false positive and reviewed');
        score -= 5; // Minor penalty for historical false positive
      } else if (!latestScreening.reviewed) {
        findings.push('⛔ CRITICAL: Unreviewed sanctions match detected');
        recommendations.push('URGENT: Immediate compliance review required');
        score = 0; // Zero score for unreviewed matches
      } else {
        // Active match - severity based on risk level
        switch (latestScreening.risk_level) {
          case 'critical':
            findings.push('⛔ CRITICAL SANCTIONS MATCH: Entity on terrorism/WMD list');
            recommendations.push('DO NOT ONBOARD - Potential violation of sanctions laws');
            score = 0;
            break;
          case 'high':
            findings.push('🚨 HIGH RISK: Entity on major sanctions list');
            recommendations.push('Enhanced due diligence and legal review required');
            score = 10;
            break;
          case 'medium':
            findings.push('⚠️ MEDIUM RISK: Possible sanctions match');
            recommendations.push('Additional verification and compliance review needed');
            score = 40;
            break;
          case 'low':
            findings.push('Low-level sanctions match identified');
            recommendations.push('Verify identity to rule out false positive');
            score = 70;
            break;
        }
      }
    } else {
      findings.push('✓ No sanctions matches found - entity cleared');
      score = 100;
    }

    // Check for multiple screenings (good practice)
    if (screeningHistory.length > 1) {
      findings.push(`✓ Regular screening performed (${screeningHistory.length} total screenings)`);
      score = Math.min(score + 5, 100); // Small bonus for regular screening
    }

    // Check for pending reviews
    const pendingReviews = screeningHistory.filter(s => s.match_found && !s.reviewed).length;
    if (pendingReviews > 0) {
      findings.push(`${pendingReviews} pending compliance review(s)`);
      recommendations.push('Complete all pending screening reviews');
      score -= (pendingReviews * 10);
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      findings,
      recommendations,
      riskLevel: latestScreening.match_found ? latestScreening.risk_level : 'clear'
    };
  } catch (error) {
    console.error('Error calculating sanctions risk score:', error);
    findings.push('⚠️ Unable to retrieve sanctions screening data');
    recommendations.push('Verify sanctions screening system is operational');
    return { score: 50, findings, recommendations, riskLevel: 'medium' };
  }
}

/**
 * Integration function to add sanctions to overall compliance risk
 * Use this in your existing riskCalculator.ts assessComplianceRisk function
 */
export async function enhanceComplianceRiskWithSanctions(
  entityId: string,
  entityType: 'supplier' | 'client',
  baseComplianceScore: number,
  baseFindings: string[],
  baseRecommendations: string[]
): Promise<{
  score: number;
  findings: string[];
  recommendations: string[];
}> {
  const sanctionsRisk = await calculateSanctionsRiskScore(entityId, entityType);

  // Weight: 40% base compliance, 60% sanctions (sanctions are critical)
  const combinedScore = (baseComplianceScore * 0.4) + (sanctionsRisk.score * 0.6);

  return {
    score: Math.round(combinedScore),
    findings: [
      ...baseFindings,
      '--- Sanctions Screening ---',
      ...sanctionsRisk.findings
    ],
    recommendations: [
      ...baseRecommendations,
      ...sanctionsRisk.recommendations
    ]
  };
}
