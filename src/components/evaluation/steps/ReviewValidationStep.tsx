import React, { useState } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { 
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Download,
  Send,
  Building2,
  Laptop,
  Calendar,
  User,
  TrendingUp,
  Database,
  Server,
  Link,
  Shield
} from 'lucide-react';
import { criticalityLevelConfig } from '@/services/criticalityCalculator';
import { cn } from '@/lib/utils';

// ============================================
// SUMMARY SECTION COMPONENT
// ============================================

interface SummarySectionProps {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}

function SummarySection({ icon, title, children }: SummarySectionProps) {
  return (
    <div className="space-y-3">
      <h4 className="font-medium flex items-center gap-2 text-muted-foreground">
        {icon}
        {title}
      </h4>
      {children}
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function ReviewValidationStep() {
  const { 
    state, 
    updateReviewNotes, 
    approveEvaluation,
    getUnansweredQuestions,
    getMissingDocuments,
    goToNextStep
  } = useEvaluation();
  
  const { evaluationData } = state;
  const [reviewNotes, setReviewNotes] = useState(evaluationData.reviewNotes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const criticalityScore = evaluationData.criticalityScore;
  const levelConfig = criticalityScore 
    ? criticalityLevelConfig[criticalityScore.criticalityLevel]
    : null;

  const unansweredQuestions = getUnansweredQuestions();
  const missingDocuments = getMissingDocuments();

  // Check if evaluation can be approved
  const canApprove = criticalityScore !== null;
  const hasIssues = unansweredQuestions.length > 0 || missingDocuments.length > 0;

  const handleNotesChange = (value: string) => {
    setReviewNotes(value);
    updateReviewNotes(value);
  };

  const handleApprove = async () => {
    setIsSubmitting(true);
    await new Promise(resolve => setTimeout(resolve, 1000));
    approveEvaluation(true, reviewNotes);
    goToNextStep();
    setIsSubmitting(false);
  };

  const handleReject = async () => {
    setIsSubmitting(true);
    await new Promise(resolve => setTimeout(resolve, 1000));
    approveEvaluation(false, reviewNotes);
    setIsSubmitting(false);
  };

  const getScenarioLabel = (scenario: string | null) => {
    switch (scenario) {
      case 'new': return 'Nouveau fournisseur';
      case 'referenced': return 'Fournisseur référencé';
      case 'existing': return 'Fournisseur existant';
      default: return 'Non défini';
    }
  };

  const getSectorLabel = (sector: string | null) => {
    switch (sector) {
      case 'it': return 'Secteur IT';
      case 'non-it': return 'Secteur Non-IT';
      default: return 'Non défini';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold">Revue et validation</h2>
        <p className="text-muted-foreground mt-2">
          Vérifiez le résumé de l'évaluation avant validation finale
        </p>
      </div>

      {/* Issues Alert */}
      {hasIssues && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-amber-700">Éléments manquants</p>
                <ul className="text-sm text-amber-600 mt-1 space-y-1">
                  {unansweredQuestions.length > 0 && (
                    <li>• {unansweredQuestions.length} questions obligatoires sans réponse</li>
                  )}
                  {missingDocuments.length > 0 && (
                    <li>• {missingDocuments.length} documents obligatoires manquants</li>
                  )}
                </ul>
                <p className="text-sm text-amber-600 mt-2">
                  L'évaluation peut être approuvée malgré ces éléments manquants, 
                  mais il est recommandé de les compléter.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Evaluation Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Résumé de l'évaluation
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Basic Info */}
          <div className="grid sm:grid-cols-2 gap-4">
            <SummarySection icon={<Building2 className="h-4 w-4" />} title="Type de fournisseur">
              <Badge variant="outline" className="text-sm">
                {getScenarioLabel(evaluationData.supplierScenario)}
              </Badge>
            </SummarySection>

            <SummarySection icon={<Laptop className="h-4 w-4" />} title="Secteur">
              <Badge 
                variant="outline" 
                className={cn(
                  "text-sm",
                  evaluationData.supplierSector === 'it' ? 'border-blue-300 text-blue-700' : 'border-amber-300 text-amber-700'
                )}
              >
                {getSectorLabel(evaluationData.supplierSector)}
              </Badge>
            </SummarySection>

            <SummarySection icon={<Calendar className="h-4 w-4" />} title="Date d'évaluation">
              <p className="text-sm">
                {new Date(evaluationData.createdAt).toLocaleDateString('fr-FR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}
              </p>
            </SummarySection>

            <SummarySection icon={<User className="h-4 w-4" />} title="Évaluateur">
              <p className="text-sm">{evaluationData.evaluatorId || 'Non spécifié'}</p>
            </SummarySection>
          </div>

          <Separator />

          {/* Criticality Score */}
          {criticalityScore && levelConfig && (
            <>
              <div className="flex items-center justify-between p-4 rounded-lg" style={{ backgroundColor: `${levelConfig.color}15` }}>
                <div>
                  <p className="text-sm text-muted-foreground">Score de criticité</p>
                  <p className="text-3xl font-bold" style={{ color: levelConfig.color }}>
                    {criticalityScore.overallScore}/100
                  </p>
                </div>
                <Badge 
                  className="text-lg px-4 py-2"
                  style={{ backgroundColor: levelConfig.color }}
                >
                  {levelConfig.label}
                </Badge>
              </div>

              {/* Dimension Scores Summary */}
              <div className="grid grid-cols-5 gap-2">
                {[
                  { icon: <TrendingUp className="h-4 w-4" />, label: 'Métier', score: criticalityScore.dimensionScores.businessImpact },
                  { icon: <Database className="h-4 w-4" />, label: 'Données', score: criticalityScore.dimensionScores.dataAccess },
                  { icon: <Server className="h-4 w-4" />, label: 'Systèmes', score: criticalityScore.dimensionScores.systemAccess },
                  { icon: <Link className="h-4 w-4" />, label: 'Dépendance', score: criticalityScore.dimensionScores.operationalDependency },
                  { icon: <Shield className="h-4 w-4" />, label: 'Conformité', score: criticalityScore.dimensionScores.regulatoryCompliance },
                ].map((dim, index) => (
                  <div key={index} className="text-center p-2 rounded-lg bg-muted/50">
                    <div className="flex justify-center mb-1 text-muted-foreground">
                      {dim.icon}
                    </div>
                    <p className="text-xs text-muted-foreground">{dim.label}</p>
                    <p className="font-bold">{dim.score}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          <Separator />

          {/* Completion Stats */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg bg-muted/50">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Questions répondues</span>
                <Badge variant={unansweredQuestions.length === 0 ? 'default' : 'secondary'}>
                  {evaluationData.questionnaireResponses.length} réponses
                </Badge>
              </div>
              {unansweredQuestions.length > 0 && (
                <p className="text-xs text-amber-600 mt-1">
                  {unansweredQuestions.length} obligatoires manquantes
                </p>
              )}
            </div>

            <div className="p-3 rounded-lg bg-muted/50">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Documents collectés</span>
                <Badge variant={missingDocuments.length === 0 ? 'default' : 'secondary'}>
                  {evaluationData.collectedDocuments.length} documents
                </Badge>
              </div>
              {missingDocuments.length > 0 && (
                <p className="text-xs text-amber-600 mt-1">
                  {missingDocuments.length} obligatoires manquants
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Review Notes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Notes de revue</CardTitle>
          <CardDescription>
            Ajoutez des commentaires ou observations sur cette évaluation
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Ajoutez vos notes de revue, observations, ou conditions particulières..."
            value={reviewNotes}
            onChange={(e) => handleNotesChange(e.target.value)}
            rows={4}
          />
        </CardContent>
      </Card>

      {/* Export Options */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Export et partage
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" className="gap-2">
              <Download className="h-4 w-4" />
              Exporter en PDF
            </Button>
            <Button variant="outline" className="gap-2">
              <Send className="h-4 w-4" />
              Envoyer par email
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Validation Actions */}
      <Card className="border-2">
        <CardHeader>
          <CardTitle className="text-lg">Décision finale</CardTitle>
          <CardDescription>
            Approuvez ou refusez cette évaluation fournisseur
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            <Button
              onClick={handleApprove}
              disabled={!canApprove || isSubmitting}
              className="flex-1 gap-2 bg-green-600 hover:bg-green-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting ? 'Validation en cours...' : 'Approuver l\'évaluation'}
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={isSubmitting}
              className="flex-1 gap-2"
            >
              <XCircle className="h-4 w-4" />
              Refuser / Retour pour révision
            </Button>
          </div>
          
          {!canApprove && (
            <p className="text-sm text-muted-foreground mt-3 text-center">
              Le score de criticité doit être calculé avant de pouvoir approuver l'évaluation.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
