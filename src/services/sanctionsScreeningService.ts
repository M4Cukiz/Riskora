import { supabase } from 'integrations/supabase/client';
import type {
  ScreeningRequest,
  ScreeningResponse,
  SanctionsMatch,
  ScreeningRiskLevel,
  ScreeningConfig,
  ComplianceReport,
  ScreeningResult
} from '@/types/sanctions';

// Default screening configuration
const DEFAULT_CONFIG: ScreeningConfig = {
  autoScreen: true,
  threshold: 0.6, // 60% similarity threshold
  highRiskPrograms: [
    'RUSSIA-EO14024',
    'GLOMAG',
    'TCO',
    'UKRAINE-EO13662',
    'ILLICIT-DRUGS-EO14059'
  ],
  criticalPrograms: [
    'SDGT',
    'NPWMD',
    'Al-Qaida',
    'DPRK',
    'IRAN',
    'FTO'
  ]
};

/**
 * Normalize name for matching
 */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[,.\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(inc|ltd|llc|corp|corporation|limited|gmbh|s\.?a\.?|co\.?)/gi, '')
    .trim();
}

/**
 * Determine risk level based on program and source
 */
function determineRiskLevel(
  program: string | undefined,
  source: string,
  config: ScreeningConfig = DEFAULT_CONFIG
): ScreeningRiskLevel {
  if (!program || program === '-0-') {
    return 'medium';
  }

  // Check for critical programs
  for (const criticalProgram of config.criticalPrograms) {
    if (program.includes(criticalProgram)) {
      return 'critical';
    }
  }

  // Check for high-risk programs
  for (const highRiskProgram of config.highRiskPrograms) {
    if (program.includes(highRiskProgram)) {
      return 'high';
    }
  }

  // WorldBank debarment is medium risk
  if (source === 'WorldBank_Debarred') {
    return 'medium';
  }

  return 'low';
}

/**
 * Screen an entity against sanctions watchlist
 */
