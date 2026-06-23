import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Slider } from '@/components/ui/slider';
import { Copy, RefreshCw, ExternalLink, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DuplicateEntry {
  id: string;
  name: string;
  status: string;
  client_id: string;
  client_name: string;
  country: string | null;
  industry: string | null;
  created_at: string;
}

interface DuplicateGroup {
  normalised_name: string;
  client_count: number;
  supplier_count: number;
  entries: DuplicateEntry[];
}

interface FuzzyPair {
  supplier_a_id: string;
  supplier_a_name: string;
  client_a_name: string;
  supplier_b_id: string;
  supplier_b_name: string;
  client_b_name: string;
  similarity_score: number;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AdminDeduplicationTab() {
  const navigate = useNavigate();
  const [exactGroups, setExactGroups] = useState<DuplicateGroup[]>([]);
  const [fuzzyPairs, setFuzzyPairs] = useState<FuzzyPair[]>([]);
  const [loading, setLoading] = useState(true);
  const [threshold, setThreshold] = useState(70); // percentage → 0.7

  const fetchExact = async () => {
    const { data, error } = await supabase
      .from('v_supplier_duplicates' as any)
      .select('*');
    if (error) {
      toast.error('Error loading exact duplicates', { description: error.message });
      return;
    }
    setExactGroups((data ?? []) as DuplicateGroup[]);
  };

  const fetchFuzzy = async (t: number) => {
    const { data, error } = await supabase.rpc('find_fuzzy_supplier_duplicates', {
      p_threshold: t / 100,
    });
    if (error) {
      toast.error('Error loading fuzzy duplicates', { description: error.message });
      return;
    }
    setFuzzyPairs((data ?? []) as FuzzyPair[]);
  };

  const refresh = async (t = threshold) => {
    setLoading(true);
    await Promise.all([fetchExact(), fetchFuzzy(t)]);
    setLoading(false);
  };

  useEffect(() => { refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const statusColor = (s: string) =>
    s === 'approved' ? 'bg-green-500/10 text-green-700'
    : s === 'rejected' ? 'bg-red-500/10 text-red-700'
    : s === 'under_review' ? 'bg-blue-500/10 text-blue-700'
    : 'bg-yellow-500/10 text-yellow-700';

  return (
    <div className="space-y-6">

      {/* Controls */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Copy className="h-4 w-4 text-primary" />
                Cross-Client Deduplication
              </CardTitle>
              <CardDescription>
                Detects the same supplier onboarded under multiple different clients.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => refresh()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground w-52 shrink-0">
              Fuzzy similarity threshold: <strong>{threshold}%</strong>
            </span>
            <Slider
              min={50} max={100} step={5}
              value={[threshold]}
              onValueChange={([v]) => setThreshold(v)}
              onValueCommit={([v]) => refresh(v)}
              className="max-w-xs"
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {/* Exact duplicates */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-orange-500" />
                Exact Duplicates
                <Badge variant="destructive" className="ml-1">{exactGroups.length}</Badge>
              </CardTitle>
              <CardDescription>Identical name, different clients.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {exactGroups.length === 0 ? (
                <div className="flex items-center gap-2 px-6 py-8 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  No exact duplicates detected.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {exactGroups.map(g => (
                    <div key={g.normalised_name} className="p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{g.entries[0]?.name}</span>
                        <Badge variant="outline">{g.client_count} clients</Badge>
                        <Badge variant="outline">{g.supplier_count} entries</Badge>
                      </div>
                      <div className="overflow-x-auto rounded-md border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Client</TableHead>
                              <TableHead>Country</TableHead>
                              <TableHead>Industry</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Created</TableHead>
                              <TableHead />
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {g.entries.map(e => (
                              <TableRow key={e.id}>
                                <TableCell className="font-medium">{e.client_name}</TableCell>
                                <TableCell>{e.country ?? '—'}</TableCell>
                                <TableCell>{e.industry ?? '—'}</TableCell>
                                <TableCell>
                                  <span className={`text-xs px-2 py-0.5 rounded-full ${statusColor(e.status)}`}>
                                    {e.status}
                                  </span>
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">
                                  {new Date(e.created_at).toLocaleDateString('en-US')}
                                </TableCell>
                                <TableCell>
                                  <Button variant="ghost" size="icon" className="h-7 w-7"
                                    onClick={() => navigate(`/suppliers/${e.id}`)}>
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Fuzzy duplicates */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Copy className="h-4 w-4 text-violet-500" />
                Fuzzy Duplicates (similarity ≥ {threshold}%)
                <Badge variant="secondary" className="ml-1">{fuzzyPairs.length} pairs</Badge>
              </CardTitle>
              <CardDescription>Similar names under different clients — manual review recommended.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {fuzzyPairs.length === 0 ? (
                <div className="flex items-center gap-2 px-6 py-8 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  No fuzzy duplicates above the threshold.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Supplier A</TableHead>
                        <TableHead>Client A</TableHead>
                        <TableHead>Supplier B</TableHead>
                        <TableHead>Client B</TableHead>
                        <TableHead>Similarity</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fuzzyPairs.map(p => (
                        <TableRow key={`${p.supplier_a_id}-${p.supplier_b_id}`}>
                          <TableCell className="font-medium">{p.supplier_a_name}</TableCell>
                          <TableCell className="text-muted-foreground text-sm">{p.client_a_name}</TableCell>
                          <TableCell className="font-medium">{p.supplier_b_name}</TableCell>
                          <TableCell className="text-muted-foreground text-sm">{p.client_b_name}</TableCell>
                          <TableCell>
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                              p.similarity_score >= 0.9 ? 'bg-red-500/10 text-red-600'
                              : p.similarity_score >= 0.75 ? 'bg-orange-500/10 text-orange-600'
                              : 'bg-yellow-500/10 text-yellow-600'
                            }`}>
                              {Math.round(p.similarity_score * 100)}%
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" className="h-7 w-7"
                                onClick={() => navigate(`/suppliers/${p.supplier_a_id}`)}>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7"
                                onClick={() => navigate(`/suppliers/${p.supplier_b_id}`)}>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
