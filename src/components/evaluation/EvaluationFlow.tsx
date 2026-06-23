import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  CheckCircle2,
  Server,
  FileUp,
  ClipboardList,
  Shield,
  Gauge,
  CheckSquare,
  Building2,
  User,
  ChevronRight,
  Download,
  Eye,
  Loader2,
} from 'lucide-react';
import { EvaluationStep } from '@/types/evaluation';
import { cn } from '@/lib/utils';
import { generateRiskReport, downloadReport } from '@/services/pdfGenerator';
import { supabase } from 'integrations/supabase/client';
import { toast } from 'sonner';

import {
  ServiceSelectionStep,
  DocumentUploadStep,
  QuestionnaireStep,
  CriticalityAssessmentStep,
  RiskScoringStep,
  ValidationStep,
} from './steps';

// ============================================
// STEP CONFIGURATION
// ============================================

interface StepConfig {
  id: EvaluationStep;
  title: string;
  shortTitle: string;
  description: string;
  icon: React.ReactNode;
}

const STEPS_CONFIG_IT: StepConfig[] = [
  { id: 'service-selection', title: 'Type de Service', shortTitle: 'Service', description: 'Catégorisez le service IT', icon: <Server className="h-4 w-4" /> },
  { id: 'questionnaire', title: 'Questionnaire', shortTitle: 'Questions', description: 'Évaluation sécurité détaillée', icon: <ClipboardList className="h-4 w-4" /> },
  { id: 'criticality-assessment', title: 'Criticité', shortTitle: 'Criticité', description: 'Analyse en 5 dimensions', icon: <Shield className="h-4 w-4" /> },
  { id: 'risk-scoring', title: 'Score de Risque', shortTitle: 'Score', description: 'Calcul automatique du risque', icon: <Gauge className="h-4 w-4" /> },
  { id: 'validation', title: 'Validation', shortTitle: 'Validation', description: 'Revue et approbation finale', icon: <CheckSquare className="h-4 w-4" /> },
];

const STEPS_CONFIG_NON_IT: StepConfig[] = [
  { id: 'service-selection', title: 'Type de Service', shortTitle: 'Service', description: 'Catégorisez le service', icon: <Building2 className="h-4 w-4" /> },
  { id: 'document-upload', title: 'Documents', shortTitle: 'Docs', description: 'Pièces justificatives requises', icon: <FileUp className="h-4 w-4" /> },
  { id: 'questionnaire', title: 'Questionnaire', shortTitle: 'Questions', description: 'Évaluation opérationnelle', icon: <ClipboardList className="h-4 w-4" /> },
  { id: 'criticality-assessment', title: 'Criticité', shortTitle: 'Criticité', description: 'Analyse en 5 dimensions', icon: <Shield className="h-4 w-4" /> },
  { id: 'risk-scoring', title: 'Score de Risque', shortTitle: 'Score', description: 'Calcul automatique du risque', icon: <Gauge className="h-4 w-4" /> },
  { id: 'validation', title: 'Validation', shortTitle: 'Validation', description: 'Revue et approbation finale', icon: <CheckSquare className="h-4 w-4" /> },
];

// ============================================
// STEP INDICATOR (sidebar item)
// ============================================

interface StepIndicatorProps {
  step: StepConfig;
  index: number;
  total: number;
  currentIndex: number;
  isComplete: boolean;
  onClick: () => void;
}

function StepIndicator({ step, index, total, currentIndex, isComplete, onClick }: StepIndicatorProps) {
  const isActive = index === currentIndex;
  const isPast = index < currentIndex;
  const isFuture = index > currentIndex;

  return (
    <div className="relative flex items-start gap-3">
      {/* Connector line */}
      {index < total - 1 && (
        <div className={cn(
          'absolute left-[18px] top-10 w-0.5 h-6 transition-colors duration-300',
          isPast ? 'bg-primary' : 'bg-border'
        )} />
      )}

      {/* Circle + icon */}
      <button
        onClick={onClick}
        disabled={isFuture && !isComplete}
        className={cn(
          'flex items-center justify-center w-9 h-9 rounded-full border-2 shrink-0 transition-all duration-300',
          isActive && 'border-primary bg-primary text-primary-foreground shadow-md shadow-primary/30 scale-110',
          isPast && isComplete && 'border-primary bg-primary text-primary-foreground',
          isPast && !isComplete && 'border-muted-foreground/40 bg-muted text-muted-foreground',
          isFuture && 'border-muted-foreground/30 bg-background text-muted-foreground/50 cursor-not-allowed',
        )}
      >
        {isComplete && !isActive ? <CheckCircle2 className="h-4 w-4" /> : step.icon}
      </button>

      {/* Text label */}
      <button
        onClick={onClick}
        disabled={isFuture && !isComplete}
        className={cn(
          'flex-1 text-left py-1 transition-colors',
          isFuture && !isComplete && 'cursor-not-allowed'
        )}
      >
        <p className={cn(
          'text-sm font-semibold leading-tight transition-colors',
          isActive && 'text-primary',
          isPast && 'text-foreground',
          isFuture && 'text-muted-foreground/60'
        )}>
          {step.title}
          {isActive && <ChevronRight className="inline h-3 w-3 ml-1" />}
        </p>
        <p className="text-xs text-muted-foreground leading-tight mt-0.5">{step.description}</p>
        {isComplete && !isActive && (
          <Badge variant="outline" className="mt-1 text-[10px] h-4 px-1.5 border-green-300 bg-green-50 text-green-700">
            Complété
          </Badge>
        )}
      </button>
    </div>
  );
}

