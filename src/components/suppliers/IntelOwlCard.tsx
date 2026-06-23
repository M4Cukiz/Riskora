import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  RefreshCw, Loader2, ShieldAlert, ShieldCheck,
  AlertTriangle, CheckCircle2, ChevronDown, ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { runThreatIntelCheck, type IntelOwlResult } from '@/services/threatIntelligenceService';

interface Props {
  supplierId: string;
  supplierName: string;
  supplierWebsite: string | null;
}

interface StoredResult {
  checked_at: string;
  intelowl: IntelOwlResult;
}

const SESSION_KEY = (id: string) => `intelowl_result_${id}`;

function threatColor(score: number) {
  if (score >= 75) return 'text-red-600';
  if (score >= 50) return 'text-orange-500';
  if (score >= 25) return 'text-yellow-600';
  return 'text-green-600';
}

function threatBadgeVariant(score: number): 'destructive' | 'secondary' | 'outline' {
  if (score >= 50) return 'destructive';
  if (score >= 25) return 'secondary';
  return 'outline';
}

function verdictIcon(verdict: string, score: number) {
  if (verdict === 'malicious' || score > 0) {
    return <ShieldAlert className="h-5 w-5 text-red-500" />;
  }
  return <ShieldCheck className="h-5 w-5 text-green-500" />;
}

export function IntelOwlCard({ supplierId, supplierName, supplierWebsite }: Props) {
  const [result, setResult] = useState<StoredResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [showFindings, setShowFindings] = useState(false);

  // Restore last result from sessionStorage so it survives tab switches
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY(supplierId));
      if (stored) setResult(JSON.parse(stored));
    } catch { /* ignore */ }
  }, [supplierId]);

  const runAnalysis = async () => {
    if (!supplierWebsite) {
      toast.error('No website provided for this supplier');
      return;
    }
    setLoading(true);
    try {
      const check = await runThreatIntelCheck({
        id:      supplierId,
        name:    supplierName,
        website: supplierWebsite,
      });

      if (!check.sources.intelowl) {
        toast.error('IntelOwl unavailable', {
          description: 'Check that IntelOwl is running and the secrets are configured.',
        });
        return;
      }

      const stored: StoredResult = {
        checked_at: check.checked_at,
        intelowl:   check.sources.intelowl,
      };
      setResult(stored);
      sessionStorage.setItem(SESSION_KEY(supplierId), JSON.stringify(stored));

      const verdict = check.sources.intelowl.verdict;
      const score   = check.sources.intelowl.threat_score;
      if (verdict === 'malicious') {
        toast.warning(`IntelOwl: threat detected (score ${score}%)`, {
          description: `${check.sources.intelowl.malicious_count} analyzer(s) flagged this domain.`,
        });
      } else {
        toast.success('IntelOwl: clean domain', {
          description: 'No analyzer detected a threat.',
        });
      }
    } catch (err: any) {
      toast.error('IntelOwl error', { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  const io = result?.intelowl;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
            Threat Intelligence (IntelOwl)
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={runAnalysis}
            disabled={loading}
            className="h-7 gap-1 text-xs"
          >
            {loading
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <RefreshCw className="h-3.5 w-3.5" />
            }
            {io ? 'Re-run' : 'Analyze'}
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading && (
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground text-center">
              Analysis in progress — IntelOwl is querying {io ? 'the' : 'its'} analyzers…
            </p>
            <Progress value={undefined} className="h-1.5 animate-pulse" />
          </div>
        )}

        {!loading && !io && (
          <div className="text-center py-4 space-y-2">
            <p className="text-sm text-muted-foreground">
              No analysis yet. Click Analyze to run the check.
            </p>
            <Button size="sm" onClick={runAnalysis} disabled={loading || !supplierWebsite} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              Run analysis
            </Button>
            {!supplierWebsite && (
              <p className="text-xs text-destructive">No website provided for this supplier.</p>
            )}
          </div>
        )}

        {!loading && io && (
          <div className="space-y-4">
            {/* Score row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {verdictIcon(io.verdict, io.threat_score)}
                <div>
                  <p className={`text-2xl font-bold leading-none ${threatColor(io.threat_score)}`}>
                    {io.threat_score}
                    <span className="text-sm font-normal text-muted-foreground ml-1">%</span>
                  </p>
                  <p className={`text-xs font-medium mt-0.5 ${threatColor(io.threat_score)}`}>
                    {io.verdict === 'malicious' ? 'Threat detected' : 'Clean domain'}
                  </p>
                </div>
              </div>
              <div className="text-right space-y-1">
                <Badge variant={threatBadgeVariant(io.threat_score)} className="text-xs">
                  {io.malicious_count} / {io.total_analyzers} analyzers
                </Badge>
                <p className="text-xs text-muted-foreground">Job #{io.job_id}</p>
              </div>
            </div>

            {/* Threat score bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Threat score</span>
                <span>{io.threat_score}%</span>
              </div>
              <Progress
                value={io.threat_score}
                className={`h-2 ${io.threat_score >= 50 ? '[&>div]:bg-red-500' : io.threat_score >= 25 ? '[&>div]:bg-orange-400' : '[&>div]:bg-green-500'}`}
              />
            </div>

            {/* Findings toggle */}
            {io.findings.length > 0 && (
              <div className="space-y-2">
                <button
                  onClick={() => setShowFindings(v => !v)}
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showFindings ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {io.findings.length} signal{io.findings.length > 1 ? 's' : ''} detected
                </button>

                {showFindings && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {io.findings.map((f, i) => (
                      <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50/60 border border-red-100 text-xs">
                        <AlertTriangle className="h-3.5 w-3.5 text-red-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-red-900 truncate">{f.analyzer}</p>
                          <p className="text-red-700 mt-0.5 line-clamp-2">{f.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {io.verdict === 'clean' && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-green-50 border border-green-100 text-xs text-green-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                No analyzer detected a threat on this domain.
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Last analysis:{' '}
              {new Date(result!.checked_at).toLocaleString('en-US', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
              })}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
