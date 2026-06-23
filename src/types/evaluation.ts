// ============================================
// TPRM Evaluation Types - Riskora
// ============================================

// Supplier Types
export type SupplierScenario = 'new' | 'referenced' | 'existing';
export type SupplierSector = 'it' | 'non-it';

// Criticality Levels
export type CriticalityLevel = 'critical' | 'high' | 'medium' | 'low' | 'very_high';

// Risk Categories (for legacy riskCalculator)
export type RiskCategory =
  | 'operational'
  | 'financial'
  | 'compliance'
  | 'technological'
  | 'geopolitical'
  | 'reputational';

// Risk Assessment (for legacy riskCalculator)
export interface RiskAssessment {
  category: RiskCategory;
  score: number;
  weight: number;
  findings: string[];
  recommendations: string[];
}

// Legacy Risk Data Types
export interface OperationalRiskData {
  businessContinuityScore: number;
  performanceReliabilityScore: number;
  capacityScalabilityScore: number;
  incidentResponseScore: number;
  findings: string[];
}

export interface FinancialRiskData {
  financialStabilityScore: number;
  insuranceCoverageScore: number;
  paymentHistoryScore: number;
  sanctionsExposureScore: number;
  findings: string[];
}

export interface ComplianceRiskData {
  regulatoryComplianceScore: number;
  policyAdherenceScore: number;
  auditTrailScore: number;
  contractComplianceScore: number;
  dataPrivacyScore: number;
  contractClausesScore: number;
  auditFindingsScore: number;
  findings: string[];
}

export interface TechnologicalRiskData {
  securityPostureScore: number;
  infrastructureScore: number;
  dataProtectionScore: number;
  innovationScore: number;
  cybersecurityScore: number;
  infrastructureResilienceScore: number;
  technologyMaturityScore: number;
  findings: string[];
}

export interface GeopoliticalRiskData {
  countryRiskScore: number;
  politicalStabilityScore: number;
  sanctionsRiskScore: number;
  supplyChainRiskScore: number;
  tradeRelationsScore: number;
  findings: string[];
}

export interface ReputationalRiskData {
  brandPerceptionScore: number;
  mediaExposureScore: number;
  customerSatisfactionScore: number;
  ethicsComplianceScore: number;
  referenceChecksScore: number;
  incidentHistoryScore: number;
  transparencyScore: number;
  stakeholderFeedbackScore: number;
  findings: string[];
}

// RiskScore interface for legacy systems
export interface RiskScore {
  overallScore: number;
  criticalityLevel: CriticalityLevel;
  breakdown: Array<{ category: string; score: number; weight: number }>;
  recommendations: string[];
  recommendedActions: string[];
  monitoringFrequency: 'monthly' | 'quarterly' | 'annually';
  mitigationPriority: 'low' | 'medium' | 'high' | 'critical';
}

// Evaluation Flow Steps (6 steps)
export type EvaluationStep =
  | 'service-selection'          // Step 1: Select sub-service type + details
  | 'document-upload'            // Step 2: Upload required documents
  | 'questionnaire'              // Step 3: Answer questionnaire
  | 'criticality-assessment'     // Step 4: Criticality evaluation
  | 'risk-scoring'               // Step 5: Calculate risk score
  | 'validation'                 // Step 6: Final validation
  | 'completed';                 // Evaluation complete

// ============================================
// Service Types
// ============================================

// IT Sub-Services
export type ITServiceType =
  | 'cloud_saas'                 // SaaS - Software as a Service
  | 'cloud_iaas'                 // IaaS - Infrastructure as a Service
  | 'cloud_paas'                 // PaaS - Platform as a Service
  | 'software_development'       // Custom software development
  | 'software_maintenance'       // Software maintenance & support
  | 'managed_services'           // Managed IT services
  | 'cybersecurity'              // Security services
  | 'data_processing'            // Data processing & analytics
  | 'network_telecom'            // Network & telecommunications
  | 'it_consulting'              // IT consulting
  | 'hardware_support'           // Hardware maintenance
  | 'hosting'                    // Web/App hosting
  | 'backup_recovery'            // Backup & disaster recovery
  | 'other_it';                  // Other IT services

