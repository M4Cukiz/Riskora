import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, RefreshCw, Loader2, ShieldAlert, Trash2, Download, Search } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';

interface RiskEntry {
  id: string;
  title: string;
  category: string | null;
  inherent_likelihood: number | null;
  inherent_impact: number | null;
  residual_likelihood: number | null;
  residual_impact: number | null;
  target_likelihood: number | null;
  target_impact: number | null;
  treatment: string | null;
  appetite_level: string | null;
  status: string;
  review_date: string | null;
  supplier_name?: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  operational: 'Operational', financial: 'Financial', compliance: 'Compliance',
  reputational: 'Reputational', cyber: 'Cyber', strategic: 'Strategic',
};

const TREATMENT_LABELS: Record<string, string> = {
  accept: 'Accept', mitigate: 'Mitigate', transfer: 'Transfer', avoid: 'Avoid',
};

const APPETITE_COLORS: Record<string, string> = {
  low: 'bg-green-100 text-green-700', medium: 'bg-yellow-100 text-yellow-700', high: 'bg-red-100 text-red-700',
};

const STATUS_LABELS: Record<string, string> = {
  open: 'Open', mitigated: 'Mitigated', closed: 'Closed', accepted: 'Accepted',
};

function riskScore(l: number | null, i: number | null) {
  if (!l || !i) return null;
  return l * i;
}

function scoreColor(s: number | null) {
  if (s == null) return 'text-muted-foreground';
  if (s >= 16) return 'text-red-600 font-bold';
  if (s >= 9)  return 'text-orange-500 font-semibold';
  if (s >= 4)  return 'text-yellow-600';
  return 'text-green-600';
}

/* ── Risk Heatmap ───────────────────────────────────────────────────────── */

function cellBg(score: number): string {
  if (score >= 16) return 'bg-red-500 text-white';
  if (score >= 9)  return 'bg-orange-400 text-white';
  if (score >= 4)  return 'bg-yellow-300 text-yellow-900';
  return 'bg-green-200 text-green-900';
}

