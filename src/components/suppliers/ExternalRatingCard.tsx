import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Loader2, Wifi, ShieldAlert, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

interface ExternalRating {
  domain: string | null;
  open_ports: number;
  vulnerability_count: number;
  exposure_score: number;
  fetched_at: string;
}

interface Props {
  supplierId: string;
}

function scoreColor(s: number) {
  if (s < 40) return 'text-red-600';
  if (s < 65) return 'text-orange-500';
  if (s < 80) return 'text-yellow-600';
  return 'text-green-600';
}

function scoreLabel(s: number) {
  if (s < 40) return 'Critical';
  if (s < 65) return 'High';
  if (s < 80) return 'Moderate';
  return 'Low';
}

export function ExternalRatingCard({ supplierId }: Props) {
  const [rating, setRating] = useState<ExternalRating | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRating = async () => {
    const { data } = await supabase
      .from('external_ratings')
      .select('domain, open_ports, vulnerability_count, exposure_score, fetched_at')
      .eq('supplier_id', supplierId)
      .eq('provider', 'shodan')
      .order('fetched_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setRating(data ?? null);
    setLoading(false);
  };

  useEffect(() => { loadRating(); }, [supplierId]); // eslint-disable-line

  const refresh = async () => {
    setRefreshing(true);
    try {
      const { error } = await supabase.functions.invoke('fetch-external-ratings', {
        body: { supplier_id: supplierId },
      });
      if (error) throw error;
      await loadRating();
      toast.success('Exposure score updated');
    } catch (err: any) {
      toast.error('Shodan error', { description: err.message });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Wifi className="h-4 w-4 text-primary" />
            External exposure (Shodan)
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing} className="h-7 gap-1 text-xs">
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : !rating ? (
          <div className="text-center py-4 space-y-2">
            <p className="text-sm text-muted-foreground">No data. Click Refresh to run the analysis.</p>
            <Button size="sm" onClick={refresh} disabled={refreshing} className="gap-1.5">
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Run analysis
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {rating.exposure_score >= 65
                  ? <ShieldCheck className="h-5 w-5 text-green-500" />
                  : <ShieldAlert className="h-5 w-5 text-red-500" />
                }
                <div>
                  <p className={`text-2xl font-bold leading-none ${scoreColor(rating.exposure_score)}`}>
                    {rating.exposure_score}
                    <span className="text-sm font-normal text-muted-foreground ml-1">/ 100</span>
                  </p>
                  <p className={`text-xs font-medium mt-0.5 ${scoreColor(rating.exposure_score)}`}>
                    {scoreLabel(rating.exposure_score)} exposure
                  </p>
                </div>
              </div>
              <div className="text-right space-y-1">
                <div className="flex items-center justify-end gap-1.5">
                  <Badge variant="outline" className="text-xs gap-1">
                    {rating.open_ports} open port{rating.open_ports !== 1 ? 's' : ''}
                  </Badge>
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <Badge variant={rating.vulnerability_count > 0 ? 'destructive' : 'outline'} className="text-xs">
                    {rating.vulnerability_count} CVE{rating.vulnerability_count !== 1 ? 's' : ''}
                  </Badge>
                </div>
              </div>
            </div>

            {rating.domain && (
              <p className="text-xs text-muted-foreground">
                Domain analyzed: <span className="font-mono">{rating.domain}</span>
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              Last analysis:{' '}
              {new Date(rating.fetched_at).toLocaleString('en-US', {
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
