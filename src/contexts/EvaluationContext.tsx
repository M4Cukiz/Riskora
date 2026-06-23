import React, { createContext, useContext, useState, useCallback, ReactNode, useRef } from 'react';
import {
  EvaluationStep,
  EvaluationData,
  EvaluationContextState,
  createInitialEvaluationData,
  SupplierScenario,
  SupplierSector,
  ServiceSelectionInfo,
  BusinessImpactAssessment,
  DataAccessAssessment,
  SystemAccessAssessment,
  OperationalDependencyAssessment,
  RegulatoryComplianceAssessment,
  QuestionnaireResponse,
  CollectedDocument,
  CriticalityScore,
} from '@/types/evaluation';
import { calculateCriticalityScore } from '@/services/criticalityCalculator';
import { computeCompositeRiskScore } from '@/services/riskCalculator';
import { getQuestionsForSupplier, getRequiredDocumentsForSupplier } from '@/data/questionnaire-bank';
import { upsertEvaluation, loadEvaluation, loadCompletedEvaluation, generateSupplierToken, completeEvaluation, SavedEvaluation } from '@/services/evaluationService';

// ============================================
// CONTEXT TYPE DEFINITION
// ============================================

interface EvaluationContextType {
  // State
  state: EvaluationContextState;

  // Navigation
  currentStep: EvaluationStep;
  setCurrentStep: (step: EvaluationStep) => void;
  goToNextStep: () => void;
  goToPreviousStep: () => void;
  canGoNext: () => boolean;
  canGoPrevious: () => boolean;

  // Initialization
  initializeEvaluation: (
    supplierId: string,
    clientId: string,
    userId: string,
    supplierSector: SupplierSector,
    supplierScenario: SupplierScenario,
    supplierName?: string,
    clientName?: string,
    consultantName?: string
  ) => void;
  loadExistingEvaluation: (supplierId: string) => Promise<boolean>;
  resetEvaluation: () => void;

  // Step 1: Service Selection
  updateServiceSelection: (info: Partial<ServiceSelectionInfo>) => void;

  // Step 2: Documents
  getRequiredDocuments: () => ReturnType<typeof getRequiredDocumentsForSupplier>;
  addCollectedDocument: (document: CollectedDocument) => void;
  removeCollectedDocument: (documentId: string) => void;
  getMissingDocuments: () => string[];

  // Step 3: Questionnaire
  getApplicableQuestions: () => ReturnType<typeof getQuestionsForSupplier>;
  addQuestionnaireResponse: (response: QuestionnaireResponse) => void;
  getUnansweredQuestions: () => string[];

  // Step 4: Criticality Assessment
  updateBusinessImpact: (data: Partial<BusinessImpactAssessment>) => void;
  updateDataAccess: (data: Partial<DataAccessAssessment>) => void;
  updateSystemAccess: (data: Partial<SystemAccessAssessment>) => void;
  updateOperationalDependency: (data: Partial<OperationalDependencyAssessment>) => void;
  updateRegulatoryCompliance: (data: Partial<RegulatoryComplianceAssessment>) => void;

  // Step 5: Risk Scoring
  calculateAndSetCriticalityScore: () => CriticalityScore | null;

  // Step 6: Validation
  updateReviewNotes: (notes: string) => void;
  approveEvaluation: (approved: boolean, notes?: string) => void;

  // Token generation for supplier portal
  generateToken: () => Promise<{ token: string; url: string } | null>;
  evaluationDbId: string | null;
  isSaving: boolean;

  // Read-only mode (for viewing completed evaluations)
  isReadOnly: boolean;

  // Utility
  getEvaluationProgress: () => number;
  isStepComplete: (step: EvaluationStep) => boolean;
  getEvaluationData: () => EvaluationData;
}

// ============================================
// STEP ORDER DEFINITION (6 Steps)
// ============================================

const STEP_ORDER: EvaluationStep[] = [
  'service-selection',       // Step 1: Select sub-service type
  'document-upload',         // Step 2: Upload documents
  'questionnaire',           // Step 3: Answer questionnaire
  'criticality-assessment',  // Step 4: Criticality evaluation
  'risk-scoring',            // Step 5: Risk score
  'validation',              // Step 6: Final validation
  'completed',
];

