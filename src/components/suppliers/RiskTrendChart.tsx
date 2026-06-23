import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useRiskTrend } from '@/hooks/useRemediation';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Area,
  ComposedChart,
  Legend,
} from 'recharts';
import { Loader2, TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface RiskTrendChartProps {
  supplierId: string;
}

const LEVEL_COLORS = {
  low:      { bg: 'rgba(34, 197, 94, 0.08)',  border: '#22c55e' },
  medium:   { bg: 'rgba(234, 179, 8, 0.08)',   border: '#eab308' },
  high:     { bg: 'rgba(249, 115, 22, 0.08)', border: '#f97316' },
  critical: { bg: 'rgba(239, 68, 68, 0.08)',  border: '#ef4444' },
};

export function RiskTrendChart({ supplierId }: RiskTrendChartProps) {
  const { history, isLoading } = useRiskTrend(supplierId);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <Card>
        <CardContent className="text-center py-12">
          <TrendingUp className="h-12 w-12 mx-auto mb-4 text-muted-foreground/40" />
          <p className="text-muted-foreground">
            No score history available. Trends will appear after the first approved evaluation.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Transform data for chart
  const chartData = history.map(snapshot => ({
    date: new Date(snapshot.recorded_at).toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
    }),
    fullDate: new Date(snapshot.recorded_at).toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    inherent: snapshot.inherent_score,
    residual: snapshot.residual_score,
    mitigationGap: snapshot.residual_score - snapshot.inherent_score,
    level: snapshot.criticality_level,
    confidence: snapshot.confidence_level,
    openActions: snapshot.open_actions_count,
    resolvedActions: snapshot.resolved_actions_count,
    pillarScores: snapshot.pillar_scores,
  }));

  // Trend indicators
  const latest = chartData[chartData.length - 1];
  const previous = chartData.length >= 2 ? chartData[chartData.length - 2] : null;
  const inherentTrend = previous ? latest.inherent - previous.inherent : 0;
  const residualTrend = previous ? latest.residual - previous.residual : 0;

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <ScoreCard
          label="Inherent Score"
          subtitle="Before mitigations"
          score={latest.inherent}
          trend={inherentTrend}
          color="#6366f1"
        />
        <ScoreCard
          label="Residual Score"
          subtitle="After mitigations"
          score={latest.residual}
          trend={residualTrend}
          color="#22c55e"
        />
        <Card className="border bg-muted/30">
          <CardContent className="pt-4 pb-4 text-center">
            <p className="text-xs text-muted-foreground mb-1">Mitigation effect</p>
            <p className="text-3xl font-bold text-emerald-600">
              +{latest.mitigationGap}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              points gained
            </p>
            <div className="flex items-center justify-center gap-2 mt-2">
              <Badge variant="outline" className="text-xs">
                {latest.openActions} open actions
              </Badge>
              <Badge variant="outline" className="text-xs text-green-700 border-green-200 bg-green-50">
                {latest.resolvedActions} resolved
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-5 w-5 text-primary" />
            Risk score trend
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="inherentGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.15} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="residualGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity={0.15} />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />

                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e5e7eb' }}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e5e7eb' }}
                  width={35}
                />

                {/* Risk zone reference lines */}
                <ReferenceLine y={40} stroke="#ef4444" strokeDasharray="5 5" strokeOpacity={0.4} />
                <ReferenceLine y={60} stroke="#eab308" strokeDasharray="5 5" strokeOpacity={0.4} />
                <ReferenceLine y={80} stroke="#22c55e" strokeDasharray="5 5" strokeOpacity={0.4} />

                <Tooltip content={<CustomTooltip />} />
                <Legend
                  verticalAlign="top"
                  height={36}
                  iconType="line"
                  formatter={(value: string) => (
                    <span className="text-xs text-muted-foreground">{value}</span>
                  )}
                />

                {/* Area fills */}
                <Area
                  type="monotone"
                  dataKey="inherent"
                  fill="url(#inherentGradient)"
                  stroke="none"
                  name="Inherent Risk"
                />

                {/* Lines */}
                <Line
                  type="monotone"
                  dataKey="inherent"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 6 }}
                  name="Inherent Risk"
                />
                <Line
                  type="monotone"
                  dataKey="residual"
                  stroke="#22c55e"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#22c55e', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 6 }}
                  name="Residual Risk"
                  strokeDasharray="6 3"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Risk zone legend */}
          <div className="flex flex-wrap items-center justify-center gap-4 mt-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-red-100 border border-red-300" />
              0–40 Critical
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-yellow-100 border border-yellow-300" />
              40–60 High
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-green-100 border border-green-300" />
              60–80 Medium
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-300" />
              80–100 Low
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Sub-components ──────────────────────────

function ScoreCard({
  label,
  subtitle,
  score,
  trend,
  color,
}: {
  label: string;
  subtitle: string;
  score: number;
  trend: number;
  color: string;
}) {
  const TrendIcon = trend > 0 ? TrendingUp : trend < 0 ? TrendingDown : Minus;
  const trendColor = trend > 0 ? 'text-green-600' : trend < 0 ? 'text-red-600' : 'text-gray-400';

  return (
    <Card className="border">
      <CardContent className="pt-4 pb-4 text-center">
        <p className="text-xs text-muted-foreground mb-1">{label}</p>
        <p className="text-3xl font-bold" style={{ color }}>
          {score}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        {trend !== 0 && (
          <div className={`flex items-center justify-center gap-1 mt-2 text-xs ${trendColor}`}>
            <TrendIcon className="h-3.5 w-3.5" />
            <span>{trend > 0 ? '+' : ''}{trend} pts</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;

  const data = payload[0]?.payload;
  if (!data) return null;

  return (
    <div className="bg-white border rounded-lg shadow-lg p-3 text-sm max-w-xs">
      <p className="font-semibold text-slate-900 mb-2">{data.fullDate}</p>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            Inherent
          </span>
          <span className="font-semibold">{data.inherent}/100</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-500" />
            Residual
          </span>
          <span className="font-semibold">{data.residual}/100</span>
        </div>
        {data.mitigationGap > 0 && (
          <div className="flex items-center justify-between gap-4 text-emerald-600">
            <span>Mitigation</span>
            <span>+{data.mitigationGap} pts</span>
          </div>
        )}
        <hr className="my-1" />
        {data.pillarScores && (
          <div className="text-xs text-muted-foreground space-y-0.5">
            {data.pillarScores.questionnaireMaturity !== undefined && (
              <div className="flex justify-between"><span>Questionnaire</span><span>{data.pillarScores.questionnaireMaturity}</span></div>
            )}
            {data.pillarScores.criticalityExposure !== undefined && (
              <div className="flex justify-between"><span>Criticality</span><span>{data.pillarScores.criticalityExposure}</span></div>
            )}
            {data.pillarScores.documentCompliance !== undefined && (
              <div className="flex justify-between"><span>Documents</span><span>{data.pillarScores.documentCompliance}</span></div>
            )}
            {data.pillarScores.sanctionsIntelligence !== undefined && (
              <div className="flex justify-between"><span>Sanctions</span><span>{data.pillarScores.sanctionsIntelligence}</span></div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