// Non-IT Sub-Services
export type NonITServiceType =
  | 'logistics_transport'        // Logistics & transport
  | 'warehousing'                // Warehousing & storage
  | 'facilities_cleaning'        // Cleaning services
  | 'facilities_security'        // Physical security
  | 'facilities_maintenance'     // Building maintenance
  | 'legal_services'             // Legal services
  | 'accounting_audit'           // Accounting & audit
  | 'consulting_general'         // General consulting
  | 'manufacturing'              // Manufacturing & production
  | 'marketing_pr'               // Marketing & PR
  | 'hr_recruitment'             // HR & recruitment
  | 'training'                   // Training services
  | 'financial_banking'          // Banking services
  | 'insurance'                  // Insurance services
  | 'raw_materials'              // Raw materials supply
  | 'equipment_rental'           // Equipment rental
  | 'catering'                   // Catering services
  | 'other_non_it';              // Other non-IT services

export type ServiceType = ITServiceType | NonITServiceType;

// Service Selection Information
export interface ServiceSelectionInfo {
  serviceType: ServiceType | null;
  serviceDescription: string;
  contractValue?: number;
  contractDuration?: number; // in months
  serviceStartDate?: string;
  renewalDate?: string;
  // IT-specific
  numberOfUsers?: number;
  dataVolumeHandled?: 'minimal' | 'low' | 'medium' | 'high' | 'very_high';
  systemsConcerned?: string[];
  // General
  geographicScope?: 'local' | 'national' | 'european' | 'international';
  additionalNotes?: string;
}

// ============================================
// Business Impact Assessment
// ============================================
export interface BusinessImpactAssessment {
  // Is the supplier essential to business continuity?
  essentialToContinuity: boolean | null;
  essentialToContinuityDetails?: string;

  // Would interruption stop operations?
  interruptionStopsOperations: boolean | null;
  interruptionImpactLevel: 'total' | 'major' | 'moderate' | 'minor' | null;

  // Financial impact
  financialImpactLevel: 'critical' | 'high' | 'medium' | 'low' | null;
  financialImpactPerDay?: number;
  estimatedFinancialImpact?: string;

  // Revenue dependency
  revenueDependencyPercent?: number;

  // Affected processes
  affectedProcesses?: string[];
}

// ============================================
// Data Access Assessment
// ============================================
export interface DataAccessAssessment {
  // Customer data
  accessToCustomerData: boolean | null;
  customerDataTypes: ('personal' | 'contact' | 'financial' | 'behavioral' | 'health')[];
  customerDataVolume: 'high' | 'medium' | 'low' | null;

  // Financial data
  accessToFinancialData: boolean | null;
  financialDataTypes: ('transactions' | 'accounts' | 'reports' | 'forecasts' | 'payroll')[];

  // Confidential/strategic data
  accessToConfidentialData: boolean | null;
  confidentialDataTypes: ('strategy' | 'intellectual_property' | 'trade_secrets' | 'contracts' | 'hr_data')[];

  // Data sensitivity level
  dataSensitivityLevel: 'public' | 'internal' | 'confidential' | 'highly_confidential' | null;

  // Data volume accessed
  dataVolumeAccessed: 'minimal' | 'limited' | 'significant' | 'extensive' | null;

  // Data processing
  dataProcessingLocation: 'internal' | 'supplier_premises' | 'cloud' | 'unknown' | null;
  crossBorderDataTransfer: boolean | null;
  dataRetentionPeriod?: string;
}

// ============================================
// System Access Assessment
// ============================================
export interface SystemAccessAssessment {
  // Network access
  hasNetworkAccess: boolean | null;
  networkAccessType: ('lan' | 'vpn' | 'internet_only' | 'dedicated_link')[];

  // VPN access
  hasVpnAccess: boolean | null;
  vpnAccessLevel: 'full' | 'restricted' | 'specific_resources' | null;

