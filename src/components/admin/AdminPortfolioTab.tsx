import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Truck, Building2, Search, RefreshCw, ExternalLink, Loader2,
  TrendingDown, TrendingUp, Minus, Shield, AlertTriangle, Globe, BarChart3,
} from 'lucide-react';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

interface PortfolioRow {
  supplier_id: string;
  supplier_name: string;
  client_id: string;
  client_name: string;
  consultant_id: string;
  industry: string | null;
  country: string | null;
  status: string;
  latest_score: number | null;
  criticality_level: string | null;
  open_actions: number;
  monitoring_status: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const statusColors: Record<string, string> = {
  approved:     'bg-green-500/10 text-green-700',
  pending:      'bg-yellow-500/10 text-yellow-700',
  rejected:     'bg-red-500/10 text-red-700',
  under_review: 'bg-blue-500/10 text-blue-700',
};

const critColors: Record<string, string> = {
  very_high: 'bg-red-500/10 text-red-700',
  high:      'bg-orange-500/10 text-orange-700',
  medium:    'bg-yellow-500/10 text-yellow-700',
  low:       'bg-green-500/10 text-green-700',
};

function ScoreChip({ score }: { score: number | null }) {
  if (score === null) return <span className="text-xs text-muted-foreground">—</span>;
  const color = score < 40 ? 'text-red-600' : score < 60 ? 'text-orange-500' : 'text-green-600';
  const Icon = score < 40 ? TrendingDown : score >= 70 ? TrendingUp : Minus;
  return (
    <span className={`flex items-center gap-1 text-sm font-semibold ${color}`}>
      <Icon className="h-3.5 w-3.5" />
      {Math.round(score)}
    </span>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AdminPortfolioTab() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<PortfolioRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [critFilter, setCritFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');

  const fetchPortfolio = async () => {
    setLoading(true);
    try {
      // Join suppliers → clients → latest risk score → monitoring dashboard
      const { data: suppliers, error } = await supabase
        .from('suppliers')
        .select(`
          id,
          name,
          status,
          industry,
          country,
          client_id,
          clients!inner (
            id,
            name,
            consultant_id
          )
        `)
        .order('name');

      if (error) throw error;

      const supplierIds = (suppliers ?? []).map((s: any) => s.id);

      // Fetch latest score + criticality from risk_score_history
      const { data: scores } = await supabase
        .from('risk_score_history')
        .select('supplier_id, inherent_score, criticality_level, recorded_at')
        .in('supplier_id', supplierIds)
        .order('recorded_at', { ascending: false });

      // Fetch open remediation counts
      const { data: actions } = await supabase
        .from('remediation_actions')
        .select('supplier_id')
        .in('supplier_id', supplierIds)
        .in('status', ['open', 'in_progress']);

      // Fetch monitoring status from view
      const { data: monitoring } = await supabase
        .from('v_monitoring_dashboard' as any)
        .select('supplier_id, monitoring_status');

      // Build lookup maps
      const latestScoreMap = new Map<string, { score: number; crit: string }>();
      for (const r of scores ?? []) {
        if (!latestScoreMap.has(r.supplier_id)) {
          latestScoreMap.set(r.supplier_id, { score: r.inherent_score, crit: r.criticality_level });
        }
      }

      const actionCountMap = new Map<string, number>();
      for (const a of actions ?? []) {
        actionCountMap.set(a.supplier_id, (actionCountMap.get(a.supplier_id) ?? 0) + 1);
      }

      const monitoringMap = new Map<string, string>();
      for (const m of monitoring ?? []) {
        monitoringMap.set((m as any).supplier_id, (m as any).monitoring_status);
      }

      const portfolio: PortfolioRow[] = (suppliers ?? []).map((s: any) => ({
        supplier_id: s.id,
        supplier_name: s.name,
        client_id: s.client_id,
        client_name: s.clients?.name ?? '—',
        consultant_id: s.clients?.consultant_id ?? '',
        industry: s.industry,
        country: s.country,
        status: s.status,
        latest_score: latestScoreMap.get(s.id)?.score ?? null,
        criticality_level: latestScoreMap.get(s.id)?.crit ?? null,
        open_actions: actionCountMap.get(s.id) ?? 0,
        monitoring_status: monitoringMap.get(s.id) ?? null,
      }));

      setRows(portfolio);
    } catch (err: any) {
      toast.error('Error loading portfolio', { description: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPortfolio(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived stats ────────────────────────────────────────────────────────

  const countries = useMemo(() =>
    [...new Set(rows.map(r => r.country).filter(Boolean))].sort() as string[],
    [rows]
  );

  const filtered = useMemo(() => rows.filter(r => {
    if (search && !r.supplier_name.toLowerCase().includes(search.toLowerCase()) &&
        !r.client_name.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (critFilter   !== 'all' && r.criticality_level !== critFilter) return false;
    if (countryFilter !== 'all' && r.country !== countryFilter) return false;
    return true;
  }), [rows, search, statusFilter, critFilter, countryFilter]);

  const stats = useMemo(() => ({
    total:       rows.length,
    highRisk:    rows.filter(r => r.latest_score !== null && r.latest_score < 40).length,
    underReview: rows.filter(r => r.status === 'under_review').length,
    openActions: rows.reduce((s, r) => s + r.open_actions, 0),
  }), [rows]);

  return (
    <div className="space-y-6">

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Suppliers', value: stats.total,       icon: Truck,         color: 'text-primary' },
          { label: 'Score < 40 (high risk)', value: stats.highRisk,    icon: TrendingDown,  color: 'text-red-500' },
          { label: 'Under Review', value: stats.underReview, icon: AlertTriangle, color: 'text-orange-500' },
          { label: 'Open Actions', value: stats.openActions, icon: Shield,         color: 'text-violet-500' },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className="py-3 px-4">
            <div className="flex items-center gap-2">
              <Icon className={`h-4 w-4 ${color}`} />
              <div>
                <p className="text-xs text-muted-foreground leading-tight">{label}</p>
                <p className="text-2xl font-bold leading-tight">{value}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Table */}
      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Global Inventory — all clients
              <Badge variant="secondary">{filtered.length} / {rows.length}</Badge>
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchPortfolio} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3 mt-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Supplier, client…" value={search}
                onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="under_review">Under Review</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <Select value={critFilter} onValueChange={setCritFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Criticality" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All criticalities</SelectItem>
                <SelectItem value="very_high">Very High</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
            <Select value={countryFilter} onValueChange={setCountryFilter}>
              <SelectTrigger className="w-[150px]">
                <Globe className="h-3.5 w-3.5 mr-1" />
                <SelectValue placeholder="Country" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All countries</SelectItem>
                {countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-14 text-muted-foreground text-sm">
              No matching suppliers.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Criticality</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Open Actions</TableHead>
                    <TableHead>Monitoring</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(r => (
                    <TableRow key={r.supplier_id} className="hover:bg-muted/40">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                            <Truck className="h-3.5 w-3.5 text-primary" />
                          </div>
                          <span className="font-medium text-sm">{r.supplier_name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-sm">
                          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                          {r.client_name}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{r.country ?? '—'}</TableCell>
                      <TableCell><ScoreChip score={r.latest_score} /></TableCell>
                      <TableCell>
                        {r.criticality_level ? (
                          <span className={`text-xs px-2 py-0.5 rounded-full ${critColors[r.criticality_level] ?? ''}`}>
                            {r.criticality_level}
                          </span>
                        ) : '—'}
                      </TableCell>
                      <TableCell>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[r.status] ?? ''}`}>
                          {r.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        {r.open_actions > 0 ? (
                          <Badge variant="destructive" className="text-xs">{r.open_actions}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.monitoring_status ? (
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            r.monitoring_status === 'overdue' ? 'bg-red-500/10 text-red-600'
                            : r.monitoring_status === 'due_soon' ? 'bg-orange-500/10 text-orange-600'
                            : 'bg-green-500/10 text-green-600'
                          }`}>{r.monitoring_status}</span>
                        ) : <span className="text-xs text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="h-7 w-7"
                          onClick={() => navigate(`/suppliers/${r.supplier_id}`)}>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
