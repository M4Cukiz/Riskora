import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Tooltip, Legend,
} from 'recharts';
import { RefreshCw, Loader2, ShieldCheck, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

// ── Framework definitions ─────────────────────────────────────────────────────
// Each framework maps to a weighted combination of pillar scores.
// pillarScores keys (from risk_score_history.pillar_scores JSONB):
//   questionnaireMaturity, criticalityExposure, documentCompliance, sanctionsIntelligence

interface Framework {
  id:          string;
  name:        string;
  description: string;
  color:       string;
  // Weight of each pillar 0–1 (sum = 1)
  weights: {
    questionnaireMaturity:  number;
    documentCompliance:     number;
    sanctionsIntelligence:  number;
    criticalityExposure:    number;
  };
  // Score threshold to be considered "compliant"
  threshold: number;
}

const FRAMEWORKS: Framework[] = [
  {
    id: 'iso27001',
    name: 'ISO 27001',
    description: 'Information security management system',
    color: '#2563eb',
    weights: { questionnaireMaturity: 0.45, documentCompliance: 0.35, sanctionsIntelligence: 0.10, criticalityExposure: 0.10 },
    threshold: 65,
  },
  {
    id: 'dora',
    name: 'DORA (Art. 28–30)',
    description: 'Digital Operational Resilience Act — ICT third-party risk',
    color: '#7c3aed',
    weights: { questionnaireMaturity: 0.40, documentCompliance: 0.25, sanctionsIntelligence: 0.15, criticalityExposure: 0.20 },
    threshold: 60,
  },
  {
    id: 'nis2',
    name: 'NIS 2',
    description: 'Network and Information Security Directive',
    color: '#0891b2',
    weights: { questionnaireMaturity: 0.35, documentCompliance: 0.30, sanctionsIntelligence: 0.20, criticalityExposure: 0.15 },
    threshold: 60,
  },
  {
    id: 'gdpr',
    name: 'GDPR',
    description: 'General Data Protection Regulation',
    color: '#059669',
    weights: { questionnaireMaturity: 0.30, documentCompliance: 0.45, sanctionsIntelligence: 0.10, criticalityExposure: 0.15 },
    threshold: 65,
  },
];

// ── Types ─────────────────────────────────────────────────────────────────────

interface SupplierCompliance {
  supplierId: string;
  supplierName: string;
  scores: Record<string, number>; // frameworkId → 0-100
}

interface AggStats {
  frameworkId:   string;
  name:          string;
  color:         string;
  compliantPct:  number;
  avgScore:      number;
  compliantCount: number;
  total:         number;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function CompliancePosture() {
  const [stats, setStats] = useState<AggStats[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierCompliance[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: scores, error } = await supabase
        .from('risk_score_history')
        .select('supplier_id, pillar_scores, recorded_at')
        .order('recorded_at', { ascending: false });

      if (error) throw error;

      // Latest pillar scores per supplier
      const latest = new Map<string, Record<string, number>>();
      for (const r of scores ?? []) {
        if (!latest.has(r.supplier_id) && r.pillar_scores) {
          latest.set(r.supplier_id, r.pillar_scores as Record<string, number>);
        }
      }

      if (latest.size === 0) { setStats([]); setSuppliers([]); return; }

      const supplierIds = [...latest.keys()];
      const { data: supplierRows } = await supabase
        .from('suppliers')
        .select('id, name')
        .in('id', supplierIds);

      const nameMap = new Map((supplierRows ?? []).map(s => [s.id, s.name]));

      // Compute per-supplier compliance scores for each framework
      const supplierComplianceList: SupplierCompliance[] = [];
      for (const [sid, pillars] of latest) {
        const frameworkScores: Record<string, number> = {};
        for (const fw of FRAMEWORKS) {
          const s =
            (pillars.questionnaireMaturity  ?? 50) * fw.weights.questionnaireMaturity +
            (pillars.documentCompliance      ?? 50) * fw.weights.documentCompliance +
            (pillars.sanctionsIntelligence   ?? 50) * fw.weights.sanctionsIntelligence +
            (pillars.criticalityExposure      ?? 50) * fw.weights.criticalityExposure;
          frameworkScores[fw.id] = Math.round(Math.min(100, Math.max(0, s)));
        }
        supplierComplianceList.push({
          supplierId: sid,
          supplierName: nameMap.get(sid) ?? sid,
          scores: frameworkScores,
        });
      }

      // Aggregate per framework
      const aggStats: AggStats[] = FRAMEWORKS.map(fw => {
        const fwScores = supplierComplianceList.map(s => s.scores[fw.id] ?? 0);
        const compliant = fwScores.filter(s => s >= fw.threshold).length;
        return {
          frameworkId:    fw.id,
          name:           fw.name,
          color:          fw.color,
          compliantPct:   fwScores.length > 0 ? Math.round((compliant / fwScores.length) * 100) : 0,
          avgScore:       fwScores.length > 0 ? Math.round(fwScores.reduce((a, b) => a + b, 0) / fwScores.length) : 0,
          compliantCount: compliant,
          total:          fwScores.length,
        };
      });

      setStats(aggStats);
      setSuppliers(supplierComplianceList.sort((a, b) => {
        const avgA = Object.values(a.scores).reduce((x, y) => x + y, 0) / FRAMEWORKS.length;
        const avgB = Object.values(b.scores).reduce((x, y) => x + y, 0) / FRAMEWORKS.length;
        return avgA - avgB; // worst first
      }).slice(0, 15));

    } catch (err: any) {
      toast.error('Error loading compliance', { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []); // eslint-disable-line

  // Radar data: one spoke per framework, one series per supplier (top 5 only for readability)
  const radarData = FRAMEWORKS.map(fw => ({
    framework: fw.name,
    ...Object.fromEntries(
      stats.map(s => [s.name, s.avgScore])
    ),
  }));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={fetchData} className="gap-1.5">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Framework score cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <Card key={s.frameworkId}>
            <CardContent className="pt-5 pb-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="text-sm font-semibold">{s.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {s.compliantCount} / {s.total} compliant
                  </p>
                </div>
                {s.compliantPct >= 70
                  ? <ShieldCheck className="h-5 w-5 text-green-500 shrink-0" />
                  : <AlertTriangle className="h-5 w-5 text-orange-500 shrink-0" />
                }
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Compliance</span>
                  <span className="font-bold" style={{ color: s.color }}>{s.compliantPct}%</span>
                </div>
                <Progress value={s.compliantPct} className="h-2" style={{ '--progress-color': s.color } as React.CSSProperties} />
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Average score</span>
                  <span className="font-medium">{s.avgScore} / 100</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Radar overview + worst suppliers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Average portfolio score by framework</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No data available.</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <RadarChart data={stats.map(s => ({ framework: s.name, score: s.avgScore, pct: s.compliantPct }))}>
                  <PolarGrid stroke="hsl(var(--border))" />
                  <PolarAngleAxis dataKey="framework" tick={{ fontSize: 11 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Radar name="Average score" dataKey="score" stroke="#2563eb" fill="#2563eb" fillOpacity={0.25} strokeWidth={2} />
                  <Radar name="% Compliant" dataKey="pct" stroke="#22c55e" fill="#22c55e" fillOpacity={0.15} strokeWidth={2} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: any, n: any) => [`${v}${n === '% Compliant' ? '%' : '/100'}`, n]} />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Least compliant suppliers (top 15)</CardTitle>
            <CardDescription className="text-xs">Sorted by ascending average score</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {suppliers.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8 px-4">No data available.</p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left px-4 py-2 font-medium text-muted-foreground">Supplier</th>
                    {FRAMEWORKS.map(fw => (
                      <th key={fw.id} className="text-center px-2 py-2 font-medium" style={{ color: fw.color }}>
                        {fw.name.split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {suppliers.map(s => {
                    const avg = Math.round(Object.values(s.scores).reduce((a, b) => a + b, 0) / FRAMEWORKS.length);
                    return (
                      <tr key={s.supplierId} className="hover:bg-muted/40">
                        <td className="px-4 py-1.5 font-medium truncate max-w-[140px]">{s.supplierName}</td>
                        {FRAMEWORKS.map(fw => {
                          const sc = s.scores[fw.id] ?? 0;
                          const ok = sc >= fw.threshold;
                          return (
                            <td key={fw.id} className="text-center px-2 py-1.5">
                              <span className={`font-semibold ${ok ? 'text-green-600' : 'text-red-500'}`}>
                                {sc}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