// ============================================
// COMPLETED VIEW — with report generation
// ============================================

import type { EvaluationData } from '@/types/evaluation';

function CompletedView({ evaluationData }: { evaluationData: EvaluationData }) {
  const navigate = useNavigate();
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownloadReport = async () => {
    setIsGenerating(true);
    try {
      // Load supplier, client and assessment from Supabase
      const [supplierRes, clientRes, assessmentRes] = await Promise.all([
        supabase.from('suppliers').select('*').eq('id', evaluationData.supplierId).single(),
        supabase.from('clients').select('*').eq('id', evaluationData.clientId).single(),
        supabase.from('supplier_assessments').select('*').eq('supplier_id', evaluationData.supplierId).order('created_at', { ascending: false }).limit(1).single(),
      ]);

      if (supplierRes.error || clientRes.error || assessmentRes.error) {
        throw new Error('Impossible de charger les données pour le rapport');
      }

      const supplier = supplierRes.data;
      const client = clientRes.data;
      const assessment = assessmentRes.data;

      // Reuse the already computed score from evaluation state.
      if (!evaluationData.compositeRiskScore) {
        throw new Error('Score de risque indisponible pour générer le rapport');
      }
      const riskScore = evaluationData.compositeRiskScore as any;

      const blob = await generateRiskReport({
        supplier,
        client,
        assessment,
        riskScore,
        generatedAt: new Date(),
        consultantName: evaluationData.consultantName,
      });

      const filename = `rapport-risque-${supplier.name.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.pdf`;
      downloadReport(blob, filename);
      toast.success('Rapport téléchargé avec succès');
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Erreur lors de la génération du rapport');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center py-20 space-y-6">
      <div className="relative">
        <div className="h-24 w-24 rounded-full bg-green-100 flex items-center justify-center animate-in zoom-in duration-500">
          <CheckCircle2 className="h-12 w-12 text-green-600" />
        </div>
        <div className="absolute inset-0 rounded-full border-4 border-green-300 animate-ping opacity-30" />
      </div>
      <div className="flex items-center gap-3">
        <h2 className="text-3xl font-bold text-green-700">Évaluation {evaluationData.approved === true ? 'Acceptée' : evaluationData.approved === false ? 'Rejetée' : 'Terminée'}</h2>
        {evaluationData.approved === true && (
          <Badge variant="default" className="bg-green-600 hover:bg-green-700 text-lg py-1 px-4">Accepté</Badge>
        )}
      </div>
      <p className="text-muted-foreground text-center max-w-sm">
        L'évaluation TPRM a été complétée avec succès. Vous pouvez maintenant générer le rapport ou consulter le profil du fournisseur.
      </p>

      {evaluationData.compositeRiskScore && (
        <Card className="w-full max-w-md mt-6 shadow-sm border-2">
          <CardContent className="p-6 flex flex-col items-center">
            <h3 className="text-lg font-semibold mb-4 text-center">Score de Risque Composite</h3>
            <div className="text-5xl font-extrabold mb-2 text-primary">
              {evaluationData.compositeRiskScore.overallScore} <span className="text-2xl text-muted-foreground">/ 100</span>
            </div>
            <div className="mt-4 px-4 py-2 rounded-full font-semibold border"
              style={{
                backgroundColor: evaluationData.compositeRiskScore.criticalityLevel === 'critical' ? '#fee2e2' :
                                 evaluationData.compositeRiskScore.criticalityLevel === 'high' ? '#ffedd5' :
                                 evaluationData.compositeRiskScore.criticalityLevel === 'medium' ? '#fef3c7' : '#dcfce3',
                color: evaluationData.compositeRiskScore.criticalityLevel === 'critical' ? '#991b1b' :
                       evaluationData.compositeRiskScore.criticalityLevel === 'high' ? '#9a3412' :
                       evaluationData.compositeRiskScore.criticalityLevel === 'medium' ? '#92400e' : '#166534',
                borderColor: evaluationData.compositeRiskScore.criticalityLevel === 'critical' ? '#ef4444' :
                             evaluationData.compositeRiskScore.criticalityLevel === 'high' ? '#f97316' :
                             evaluationData.compositeRiskScore.criticalityLevel === 'medium' ? '#f59e0b' : '#22c55e',
              }}
            >
              Niveau de criticité: {
                evaluationData.compositeRiskScore.criticalityLevel === 'critical' ? 'Critique' :
                evaluationData.compositeRiskScore.criticalityLevel === 'high' ? 'Élevé' :
                evaluationData.compositeRiskScore.criticalityLevel === 'medium' ? 'Modéré' : 'Faible'
              }
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center gap-3 pt-4">
        <Button onClick={handleDownloadReport} disabled={isGenerating} className="gap-2" size="lg">
          {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Générer le rapport PDF
        </Button>
        <Button variant="outline" onClick={() => navigate(`/suppliers/${evaluationData.supplierId}`)} className="gap-2" size="lg">
          <Eye className="h-4 w-4" />
          Voir le fournisseur
        </Button>
      </div>
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function EvaluationFlow() {
  const {
    currentStep,
    getEvaluationProgress,
    isStepComplete,
    setCurrentStep,
    state,
    isReadOnly,
  } = useEvaluation();

  const { evaluationData } = state;
  const progress = getEvaluationProgress();
  const isIT = evaluationData.supplierSector === 'it';
  const STEPS_CONFIG = isIT ? STEPS_CONFIG_IT : STEPS_CONFIG_NON_IT;
  const currentStepIndex = STEPS_CONFIG.findIndex(s => s.id === currentStep);
  const currentStepConfig = STEPS_CONFIG[currentStepIndex];

  const renderStepContent = () => {
    switch (currentStep) {
      case 'service-selection': return <ServiceSelectionStep />;
      case 'document-upload': return <DocumentUploadStep />;
      case 'questionnaire': return <QuestionnaireStep />;
      case 'criticality-assessment': return <CriticalityAssessmentStep />;
      case 'risk-scoring': return <RiskScoringStep />;
      case 'validation': return <ValidationStep />;
      case 'completed': return null;
      default: return null;
    }
  };

  if (currentStep === 'completed') {
    return <CompletedView evaluationData={evaluationData} />;
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* ── Sidebar ── */}
      <div className="lg:w-72 shrink-0 space-y-4">
        <Card className="border shadow-sm">
          <CardContent className="p-5 space-y-5">

            {/* Supplier context */}
            <div className="flex items-center gap-3 pb-4 border-b">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{evaluationData.supplierName}</p>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <User className="h-3 w-3" />
                  <span className="truncate">{evaluationData.clientName}</span>
                </div>
              </div>
            </div>

            {/* Sector badge */}
            <div className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium',
              isIT
                ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
            )}>
              {isIT ? <Server className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
              Fournisseur {isIT ? 'IT' : 'Non-IT'}
            </div>

            {/* Progress */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground font-medium">Progression</span>
                <span className="font-bold text-primary">{Math.min(progress, 100)}%</span>
              </div>
              <Progress
                value={Math.min(progress, 100)}
                className="h-2"
              />
              <p className="text-xs text-muted-foreground">
                Étape {currentStepIndex + 1} sur {STEPS_CONFIG.length}
              </p>
            </div>

            {/* Step list */}
            <div className="space-y-3 pt-1">
              {STEPS_CONFIG.map((step, index) => (
                <StepIndicator
                  key={step.id}
                  step={step}
                  index={index}
                  total={STEPS_CONFIG.length}
                  currentIndex={currentStepIndex}
                  isComplete={isStepComplete(step.id)}
                  onClick={() => {
                    if (!isReadOnly && isIT && step.id === 'document-upload') return;
                    if (isReadOnly || index <= currentStepIndex || isStepComplete(step.id)) {
                      setCurrentStep(step.id);
                    }
                  }}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Main content ── */}
      <div className="flex-1 min-w-0 space-y-4">
        {/* Active step header */}
        {currentStepConfig && (
          <div className="flex items-center gap-3 pb-2">
            <div className="p-2.5 rounded-xl bg-primary/10">
              {currentStepConfig.icon && React.cloneElement(currentStepConfig.icon as React.ReactElement, {
                className: 'h-5 w-5 text-primary'
              })}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentStepConfig.title}</h2>
              <p className="text-sm text-muted-foreground">{currentStepConfig.description}</p>
            </div>
            <Badge variant="outline" className="ml-auto">
              {currentStepIndex + 1} / {STEPS_CONFIG.length}
            </Badge>
          </div>
        )}

        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
          {renderStepContent()}
        </div>
      </div>
    </div>
  );
}