  // System integration
  hasSystemIntegration: boolean | null;
  hasApiIntegration: boolean | null;
  integrationTypes: ('api' | 'erp' | 'crm' | 'database' | 'file_transfer' | 'messaging')[];

  // Access privileges
  hasAdminAccess: boolean | null;
  accessToProductionSystems: boolean | null;
  remoteAccessEnabled: boolean | null;

  // Access level
  accessLevel: 'none' | 'read_only' | 'limited_write' | 'full_access' | null;
}

// ============================================
// Operational Dependency Assessment
// ============================================
export interface OperationalDependencyAssessment {
  // Alternatives availability
  alternativesAvailable: boolean | null;
  hasAlternatives: boolean | null;
  numberOfAlternatives: number | null;
  alternativesDetails?: string;

  // Replacement time
  replacementTimeWeeks: number | null;
  replacementTimeframe: 'immediate' | 'short' | 'medium' | 'long' | null;
  replacementComplexity: 'very_high' | 'high' | 'medium' | 'low' | null;

  // Single-source dependency
  isSingleSourceSupplier: boolean | null;
  singleSourceJustification?: string;

  // Contract details
  contractDurationMonths?: number;
  contractualCommitment: 'none' | 'short_term' | 'medium_term' | 'long_term' | null;
  exitClauseExists: boolean | null;
  transitionPlanExists: boolean | null;
}

// ============================================
// Regulatory & Compliance Assessment
// ============================================
export interface RegulatoryComplianceAssessment {
  // Applicable regulations
  applicableRegulations: string[];
  otherRegulations?: string;

  // Compliance requirement
  complianceRequired: boolean | null;

  // Supplier certifications
  supplierCertifications: string[];
  certificationsVerified: boolean | null;

  // Legal impact
  legalImpactInCaseOfIncident: 'critical' | 'high' | 'medium' | 'low' | null;
  legalImpactLevel: 'none' | 'low' | 'medium' | 'high' | 'critical' | null;
  potentialPenalties?: string;

  // Audit rights
  auditRightsInContract: boolean | null;
  lastAuditDate?: string;
  auditFindings?: string;
}

// ============================================
// Questionnaire Response
// ============================================
export interface QuestionnaireQuestion {
  id: string;
  category: string;
  subCategory?: string; // Optional subcategory for grouping
  question: string;
  questionFr: string;
  type: 'boolean' | 'select' | 'multi-select' | 'text' | 'textarea' | 'number' | 'date';
  options?: { value: string; label: string; labelFr: string; riskScore?: number }[];
  required: boolean;
  forSupplierTypes: SupplierScenario[];
  forSectors: SupplierSector[];
  forServiceTypes?: ServiceType[]; // Optional - if not specified, applies to all services in the sector
  riskWeight: number; // 1-5
  helpText?: string;
  helpTextFr?: string;
  description?: string;
  descriptionFr?: string;
  // Priority level for questionnaire length optimization
  priority?: 'essential' | 'standard' | 'comprehensive'; // essential = always shown, standard = for new/referenced, comprehensive = only for new
}

export interface QuestionnaireResponse {
  questionId: string;
  answer: string | boolean | string[];
  answeredBy: string; // Can be evaluatorId or 'supplier' or 'auto'
  answeredAt: string;
  confidence?: 'high' | 'medium' | 'low';
  sourceDocument?: string;
  notes?: string;
  evidenceFiles?: EvidenceFile[]; // New field for evidence uploads
  consultantValidation?: ConsultantValidation; // New field for consultant review
}

// Evidence file interface for questionnaire responses
export interface EvidenceFile {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  uploadedAt: string;
  uploadedBy: string;
  url?: string; // For stored files
  file?: File; // For newly uploaded files
}

// Consultant validation interface
export interface ConsultantValidation {
  validatedBy: string;
  validatedAt: string;
  status: 'approved' | 'rejected' | 'pending_review';
  comments?: string;
  riskAssessment?: 'low' | 'medium' | 'high' | 'critical';
}

