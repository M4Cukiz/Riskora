import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { useAuth } from '@/contexts/AuthContext';
import { ClientDashboardOverview } from '@/components/client/ClientDashboardOverview';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useClients } from '@/hooks/useClients';
import { useSuppliers } from '@/hooks/useSuppliers';
import { useAssessments } from '@/hooks/useAssessments';
import { DashboardSkeleton } from '@/components/ui/skeleton-cards';
import { ConsultantOnboardingBanner } from '@/components/onboarding/ConsultantOnboardingBanner';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { format, subMonths } from 'date-fns';
import {
  PlusCircle,
  Building2,
  Users,
  Clock,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
  BarChart2,
  ArrowRight,
  ClipboardCheck,
  AlertTriangle,
  CalendarDays,
  FileText,
} from 'lucide-react';
import { useAllRemediations } from '@/hooks/useRemediation';
import { PRIORITY_CONFIG } from '@/types/remediation';
import { useExpiringContracts } from '@/hooks/useExpiringContracts';

/* ── Expiring contracts widget ─────────────────────────────────────────── */

const TYPE_LABELS: Record<string, string> = {
  nda: 'NDA', dpa: 'DPA', msa: 'MSA', sla: 'SLA', other: 'Other',
};

function urgencyConfig(days: number): { label: string; rowCls: string; daysCls: string; dot: string } {
  if (days <= 30)  return { label: '≤ 30 d', rowCls: 'bg-red-50/60',    daysCls: 'text-red-600 font-semibold',    dot: 'bg-red-500'    };
  if (days <= 60)  return { label: '≤ 60 d', rowCls: 'bg-orange-50/60', daysCls: 'text-orange-600 font-semibold', dot: 'bg-orange-500' };
  return               { label: '≤ 90 d', rowCls: '',                daysCls: 'text-yellow-600',               dot: 'bg-yellow-400' };
}

