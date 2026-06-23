import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import {
  CheckCircle2, Clock, AlertTriangle, CalendarDays,
  ExternalLink, ListChecks, TrendingUp, Download,
} from 'lucide-react';
import { useAllRemediations } from '@/hooks/useRemediation';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '@/types/remediation';
import type { RemediationStatus } from '@/types/remediation';

const STATUS_ORDER: RemediationStatus[] = ['open', 'in_progress', 'resolved', 'accepted', 'deferred'];

const STATUS_CHART_COLORS: Record<RemediationStatus, string> = {
  open:        '#ef4444',
  in_progress: '#3b82f6',
  resolved:    '#22c55e',
  accepted:    '#14b8a6',
  deferred:    '#94a3b8',
};

export function RemediationAnalytics() {
  const navigate = useNavigate();
  const { data: actions = [], isLoading } = useAllRemediations();
  const [sortBy, setSortBy] = useState<'overdue' | 'open' | 'completion'>('overdue');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Clock className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (actions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center gap-3">
        <ListChecks className="h-12 w-12 text-muted-foreground/30" />
        <p className="text-muted-foreground font-medium">No remediation action in the portfolio.</p>
        <p className="text-sm text-muted-foreground/60">
          Actions are generated automatically during TPRM assessments.
        </p>
      </div>
    );
  }

  // ── Global stats ───────────────────────────────────────────────────────────
  const total      = actions.length;
  const open       = actions.filter(a => a.status === 'open').length;
  const inProgress = actions.filter(a => a.status === 'in_progress').length;
  const resolved   = actions.filter(a => a.status === 'resolved' || a.status === 'accepted').length;
  const overdue    = actions.filter(a =>
    a.due_date && !['resolved','accepted','deferred'].includes(a.status) &&
    new Date(a.due_date) < new Date()
  ).length;
  const criticalOpen = actions.filter(a => a.priority === 'critical' && a.status === 'open').length;
  const completion   = total > 0 ? Math.round((resolved / total) * 100) : 0;

  // ── Status distribution for bar chart ─────────────────────────────────────
  const statusDist = STATUS_ORDER.map(s => ({
    name: STATUS_CONFIG[s].label,
    value: actions.filter(a => a.status === s).length,
    color: STATUS_CHART_COLORS[s],
  })).filter(d => d.value > 0);

  // ── Priority distribution ──────────────────────────────────────────────────
  const priorityDist = (['critical','high','medium','low'] as const).map(p => ({
    name: PRIORITY_CONFIG[p].label,
    value: actions.filter(a => a.priority === p).length,
    color: p === 'critical' ? '#ef4444' : p === 'high' ? '#f97316' : p === 'medium' ? '#eab308' : '#22c55e',
  })).filter(d => d.value > 0);

  // ── Per-supplier breakdown ─────────────────────────────────────────────────
  const supplierMap = new Map<string, { name: string; id: string; actions: typeof actions }>();
  for (const a of actions) {
    if (!supplierMap.has(a.supplier_id)) {
      supplierMap.set(a.supplier_id, { name: a.supplier_name, id: a.supplier_id, actions: [] });
    }
    supplierMap.get(a.supplier_id)!.actions.push(a);
  }

  const supplierRows = [...supplierMap.values()].map(s => {
    const total   = s.actions.length;
    const open    = s.actions.filter(a => a.status === 'open').length;
    const resolved = s.actions.filter(a => a.status === 'resolved' || a.status === 'accepted').length;
    const overdue  = s.actions.filter(a =>
      a.due_date && !['resolved','accepted','deferred'].includes(a.status) &&
      new Date(a.due_date) < new Date()
    ).length;
    const completion = total > 0 ? Math.round((resolved / total) * 100) : 0;
    return { ...s, total, open, resolved, overdue, completion };
  });

  const sorted = [...supplierRows].sort((a, b) => {
    if (sortBy === 'overdue')    return b.overdue - a.overdue;
    if (sortBy === 'open')       return b.open - a.open;
    return a.completion - b.completion;
  });

  // ── Top overdue actions ────────────────────────────────────────────────────
  const topOverdue = [...actions]
    .filter(a =>
      a.due_date && !['resolved','accepted','deferred'].includes(a.status) &&
      new Date(a.due_date) < new Date()
    )
    .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime())
    .slice(0, 6);

  // ── CSV export ─────────────────────────────────────────────────────────────
  const handleExport = () => {
    const headers = ['Supplier','Total','Open','Resolved','Overdue','Completion %'];
    const rows = sorted.map(s => [s.name, s.total, s.open, s.resolved, s.overdue, s.completion]);
    const csv = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `remediation_analytics_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total',          value: total,        icon: ListChecks,   color: 'text-slate-600',   bg: 'bg-slate-50'   },
          { label: 'Open',           value: open,         icon: AlertTriangle,color: 'text-red-600',     bg: 'bg-red-50'     },
          { label: 'In progress',    value: inProgress,   icon: Clock,        color: 'text-blue-600',    bg: 'bg-blue-50'    },
          { label: 'Resolved',       value: resolved,     icon: CheckCircle2, color: 'text-green-600',   bg: 'bg-green-50'   },
          { label: 'Overdue',        value: overdue,      icon: CalendarDays, color: 'text-orange-600',  bg: 'bg-orange-50'  },
          { label: 'Critical open',  value: criticalOpen, icon: TrendingUp, color: 'text-red-700',   bg: 'bg-red-50'     },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="pt-4 pb-3">
              <div className={`inline-flex h-8 w-8 rounded-lg items-center justify-center mb-2 ${s.bg}`}>
                <s.icon className={`h-4 w-4 ${s.color}`} />
              </div>
              <p className={`text-2xl font-bold tabular-nums ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Completion banner */}
      <Card>
        <CardContent className="pt-4 pb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Overall completion rate</span>
            <span className="text-2xl font-bold tabular-nums">{completion}%</span>
          </div>
          <Progress value={completion} className="h-3" />
          <p className="text-xs text-muted-foreground mt-1.5">
            {resolved} action{resolved !== 1 ? 's' : ''} resolved out of {total}
          </p>
        </CardContent>
      </Card>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Breakdown by status</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={statusDist} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="value" name="Actions" radius={[4,4,0,0]}>
                  {statusDist.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Breakdown by priority</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={priorityDist} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="value" name="Actions" radius={[4,4,0,0]}>
                  {priorityDist.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Per-supplier table */}
      <Card>
        <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-sm">Tracking by supplier</CardTitle>
            <CardDescription className="text-xs mt-0.5">{supplierRows.length} supplier{supplierRows.length !== 1 ? 's' : ''} with actions</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center border rounded-md overflow-hidden text-xs">
              {(['overdue','open','completion'] as const).map(k => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortBy(k)}
                  className={`px-2.5 py-1 transition-colors ${sortBy === k ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                >
                  {k === 'overdue' ? 'Overdue' : k === 'open' ? 'Open' : 'Completion'}
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={handleExport} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs">Supplier</th>
                  <th className="text-center px-3 py-2.5 font-medium text-muted-foreground text-xs">Total</th>
                  <th className="text-center px-3 py-2.5 font-medium text-red-500 text-xs">Open</th>
                  <th className="text-center px-3 py-2.5 font-medium text-green-600 text-xs">Resolved</th>
                  <th className="text-center px-3 py-2.5 font-medium text-orange-500 text-xs">Overdue</th>
                  <th className="px-4 py-2.5 font-medium text-muted-foreground text-xs">Completion</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map(s => (
                  <tr key={s.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-2.5 font-medium truncate max-w-[160px]">{s.name}</td>
                    <td className="text-center px-3 py-2.5 text-muted-foreground">{s.total}</td>
                    <td className="text-center px-3 py-2.5">
                      {s.open > 0 ? <span className="font-semibold text-red-600">{s.open}</span> : <span className="text-muted-foreground">0</span>}
                    </td>
                    <td className="text-center px-3 py-2.5">
                      <span className="font-semibold text-green-600">{s.resolved}</span>
                    </td>
                    <td className="text-center px-3 py-2.5">
                      {s.overdue > 0 ? (
                        <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-xs h-5">{s.overdue}</Badge>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-2.5 min-w-[120px]">
                      <div className="flex items-center gap-2">
                        <Progress value={s.completion} className="h-1.5 flex-1" />
                        <span className="text-xs font-medium tabular-nums w-8 text-right">{s.completion}%</span>
                      </div>
                    </td>
                    <td className="px-2">
                      <Button variant="ghost" size="icon" className="h-7 w-7"
                        onClick={() => navigate(`/suppliers/${s.id}?tab=remediation`)}>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Top overdue */}
      {topOverdue.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-orange-500" />
              Most overdue actions
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {topOverdue.map(a => {
                const priorityCfg = PRIORITY_CONFIG[a.priority];
                const daysLate    = Math.ceil((Date.now() - new Date(a.due_date!).getTime()) / 86_400_000);
                return (
                  <button
                    key={a.id}
                    type="button"
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 transition-colors text-left group"
                    onClick={() => navigate(`/suppliers/${a.supplier_id}?tab=remediation`)}
                  >
                    <Badge className={`${priorityCfg.bgColor} ${priorityCfg.color} text-xs border-0 shrink-0`}>
                      {priorityCfg.label}
                    </Badge>
                    <span className="flex-1 text-sm truncate group-hover:text-primary transition-colors">
                      {a.title}
                    </span>
                    <span className="text-xs text-muted-foreground truncate shrink-0">{a.supplier_name}</span>
                    <span className="text-xs text-orange-600 font-medium shrink-0 whitespace-nowrap">
                      J+{daysLate}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