// ============================================
// Document Requirements
// ============================================
export interface RequiredDocument {
  id: string;
  name: string;
  nameFr: string;
  description: string;
  descriptionFr: string;
  mandatory: boolean;
  forSupplierTypes: SupplierScenario[];
  forSectors: SupplierSector[];
  forCriticalityLevels: CriticalityLevel[];
  category?: string;
}

export interface CollectedDocument {
  documentId: string;
  fileName: string;
  uploadedAt: string;
  uploadedBy?: string;
  fileSize?: number;
  fileType?: string;
  expiryDate?: string;
  verified: boolean;
  verifiedBy?: string;
  notes?: string;
}

// ============================================
// Criticality Score
// ============================================
export interface CriticalityScore {
  // Individual dimension scores
  dimensionScores: {
    businessImpact: number;       // 0-100
    dataAccess: number;           // 0-100
    systemAccess: number;         // 0-100
    operationalDependency: number; // 0-100
    regulatoryCompliance: number;  // 0-100
  };

  overallScore: number;             // 0-100
  criticalityLevel: CriticalityLevel;

  riskFactors: string[];
  mitigatingFactors: string[];
  recommendations: string[];
}

// ============================================
// Confidence Score
// ============================================
export interface ConfidenceScore {
  level: 'high' | 'medium' | 'low' | 'very_low';
  score: number;       // 0-100
  factors: string[];
}

// ============================================
// Composite Risk Score (aggregated from all sources)
// ============================================
export interface CompositeRiskScore {
  overallScore: number;              // 0-100 (100 = lowest risk / safest)
  criticalityLevel: CriticalityLevel;
  pillarScores: {
    questionnaireMaturity: number;   // 0-100
    criticalityExposure: number;     // 0-100
    documentCompliance: number;      // 0-100
    sanctionsIntelligence: number;   // 0-100
  };
  pillarWeights: {
    questionnaireMaturity: number;
    criticalityExposure: number;
    documentCompliance: number;
    sanctionsIntelligence: number;
  };
  categoryBreakdown: Record<string, { score: number; answeredCount: number; totalCount: number }>;
  findings: string[];
  recommendations: string[];
  mitigationPriority: 'low' | 'medium' | 'high' | 'critical';
  monitoringFrequency: 'monthly' | 'quarterly' | 'semi-annually' | 'annually';
  dataCompleteness: number;          // 0-100 — how much data was available
  confidence: ConfidenceScore;       // How reliable is this score?

  // Inherent vs. Residual risk (populated when remediation data exists)
  residualScore?: number;            // 0-100 — score after mitigations applied
  mitigationEffect?: number;         // Points gained from resolved remediation actions
}

// ============================================
// Main Evaluation Data Structure
// ============================================
export interface EvaluationData {
  // Metadata
  id: string;
  supplierId: string;
  clientId: string;
  evaluatorId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  status: 'draft' | 'in_progress' | 'pending_supplier' | 'completed' | 'archived';

  // Display names (for UI and PDF)
  supplierName: string;
  clientName: string;
  consultantName: string;

  // Supplier info (loaded from supplier data)
  supplierScenario: SupplierScenario | null;
  supplierSector: SupplierSector | null;  // Determined at supplier creation

  // Step 1: Service Selection
  serviceSelection: ServiceSelectionInfo;

  // Step 2: Documents
  collectedDocuments: CollectedDocument[];
  missingDocuments: string[]; // Document IDs

  // Step 3: Questionnaire
  questionnaireResponses: QuestionnaireResponse[];
  unansweredQuestions: string[]; // Question IDs

  // Step 4: Criticality Assessment
  businessImpact: BusinessImpactAssessment;
  dataAccess: DataAccessAssessment;
  systemAccess: SystemAccessAssessment;
  operationalDependency: OperationalDependencyAssessment;
  regulatoryCompliance: RegulatoryComplianceAssessment;