function RiskHeatmap({ entries }: { entries: RiskEntry[] }) {
  const cellMap: Record<string, RiskEntry[]> = {};
  entries.forEach(e => {
    const l = e.inherent_likelihood;
    const i = e.inherent_impact;
    if (l && i) {
      const key = `${l}-${i}`;
      cellMap[key] = [...(cellMap[key] ?? []), e];
    }
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">Inherent risk heatmap</CardTitle>
        <CardDescription className="text-xs">Likelihood × Impact — each cell shows the number of risks positioned there</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex gap-3 items-start">
          {/* Y-axis label */}
          <div className="flex items-center justify-center pr-1">
            <span className="text-[9px] text-muted-foreground whitespace-nowrap [writing-mode:vertical-rl] rotate-180">
              Likelihood →
            </span>
          </div>

          <div className="flex-1 min-w-0">
            {/* Grid: rows = likelihood 5→1, cols = impact 1→5 */}
            <div className="space-y-1">
              {[5, 4, 3, 2, 1].map(likelihood => (
                <div key={likelihood} className="flex gap-1 items-center">
                  <span className="text-[10px] text-muted-foreground w-3 text-right shrink-0">{likelihood}</span>
                  {[1, 2, 3, 4, 5].map(impact => {
                    const score = likelihood * impact;
                    const key = `${likelihood}-${impact}`;
                    const cell = cellMap[key] ?? [];
                    return (
                      <Tooltip key={key}>
                        <TooltipTrigger asChild>
                          <div
                            className={`flex-1 h-10 rounded flex items-center justify-center cursor-default select-none transition-opacity hover:opacity-80 ${cellBg(score)}`}
                          >
                            {cell.length > 0 ? (
                              <span className="text-sm font-bold">{cell.length}</span>
                            ) : (
                              <span className="text-[10px] opacity-30">{score}</span>
                            )}
                          </div>
                        </TooltipTrigger>
                        {cell.length > 0 && (
                          <TooltipContent side="top" className="max-w-[200px] space-y-1">
                            <p className="text-[10px] font-semibold text-muted-foreground">
                              Score {score} · {cell.length} risk{cell.length > 1 ? 's' : ''}
                            </p>
                            {cell.slice(0, 5).map(r => (
                              <p key={r.id} className="text-xs leading-snug truncate">{r.title}</p>
                            ))}
                            {cell.length > 5 && (
                              <p className="text-[10px] text-muted-foreground">+ {cell.length - 5} more</p>
                            )}
                          </TooltipContent>
                        )}
                      </Tooltip>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* X-axis */}
            <div className="flex gap-1 mt-1 pl-4">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="flex-1 text-center text-[10px] text-muted-foreground">{i}</div>
              ))}
            </div>
            <p className="text-center text-[10px] text-muted-foreground mt-0.5">Impact →</p>
          </div>

          {/* Legend */}
          <div className="flex flex-col gap-1.5 text-[10px] shrink-0 pt-2">
            {[
              { label: 'Critical (≥16)', cls: 'bg-red-500' },
              { label: 'High (9–15)',    cls: 'bg-orange-400' },
              { label: 'Medium (4–8)',   cls: 'bg-yellow-300' },
              { label: 'Low (1–3)',      cls: 'bg-green-200' },
            ].map(l => (
              <div key={l.label} className="flex items-center gap-1.5">
                <span className={`h-3 w-3 rounded-sm shrink-0 ${l.cls}`} />
                <span className="text-muted-foreground whitespace-nowrap">{l.label}</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function RiskRegisterPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<RiskEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('operational');
  const [supplierId, setSupplierId] = useState('');
  const [iL, setIL] = useState('3'); const [iI, setII] = useState('3');
  const [rL, setRL] = useState('2'); const [rI, setRI] = useState('2');
  const [tL, setTL] = useState('1'); const [tI, setTI] = useState('1');
  const [treatment, setTreatment] = useState('mitigate');
  const [appetite, setAppetite] = useState('medium');
  const [reviewDate, setReviewDate] = useState('');

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('risk_register')
      .select(`
        id, title, category,
        inherent_likelihood, inherent_impact,
        residual_likelihood, residual_impact,
        target_likelihood, target_impact,
        treatment, appetite_level, status, review_date,
        suppliers(name)
      `)
      .eq('consultant_id', user!.id)
      .order('created_at', { ascending: false });

    if (error) toast.error('Error loading register');
    else setEntries((data ?? []).map((r: any) => ({
      ...r,
      supplier_name: r.suppliers?.name ?? null,
    })));
    setLoading(false);
  };

  const loadSuppliers = async () => {
    const { data } = await supabase
      .from('suppliers')
      .select('id, name')
      .order('name');
    setSuppliers(data ?? []);
  };

  useEffect(() => { load(); loadSuppliers(); }, []); // eslint-disable-line

  const save = async () => {
    if (!title.trim()) { toast.error('Title required'); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('risk_register').insert({
        consultant_id: user!.id,
        created_by: user!.id,
        title: title.trim(),
        description: description.trim() || null,
        category,
        supplier_id: supplierId || null,
        inherent_likelihood: parseInt(iL),
        inherent_impact:     parseInt(iI),
        residual_likelihood: parseInt(rL),
        residual_impact:     parseInt(rI),
        target_likelihood:   parseInt(tL),
        target_impact:       parseInt(tI),
        treatment,
        appetite_level: appetite,
        review_date: reviewDate || null,
      });
      if (error) throw error;
      toast.success('Risk saved');
      setOpen(false);
      await load();
    } catch (err: any) {
      toast.error('Error creating risk', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    await supabase.from('risk_register').delete().eq('id', id);
    setEntries(prev => prev.filter(e => e.id !== id));
    toast.success('Entry deleted');
  };

  const updateStatus = async (id: string, status: string) => {
    await supabase.from('risk_register').update({ status }).eq('id', id);
    setEntries(prev => prev.map(e => e.id === id ? { ...e, status } : e));
  };

  // Summary stats
  const highRisk = entries.filter(e => {
    const s = riskScore(e.inherent_likelihood, e.inherent_impact);
    return s != null && s >= 9;
  }).length;

  const filteredEntries = entries.filter(e => {
    if (filterCategory !== 'all' && e.category !== filterCategory) return false;
    if (filterStatus !== 'all' && e.status !== filterStatus) return false;
    if (search && !e.title.toLowerCase().includes(search.toLowerCase()) &&
        !(e.supplier_name ?? '').toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleExportCSV = () => {
    const headers = ['Title', 'Category', 'Supplier', 'Inherent score', 'Residual score', 'Target score', 'Treatment', 'Appetite', 'Status', 'Review date'];
    const rows = filteredEntries.map(e => [
      `"${e.title.replace(/"/g, '""')}"`,
      CATEGORY_LABELS[e.category ?? ''] ?? e.category ?? '',
      e.supplier_name ?? '',
      riskScore(e.inherent_likelihood, e.inherent_impact) ?? '',
      riskScore(e.residual_likelihood, e.residual_impact) ?? '',
      riskScore(e.target_likelihood, e.target_impact) ?? '',
      TREATMENT_LABELS[e.treatment ?? ''] ?? '',
      e.appetite_level ?? '',
      STATUS_LABELS[e.status] ?? e.status,
      e.review_date ?? '',
    ]);
    const csv = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `risk_register_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <MainLayout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Risk register</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Inherent, residual, and target risks — a consolidated view of the portfolio.
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={filteredEntries.length === 0} className="gap-1.5">
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button size="sm" onClick={() => setOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" /> New risk
            </Button>
          </div>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Total', value: entries.length, color: 'text-foreground' },
            { label: 'High risks (≥9)', value: highRisk, color: 'text-red-600' },
            { label: 'Open', value: entries.filter(e => e.status === 'open').length, color: 'text-orange-500' },
            { label: 'Mitigated', value: entries.filter(e => e.status === 'mitigated').length, color: 'text-green-600' },
          ].map(s => (
            <Card key={s.label}>
              <CardContent className="pt-4 pb-3">
                <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Heatmap */}
        {!loading && entries.length > 0 && <RiskHeatmap entries={entries} />}

        {/* Filter bar */}
        {!loading && entries.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} className="pl-9 h-8 text-sm" />
            </div>
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="w-[160px] h-8 text-sm"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {Object.entries(CATEGORY_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[140px] h-8 text-sm"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.entries(STATUS_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {filteredEntries.length} / {entries.length} risk{entries.length !== 1 ? 's' : ''}
            </span>
          </div>
        )}

        {/* Table */}
        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center">
              <ShieldAlert className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <p className="text-sm text-muted-foreground">No risks recorded.</p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-12 text-center">
              <Search className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <p className="text-sm text-muted-foreground">No risk matches the filters.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="text-center">Inherent score</TableHead>
                  <TableHead className="text-center">Residual score</TableHead>
                  <TableHead className="text-center">Target score</TableHead>
                  <TableHead>Treatment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.map(e => {
                  const iScore = riskScore(e.inherent_likelihood, e.inherent_impact);
                  const rScore = riskScore(e.residual_likelihood, e.residual_impact);
                  const tScore = riskScore(e.target_likelihood, e.target_impact);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium text-sm max-w-[180px] truncate">{e.title}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {CATEGORY_LABELS[e.category ?? ''] ?? e.category ?? '—'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{e.supplier_name ?? '—'}</TableCell>
                      <TableCell className={`text-center text-sm ${scoreColor(iScore)}`}>{iScore ?? '—'}</TableCell>
                      <TableCell className={`text-center text-sm ${scoreColor(rScore)}`}>{rScore ?? '—'}</TableCell>
                      <TableCell className={`text-center text-sm ${scoreColor(tScore)}`}>{tScore ?? '—'}</TableCell>
                      <TableCell>
                        <span className="text-xs">{TREATMENT_LABELS[e.treatment ?? ''] ?? '—'}</span>
                      </TableCell>
                      <TableCell>
                        <Select value={e.status} onValueChange={v => updateStatus(e.id, v)}>
                          <SelectTrigger className="h-7 text-xs w-28"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(STATUS_LABELS).map(([v, l]) => (
                              <SelectItem key={v} value={v}>{l}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => remove(e.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>New risk</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Title *</Label>
                <Input placeholder="e.g.: Risk of critical SaaS contract termination" value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CATEGORY_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Linked supplier (optional)</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {suppliers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Risk score grid */}
            {[
              { label: 'Inherent (before controls)', lVal: iL, iVal: iI, setL: setIL, setI: setII },
              { label: 'Residual (with current controls)', lVal: rL, iVal: rI, setL: setRL, setI: setRI },
              { label: 'Target (desired future state)', lVal: tL, iVal: tI, setL: setTL, setI: setTI },
            ].map(({ label, lVal, iVal, setL, setI }) => {
              const sc = parseInt(lVal) * parseInt(iVal);
              return (
                <div key={label} className="border rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium">{label}</p>
                    <span className={`text-sm font-bold ${scoreColor(sc)}`}>Score: {sc}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Likelihood (1–5)</Label>
                      <Input type="number" min={1} max={5} value={lVal} onChange={e => setL(e.target.value)} className="h-8" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Impact (1–5)</Label>
                      <Input type="number" min={1} max={5} value={iVal} onChange={e => setI(e.target.value)} className="h-8" />
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Treatment</Label>
                <Select value={treatment} onValueChange={setTreatment}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TREATMENT_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Risk appetite</Label>
                <Select value={appetite} onValueChange={setAppetite}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Moderate</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Review date</Label>
                <Input type="date" value={reviewDate} onChange={e => setReviewDate(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving || !title.trim()} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
