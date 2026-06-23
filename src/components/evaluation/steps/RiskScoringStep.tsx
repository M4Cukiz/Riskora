import React, { useEffect, useState } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Calculator, AlertTriangle, CheckCircle2, ClipboardCheck, FileCheck2,
  Shield, ArrowRight, RefreshCw, Lightbulb, ShieldAlert, ShieldCheck,
  BarChart3, Search, Activity,
} from 'lucide-react';
import { criticalityLevelConfig } from '@/services/criticalityCalculator';
import { cn } from '@/lib/utils';

// ============================================
// PILLAR BAR (replaces DimensionBar)
// ============================================

interface PillarBarProps {
  icon: React.ReactNode;
  title: string;
  score: number;
  weight: number; // percentage
  animate: boolean;
  subtitle?: string;
}

function PillarBar({ icon, title, score, weight, animate, subtitle }: PillarBarProps) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!animate) { setDisplay(score); return; }
    let start = 0;
    const step = score / 30;
    const timer = setInterval(() => {
      start += step;
      if (start >= score) { setDisplay(score); clearInterval(timer); }
      else setDisplay(Math.round(start));
    }, 25);
    return () => clearInterval(timer);
  }, [score, animate]);

  const color =
    score >= 80 ? { bar: 'bg-green-500', badge: 'bg-green-100 text-green-700', text: 'text-green-600' }
      : score >= 60 ? { bar: 'bg-amber-400', badge: 'bg-amber-100 text-amber-700', text: 'text-amber-600' }
        : score >= 40 ? { bar: 'bg-orange-500', badge: 'bg-orange-100 text-orange-700', text: 'text-orange-600' }
          : { bar: 'bg-red-500', badge: 'bg-red-100 text-red-700', text: 'text-red-600' };

  return (
    <div className="flex items-center gap-4 p-4 rounded-xl border bg-card hover:bg-muted/30 transition-colors">
      <div className={cn('p-2.5 rounded-xl shrink-0', color.badge)}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <div>
            <span className="font-semibold text-sm">{title}</span>
            {subtitle && <span className="text-xs text-muted-foreground ml-2">{subtitle}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">×{weight}%</span>
            <span className={cn('font-bold text-base tabular-nums', color.text)}>{display}</span>
          </div>
        </div>
        <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className={cn('h-full rounded-full transition-none', color.bar)}
            style={{ width: `${display}%` }}
          />
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] text-muted-foreground">0 — Risque élevé</span>
          <span className="text-[10px] text-muted-foreground">100 — Faible risque</span>
        </div>
      </div>
    </div>
  );
}

// ============================================
// ANIMATED SCORE RING
// ============================================

function ScoreRing({ score, level }: { score: number; level: string }) {
  const [animScore, setAnimScore] = useState(0);

  useEffect(() => {
    let s = 0;
    const step = score / 40;
    const t = setInterval(() => {
      s += step;
      if (s >= score) { setAnimScore(score); clearInterval(t); }
      else setAnimScore(Math.round(s));
    }, 20);
    return () => clearInterval(t);
  }, [score]);

  const size = 160;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - animScore / 100);

  const strokeColor =
    score >= 80 ? '#22c55e'
      : score >= 60 ? '#f59e0b'
        : score >= 40 ? '#f97316'
          : '#ef4444';

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={strokeColor} strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.05s linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold tabular-nums" style={{ color: strokeColor }}>{animScore}</span>
        <span className="text-xs text-muted-foreground">/ 100</span>
      </div>
    </div>
  );
}

// ============================================
// DATA COMPLETENESS BAR
// ============================================

function DataCompletenessBar({ value }: { value: number }) {
  const color = value >= 75 ? 'bg-green-500' : value >= 50 ? 'bg-amber-400' : 'bg-orange-500';
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/20">
      <Activity className="h-4 w-4 text-muted-foreground shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-muted-foreground">Complétude des données</span>
          <span className="text-xs font-bold">{value}%</span>
        </div>
        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
          <div className={cn('h-full rounded-full', color)} style={{ width: `${value}%` }} />
        </div>
      </div>
    </div>
  );
}

// ============================================
// CATEGORY LABEL MAP
// ============================================

