// Types for sanctions screening and compliance

export type SanctionsSource = 'OFAC_SDN' | 'EU_FSF' | 'UN_Consolidated' | 'WorldBank_Debarred';

export type ListType = 'sanctions' | 'debarment';

export type EntityType = 'individual' | 'vessel' | 'aircraft' | 'Entity' | '-0-';

export type ScreeningRiskLevel = 'critical' | 'high' | 'medium' | 'low' | 'clear';

export type AdverseMediaSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface SanctionsWatchlistEntry {
  id: string;
  source: SanctionsSource;
  list_type: ListType;
  name: string;
  name_normalized: string;
  country?: string;
  entity_type?: EntityType;
  program?: string;
  raw_id?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SanctionsMatch {
  id: string;
  name: string;
  name_normalized: string;
  source: SanctionsSource;
  list_type: ListType;
  program?: string;
  country?: string;
  entity_type?: EntityType;
  similarity_score: number;
  risk_level: ScreeningRiskLevel;
}

export interface ScreeningResult {
  id: string;
  entity_id: string;
  entity_type: 'supplier' | 'client';
  entity_name: string;
  screened_by: string;
  screening_date: string;
  match_found: boolean;
  risk_level: ScreeningRiskLevel;
  matches: SanctionsMatch[];
  false_positive: boolean;
  reviewed: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
  notes?: string;
  created_at: string;
}

export interface AdverseMedia {
  id: string;
  entity_id: string;
  entity_type: 'supplier' | 'client';
  entity_name: string;
  source_url?: string;
  headline: string;
  content?: string;
  severity: AdverseMediaSeverity;
  published_at?: string;
  detected_at: string;
  resolved: boolean;
  created_at: string;
}

export interface ScreeningConfig {
  autoScreen: boolean;
  threshold: number; // Similarity threshold (0-1)
  excludeSources?: SanctionsSource[];
  highRiskPrograms: string[];
  criticalPrograms: string[];
}

export interface ScreeningRequest {
  entityId: string;
  entityType: 'supplier' | 'client';
  entityName: string;
  country?: string;
  additionalNames?: string[]; // Aliases, previous names, etc.
}

export interface ScreeningResponse {
  success: boolean;
  screeningId: string;
  entityName: string;
  matchFound: boolean;
  riskLevel: ScreeningRiskLevel;
  matches: SanctionsMatch[];
  totalMatches: number;
  recommendations: string[];
  requiresReview: boolean;
  screenedAt: string;
}

export interface ComplianceReport {
  period: {
    start: string;
    end: string;
  };
  totalScreenings: number;
  matchesFound: number;
  criticalMatches: number;
  highRiskMatches: number;
  pendingReviews: number;
  resolvedMatches: number;
  bySource: Record<SanctionsSource, number>;
  byRiskLevel: Record<ScreeningRiskLevel, number>;
  topPrograms: Array<{ program: string; count: number }>;
}
