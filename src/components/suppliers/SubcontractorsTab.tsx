import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Truck, Link2, Unlink, AlertTriangle, CheckCircle2, Clock, Shield, ExternalLink, Loader2, Network } from 'lucide-react';
import { toast } from 'sonner';

interface SubSupplier {
  id: string;
  name: string;
  status: string;
  industry: string | null;
  country: string | null;
  latest_score: number | null;
}

interface AvailableSupplier {
  id: string;
  name: string;
  status: string;
}

const statusConfig: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  pending:      { label: 'Pending',       icon: Clock,         color: 'bg-yellow-500/10 text-yellow-600' },
  approved:     { label: 'Approved',      icon: CheckCircle2,  color: 'bg-green-500/10 text-green-600' },
  rejected:     { label: 'Rejected',      icon: AlertTriangle, color: 'bg-red-500/10 text-red-600' },
  under_review: { label: 'Under review',  icon: Shield,        color: 'bg-blue-500/10 text-blue-600' },
};

interface Props {
  supplierId: string;
  clientId: string;
}

export function SubcontractorsTab({ supplierId, clientId }: Props) {
  const navigate = useNavigate();
  const [subSuppliers, setSubSuppliers] = useState<SubSupplier[]>([]);
  const [available, setAvailable] = useState<AvailableSupplier[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [linking, setLinking] = useState(false);

  const fetchSubSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('suppliers')
        .select('id, name, status, industry, country')
        .eq('parent_supplier_id', supplierId);

      if (error) throw error;

      const rows = data ?? [];

      // Fetch latest score for each sub-supplier
      const withScores: SubSupplier[] = await Promise.all(
        rows.map(async (s) => {
          const { data: scoreRow } = await supabase
            .from('risk_score_history')
            .select('inherent_score')
            .eq('supplier_id', s.id)
            .order('recorded_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          return { ...s, latest_score: scoreRow?.inherent_score ?? null };
        })
      );

      setSubSuppliers(withScores);
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  // Suppliers in the same client that aren't already sub-suppliers of this one
  // and are not this supplier itself, and don't already have a parent (prevent cycles)
  const fetchAvailable = useCallback(async () => {
    const { data } = await supabase
      .from('suppliers')
      .select('id, name, status')
      .eq('client_id', clientId)
      .is('parent_supplier_id', null)
      .neq('id', supplierId)
      .order('name');
    setAvailable((data ?? []) as AvailableSupplier[]);
  }, [clientId, supplierId]);

  useEffect(() => {
    fetchSubSuppliers();
    fetchAvailable();
  }, [fetchSubSuppliers, fetchAvailable]);

  const linkSubSupplier = async () => {
    if (!selectedId) return;
    setLinking(true);
    try {
      const { error } = await supabase
        .from('suppliers')
        .update({ parent_supplier_id: supplierId })
        .eq('id', selectedId);
      if (error) throw error;
      toast.success('Subcontractor linked successfully');
      setSelectedId('');
      await Promise.all([fetchSubSuppliers(), fetchAvailable()]);
    } catch (err: any) {
      toast.error('Error linking subcontractor', { description: err.message });
    } finally {
      setLinking(false);
    }
  };

  const unlinkSubSupplier = async (childId: string, childName: string) => {
    const { error } = await supabase
      .from('suppliers')
      .update({ parent_supplier_id: null })
      .eq('id', childId);
    if (error) {
      toast.error('Error removing the link');
      return;
    }
    toast.success(`${childName} unlinked`);
    await Promise.all([fetchSubSuppliers(), fetchAvailable()]);
  };

  const scoreColor = (score: number | null) => {
    if (score === null) return 'text-muted-foreground';
    if (score < 40) return 'text-red-600 font-bold';
    if (score < 60) return 'text-orange-500 font-semibold';
    return 'text-green-600 font-semibold';
  };

  return (
    <div className="space-y-6">

      {/* Link new sub-supplier */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Network className="h-4 w-4 text-primary" />
            Link a subcontractor (4th party)
          </CardTitle>
          <CardDescription>
            Associate an existing supplier as a subcontractor of this supplier.
            Score degradations will automatically propagate to the parent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Select a supplier…" />
              </SelectTrigger>
              <SelectContent>
                {available.length === 0 ? (
                  <SelectItem value="__none__" disabled>
                    No supplier available
                  </SelectItem>
                ) : (
                  available.map(s => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <Button
              onClick={linkSubSupplier}
              disabled={!selectedId || linking}
              className="gap-2"
            >
              {linking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              Link
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Sub-supplier list */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            Linked subcontractors
            <Badge variant="secondary" className="ml-1">{subSuppliers.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : subSuppliers.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              <Network className="h-8 w-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No subcontractors linked yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {subSuppliers.map(s => {
                const cfg = statusConfig[s.status] ?? statusConfig.pending;
                const Icon = cfg.icon;
                return (
                  <div key={s.id} className="flex items-center justify-between py-3 gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <Truck className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{s.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {[s.industry, s.country].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {s.latest_score !== null && (
                        <span className={`text-sm ${scoreColor(s.latest_score)}`}>
                          Score {Math.round(s.latest_score)}
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${cfg.color}`}>
                        <Icon className="h-3 w-3" />
                        {cfg.label}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => navigate(`/suppliers/${s.id}`)}
                        title="View supplier"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => unlinkSubSupplier(s.id, s.name)}
                        title="Unlink"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </Button>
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
