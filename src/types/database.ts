// Extended types for the multi-tenant TPRM system

export type AppRole = 'admin' | 'consultant' | 'client';

export type ClientSize = 'startup' | 'pme' | 'eti' | 'grande_entreprise';

export type SupplierStatus = 'pending' | 'approved' | 'rejected' | 'under_review';

export type NonITCategory = 'logistics' | 'equipment' | 'services' | 'other';

export type IntelligenceSource = 'linkedin' | 'website' | 'news' | 'questionnaire' | 'manual' | 'threat_intel';

export type IntelligenceDataType = 'company_info' | 'security' | 'certifications' | 'news' | 'threat_intel' | 'financial' | 'references';

export type AssessmentType = 'initial' | 'renewal' | 'scope_change';

export type QuestionnaireType = 'onboarding' | 'complementary' | 'it_security' | 'non_it_operational';

export type QuestionnaireStatus = 'pending' | 'in_progress' | 'completed' | 'expired';

export interface Client {
  id: string;
  consultant_id: string;
  name: string;
  industry?: string;
  size?: ClientSize;
  country: string;
  logo_url?: string;
  contact_name?: string;
  contact_email?: string;
  notes?: string;
  service_scenario?: 'full_managed' | 'assisted';
  assigned_consultant_id?: string;
  auth_user_id?: string;
  max_evaluations?: number;
  onboarding_completed?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface Supplier {
  id: string;
  client_id: string;
  name: string;
  website?: string;
  linkedin_url?: string;
  industry?: string;
  country: string;
  size?: ClientSize;
  supplier_type: 'new' | 'existing' | 'referenced';
  status: SupplierStatus;
  is_it_supplier?: boolean;
  non_it_category?: NonITCategory;
  contact_name?: string;
  contact_email?: string;
  last_questionnaire_date?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  // Joined fields
  client?: Client;
}

export interface SupplierIntelligence {
  id: string;
  supplier_id: string;
  source: IntelligenceSource;
  data_type: IntelligenceDataType;
  title?: string;
  content?: string;
  confidence_score?: number;
  collected_at: string;
  expires_at?: string;
  metadata?: Record<string, unknown>;
  url?: string;  // Source URL for the intelligence data
}

export interface SupplierAssessment {
  id: string;
  supplier_id: string;
  assessment_type: AssessmentType;
  
  // IT-specific fields
  has_sensitive_data_access?: boolean;
  has_critical_system_access?: boolean;
  has_iso27001?: boolean;
  has_soc2?: boolean;
  vulnerability_management_score?: number;
  security_policy_score?: number;
  access_management_score?: number;
  encryption_score?: number;
  
  // Common fields
  business_criticality?: 'very_high' | 'high' | 'medium' | 'low';
  dependency_level?: 'mono_supplier' | 'strong' | 'medium' | 'low';
  subcontractor_visibility?: 'known' | 'partial' | 'unknown';
  
  // Non-IT specific fields
  continuity_score?: number;
  insurance_score?: number;
  quality_score?: number;
  delivery_score?: number;
  compliance_score?: number;
  reference_score?: number;
  expertise_score?: number;
  confidentiality_score?: number;
  
  // Attack surface & threat intel
  attack_surface_score?: number;
  threat_intel_score?: number;
  
  // Results
  overall_score?: number;
  criticality_level?: 'very_high' | 'high' | 'medium' | 'low';
  recommendations?: string[];
  
  // Workflow
  status: 'in_progress' | 'completed' | 'pending_questionnaire' | 'approved' | 'rejected' | 'escalated';
  assessed_by?: string;
  assessed_at?: string;
  approved_by?: string;
  approved_at?: string;
  
  created_at: string;
  updated_at: string;
  
  // Joined fields
  supplier?: Supplier;
}

export interface QuestionnaireResponse {
  id: string;
  supplier_id: string;
  assessment_id?: string;
  questionnaire_type: QuestionnaireType;
  responses: Record<string, unknown>;
  submitted_by?: string;
  submitted_at?: string;
  status: QuestionnaireStatus;
  token?: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

export interface RejectedSupplier {
  id: string;
  client_id: string;
  supplier_name: string;
  rejection_reason?: string;
  criticality_level?: 'very_high' | 'high' | 'medium' | 'low';
  assessment_summary?: Record<string, unknown>;
  rejected_by?: string;
  rejected_at: string;
  created_at: string;
}

// Form types for creating/updating
export interface ClientFormData {
  name: string;
  industry?: string;
  size?: ClientSize;
  country: string;
  contact_name?: string;
  contact_email?: string;
  notes?: string;
}

export interface SupplierFormData {
  name: string;
  website?: string;
  linkedin_url?: string;
  industry?: string;
  country: string;
  size?: ClientSize;
  supplier_type: 'new' | 'existing' | 'referenced';
  is_it_supplier?: boolean;
  non_it_category?: NonITCategory;
  contact_name?: string;
  contact_email?: string;
  notes?: string;
}

// Simulated web crawling result
export interface CrawlResult {
  source: IntelligenceSource;
  dataType: IntelligenceDataType;
  title: string;
  content: string;
  confidenceScore: number;
  foundAt: string;
  url?: string;  // Source URL for the data
  severity?: string;  // Severity level (for security incidents)
}

// Enhanced evaluation flow types
export interface ITAssessmentData {
  hasSensitiveDataAccess: boolean;
  hasCriticalSystemAccess: boolean;
  hasIso27001: boolean;
  hasSoc2: boolean;
  vulnerabilityManagementScore: number;
  securityPolicyScore: number;
  accessManagementScore: number;
  encryptionScore: number;
  attackSurfaceScore: number;
  threatIntelScore: number;
}

export interface NonITAssessmentData {
  category: NonITCategory;
  continuityScore: number;
  insuranceScore: number;
  qualityScore: number;
  deliveryScore: number;
  complianceScore: number;
  referenceScore: number;
  expertiseScore: number;
  confidentialityScore: number;
}

export interface CommonAssessmentData {
  businessCriticality: 'very_high' | 'high' | 'medium' | 'low';
  dependencyLevel: 'mono_supplier' | 'strong' | 'medium' | 'low';
  subcontractorVisibility: 'known' | 'partial' | 'unknown';
}

export interface UserSettings {
  id: string;
  user_id: string;
  smtp_host: string;
  smtp_port: number;
  smtp_username?: string;
  smtp_password?: string;
  smtp_from_email?: string;
  smtp_secure: boolean;
  created_at: string;
  updated_at: string;
}