function ExpiringContractsWidget({
  contracts,
  onSupplier,
}: {
  contracts: import('@/hooks/useExpiringContracts').ExpiringContract[];
  onSupplier: (supplierId: string) => void;
}) {
  const critical = contracts.filter(c => c.days_until <= 30).length;
  const warning  = contracts.filter(c => c.days_until > 30 && c.days_until <= 60).length;

  return (
    <Card className="border border-border overflow-hidden">
      <CardHeader className="pb-0 flex-row items-center justify-between space-y-0 px-5 pt-5">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <div>
            <CardTitle className="text-sm font-semibold">Contracts nearing expiration</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {contracts.length} active contract{contracts.length !== 1 ? 's' : ''} in the next 90 days
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {critical > 0 && (
            <Badge className="bg-red-100 text-red-700 border-red-200 text-xs gap-1">
              <AlertTriangle className="h-3 w-3" />
              {critical} critical
            </Badge>
          )}
          {warning > 0 && (
            <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-xs">
              {warning} upcoming
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-3 px-0 pb-0">
        <div className="divide-y divide-border">
          {contracts.slice(0, 6).map(c => {
            const u = urgencyConfig(c.days_until);
            return (
              <button
                key={c.id}
                type="button"
                className={`w-full flex items-center gap-3 px-5 py-2.5 hover:bg-muted/50 transition-colors text-left group ${u.rowCls}`}
                onClick={() => onSupplier(c.supplier_id)}
              >
                <span className={`h-2 w-2 rounded-full shrink-0 ${u.dot}`} />
                <span className="flex-1 min-w-0">
                  <span className="text-sm font-medium truncate block group-hover:text-primary transition-colors">
                    {c.label}
                  </span>
                  <span className="text-xs text-muted-foreground truncate block">
                    {c.supplier_name} · {TYPE_LABELS[c.type] ?? c.type}
                  </span>
                </span>
                <span className={`text-xs shrink-0 flex items-center gap-1 ${u.daysCls}`}>
                  <CalendarDays className="h-3 w-3" />
                  J-{c.days_until}
                </span>
              </button>
            );
          })}
          {contracts.length > 6 && (
            <p className="px-5 py-2.5 text-xs text-muted-foreground text-center">
              + {contracts.length - 6} more
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ── Remediation widget ────────────────────────────────────────────────── */

function RemediationWidget({
  actions,
  onNavigate,
  onSupplier,
}: {
  actions: import('@/hooks/useRemediation').AllRemediationAction[];
  onNavigate: () => void;
  onSupplier: (id: string) => void;
}) {
  const open      = actions.filter(a => a.status === 'open').length;
  const inProgress = actions.filter(a => a.status === 'in_progress').length;
  const resolved  = actions.filter(a => a.status === 'resolved' || a.status === 'accepted').length;
  const overdue   = actions.filter(a =>
    a.due_date && a.status !== 'resolved' && a.status !== 'accepted' &&
    new Date(a.due_date) < new Date()
  ).length;
  const completion = actions.length > 0 ? Math.round((resolved / actions.length) * 100) : 0;

  // Show overdue first, then critical open, then high open — up to 5 rows
  const urgent = [...actions]
    .filter(a => a.status !== 'resolved' && a.status !== 'accepted' && a.status !== 'deferred')
    .sort((a, b) => {
      const aOverdue = a.due_date && new Date(a.due_date) < new Date() ? 0 : 1;
      const bOverdue = b.due_date && new Date(b.due_date) < new Date() ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      const order = { critical: 0, high: 1, medium: 2, low: 3 };
      return (order[a.priority] ?? 9) - (order[b.priority] ?? 9);
    })
    .slice(0, 5);

  return (
    <Card className="border border-border overflow-hidden">
      <CardHeader className="pb-0 flex-row items-center justify-between space-y-0 px-5 pt-5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-primary" />
          <div>
            <CardTitle className="text-sm font-semibold">Remediation plan</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {actions.length} action{actions.length !== 1 ? 's' : ''} total
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onNavigate}
          className="text-xs text-primary h-7 px-2 gap-1 shrink-0"
        >
          View all <ArrowRight className="h-3 w-3" />
        </Button>
      </CardHeader>

      <CardContent className="pt-4 px-5 pb-5 space-y-4">
        {/* Mini KPIs */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: 'Open',      value: open,       color: 'text-red-600',    bg: 'bg-red-50'    },
            { label: 'In progress', value: inProgress, color: 'text-blue-600',   bg: 'bg-blue-50'   },
            { label: 'Overdue',   value: overdue,    color: 'text-orange-600', bg: 'bg-orange-50' },
            { label: 'Done',      value: `${completion}%`, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-lg p-2.5 text-center`}>
              <p className={`text-base font-bold tabular-nums ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Urgent actions list */}
        {urgent.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-muted-foreground gap-2">
            <CheckCircle2 className="h-7 w-7 opacity-25" />
            <p className="text-sm">No urgent action pending</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {urgent.map(action => {
              const priorityCfg = PRIORITY_CONFIG[action.priority];
              const isOverdue = action.due_date && new Date(action.due_date) < new Date();
              return (
                <button
                  key={action.id}
                  type="button"
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted/50 transition-colors text-left group"
                  onClick={() => onSupplier(action.supplier_id)}
                >
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${priorityCfg.bgColor} ${priorityCfg.color}`}>
                    {priorityCfg.label}
                  </span>
                  <span className="flex-1 text-sm truncate group-hover:text-primary transition-colors">
                    {action.title}
                  </span>
                  <span className="text-xs text-muted-foreground truncate shrink-0 max-w-[100px]">
                    {action.supplier_name}
                  </span>
                  {isOverdue ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                  ) : action.due_date ? (
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground shrink-0">
                      <CalendarDays className="h-3 w-3" />
                      {new Date(action.due_date).toLocaleDateString('en-US', { day: '2-digit', month: 'short' })}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ── Risk level config ──────────────────────────────────────────────────── */
const RISK_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  very_high: { label: 'Very high', color: 'hsl(0 84% 60%)',   dot: 'bg-red-500'     },
  high:      { label: 'High',      color: 'hsl(25 95% 53%)',  dot: 'bg-orange-500'  },
  medium:    { label: 'Medium',    color: 'hsl(45 93% 47%)',  dot: 'bg-yellow-500'  },
  low:       { label: 'Low',       color: 'hsl(142 71% 45%)', dot: 'bg-emerald-500' },
};

/* ── Assessment status config ───────────────────────────────────────────── */
const STATUS_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  in_progress:           { label: 'In progress',  color: 'hsl(217 91% 60%)', dot: 'bg-blue-500'    },
  pending_questionnaire: { label: 'Questionnaire', color: 'hsl(45 93% 47%)', dot: 'bg-yellow-500'  },
  completed:             { label: 'Completed',    color: 'hsl(220 9% 60%)',  dot: 'bg-slate-400'   },
  approved:              { label: 'Approved',     color: 'hsl(142 71% 45%)', dot: 'bg-emerald-500' },
  rejected:              { label: 'Rejected',     color: 'hsl(0 84% 60%)',   dot: 'bg-red-500'     },
  escalated:             { label: 'Escalated',    color: 'hsl(25 95% 53%)',  dot: 'bg-orange-500'  },
};

const tooltipStyle = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  fontSize: '12px',
  boxShadow: '0 4px 12px hsl(0 0% 0% / 0.08)',
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { clients, isLoading: clientsLoading } = useClients();
  const { suppliers, isLoading: suppliersLoading } = useSuppliers();
  const { assessments, isLoading: assessmentsLoading } = useAssessments();
  const { data: allActions = [] } = useAllRemediations();
  const { data: expiringContracts = [] } = useExpiringContracts(90);

  /* Monthly evaluations — last 12 months */
  const monthlyData = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const date = subMonths(new Date(), 11 - i);
        return {
          mois: format(date, 'MMM yy'),
          évaluations: assessments.filter((a) => {
            const d = new Date(a.created_at);
            return (
              d.getMonth() === date.getMonth() &&
              d.getFullYear() === date.getFullYear()
            );
          }).length,
        };
      }),
    [assessments]
  );

  /* Status distribution — includes ALL assessments regardless of completion */
  const statusData = useMemo(() => {
    const counts: Record<string, number> = {};
    assessments.forEach((a) => {
      counts[a.status] = (counts[a.status] ?? 0) + 1;
    });
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([key, value]) => ({
        name: STATUS_CONFIG[key]?.label ?? key,
        value,
        color: STATUS_CONFIG[key]?.color ?? 'hsl(220 9% 60%)',
        dot: STATUS_CONFIG[key]?.dot ?? 'bg-slate-400',
      }))
      .sort((a, b) => b.value - a.value);
  }, [assessments]);

  /* KPI cards */
  const stats = [
    { label: 'Clients',      value: clients.length,                                              icon: Building2,   color: 'text-primary',   bg: 'bg-primary/10'   },
    { label: 'Suppliers',    value: suppliers.length,                                            icon: Users,       color: 'text-blue-500',  bg: 'bg-blue-500/10'  },
    { label: 'Pending',      value: suppliers.filter((s) => s.status === 'pending').length,      icon: Clock,       color: 'text-amber-500', bg: 'bg-amber-500/10' },
    { label: 'Approved',     value: suppliers.filter((s) => s.status === 'approved').length,     icon: CheckCircle2,color: 'text-emerald-500',bg:'bg-emerald-500/10'},
  ];

  if (clientsLoading || suppliersLoading || assessmentsLoading) {
    return (
      <MainLayout>
        <DashboardSkeleton />
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      {role === 'client' ? (
        <div className="p-6">
          <ClientDashboardOverview />
        </div>
      ) : (
        <div className="p-6 md:p-8 space-y-6 max-w-[90rem] mx-auto w-full">

          <ConsultantOnboardingBanner clientCount={clients.length} supplierCount={suppliers.length} />

          {/* ── Header ───────────────────────────────────────────────── */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Overview of your TPRM activity
              </p>
            </div>
            <Button type="button" onClick={() => navigate('/clients')} className="gap-2">
              <PlusCircle className="h-4 w-4" />
              New client
            </Button>
          </div>

          {/* ── KPI row ──────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((s) => (
              <Card key={s.label} className="border border-border">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground font-medium mb-1">{s.label}</p>
                      <p className="text-2xl font-bold tabular-nums">{s.value}</p>
                    </div>
                    <div className={`p-2 rounded-lg ${s.bg}`}>
                      <s.icon className={`h-4 w-4 ${s.color}`} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* ── Charts row ───────────────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* Area chart — 12 months, 2/3 width */}
            <Card className="lg:col-span-2 border border-border">
              <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    Assessment activity — last 12 months
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {assessments.length} assessment{assessments.length !== 1 ? 's' : ''} total
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/history')}
                  className="text-xs text-primary h-7 px-2 gap-1 shrink-0"
                >
                  View all <ArrowRight className="h-3 w-3" />
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                {assessments.length === 0 ? (
                  <div className="h-52 flex flex-col items-center justify-center text-muted-foreground gap-2">
                    <BarChart2 className="h-8 w-8 opacity-25" />
                    <p className="text-sm">Run your first assessment to see data</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => navigate('/suppliers')}
                      className="gap-2 mt-1"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Go to suppliers
                    </Button>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart
                      data={monthlyData}
                      margin={{ top: 6, right: 4, left: -22, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="gradEval" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor="hsl(var(--primary))" stopOpacity={0.15} />
                          <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}    />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="hsl(var(--border))"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="mois"
                        tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        interval={1}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Area
                        type="monotone"
                        dataKey="évaluations"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        fill="url(#gradEval)"
                        dot={{ fill: 'hsl(var(--primary))', r: 3, strokeWidth: 0 }}
                        activeDot={{ r: 5, strokeWidth: 0 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            {/* Status donut — 1/3 width — always has data since every assessment has a status */}
            <Card className="border border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Assessment status</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {assessments.length} assessment{assessments.length !== 1 ? 's' : ''}
                </p>
              </CardHeader>
              <CardContent className="pt-0">
                {statusData.length === 0 ? (
                  <div className="h-52 flex flex-col items-center justify-center text-muted-foreground gap-2">
                    <BarChart2 className="h-8 w-8 opacity-25" />
                    <p className="text-sm text-center">No assessments yet</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <ResponsiveContainer width="100%" height={150}>
                      <PieChart>
                        <Pie
                          data={statusData}
                          cx="50%"
                          cy="50%"
                          innerRadius={40}
                          outerRadius={62}
                          paddingAngle={3}
                          dataKey="value"
                          strokeWidth={0}
                        >
                          {statusData.map((entry, i) => (
                            <Cell key={i} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="w-full space-y-1.5">
                      {statusData.map((entry) => (
                        <div key={entry.name} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full shrink-0 ${entry.dot}`} />
                            <span className="text-muted-foreground">{entry.name}</span>
                          </div>
                          <span className="font-semibold tabular-nums">{entry.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ── Remediation widget ───────────────────────────────────── */}
          <RemediationWidget actions={allActions} onNavigate={() => navigate('/remediations')} onSupplier={(id) => navigate(`/suppliers/${id}?tab=remediation`)} />

          {/* ── Expiring contracts widget ─────────────────────────────── */}
          {expiringContracts.length > 0 && (
            <ExpiringContractsWidget
              contracts={expiringContracts}
              onSupplier={(id) => navigate(`/suppliers/${id}?tab=contracts`)}
            />
          )}

          {/* ── Bottom cards ─────────────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

            {/* Client portfolio */}
            <Card className="border border-border overflow-hidden">
              <CardHeader className="pb-0 flex-row items-center justify-between space-y-0 px-5 pt-5">
                <div>
                  <CardTitle className="text-sm font-semibold">Client portfolio</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {clients.length} client{clients.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/clients')}
                  className="text-xs text-primary h-7 px-2 gap-1"
                >
                  All clients <TrendingUp className="h-3 w-3" />
                </Button>
              </CardHeader>
              <CardContent className="pt-3 px-0 pb-0">
                {clients.length === 0 ? (
                  <div className="py-10 text-center px-5">
                    <p className="text-sm text-muted-foreground mb-3">No client added</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => navigate('/clients')}
                      className="gap-2"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Add a client
                    </Button>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {clients.slice(0, 5).map((client) => (
                      <button
                        key={client.id}
                        type="button"
                        className="w-full flex items-center justify-between px-5 py-3 hover:bg-muted/50 active:bg-muted/80 transition-colors group text-left"
                        onClick={() => navigate(`/clients/${client.id}`)}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                            {client.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">
                              {client.name}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {client.industry ?? 'Sector not defined'} · {client.country}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/30 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                      </button>
                    ))}
                    {clients.length > 5 && (
                      <button
                        type="button"
                        className="w-full flex items-center justify-center gap-2 px-5 py-3 text-xs text-primary hover:bg-muted/50 transition-colors font-medium"
                        onClick={() => navigate('/clients')}
                      >
                        View the other {clients.length - 5} clients
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent assessments */}
            <Card className="border border-border overflow-hidden">
              <CardHeader className="pb-0 flex-row items-center justify-between space-y-0 px-5 pt-5">
                <div>
                  <CardTitle className="text-sm font-semibold">Recent assessments</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {assessments.length} assessment{assessments.length !== 1 ? 's' : ''} total
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/history')}
                  className="text-xs text-primary h-7 px-2 gap-1"
                >
                  Full history <ChevronRight className="h-3 w-3" />
                </Button>
              </CardHeader>
              <CardContent className="pt-3 px-0 pb-0">
                {assessments.length === 0 ? (
                  <div className="py-10 text-center px-5">
                    <p className="text-sm text-muted-foreground mb-3">
                      No assessments yet
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => navigate('/suppliers')}
                      className="gap-2"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      View suppliers
                    </Button>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {assessments.slice(0, 5).map((assessment) => {
                      const supplier = assessment.supplier as any;
                      const level = assessment.criticality_level;
                      const status = assessment.status;
                      return (
                        <button
                          key={assessment.id}
                          type="button"
                          className="w-full flex items-center gap-3 px-5 py-3 hover:bg-muted/50 active:bg-muted/80 transition-colors group text-left"
                          onClick={() =>
                            supplier?.id
                              ? navigate(`/evaluate/${supplier.id}`)
                              : navigate('/history')
                          }
                        >
                          <div className="h-8 w-8 rounded-lg bg-muted/60 flex items-center justify-center text-xs font-bold text-muted-foreground shrink-0">
                            {supplier?.name?.charAt(0)?.toUpperCase() ?? '?'}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">
                              {supplier?.name ?? 'N/A'}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {supplier?.client?.name ?? 'Unknown client'}
                              {' · '}
                              {STATUS_CONFIG[status]?.label ?? status}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {level && (
                              <span
                                className={`h-2 w-2 rounded-full ${RISK_CONFIG[level]?.dot ?? 'bg-muted'}`}
                                title={RISK_CONFIG[level]?.label}
                              />
                            )}
                            <ChevronRight className="h-4 w-4 text-muted-foreground/30 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                          </div>
                        </button>
                      );
                    })}
                    {assessments.length > 5 && (
                      <button
                        type="button"
                        className="w-full flex items-center justify-center gap-2 px-5 py-3 text-xs text-primary hover:bg-muted/50 transition-colors font-medium"
                        onClick={() => navigate('/history')}
                      >
                        View the other {assessments.length - 5} assessments
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
