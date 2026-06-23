import React, { useEffect, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, FileBarChart, Download, ShieldAlert, Shield, AlertCircle } from 'lucide-react';
import { generateEvaluationDetailedPdf } from '@/utils/pdfGenerator';
import { toast } from 'sonner';
import type { EvaluationData } from '@/types/evaluation';

interface EvalRow {
  id: string;
  supplierName: string;
  supplierIndustry: string | null;
  overallScore: number | null;
  criticalityLevel: string | null;
  evaluatedAt: string;
  evaluationData: EvaluationData | null;
}

const CRITICALITY_CONFIG: Record<string, { label: string; className: string }> = {
  very_high: { label: 'Critical',  className: 'bg-red-50 text-red-700 ring-red-600/20' },
  high:      { label: 'High',     className: 'bg-orange-50 text-orange-700 ring-orange-600/20' },
  medium:    { label: 'Medium',     className: 'bg-yellow-50 text-yellow-800 ring-yellow-600/20' },
  low:       { label: 'Low',    className: 'bg-green-50 text-green-700 ring-green-600/20' },
};

function CriticalityBadge({ level }: { level: string | null }) {
  const cfg = level ? (CRITICALITY_CONFIG[level] ?? CRITICALITY_CONFIG.medium) : null;
  if (!cfg) return <span className="text-muted-foreground text-xs">—</span>;
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-muted-foreground text-xs">—</span>;
  const color =
    score >= 75 ? 'text-red-600' :
    score >= 50 ? 'text-orange-500' :
    score >= 25 ? 'text-yellow-600' :
    'text-green-600';
  return (
    <span className={`text-sm font-bold tabular-nums ${color}`}>
      {score.toFixed(1)}
      <span className="text-xs font-normal text-muted-foreground">/100</span>
    </span>
  );
}

export default function ClientReportsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<EvalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    const fetchReports = async () => {
      try {
        const { data: clientData } = await supabase
          .from('clients')
          .select('id')
          .eq('auth_user_id', user.id)
          .single();

        if (!clientData) return;

        const { data: supplierData } = await supabase
          .from('suppliers')
          .select('id, name, industry')
          .eq('client_id', clientData.id);

        if (!supplierData || supplierData.length === 0) return;

        const supplierIds = supplierData.map((s) => s.id);
        const supplierMap = Object.fromEntries(supplierData.map((s) => [s.id, s]));

        // Fetch completed evaluations including the full evaluation_data JSONB
        const { data: evalData } = await (supabase as any)
          .from('tprm_evaluations')
          .select('id, supplier_id, overall_score, criticality_level, updated_at, evaluation_data')
          .in('supplier_id', supplierIds)
          .in('status', ['completed', 'approved', 'rejected'])
          .order('updated_at', { ascending: false });

        if (!evalData || evalData.length === 0) return;

        const built: EvalRow[] = evalData.map((e: any) => {
          const sup = supplierMap[e.supplier_id];
          return {
            id: e.id,
            supplierName: sup?.name ?? 'Unknown supplier',
            supplierIndustry: sup?.industry ?? null,
            overallScore: e.overall_score,
            criticalityLevel: e.criticality_level,
            evaluatedAt: e.updated_at,
            evaluationData: e.evaluation_data as EvaluationData | null,
          };
        });

        setRows(built);
      } finally {
        setLoading(false);
      }
    };

    fetchReports();
  }, [user]);

  const handleDownload = (row: EvalRow) => {
    if (!row.evaluationData) {
      toast.error('Evaluation data unavailable for this report.');
      return;
    }
    if (!row.evaluationData.compositeRiskScore) {
      toast.error('The composite score is missing — the report cannot be generated.');
      return;
    }

    setDownloading(row.id);
    try {
      generateEvaluationDetailedPdf(row.evaluationData);
      toast.success(`Report ${row.supplierName} downloaded.`);
    } catch (err) {
      console.error('PDF generation error:', err);
      toast.error('Error generating the PDF report.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Reports</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Complete TPRM assessment reports for your suppliers — including all 6 stages of the assessment cycle.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : rows.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-20 text-center">
              <div className="h-16 w-16 bg-blue-50 text-blue-400 rounded-full flex items-center justify-center mb-4">
                <FileBarChart size={32} />
              </div>
              <h3 className="text-lg font-semibold text-slate-800 mb-1">No reports available</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Reports will appear here once your suppliers have completed the TPRM assessment cycle.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" />
                {rows.length} report{rows.length > 1 ? 's' : ''} available
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {rows.map((row) => {
                  const hasFullData = !!row.evaluationData?.compositeRiskScore;
                  return (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <ShieldAlert className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate text-slate-900">{row.supplierName}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {row.supplierIndustry ?? 'Industry not specified'}
                            {' · '}
                            {new Date(row.evaluatedAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </p>
                          {!hasFullData && (
                            <p className="text-[11px] text-amber-600 flex items-center gap-1 mt-0.5">
                              <AlertCircle className="h-3 w-3" />
                              Partial data — simplified report
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-6 shrink-0">
                        <div className="text-right hidden sm:block">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Score</p>
                          <ScoreBadge score={row.overallScore} />
                        </div>
                        <div className="text-right hidden sm:block">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Criticality</p>
                          <CriticalityBadge level={row.criticalityLevel} />
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 shrink-0"
                          onClick={() => handleDownload(row)}
                          disabled={downloading === row.id || !hasFullData}
                          title={!hasFullData ? 'Insufficient data to generate the report' : undefined}
                        >
                          {downloading === row.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          Download
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