// ============================================
// STEP INFO FOR UI
// ============================================

export const STEP_INFO: Record<EvaluationStep, { title: string; description: string }> = {
  'service-selection': {
    title: 'Type de Service',
    description: 'Sélectionnez le type de service fourni',
  },
  'document-upload': {
    title: 'Documents',
    description: 'Téléchargez les documents requis',
  },
  'questionnaire': {
    title: 'Questionnaire',
    description: 'Répondez aux questions d\'évaluation',
  },
  'criticality-assessment': {
    title: 'Criticité',
    description: 'Évaluez l\'impact et la dépendance',
  },
  'risk-scoring': {
    title: 'Score de Risque',
    description: 'Visualisez le score de risque calculé',
  },
  'validation': {
    title: 'Validation',
    description: 'Validez et finalisez l\'évaluation',
  },
  'completed': {
    title: 'Terminé',
    description: 'Évaluation terminée',
  },
};

// ============================================
// CONTEXT CREATION
// ============================================

const EvaluationContext = createContext<EvaluationContextType | undefined>(undefined);

// ============================================
// PROVIDER COMPONENT
// ============================================

interface EvaluationProviderProps {
  children: ReactNode;
}

export function EvaluationProvider({ children }: EvaluationProviderProps) {
  const [state, setState] = useState<EvaluationContextState>({
    currentStep: 'service-selection',
    evaluationData: createInitialEvaluationData('', '', ''),
    isLoading: false,
    isSaving: false,
    errors: {},
  });

  // Track the DB row id so we always upsert correctly
  const [evaluationDbId, setEvaluationDbId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(false);

  // Debounce timer ref
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ============================================
  // INTERNAL: debounced auto-save
  // ============================================
  const scheduleSave = useCallback((data: EvaluationData, step: EvaluationStep) => {
    if (isReadOnly) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      setIsSaving(true);
      const id = await upsertEvaluation(data, step);
      if (id) setEvaluationDbId(id);
      setIsSaving(false);
    }, 800); // 800 ms debounce
  }, [isReadOnly]);

  // ============================================
  // NAVIGATION
  // ============================================

  const setCurrentStep = useCallback((step: EvaluationStep) => {
    setState(prev => ({ ...prev, currentStep: step }));
  }, []);

  const goToNextStep = useCallback(() => {
    setState(prev => {
      const currentIndex = STEP_ORDER.indexOf(prev.currentStep);
      if (currentIndex >= STEP_ORDER.length - 1) return prev;

      let nextIndex = currentIndex + 1;
      const isITSupplier = prev.evaluationData.supplierSector === 'it';
      if (isITSupplier && STEP_ORDER[nextIndex] === 'document-upload') {
        nextIndex += 1;
      }

      const nextStep = STEP_ORDER[Math.min(nextIndex, STEP_ORDER.length - 1)];
      // Schedule save with the new step
      scheduleSave(prev.evaluationData, nextStep);

      return { ...prev, currentStep: nextStep };
    });
  }, [scheduleSave]);

  const goToPreviousStep = useCallback(() => {
    setState(prev => {
      const currentIndex = STEP_ORDER.indexOf(prev.currentStep);
      if (currentIndex <= 0) return prev;

      let prevIndex = currentIndex - 1;
      const isITSupplier = prev.evaluationData.supplierSector === 'it';
      if (isITSupplier && STEP_ORDER[prevIndex] === 'document-upload') {
        prevIndex -= 1;
      }

      const prevStep = STEP_ORDER[Math.max(prevIndex, 0)];
      scheduleSave(prev.evaluationData, prevStep);

      return { ...prev, currentStep: prevStep };
    });
  }, [scheduleSave]);

  const canGoNext = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(state.currentStep);
    if (currentIndex >= STEP_ORDER.length - 1) return false;
    const isITSupplier = state.evaluationData.supplierSector === 'it';
    const nextIndex = currentIndex + 1;
    if (isITSupplier && STEP_ORDER[nextIndex] === 'document-upload') {
      return nextIndex + 1 < STEP_ORDER.length;
    }
    return currentIndex < STEP_ORDER.length - 1;
  }, [state.currentStep, state.evaluationData.supplierSector]);

  const canGoPrevious = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(state.currentStep);
    return currentIndex > 0;
  }, [state.currentStep]);

  // ============================================
  // INITIALIZATION
  // ============================================

  const initializeEvaluation = useCallback(
    (
      supplierId: string,
      clientId: string,
      userId: string,
      supplierSector: SupplierSector,
      supplierScenario: SupplierScenario,
      supplierName?: string,
      clientName?: string,
      consultantName?: string
    ) => {
      const newData = createInitialEvaluationData(
        supplierId,
        clientId,
        userId,
        supplierSector,
        supplierScenario,
        supplierName,
        clientName,
        consultantName
      );
      setState({
        currentStep: 'service-selection',
        evaluationData: newData,
        isLoading: false,
        isSaving: false,
        errors: {},
      });
      // Immediately create a row so we have an ID
      upsertEvaluation(newData, 'service-selection').then(id => {
        if (id) setEvaluationDbId(id);
      });
    },
    []
  );

  // ============================================
  // LOAD EXISTING EVALUATION (resume)
  // ============================================
  const loadExistingEvaluation = useCallback(async (supplierId: string): Promise<boolean> => {
    // First try to load an in-progress evaluation
    const saved: SavedEvaluation | null = await loadEvaluation(supplierId);
    if (saved) {
      setEvaluationDbId(saved.id);
      setIsReadOnly(false);
      setState({
        currentStep: saved.current_step,
        evaluationData: saved.evaluation_data,
        isLoading: false,
        isSaving: false,
        errors: {},
      });
      return true;
    }

    // Fall back to completed/approved/rejected evaluation (read-only)
    const completed = await loadCompletedEvaluation(supplierId);
    if (completed) {
      setEvaluationDbId(completed.id);
      setIsReadOnly(true);
      setState({
        currentStep: 'completed',
        evaluationData: completed.evaluation_data,
        isLoading: false,
        isSaving: false,
        errors: {},
      });
      return true;
    }

    return false;
  }, []);

  const resetEvaluation = useCallback(() => {
    setState({
      currentStep: 'service-selection',
      evaluationData: createInitialEvaluationData('', '', ''),
      isLoading: false,
      isSaving: false,
      errors: {},
    });
  }, []);

  // ============================================
  // STEP 1: SERVICE SELECTION
  // ============================================

  const updateServiceSelection = useCallback((info: Partial<ServiceSelectionInfo>) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        serviceSelection: {
          ...prev.evaluationData.serviceSelection,
          ...info,
        },
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  // ============================================
  // STEP 2: DOCUMENTS
  // ============================================

  const getRequiredDocuments = useCallback(() => {
    const { supplierScenario, supplierSector, criticalityScore } = state.evaluationData;
    if (!supplierScenario || !supplierSector) return [];
    const level = criticalityScore?.criticalityLevel || 'medium';
    return getRequiredDocumentsForSupplier(supplierScenario, supplierSector, level);
  }, [
    state.evaluationData.supplierScenario,
    state.evaluationData.supplierSector,
    state.evaluationData.criticalityScore,
  ]);

  const addCollectedDocument = useCallback((document: CollectedDocument) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        collectedDocuments: [...prev.evaluationData.collectedDocuments, document],
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const removeCollectedDocument = useCallback((documentId: string) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        collectedDocuments: prev.evaluationData.collectedDocuments.filter(
          d => d.documentId !== documentId
        ),
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const getMissingDocuments = useCallback(() => {
    const required = getRequiredDocuments().filter(d => d.mandatory);
    const collectedIds = state.evaluationData.collectedDocuments.map(d => d.documentId);
    return required
      .filter(d => !collectedIds.includes(d.id))
      .map(d => d.id);
  }, [getRequiredDocuments, state.evaluationData.collectedDocuments]);

  // ============================================
  // STEP 3: QUESTIONNAIRE
  // ============================================

  const getApplicableQuestions = useCallback(() => {
    const { supplierScenario, supplierSector, serviceSelection } = state.evaluationData;
    if (!supplierScenario || !supplierSector) return [];

    // Pass the selected service type for personalized questions
    const serviceType = serviceSelection?.serviceType || null;
    return getQuestionsForSupplier(supplierScenario, supplierSector, serviceType);
  }, [state.evaluationData.supplierScenario, state.evaluationData.supplierSector, state.evaluationData.serviceSelection]);

  const addQuestionnaireResponse = useCallback((response: QuestionnaireResponse) => {
    setState(prev => {
      const existingIndex = prev.evaluationData.questionnaireResponses.findIndex(
        r => r.questionId === response.questionId
      );

      let newResponses: QuestionnaireResponse[];
      if (existingIndex >= 0) {
        newResponses = [...prev.evaluationData.questionnaireResponses];
        newResponses[existingIndex] = response;
      } else {
        newResponses = [...prev.evaluationData.questionnaireResponses, response];
      }

      return {
        ...prev,
        evaluationData: {
          ...prev.evaluationData,
          questionnaireResponses: newResponses,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const getUnansweredQuestions = useCallback(() => {
    const questions = getApplicableQuestions();
    const answeredIds = state.evaluationData.questionnaireResponses.map(r => r.questionId);
    return questions
      .filter(q => q.required && !answeredIds.includes(q.id))
      .map(q => q.id);
  }, [getApplicableQuestions, state.evaluationData.questionnaireResponses]);

  // ============================================
  // STEP 4: CRITICALITY ASSESSMENT
  // ============================================

  const updateBusinessImpact = useCallback((data: Partial<BusinessImpactAssessment>) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        businessImpact: { ...prev.evaluationData.businessImpact, ...data },
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const updateDataAccess = useCallback((data: Partial<DataAccessAssessment>) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        dataAccess: { ...prev.evaluationData.dataAccess, ...data },
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const updateSystemAccess = useCallback((data: Partial<SystemAccessAssessment>) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        systemAccess: { ...prev.evaluationData.systemAccess, ...data },
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const updateOperationalDependency = useCallback(
    (data: Partial<OperationalDependencyAssessment>) => {
      setState(prev => ({
        ...prev,
        evaluationData: {
          ...prev.evaluationData,
          operationalDependency: { ...prev.evaluationData.operationalDependency, ...data },
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    []
  );

  const updateRegulatoryCompliance = useCallback(
    (data: Partial<RegulatoryComplianceAssessment>) => {
      setState(prev => ({
        ...prev,
        evaluationData: {
          ...prev.evaluationData,
          regulatoryCompliance: { ...prev.evaluationData.regulatoryCompliance, ...data },
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    []
  );

  // ============================================
  // STEP 5: RISK SCORING
  // ============================================

  const calculateAndSetCriticalityScore = useCallback(() => {
    const { businessImpact, dataAccess, systemAccess, operationalDependency, regulatoryCompliance } =
      state.evaluationData;

    // Step 4 criticality score (unchanged)
    const score = calculateCriticalityScore(
      businessImpact,
      dataAccess,
      systemAccess,
      operationalDependency,
      regulatoryCompliance,
      state.evaluationData.supplierSector
    );

    // Compute composite risk score from all data sources
    const { supplierScenario, supplierSector, serviceSelection } = state.evaluationData;
    const applicableQuestions = (supplierScenario && supplierSector)
      ? getQuestionsForSupplier(supplierScenario, supplierSector, serviceSelection?.serviceType || null)
      : [];
    const requiredDocs = (supplierScenario && supplierSector)
      ? getRequiredDocumentsForSupplier(supplierScenario, supplierSector, score?.criticalityLevel || 'medium')
      : [];

    // Build evaluation data with the freshly computed criticality score
    const evalDataWithCriticality = {
      ...state.evaluationData,
      criticalityScore: score,
    };

    const compositeScore = computeCompositeRiskScore(
      evalDataWithCriticality,
      applicableQuestions,
      requiredDocs,
      null // sanctions result — will be integrated when available
    );

    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        criticalityScore: score,
        compositeRiskScore: compositeScore,
        updatedAt: new Date().toISOString(),
      },
    }));

    return score;
  }, [state.evaluationData]);

  // ============================================
  // STEP 6: VALIDATION
  // ============================================

  const updateReviewNotes = useCallback((notes: string) => {
    setState(prev => ({
      ...prev,
      evaluationData: {
        ...prev.evaluationData,
        reviewNotes: notes,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const approveEvaluation = useCallback((approved: boolean, notes?: string) => {
    setState(prev => {
      const newData: EvaluationData = {
        ...prev.evaluationData,
        approved,
        approvalNotes: notes,
        reviewedBy: prev.evaluationData.evaluatorId,
        reviewedAt: new Date().toISOString(),
        status: approved ? 'completed' : 'in_progress',
        updatedAt: new Date().toISOString(),
      };
      // Persist approval immediately
      upsertEvaluation(newData, approved ? 'completed' : prev.currentStep);
      completeEvaluation(newData, approved);
      return {
        ...prev,
        evaluationData: newData,
        currentStep: approved ? 'completed' : prev.currentStep,
      };
    });
  }, []);

  // ============================================
  // UTILITY FUNCTIONS
  // ============================================

  const getEvaluationProgress = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(state.currentStep);
    // Exclude 'completed' from progress calculation
    return Math.round((currentIndex / (STEP_ORDER.length - 2)) * 100);
  }, [state.currentStep]);

  const isStepComplete = useCallback(
    (step: EvaluationStep): boolean => {
      const { evaluationData } = state;

      switch (step) {
        case 'service-selection':
          return evaluationData.serviceSelection.serviceType !== null &&
            evaluationData.serviceSelection.serviceDescription.trim().length > 0;
        case 'document-upload':
          return evaluationData.collectedDocuments.length > 0;
        case 'questionnaire':
          return getUnansweredQuestions().length === 0 ||
            evaluationData.questionnaireResponses.length > 0;
        case 'criticality-assessment':
          return (
            evaluationData.businessImpact.essentialToContinuity !== null &&
            evaluationData.dataAccess.accessToCustomerData !== null &&
            evaluationData.systemAccess.hasNetworkAccess !== null &&
            evaluationData.operationalDependency.isSingleSourceSupplier !== null
          );
        case 'risk-scoring':
          return evaluationData.criticalityScore !== null;
        case 'validation':
          return evaluationData.approved !== null;
        case 'completed':
          return evaluationData.status === 'completed';
        default:
          return false;
      }
    },
    [state.evaluationData, getUnansweredQuestions]
  );

  const getEvaluationData = useCallback(() => {
    return state.evaluationData;
  }, [state.evaluationData]);

  // ============================================
  // GENERATE SUPPLIER TOKEN
  // ============================================
  const generateToken = useCallback(async (): Promise<{ token: string; url: string } | null> => {
    const { supplierId, supplierSector, supplierScenario, serviceSelection, evaluatorId } = state.evaluationData;
    if (!supplierId || !evaluatorId) return null;

    const result = await generateSupplierToken({
      supplierId,
      evaluationId: evaluationDbId,
      supplierSector: supplierSector ?? 'non-it',
      supplierScenario: supplierScenario ?? 'new',
      serviceType: serviceSelection?.serviceType ?? null,
      expiryDays: 14,
    });
    return result ? { token: result.token, url: result.url } : null;
  }, [state.evaluationData, evaluationDbId]);

  // ============================================
  // CONTEXT VALUE
  // ============================================

  const value: EvaluationContextType = {
    state,
    currentStep: state.currentStep,
    setCurrentStep,
    goToNextStep,
    goToPreviousStep,
    canGoNext,
    canGoPrevious,
    initializeEvaluation,
    loadExistingEvaluation,
    resetEvaluation,
    updateServiceSelection,
    getRequiredDocuments,
    addCollectedDocument,
    removeCollectedDocument,
    getMissingDocuments,
    getApplicableQuestions,
    addQuestionnaireResponse,
    getUnansweredQuestions,
    updateBusinessImpact,
    updateDataAccess,
    updateSystemAccess,
    updateOperationalDependency,
    updateRegulatoryCompliance,
    calculateAndSetCriticalityScore,
    updateReviewNotes,
    approveEvaluation,
    generateToken,
    evaluationDbId,
    isSaving,
    isReadOnly,
    getEvaluationProgress,
    isStepComplete,
    getEvaluationData,
  };

  return (
    <EvaluationContext.Provider value={value}>
      {children}
    </EvaluationContext.Provider>
  );
}

// ============================================
// HOOK
// ============================================

export function useEvaluation() {
  const context = useContext(EvaluationContext);
  if (context === undefined) {
    throw new Error('useEvaluation must be used within an EvaluationProvider');
  }
  return context;
}

export { STEP_ORDER };
