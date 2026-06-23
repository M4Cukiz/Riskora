import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, ReferenceLine, Label,
} from 'recharts';
import { Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

interface HeatmapPoint {
  supplierId: string;
  supplierName: string;
  clientName: string;
  likelihood: number;   // 1–5
  impact: number;       // 1–5
  score: number;
  criticality: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const CRIT_TO_IMPACT: Record<string, number> = {
  very_high: 5, critical: 5, high: 4, medium: 3, low: 2,
};

function scoreToLikelihood(score: number): number {
  // Lower risk score → higher likelihood of incident
  if (score < 30) return 5;
  if (score < 45) return 4;
  if (score < 60) return 3;
  if (score < 75) return 2;
  return 1;
}

function riskZone(l: number, i: number): string {
  const r = l * i;
  if (r >= 16) return 'critical';
  if (r >= 9)  return 'high';
  if (r >= 4)  return 'medium';
  return 'low';
}

const ZONE_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high:     '#f97316',
  medium:   '#eab308',
  low:      '#22c55e',
};

const ZONE_LABELS: Record<string, string> = {
  critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low',
};

// ── Custom tooltip ────────────────────────────────────────────────────────────

function HeatmapTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d: HeatmapPoint = payload[0].payload;
  const zone = riskZone(d.likelihood, d.impact);
  return (
    <div className="bg-background border border-border rounded-lg p-3 shadow-lg text-sm max-w-[220px]">
      <p className="font-semibold truncate">{d.supplierName}</p>
      <p className="text-xs text-muted-foreground mb-2">{d.clientName}</p>
      <div className="space-y-1 text-xs">
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Likelihood</span>
          <span className="font-medium">{d.likelihood} / 5</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Impact</span>
          <span className="font-medium">{d.impact} / 5</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Risk score</span>
          <span className="font-medium">{Math.round(d.score)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Zone</span>
          <span className="font-semibold" style={{ color: ZONE_COLORS[zone] }}>
            {ZONE_LABELS[zone]}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export function RiskHeatmap() {
  const [points, setPoints] = useState<HeatmapPoint[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Latest risk score per supplier
      const { data: scores, error } = await supabase
        .from('risk_score_history')
        .select('supplier_id, inherent_score, criticality_level, recorded_at')
        .order('recorded_at', { ascending: false });

      if (error) throw error;

      // Deduplicate to latest per supplier
      const latest = new Map<string, typeof scores[0]>();
      for (const r of scores ?? []) {
        if (!latest.has(r.supplier_id)) latest.set(r.supplier_id, r);
      }

      const supplierIds = [...latest.keys()];
      if (supplierIds.length === 0) { setPoints([]); return; }

      const { data: suppliers } = await supabase
        .from('suppliers')
        .select('id, name, clients!inner(name)')
        .in('id', supplierIds);

      const nameMap = new Map<string, { name: string; client: string }>();
      for (const s of suppliers ?? []) {
        nameMap.set(s.id, { name: s.name, client: (s as any).clients?.name ?? '—' });
      }

      const pts: HeatmapPoint[] = [];
      for (const [sid, row] of latest) {
        const info = nameMap.get(sid);
        if (!info) continue;
        const likelihood = scoreToLikelihood(row.inherent_score);
        const impact = CRIT_TO_IMPACT[row.criticality_level] ?? 3;
        // Jitter slightly so overlapping dots are visible
        pts.push({
          supplierId: sid,
          supplierName: info.name,
          clientName: info.client,
          likelihood: likelihood + (Math.random() - 0.5) * 0.3,
          impact:     impact     + (Math.random() - 0.5) * 0.3,
          score: row.inherent_score,
          criticality: row.criticality_level,
        });
      }
      setPoints(pts);
    } catch (err: any) {
      toast.error('Error loading heatmap', { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []); // eslint-disable-line

  const zoneCounts = points.reduce((acc, p) => {
    const z = riskZone(Math.round(p.likelihood), Math.round(p.impact));
    acc[z] = (acc[z] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Risk matrix — Likelihood × Impact</CardTitle>
            <CardDescription className="mt-0.5">
              Each point represents a supplier. Position calculated from the risk score and criticality level.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={fetchData} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
        {/* Zone legend + counts */}
        <div className="flex flex-wrap gap-2 mt-2">
          {(['critical','high','medium','low'] as const).map(z => (
            <span key={z} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border"
              style={{ borderColor: ZONE_COLORS[z], color: ZONE_COLORS[z], background: ZONE_COLORS[z] + '18' }}>
              <span className="h-2 w-2 rounded-full" style={{ background: ZONE_COLORS[z] }} />
              {ZONE_LABELS[z]} — {zoneCounts[z] ?? 0} supplier{(zoneCounts[z] ?? 0) !== 1 ? 's' : ''}
            </span>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          </div>
        ) : points.length === 0 ? (
          <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
            No score data available.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={380}>
            <ScatterChart margin={{ top: 20, right: 30, bottom: 40, left: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />

              {/* Risk zone background bands — drawn as reference lines */}
              {/* Critical zone: x≥3 AND y≥3 — approximated with shading via reference areas */}
              <ReferenceLine x={3} stroke="#ef444430" strokeWidth={1} strokeDasharray="4 4" />
              <ReferenceLine y={3} stroke="#ef444430" strokeWidth={1} strokeDasharray="4 4" />

              <XAxis
                type="number" dataKey="likelihood"
                domain={[0.5, 5.5]} ticks={[1,2,3,4,5]}
                tickFormatter={v => ['','Very low','Low','Medium','High','Very high'][v] ?? v}
                tick={{ fontSize: 11 }}
              >
                <Label value="Likelihood →" offset={-10} position="insideBottom" style={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
              </XAxis>
              <YAxis
                type="number" dataKey="impact"
                domain={[0.5, 5.5]} ticks={[1,2,3,4,5]}
                tickFormatter={v => ['','Very low','Low','Medium','High','Very high'][v] ?? v}
                tick={{ fontSize: 11 }}
              >
                <Label value="Impact →" angle={-90} position="insideLeft" offset={10} style={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
              </YAxis>

              <Tooltip content={<HeatmapTooltip />} />

              <Scatter data={points} r={7}>
                {points.map((p, i) => {
                  const zone = riskZone(Math.round(p.likelihood), Math.round(p.impact));
                  return (
                    <Cell
                      key={i}
                      fill={ZONE_COLORS[zone]}
                      fillOpacity={0.85}
                      stroke={ZONE_COLORS[zone]}
                      strokeWidth={1.5}
                    />
                  );
                })}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