const CATEGORY_LABELS: Record<string, string> = {
  general: 'Informations générales',
  iss_governance: 'Gouvernance SSI',
  operational_security: 'Sécurité opérationnelle',
  incident_management: 'Gestion des incidents',
  business_continuity: 'Continuité d\'activité',
  data_protection: 'Protection des données',
  encryption: 'Chiffrement',
  network_security: 'Sécurité réseau',
  supplier_management: 'Gestion des sous-traitants',
  compliance: 'Conformité',
  physical_security: 'Sécurité physique',
};

// ============================================
// MAIN COMPONENT
// ============================================

export function RiskScoringStep() {
  const { state, calculateAndSetCriticalityScore, goToNextStep, isReadOnly } = useEvaluation();
  const compositeScore = state.evaluationData.compositeRiskScore;
  const criticalityScore = state.evaluationData.criticalityScore;
  const [isCalculating, setIsCalculating] = useState(false);
  const [showAnimation, setShowAnimation] = useState(!!compositeScore);

  useEffect(() => {
    if (!compositeScore && !isReadOnly) handleCalculate();
    else if (compositeScore) setShowAnimation(true);
  }, []);

  const handleCalculate = async () => {
    setIsCalculating(true);
    setShowAnimation(false);
    await new Promise(r => setTimeout(r, 1800));
    calculateAndSetCriticalityScore();
    setIsCalculating(false);
    setTimeout(() => setShowAnimation(true), 100);
  };

  const levelConfig = compositeScore
    ? (criticalityLevelConfig as any)[compositeScore.criticalityLevel] || criticalityLevelConfig.medium
    : null;

  const overallGradient =
    compositeScore
      ? compositeScore.overallScore >= 80 ? 'from-green-500 to-green-600'
        : compositeScore.overallScore >= 60 ? 'from-amber-400 to-amber-500'
          : compositeScore.overallScore >= 40 ? 'from-orange-500 to-orange-600'
            : 'from-red-500 to-red-600'
      : '';

  return (
    <div className="space-y-5">

      {/* Calculating */}
      {isCalculating && (
        <Card className="border shadow-sm">
          <CardContent className="py-14">
            <div className="flex flex-col items-center gap-5">
              <div className="relative">
                <div className="h-24 w-24 rounded-full bg-primary/10 flex items-center justify-center">
                  <Calculator className="h-12 w-12 text-primary opacity-50" />
                </div>
                <div className="absolute inset-0 rounded-full border-4 border-primary/30 animate-spin border-t-primary" />
              </div>
              <div className="text-center space-y-1">
                <p className="font-semibold">Calcul du score de risque composite…</p>
                <p className="text-sm text-muted-foreground">
                  Analyse du questionnaire, criticité, documents et sanctions
                </p>
              </div>
              <Progress value={undefined} className="w-48 h-1.5 animate-pulse" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {compositeScore && !isCalculating && (
        <div className="space-y-5 animate-in fade-in duration-500">

          {/* Score hero card */}
          <Card className="overflow-hidden border shadow-sm">
            <div className={cn('bg-gradient-to-br p-6 text-white', overallGradient)}>
              <div className="flex items-center justify-between flex-wrap gap-4">
                {/* Ring */}
                <div className="flex items-center gap-5">
                  <ScoreRing score={compositeScore.overallScore} level={compositeScore.criticalityLevel} />
                  <div>
                    <p className="text-white/70 text-sm font-medium">Score de risque composite</p>
                    <p className="text-3xl font-bold mt-0.5">{levelConfig?.label || '—'}</p>
                    <p className="text-white/80 text-sm mt-1">{levelConfig?.description}</p>
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      <Badge style={{ backgroundColor: 'rgba(255,255,255,0.25)', color: 'white', border: 'none' }}>
                        Revue {levelConfig?.reviewFrequency}
                      </Badge>
                      <Badge style={{ backgroundColor: 'rgba(255,255,255,0.15)', color: 'white', border: 'none' }}>
                        Priorité : {compositeScore.mitigationPriority}
                      </Badge>
                    </div>
                  </div>
                </div>
                {/* Icon */}
                <div className="opacity-20">
                  {compositeScore.overallScore < 60 ? <ShieldAlert className="h-24 w-24" /> : <ShieldCheck className="h-24 w-24" />}
                </div>
              </div>
            </div>
            <CardContent className="pt-3 pb-3">
              <div className="flex justify-between text-xs text-muted-foreground px-1">
                <span>0 — Risque critique</span>
                <span className="font-bold">{compositeScore.overallScore}/100</span>
                <span>100 — Faible risque</span>
              </div>
              <Progress value={compositeScore.overallScore} className="h-2.5 mt-1.5" />
              <DataCompletenessBar value={compositeScore.dataCompleteness} />
            </CardContent>
          </Card>

          {/* Pillar breakdown */}
          <Card className="border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                Score par pilier
              </CardTitle>
              <CardDescription>
                Contribution de chaque source de données au score global (total pondéré = 100%)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <PillarBar
                icon={<ClipboardCheck className="h-4 w-4" />}
                title="Maturité questionnaire"
                subtitle="Réponses au questionnaire de sécurité"
                score={compositeScore.pillarScores.questionnaireMaturity}
                weight={35}
                animate={showAnimation}
              />
              <PillarBar
                icon={<Shield className="h-4 w-4" />}
                title="Exposition criticité"
                subtitle="Impact métier, accès données/systèmes, dépendance"
                score={compositeScore.pillarScores.criticalityExposure}
                weight={30}
                animate={showAnimation}
              />
              <PillarBar
                icon={<FileCheck2 className="h-4 w-4" />}
                title="Conformité documentaire"
                subtitle="Documents obligatoires collectés et vérifiés"
                score={compositeScore.pillarScores.documentCompliance}
                weight={15}
                animate={showAnimation}
              />
              <PillarBar
                icon={<Search className="h-4 w-4" />}
                title="Sanctions & intelligence"
                subtitle="Résultats du criblage sanctions"
                score={compositeScore.pillarScores.sanctionsIntelligence}
                weight={20}
                animate={showAnimation}
              />
            </CardContent>
          </Card>

          {/* Category breakdown (questionnaire) */}
          {Object.keys(compositeScore.categoryBreakdown).length > 0 && (
            <Card className="border shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Détail par catégorie (questionnaire)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(compositeScore.categoryBreakdown).map(([cat, data]) => {
                    const color = data.score >= 80 ? 'text-green-600' : data.score >= 60 ? 'text-amber-600' : data.score >= 40 ? 'text-orange-600' : 'text-red-600';
                    const barColor = data.score >= 80 ? 'bg-green-500' : data.score >= 60 ? 'bg-amber-400' : data.score >= 40 ? 'bg-orange-500' : 'bg-red-500';
                    return (
                      <div key={cat} className="flex items-center gap-3 p-2.5 rounded-lg border bg-muted/20">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-medium truncate">{CATEGORY_LABELS[cat] || cat}</span>
                            <span className={cn('text-xs font-bold tabular-nums', color)}>
                              {data.score}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                            <div className={cn('h-full rounded-full', barColor)} style={{ width: `${data.score}%` }} />
                          </div>
                          <span className="text-[10px] text-muted-foreground mt-0.5">
                            {data.answeredCount}/{data.totalCount} répondu(es)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Risk factors & mitigating */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {compositeScore.findings.length > 0 && (
              <Card className="border-red-200 bg-red-50/30 dark:bg-red-950/20 dark:border-red-800 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-red-700 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" />
                    Constats ({compositeScore.findings.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-1.5">
                    {compositeScore.findings.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-red-700 dark:text-red-400">
                        <span className="w-4 h-4 rounded-full bg-red-200 dark:bg-red-900 flex items-center justify-center text-[9px] font-bold shrink-0 mt-0.5">{i + 1}</span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
            {criticalityScore && criticalityScore.mitigatingFactors.length > 0 && (
              <Card className="border-green-200 bg-green-50/30 dark:bg-green-950/20 dark:border-green-800 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-green-700 dark:text-green-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Facteurs atténuants ({criticalityScore.mitigatingFactors.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-1.5">
                    {criticalityScore.mitigatingFactors.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-green-700 dark:text-green-400">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Recommendations */}
          {compositeScore.recommendations.length > 0 && (
            <Card className="border shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-amber-500" />
                  Recommandations
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {compositeScore.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-3 p-3 rounded-xl bg-muted/40 border">
                      <span className="flex items-center justify-center h-5 w-5 rounded-full bg-primary/20 text-primary text-[10px] font-bold shrink-0 mt-0.5">{i + 1}</span>
                      <span className="text-sm">{rec}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-1">
            <Button variant="outline" onClick={handleCalculate} className="gap-2 text-sm">
              <RefreshCw className="h-4 w-4" />
              Recalculer
            </Button>
            <Button onClick={goToNextStep} size="lg" className="gap-2">
              Passer à la validation
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