  // Step 5: Risk Scoring
  criticalityScore: CriticalityScore | null;
  compositeRiskScore: CompositeRiskScore | null;

  // Step 6: Validation
  reviewNotes: string;
  reviewedBy?: string;
  reviewedAt?: string;
  approved: boolean | null;
  approvalNotes?: string;
}

// ============================================
// Evaluation Context State
// ============================================
export interface EvaluationContextState {
  currentStep: EvaluationStep;
  evaluationData: EvaluationData;
  isLoading: boolean;
  isSaving: boolean;
  errors: Record<string, string>;
}

// ============================================
// Initial/Default Values
// ============================================

export const initialServiceSelection: ServiceSelectionInfo = {
  serviceType: null,
  serviceDescription: '',
  geographicScope: 'local',
};

export const initialBusinessImpact: BusinessImpactAssessment = {
  essentialToContinuity: null,
  interruptionStopsOperations: null,
  interruptionImpactLevel: null,
  financialImpactLevel: null,
  affectedProcesses: [],
};

export const initialDataAccess: DataAccessAssessment = {
  accessToCustomerData: null,
  customerDataTypes: [],
  customerDataVolume: null,
  accessToFinancialData: null,
  financialDataTypes: [],
  accessToConfidentialData: null,
  confidentialDataTypes: [],
  dataSensitivityLevel: null,
  dataVolumeAccessed: null,
  dataProcessingLocation: null,
  crossBorderDataTransfer: null,
};

export const initialSystemAccess: SystemAccessAssessment = {
  hasNetworkAccess: null,
  networkAccessType: [],
  hasVpnAccess: null,
  vpnAccessLevel: null,
  hasSystemIntegration: null,
  hasApiIntegration: null,
  integrationTypes: [],
  hasAdminAccess: null,
  accessToProductionSystems: null,
  remoteAccessEnabled: null,
  accessLevel: null,
};

export const initialOperationalDependency: OperationalDependencyAssessment = {
  alternativesAvailable: null,
  hasAlternatives: null,
  numberOfAlternatives: null,
  replacementTimeWeeks: null,
  replacementTimeframe: null,
  replacementComplexity: null,
  isSingleSourceSupplier: null,
  contractualCommitment: null,
  exitClauseExists: null,
  transitionPlanExists: null,
};

export const initialRegulatoryCompliance: RegulatoryComplianceAssessment = {
  applicableRegulations: [],
  complianceRequired: null,
  supplierCertifications: [],
  certificationsVerified: null,
  legalImpactInCaseOfIncident: null,
  legalImpactLevel: null,
  auditRightsInContract: null,
};

export const createInitialEvaluationData = (
  supplierId: string,
  clientId: string,
  userId: string,
  supplierSector?: SupplierSector,
  supplierScenario?: SupplierScenario,
  supplierName?: string,
  clientName?: string,
  consultantName?: string
): EvaluationData => ({
  id: crypto.randomUUID(),
  supplierId,
  clientId,
  evaluatorId: userId,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  createdBy: userId,
  status: 'draft',

  // Display names
  supplierName: supplierName || 'Fournisseur',
  clientName: clientName || 'Client',
  consultantName: consultantName || 'Consultant',

  supplierScenario: supplierScenario || null,
  supplierSector: supplierSector || null,

  // Step 1: Service Selection
  serviceSelection: initialServiceSelection,

  // Step 2: Documents
  collectedDocuments: [],
  missingDocuments: [],

  // Step 3: Questionnaire
  questionnaireResponses: [],
  unansweredQuestions: [],

  // Step 4: Criticality Assessment
  businessImpact: initialBusinessImpact,
  dataAccess: initialDataAccess,
  systemAccess: initialSystemAccess,
  operationalDependency: initialOperationalDependency,
  regulatoryCompliance: initialRegulatoryCompliance,

  // Step 5: Risk Scoring
  criticalityScore: null,
  compositeRiskScore: null,

  // Step 6: Validation
  reviewNotes: '',
  approved: null,
});
