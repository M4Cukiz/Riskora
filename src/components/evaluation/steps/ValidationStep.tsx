import { useState } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  CheckCircle2, XCircle, AlertTriangle, FileText,
  ClipboardList, Shield, Gauge, Server, Building2,
  TrendingUp, Database, Link, Star, ArrowLeft,
  CalendarCheck, User, ShieldAlert, ShieldCheck, Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ============================================
// HELPERS
// ============================================

const getCriticalityConfig = (level?: string) => {
  switch (level) {
    case 'critical':
    case 'very_high':
      return { color: 'text-red-700', bg: 'bg-red-50 dark:bg-red-950/30', border: 'border-red-300 dark:border-red-700', badge: 'bg-red-100 text-red-700', icon: <ShieldAlert className="h-8 w-8 text-red-500" />, label: 'Critique' };
    case 'high':
      return { color: 'text-orange-700', bg: 'bg-orange-50 dark:bg-orange-950/30', border: 'border-orange-300 dark:border-orange-700', badge: 'bg-orange-100 text-orange-700', icon: <AlertTriangle className="h-8 w-8 text-orange-500" />, label: 'Élevé' };
    case 'medium':
      return { color: 'text-amber-700', bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-300 dark:border-amber-700', badge: 'bg-amber-100 text-amber-700', icon: <Shield className="h-8 w-8 text-amber-500" />, label: 'Modéré' };
    case 'low':
      return { color: 'text-green-700', bg: 'bg-green-50 dark:bg-green-950/30', border: 'border-green-300 dark:border-green-700', badge: 'bg-green-100 text-green-700', icon: <ShieldCheck className="h-8 w-8 text-green-500" />, label: 'Faible' };
    default:
      return { color: 'text-muted-foreground', bg: 'bg-muted/30', border: 'border-border', badge: 'bg-muted text-muted-foreground', icon: <Shield className="h-8 w-8 text-muted-foreground" />, label: 'Non évalué' };
  }
};

interface DimensionRowProps {
  icon: React.ReactNode;
  label: string;
  score: number;
  weight: number;
}
function DimensionRow({ icon, label, score, weight }: DimensionRowProps) {
  const color =
    score >= 75 ? 'bg-red-500'
      : score >= 50 ? 'bg-orange-500'
        : score >= 25 ? 'bg-amber-400'
          : 'bg-green-500';

  return (
    <div className="flex items-center gap-3">
      <div className="text-muted-foreground shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium truncate">{label}</span>
          <span className="text-xs text-muted-foreground ml-2 shrink-0">{score}/100</span>
        </div>
        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
          <div className={cn('h-full rounded-full transition-all', color)} style={{ width: `${score}%` }} />
        </div>
      </div>
      <span className="text-xs text-muted-foreground shrink-0 w-12 text-right">×{weight}%</span>
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function ValidationStep() {
  const { state, updateReviewNotes, approveEvaluation, goToPreviousStep } = useEvaluation();
  const { evaluationData } = state;
  const [validationNotes, setValidationNotes] = useState(evaluationData.reviewNotes);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const criticalityScore = evaluationData.criticalityScore;
  const isIT = evaluationData.supplierSector === 'it';
  const critConfig = getCriticalityConfig(criticalityScore?.criticalityLevel);

  const handleApprove = async () => {
    setIsSubmitting(true);
    updateReviewNotes(validationNotes);
    await new Promise(r => setTimeout(r, 600));
    approveEvaluation(true, validationNotes);
  };

  const handleReject = async () => {
    setIsSubmitting(true);
    updateReviewNotes(validationNotes);
    await new Promise(r => setTimeout(r, 600));
    approveEvaluation(false, validationNotes);
  };

  const serviceLabel = evaluationData.serviceSelection.serviceType?.replace(/_/g, ' ') || '—';
  const answerCount = evaluationData.questionnaireResponses.length;
  const docCount = evaluationData.collectedDocuments.length;
  const today = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">

      {/* ── Overall risk level banner ── */}
      {criticalityScore && (
        <div className={cn(
          'flex items-center gap-4 p-5 rounded-2xl border-2',
          critConfig.bg, critConfig.border
        )}>
          <div className="shrink-0">{critConfig.icon}</div>
          <div className="flex-1">
            <p className={cn('text-xs font-semibold uppercase tracking-wide', critConfig.color)}>Niveau de criticité global</p>
            <p className={cn('text-3xl font-bold mt-0.5', critConfig.color)}>{critConfig.label}</p>
            <p className="text-sm text-muted-foreground mt-0.5">Score : {criticalityScore.overallScore}/100</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-muted-foreground">Fournisseur</p>
            <p className="font-bold">{evaluationData.supplierName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Client : {evaluationData.clientName}</p>
          </div>
        </div>
      )}

      {/* ── Evaluation summary ── */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-5 w-5 text-primary" />
            Récapitulatif de l'évaluation
          </CardTitle>
          <CardDescription>Vérifiez toutes les informations avant de finaliser</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">

          {/* Identité */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />Fournisseur</p>
              <p className="font-semibold text-sm">{evaluationData.supplierName}</p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5"><User className="h-3.5 w-3.5" />Évaluateur</p>
              <p className="font-semibold text-sm truncate">{evaluationData.consultantName}</p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                {isIT ? <Server className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
                Secteur
              </p>
              <p className="font-semibold text-sm">{isIT ? 'IT' : 'Non-IT'}</p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5"><CalendarCheck className="h-3.5 w-3.5" />Date</p>
              <p className="font-semibold text-sm">{today}</p>
            </div>
          </div>

          <Separator />

          {/* Service */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Service évalué</p>
            <div className="p-3 rounded-xl bg-muted/30 border">
              <Badge variant="secondary" className="mb-1.5 capitalize">{serviceLabel}</Badge>
              {evaluationData.serviceSelection.serviceDescription && (
                <p className="text-sm text-muted-foreground line-clamp-2">{evaluationData.serviceSelection.serviceDescription}</p>
              )}
              <div className="flex gap-3 mt-2 flex-wrap">
                {evaluationData.serviceSelection.contractValue && (
                  <span className="text-xs text-muted-foreground">💰 {evaluationData.serviceSelection.contractValue.toLocaleString('fr-FR')} €</span>
                )}
                {evaluationData.serviceSelection.contractDuration && (
                  <span className="text-xs text-muted-foreground">📅 {evaluationData.serviceSelection.contractDuration} mois</span>
                )}
                {evaluationData.serviceSelection.geographicScope && (
                  <span className="text-xs text-muted-foreground capitalize">📍 {evaluationData.serviceSelection.geographicScope}</span>
                )}
              </div>
            </div>
          </div>

          <Separator />

          {/* Metrics strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className={cn('text-center p-3 rounded-xl border', docCount > 0 ? 'bg-green-50 border-green-200 dark:bg-green-950/30' : 'bg-muted/30')}>
              <FileText className={cn('h-5 w-5 mx-auto mb-1', docCount > 0 ? 'text-green-600' : 'text-muted-foreground')} />
              <p className="text-2xl font-bold">{docCount}</p>
              <p className="text-xs text-muted-foreground">Documents</p>
            </div>
            <div className={cn('text-center p-3 rounded-xl border', answerCount > 0 ? 'bg-blue-50 border-blue-200 dark:bg-blue-950/30' : 'bg-muted/30')}>
              <ClipboardList className={cn('h-5 w-5 mx-auto mb-1', answerCount > 0 ? 'text-blue-600' : 'text-muted-foreground')} />
              <p className="text-2xl font-bold">{answerCount}</p>
              <p className="text-xs text-muted-foreground">Réponses</p>
            </div>
            <div className={cn('text-center p-3 rounded-xl border', criticalityScore ? critConfig.bg : 'bg-muted/30', criticalityScore ? critConfig.border : '')}>
              <Gauge className={cn('h-5 w-5 mx-auto mb-1', criticalityScore ? critConfig.color : 'text-muted-foreground')} />
              <p className={cn('text-2xl font-bold', criticalityScore ? critConfig.color : '')}>{criticalityScore?.overallScore ?? '—'}</p>
              <p className="text-xs text-muted-foreground">Score /100</p>
            </div>
          </div>

          {/* Dimension scores */}
          {criticalityScore && (
            <>
              <Separator />
              <div className="space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Scores par dimension</p>
                <DimensionRow icon={<TrendingUp className="h-4 w-4" />} label="Impact métier" score={criticalityScore.dimensionScores.businessImpact} weight={25} />
                <DimensionRow icon={<Database className="h-4 w-4" />} label="Accès aux données" score={criticalityScore.dimensionScores.dataAccess} weight={25} />
                <DimensionRow icon={<Server className="h-4 w-4" />} label="Accès aux systèmes" score={criticalityScore.dimensionScores.systemAccess} weight={15} />
                <DimensionRow icon={<Link className="h-4 w-4" />} label="Dépendance opérationnelle" score={criticalityScore.dimensionScores.operationalDependency} weight={20} />
                <DimensionRow icon={<Shield className="h-4 w-4" />} label="Conformité réglementaire" score={criticalityScore.dimensionScores.regulatoryCompliance} weight={15} />
              </div>
            </>
          )}

          {/* Recommendations */}
          {criticalityScore && criticalityScore.recommendations.length > 0 && (
            <>
              <Separator />
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Star className="h-3.5 w-3.5" />Recommandations clés
                </p>
                <ul className="space-y-1.5">
                  {criticalityScore.recommendations.slice(0, 3).map((rec, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm p-2 rounded-lg bg-muted/30">
                      <span className="flex items-center justify-center h-4 w-4 rounded-full bg-primary/10 text-primary text-[10px] font-bold shrink-0 mt-0.5">{i + 1}</span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* ── Review notes ── */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            Notes de validation
          </CardTitle>
          <CardDescription>
            Observations, points d'attention ou justifications de la décision (fortement recommandé)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            id="validationNotes"
            placeholder="Ex: Le fournisseur présente un risque élevé en raison de son accès aux bases de données clients. Des audits annuels doivent être planifiés..."
            value={validationNotes}
            onChange={e => setValidationNotes(e.target.value)}
            rows={4}
            className="resize-none"
          />
          <p className="text-xs text-muted-foreground mt-1.5">{validationNotes.length} caractères</p>
        </CardContent>
      </Card>

      {/* ── Approval actions ── */}
      <Card className={cn('border-2', critConfig.border, critConfig.bg)}>
        <CardContent className="pt-5 pb-5">
          <p className={cn('text-sm font-semibold mb-1', critConfig.color)}>Décision finale</p>
          <p className="text-xs text-muted-foreground mb-4">
            Cette action est définitive. Le statut du fournisseur sera mis à jour dans le système.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              variant="outline"
              className="flex-1 border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 gap-2"
              onClick={handleReject}
              disabled={isSubmitting}
            >
              <XCircle className="h-4 w-4" />
              Rejeter / Escalader
            </Button>
            <Button
              className="flex-1 bg-green-600 hover:bg-green-700 text-white gap-2"
              onClick={handleApprove}
              disabled={isSubmitting}
            >
              <CheckCircle2 className="h-4 w-4" />
              Valider l'évaluation
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ── Navigation ── */}
      <div className="flex justify-start">
        <Button variant="outline" onClick={goToPreviousStep} className="gap-2" disabled={isSubmitting}>
          <ArrowLeft className="h-4 w-4" />
          Retour au score
        </Button>
      </div>
    </div>
  );
}