export async function screenEntity(
  request: ScreeningRequest,
  config: ScreeningConfig = DEFAULT_CONFIG
): Promise<ScreeningResponse> {
  try {
    const namesToCheck = [
      request.entityName,
      ...(request.additionalNames || [])
    ];

    const allMatches: SanctionsMatch[] = [];

    // Check each name variant
    for (const name of namesToCheck) {
      const normalizedName = normalizeName(name);

      // Call fuzzy matching function
      const { data: matches, error } = await supabase.rpc('fuzzy_match_sanctions', {
        search_name: normalizedName,
        threshold: config.threshold
      });

      if (error) {
        throw error;
      }

      if (matches && matches.length > 0) {
        // Process matches and add risk level
        const processedMatches = matches.map((match: any) => ({
          ...match,
          risk_level: determineRiskLevel(match.program, match.source, config)
        }));

        allMatches.push(...processedMatches);
      }
    }

    // Sort by similarity score and remove duplicates
    const uniqueMatches = Array.from(
      new Map(allMatches.map(m => [m.id, m])).values()
    ).sort((a, b) => b.similarity_score - a.similarity_score);

    // Determine overall risk level
    const highestRiskLevel = uniqueMatches.length > 0
      ? uniqueMatches.reduce((highest, current) => {
        const riskOrder = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1, 'clear': 0 };
        return riskOrder[current.risk_level] > riskOrder[highest]
          ? current.risk_level
          : highest;
      }, 'clear' as ScreeningRiskLevel)
      : 'clear';

    // Generate recommendations
    const recommendations = generateRecommendations(uniqueMatches, highestRiskLevel);

    // Log screening result (only if entity_id is a valid UUID)
    let screeningLog = null;
    const isValidUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(request.entityId);

    if (isValidUUID) {
      const { data: logData, error: logError } = await supabase.rpc('log_screening', {
        p_entity_id: request.entityId,
        p_entity_type: request.entityType,
        p_entity_name: request.entityName,
        p_matches: uniqueMatches
      });

      if (logError) {
        console.error('Failed to log screening:', logError);
      } else {
        screeningLog = logData;
      }
    }

    return {
      success: true,
      screeningId: screeningLog || '',
      entityName: request.entityName,
      matchFound: uniqueMatches.length > 0,
      riskLevel: highestRiskLevel,
      matches: uniqueMatches,
      totalMatches: uniqueMatches.length,
      recommendations,
      requiresReview: highestRiskLevel === 'critical' || highestRiskLevel === 'high',
      screenedAt: new Date().toISOString()
    };
  } catch (error) {
    console.error('Screening error:', error);
    throw new Error(`Failed to screen entity: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Generate recommendations based on screening results
 */
function generateRecommendations(
  matches: SanctionsMatch[],
  riskLevel: ScreeningRiskLevel
): string[] {
  const recommendations: string[] = [];

  if (matches.length === 0) {
    recommendations.push('No sanctions matches found. Entity cleared for onboarding.');
    return recommendations;
  }

  if (riskLevel === 'critical') {
    recommendations.push('⛔ CRITICAL MATCH: Do not onboard or engage with this entity.');
    recommendations.push('Immediately escalate to compliance officer for review.');
    recommendations.push('Document all findings and retain screening evidence.');
  } else if (riskLevel === 'high') {
    recommendations.push('⚠️ HIGH RISK: Enhanced due diligence required.');
    recommendations.push('Manual review by compliance team mandatory before proceeding.');
    recommendations.push('Verify identity and rule out false positives.');
  } else if (riskLevel === 'medium') {
    recommendations.push('⚡ MEDIUM RISK: Additional verification recommended.');
    recommendations.push('Review match details to determine if false positive.');
    recommendations.push('Consider requesting additional documentation from entity.');
  } else {
    recommendations.push('Low risk match identified. Manual review suggested.');
  }

  // Program-specific recommendations
  const programs = new Set(matches.map(m => m.program).filter(Boolean));

  if (Array.from(programs).some(p => p?.includes('SDGT') || p?.includes('Al-Qaida'))) {
    recommendations.push('🚨 Terrorism-related sanctions detected. Immediate action required.');
  }

  if (Array.from(programs).some(p => p?.includes('NPWMD'))) {
    recommendations.push('☢️ WMD proliferation sanctions detected. Engage legal counsel.');
  }

  if (Array.from(programs).some(p => p?.includes('RUSSIA-EO14024'))) {
    recommendations.push('🇷🇺 Russia-related sanctions. Verify against EU/UK/US restrictions.');
  }

  return recommendations;
}

/**
 * Get screening history for an entity
 */
export async function getEntityScreeningHistory(
  entityId: string,
  entityType: 'supplier' | 'client'
): Promise<ScreeningResult[]> {
  const { data, error } = await supabase
    .from('screening_results')
    .select('*')
    .eq('entity_id', entityId)
    .eq('entity_type', entityType)
    .order('screening_date', { ascending: false });

  if (error) {
    throw error;
  }

  return data || [];
}

/**
 * Mark screening result as false positive
 */
export async function markAsFalsePositive(
  screeningId: string,
  notes?: string
): Promise<void> {
  const { error } = await supabase
    .from('screening_results')
    .update({
      false_positive: true,
      reviewed: true,
      reviewed_at: new Date().toISOString(),
      notes
    })
    .eq('id', screeningId);

  if (error) {
    throw error;
  }
}

/**
 * Get compliance report
 */
export async function getComplianceReport(
  startDate: string,
  endDate: string
): Promise<ComplianceReport> {
  const { data: screenings, error } = await supabase
    .from('screening_results')
    .select('*')
    .gte('screening_date', startDate)
    .lte('screening_date', endDate);

  if (error) {
    throw error;
  }

  if (!screenings) {
    throw new Error('No screening data found');
  }

  // Aggregate data
  const totalScreenings = screenings.length;
  const matchesFound = screenings.filter(s => s.match_found).length;
  const criticalMatches = screenings.filter(s => s.risk_level === 'critical').length;
  const highRiskMatches = screenings.filter(s => s.risk_level === 'high').length;
  const pendingReviews = screenings.filter(s => !s.reviewed && s.match_found).length;
  const resolvedMatches = screenings.filter(s => s.reviewed).length;

  // By source
  const bySource: any = {
    OFAC_SDN: 0,
    EU_FSF: 0,
    UN_Consolidated: 0,
    WorldBank_Debarred: 0
  };

  // By risk level
  const byRiskLevel: any = {
    critical: criticalMatches,
    high: highRiskMatches,
    medium: screenings.filter(s => s.risk_level === 'medium').length,
    low: screenings.filter(s => s.risk_level === 'low').length,
    clear: screenings.filter(s => s.risk_level === 'clear').length
  };

  // Count sources and programs
  const programCounts: Record<string, number> = {};

  screenings.forEach(screening => {
    if (screening.matches && Array.isArray(screening.matches)) {
      screening.matches.forEach((match: any) => {
        if (match.source) {
          bySource[match.source] = (bySource[match.source] || 0) + 1;
        }
        if (match.program && match.program !== '-0-') {
          programCounts[match.program] = (programCounts[match.program] || 0) + 1;
        }
      });
    }
  });

  const topPrograms = Object.entries(programCounts)
    .map(([program, count]) => ({ program, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    period: {
      start: startDate,
      end: endDate
    },
    totalScreenings,
    matchesFound,
    criticalMatches,
    highRiskMatches,
    pendingReviews,
    resolvedMatches,
    bySource,
    byRiskLevel,
    topPrograms
  };
}

/**
 * Batch screen multiple entities
 */
export async function batchScreenEntities(
  requests: ScreeningRequest[],
  config?: ScreeningConfig
): Promise<ScreeningResponse[]> {
  const results: ScreeningResponse[] = [];

  for (const request of requests) {
    try {
      const result = await screenEntity(request, config);
      results.push(result);
    } catch (error) {
      console.error(`Failed to screen ${request.entityName}:`, error);
      results.push({
        success: false,
        screeningId: '',
        entityName: request.entityName,
        matchFound: false,
        riskLevel: 'clear',
        matches: [],
        totalMatches: 0,
        recommendations: ['Screening failed - manual review required'],
        requiresReview: true,
        screenedAt: new Date().toISOString()
      });
    }
  }

  return results;
}
