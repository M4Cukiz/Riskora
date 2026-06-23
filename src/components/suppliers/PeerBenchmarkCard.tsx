import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, BarChart2, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { toast } from 'sonner';

interface BenchmarkResult {
  supplier_score: number;
  sector_avg: number;
  sector_min: number;
  sector_max: number;
  sector_count: number;
  percentile: number;
  industry: string;
}

interface Props {
  supplierId: string;
}

function pctColor(p: number) {
  if (p >= 75) return 'text-green-600';
  if (p >= 50) return 'text-blue-600';
  if (p >= 25) return 'text-orange-500';
  return 'text-red-600';
}

function ordinalSuffix(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (n % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
}

function pctLabel(p: number) {
  if (p >= 75) return 'Above average';
  if (p >= 50) return 'At average';
  if (p >= 25) return 'Below average';
  return 'Underperforming';
}

export function PeerBenchmarkCard({ supplierId }: Props) {
  const [data, setData] = useState<BenchmarkResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data: rows, error } = await supabase
        .rpc('get_peer_benchmark', { p_supplier_id: supplierId });
      if (error) {
        toast.error('Benchmark error', { description: error.message });
      } else {
        setData(rows?.[0] ?? null);
      }
      setLoading(false);
    };
    load();
  }, [supplierId]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <BarChart2 className="h-4 w-4 text-primary" />
          Sector benchmark
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : !data || data.sector_count === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            Not enough peers in this sector to compare.
          </p>
        ) : (
          <div className="space-y-4">
            {/* Percentile badge */}
            <div className="flex items-center gap-3">
              {data.percentile >= 50
                ? <TrendingUp className="h-5 w-5 text-green-500 shrink-0" />
                : data.percentile >= 25
                  ? <Minus className="h-5 w-5 text-yellow-500 shrink-0" />
                  : <TrendingDown className="h-5 w-5 text-red-500 shrink-0" />
              }
              <div>
                <p className={`text-2xl font-bold leading-none ${pctColor(data.percentile)}`}>
                  {data.percentile}
                  <span className="text-sm font-normal text-muted-foreground">{ordinalSuffix(data.percentile)} percentile</span>
                </p>
                <p className={`text-xs font-medium mt-0.5 ${pctColor(data.percentile)}`}>
                  {pctLabel(data.percentile)}
                </p>
              </div>
            </div>

            {/* Score comparison bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Min ({Math.round(data.sector_min)})</span>
                <span>Sector: <strong>{data.industry}</strong></span>
                <span>Max ({Math.round(data.sector_max)})</span>
              </div>
              <div className="relative h-3 bg-muted rounded-full overflow-hidden">
                {/* range bar */}
                <div className="absolute inset-y-0 bg-border rounded-full" style={{ left: 0, right: 0 }} />
                {/* sector avg marker */}
                <div
                  className="absolute inset-y-0 w-0.5 bg-blue-400"
                  style={{ left: `${((data.sector_avg - data.sector_min) / Math.max(data.sector_max - data.sector_min, 1)) * 100}%` }}
                />
                {/* this supplier */}
                <div
                  className="absolute top-0 h-3 w-3 rounded-full bg-primary border-2 border-background -translate-x-1/2"
                  style={{ left: `${((data.supplier_score - data.sector_min) / Math.max(data.sector_max - data.sector_min, 1)) * 100}%` }}
                />
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  Sector avg: <span className="font-medium text-blue-500">{Math.round(data.sector_avg)}</span>
                </span>
                <span className="text-muted-foreground">
                  This supplier: <span className="font-medium text-primary">{Math.round(data.supplier_score)}</span>
                </span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Compared to {data.sector_count} supplier{data.sector_count > 1 ? 's' : ''} in the same sector.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
