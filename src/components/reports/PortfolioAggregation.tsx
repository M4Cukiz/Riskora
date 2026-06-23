import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import { RefreshCw, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

interface AggRow { name: string; value: number }

interface AggData {
  bySector:      AggRow[];
  byCountry:     AggRow[];
  byCriticality: AggRow[];
  byStatus:      AggRow[];
  avgScoreBySector: { name: string; avgScore: number; count: number }[];
}

// ── Palette ───────────────────────────────────────────────────────────────────

const PALETTE = ['#2563eb','#16a34a','#f97316','#ef4444','#8b5cf6','#06b6d4','#eab308','#ec4899','#14b8a6','#f59e0b'];

const CRIT_COLORS: Record<string, string> = {
  very_high: '#ef4444', critical: '#ef4444',
  high:      '#f97316',
  medium:    '#eab308',
  low:       '#22c55e',
};

const STATUS_COLORS: Record<string, string> = {
  approved:     '#22c55e',
  pending:      '#eab308',
  under_review: '#3b82f6',
  rejected:     '#ef4444',
};

// ── Custom tooltip ────────────────────────────────────────────────────────────

function SimpleTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-background border border-border rounded-lg px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.fill ?? p.color }}>
          {p.name === 'avgScore' ? `Average score: ${p.value.toFixed(1)}` : `${p.name}: ${p.value}`}
        </p>
      ))}
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function countBy<T>(arr: T[], key: (item: T) => string): AggRow[] {
  const map = new Map<string, number>();
  for (const item of arr) {
    const k = key(item) || 'Unknown';
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
}

// ── Component ─────────────────────────────────────────────────────────────────

export function PortfolioAggregation() {
  const [data, setData] = useState<AggData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: suppliers, error } = await supabase
        .from('suppliers')
        .select('id, industry, country, status');
      if (error) throw error;

      const { data: scores } = await supabase
        .from('risk_score_history')
        .select('supplier_id, inherent_score, criticality_level, recorded_at')
        .order('recorded_at', { ascending: false });

      // Latest score per supplier
      const latestScore = new Map<string, { score: number; crit: string }>();
      for (const r of scores ?? []) {
        if (!latestScore.has(r.supplier_id))
          latestScore.set(r.supplier_id, { score: r.inherent_score, crit: r.criticality_level });
      }

      const rows = suppliers ?? [];

      // Avg score by sector
      const sectorScores = new Map<string, number[]>();
      for (const s of rows) {
        const sector = s.industry || 'Unknown';
        const sc = latestScore.get(s.id);
        if (sc) {
          if (!sectorScores.has(sector)) sectorScores.set(sector, []);
          sectorScores.get(sector)!.push(sc.score);
        }
      }
      const avgScoreBySector = [...sectorScores.entries()]
        .map(([name, scores]) => ({
          name,
          avgScore: scores.reduce((a, b) => a + b, 0) / scores.length,
          count: scores.length,
        }))
        .sort((a, b) => a.avgScore - b.avgScore)
        .slice(0, 8);

      setData({
        bySector:      countBy(rows, s => s.industry ?? 'Unknown'),
        byCountry:     countBy(rows, s => s.country  ?? 'Unknown'),
        byCriticality: countBy(
          [...latestScore.values()],
          v => v.crit ?? 'Unknown'
        ),
        byStatus: countBy(rows, s => s.status),
        avgScoreBySector,
      });
    } catch (err: any) {
      toast.error('Error loading aggregations', { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []); // eslint-disable-line

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={fetchData} className="gap-1.5">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Row 1: Sector distribution + avg score by sector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Suppliers by sector</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.bySector} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={110} />
                <Tooltip content={<SimpleTooltip />} />
                <Bar dataKey="value" name="Suppliers" radius={[0,4,4,0]}>
                  {data.bySector.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Average score by sector (lower = riskier)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.avgScoreBySector} layout="vertical" margin={{ left: 10, right: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={110} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-background border border-border rounded-lg px-3 py-2 text-xs shadow-lg">
                        <p className="font-semibold">{label}</p>
                        <p>Average score: <strong>{d.avgScore.toFixed(1)}</strong></p>
                        <p className="text-muted-foreground">{d.count} supplier{d.count > 1 ? 's' : ''}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="avgScore" name="Average score" radius={[0,4,4,0]}>
                  {data.avgScoreBySector.map((d, i) => (
                    <Cell key={i} fill={
                      d.avgScore < 40 ? '#ef4444'
                      : d.avgScore < 60 ? '#f97316'
                      : d.avgScore < 75 ? '#eab308'
                      : '#22c55e'
                    } />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Country + Criticality pie + Status pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">By country (top 10)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.byCountry} layout="vertical" margin={{ left: 5, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={80} />
                <Tooltip content={<SimpleTooltip />} />
                <Bar dataKey="value" name="Suppliers" fill="#2563eb" radius={[0,3,3,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Breakdown by criticality</CardTitle>
            <CardDescription className="text-xs">Based on the latest recorded score</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={data.byCriticality}
                  cx="50%" cy="45%"
                  innerRadius={50} outerRadius={80}
                  dataKey="value" nameKey="name"
                  paddingAngle={2}
                >
                  {data.byCriticality.map((d, i) => (
                    <Cell key={i} fill={CRIT_COLORS[d.name] ?? PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any, n: any) => [v, n]} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Breakdown by status</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={data.byStatus}
                  cx="50%" cy="45%"
                  innerRadius={50} outerRadius={80}
                  dataKey="value" nameKey="name"
                  paddingAngle={2}
                >
                  {data.byStatus.map((d, i) => (
                    <Cell key={i} fill={STATUS_COLORS[d.name] ?? PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any, n: any) => [v, n]} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
