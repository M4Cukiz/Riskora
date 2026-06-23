import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RiskTrendChart } from '@/components/suppliers/RiskTrendChart';
import { supabase } from 'integrations/supabase/client';
import { gatherCompanyIntelligence } from '@/services/researchApiService';
import { Globe, Loader2, RefreshCw, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { SupplierIntelligence } from '@/types/database';

const TYPE_LABELS: Record<string, string> = {
  company_info:   '📋 Company Information',
  security:       '🔒 Security Posture',
  certifications: '✅ Certifications & Compliance',
  threat_intel:   '⚠️ Threats & Incidents',
  news:           '📰 Market & Reputation',
};

interface Props {
  supplierId:   string;
  supplierName: string;
}

export function IntelligenceTab({ supplierId, supplierName }: Props) {
  const [intelligence, setIntelligence] = useState<SupplierIntelligence[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('supplier_intelligence')
        .select('*')
        .eq('supplier_id', supplierId)
        .order('collected_at', { ascending: false });
      if (error) throw error;
      setIntelligence((data as SupplierIntelligence[]) || []);
    } catch {
      toast.error("Error loading intelligence data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // Poll for 60s to catch delayed saves from OSINT agents
    let count = 0;
    const iv = setInterval(() => {
      count++;
      if (count < 6) load();
      else clearInterval(iv);
    }, 10_000);
    return () => clearInterval(iv);
  }, [supplierId]); // eslint-disable-line

  const handleScan = async () => {
    if (!supplierName) return;
    setLoading(true);
    try {
      const intel = await gatherCompanyIntelligence(supplierName);
      if (intel.crawlResults?.length > 0) {
        const records = intel.crawlResults.map((r: any) => ({
          supplier_id:      supplierId,
          source:           r.source,
          data_type:        r.dataType,
          title:            r.title,
          content:          r.content,
          confidence_score: r.confidenceScore,
          collected_at:     r.foundAt,
          metadata:         {
            ...(r.severity ? { severity: r.severity } : {}),
            ...(r.url      ? { url: r.url }           : {}),
          },
        }));
        const { error } = await supabase.from('supplier_intelligence').insert(records as any);
        if (error) throw error;
        toast.success(`${records.length} new intelligence points`);
      }
    } catch {
      toast.error('Collection failed');
    } finally {
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <RiskTrendChart supplierId={supplierId} />

      <Card className="shadow-sm border-slate-200 overflow-hidden">
        <CardHeader className="pb-6 bg-slate-50/30 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="text-xl font-black text-slate-900 flex items-center gap-3">
                <Globe className="h-7 w-7 text-primary" />
                OSINT & Intelligence
              </CardTitle>
              <CardDescription className="text-slate-500">
                Continuous monitoring of external sources and cyber-intelligence
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              className="gap-2 bg-white shadow-sm border-slate-200 hover:bg-slate-50"
              onClick={handleScan}
            >
              {loading
                ? <Loader2 className="h-4 w-4 animate-spin text-primary" />
                : <RefreshCw className="h-4 w-4" />
              }
              AI Scanner
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="py-24 flex flex-col items-center text-slate-400">
              <Loader2 className="h-12 w-12 animate-spin mb-4 text-primary/40" />
              <p className="font-medium animate-pulse">Extracting security data...</p>
            </div>
          ) : intelligence.length === 0 ? (
            <div className="py-24 text-center bg-slate-50/20">
              <div className="h-20 w-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                <Globe className="h-10 w-10 text-slate-300" />
              </div>
              <p className="text-slate-500 font-bold">No intelligence collected</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                Use the AI scanner to explore public vulnerabilities and certifications.
              </p>
            </div>
          ) : (
            <div className="p-8 space-y-8">
              {['company_info', 'security', 'certifications', 'threat_intel', 'news'].map((dataType) => {
                const items = intelligence.filter(i => i.data_type === dataType);
                if (items.length === 0) return null;
                return (
                  <div key={dataType} className="space-y-4">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 border-l-2 border-primary pl-3">
                      {TYPE_LABELS[dataType]}
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className={`p-5 rounded-2xl border transition-all duration-300 hover:shadow-xl hover:translate-y-[-2px] ${
                            dataType === 'threat_intel'
                              ? 'bg-red-50/40 border-red-100 ring-1 ring-red-200/20'
                              : 'bg-white border-slate-100 shadow-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <h5 className={`font-black text-sm leading-tight ${dataType === 'threat_intel' ? 'text-red-900' : 'text-slate-900'}`}>
                              {item.title}
                            </h5>
                            <Badge variant="secondary" className="text-[9px] font-bold h-5 px-1.5 bg-slate-100 border-none shrink-0">
                              {Math.round((item.confidence_score || 0) * 100)}%
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-500 leading-relaxed mb-6 line-clamp-4 font-medium">
                            {item.content}
                          </p>
                          <div className="flex items-center justify-between mt-auto pt-4 border-t border-slate-50">
                            <div className="flex items-center gap-2">
                              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{item.source}</span>
                              {item.collected_at && (
                                <span className="text-[9px] text-slate-300">• {new Date(item.collected_at).toLocaleDateString()}</span>
                              )}
                            </div>
                            {(item as any).url && (
                              <a
                                href={(item as any).url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[9px] font-black text-primary hover:text-primary/70 flex items-center gap-1.5 transition-colors"
                              >
                                SOURCE <ExternalLink size={10} />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
