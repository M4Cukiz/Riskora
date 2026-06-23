import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from 'integrations/supabase/client';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import {
  ClipboardCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  CalendarDays,
  User,
  ExternalLink,
  Loader2,
  ListChecks,
  Search,
  TrendingUp,
  Download,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { STATUS_CONFIG, PRIORITY_CONFIG } from '@/types/remediation';
import type { RemediationStatus } from '@/types/remediation';
import { useAllRemediations } from '@/hooks/useRemediation';

export default function RemediationPlanPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [search, setSearch] = useState('');

  const { data: actions = [], isLoading } = useAllRemediations();

  const handleExportCSV = () => {
    const headers = ['Action', 'Supplier', 'Priority', 'Status', 'Assigned to', 'Due date', 'Pillar'];
    const priorityLabels: Record<string, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
    const statusLabels: Record<string, string> = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', accepted: 'Accepted', deferred: 'Deferred' };
    const rows = filtered.map(a => [
      `"${a.title.replace(/"/g, '""')}"`,
      `"${a.supplier_name}"`,
      priorityLabels[a.priority] ?? a.priority,
      statusLabels[a.status] ?? a.status,
      a.assigned_to ?? '',
      a.due_date ? new Date(a.due_date).toLocaleDateString('en-US') : '',
      a.source_pillar ?? '',
    ]);
    const csv = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `remediations_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: RemediationStatus }) => {
      const updates: Record<string, unknown> = { status };
      if (status === 'resolved') {
        updates.resolved_at = new Date().toISOString();
        updates.resolved_by = user?.id;
      }
      const { error } = await (supabase.from('remediation_actions') as any)
        .update(updates)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-remediations', user?.id] });
      toast.success('Status updated');
    },
    onError: () => toast.error('Error updating status'),
  });

  const total      = actions.length;
  const open       = actions.filter(a => a.status === 'open').length;
  const inProgress = actions.filter(a => a.status === 'in_progress').length;
  const resolved   = actions.filter(a => a.status === 'resolved' || a.status === 'accepted').length;
  const overdue    = actions.filter(a =>
    a.due_date && a.status !== 'resolved' && a.status !== 'accepted' &&
    new Date(a.due_date) < new Date()
  ).length;
  const completionRate = total > 0 ? resolved / total : 0;

  const criticalOpen = actions.filter(a => a.priority === 'critical' && a.status === 'open').length;

  const filtered = actions.filter(a => {
    if (filterStatus !== 'all' && a.status !== filterStatus) return false;
    if (filterPriority !== 'all' && a.priority !== filterPriority) return false;
    if (search && !a.title.toLowerCase().includes(search.toLowerCase()) &&
        !a.supplier_name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="h-6 w-6 text-primary" />
              Remediation plan
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Centralized tracking of all corrective actions across the supplier portfolio
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            className="gap-2 shrink-0"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard label="Total" value={total} icon={<ListChecks className="h-4 w-4" />} color="text-slate-600" />
          <StatCard label="Open" value={open} icon={<AlertTriangle className="h-4 w-4" />} color="text-red-600" />
          <StatCard label="In progress" value={inProgress} icon={<Clock className="h-4 w-4" />} color="text-blue-600" />
          <StatCard label="Resolved" value={resolved} icon={<CheckCircle2 className="h-4 w-4" />} color="text-green-600" />
          <StatCard label="Overdue" value={overdue} icon={<CalendarDays className="h-4 w-4" />} color="text-orange-600" />
          <div className="flex flex-col items-center justify-center p-3 rounded-lg bg-muted/50 border col-span-2 sm:col-span-1">
            <span className="text-xs text-muted-foreground mb-1">Completion</span>
            <span className="text-lg font-bold">{Math.round(completionRate * 100)}%</span>
            <Progress value={completionRate * 100} className="h-1.5 w-full mt-1" />
          </div>
        </div>

        {/* Critical open alert */}
        {criticalOpen > 0 && (
          <div className="flex items-center gap-3 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>{criticalOpen} critical action{criticalOpen > 1 ? 's' : ''}</strong>
              {' '}unaddressed — immediate intervention required.
            </span>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by title or supplier…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In progress</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="accepted">Accepted</SelectItem>
              <SelectItem value="deferred">Deferred</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterPriority} onValueChange={setFilterPriority}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            {filtered.length} action{filtered.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16">
                <ClipboardCheck className="h-12 w-12 mx-auto mb-4 text-muted-foreground/30" />
                <p className="text-muted-foreground">
                  {total === 0
                    ? 'No remediation actions. They will be generated automatically during assessments.'
                    : 'No action matches the selected filters.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead className="w-[30%]">Action</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Assigned to</TableHead>
                      <TableHead>Due date</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map(action => {
                      const statusCfg   = STATUS_CONFIG[action.status];
                      const priorityCfg = PRIORITY_CONFIG[action.priority];
                      const isOverdue   = action.due_date &&
                        action.status !== 'resolved' && action.status !== 'accepted' &&
                        new Date(action.due_date) < new Date();

                      return (
                        <TableRow
                          key={action.id}
                          className={isOverdue ? 'bg-orange-50/40' : undefined}
                        >
                          <TableCell className="font-medium">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm leading-snug">{action.title}</span>
                              <div className="flex items-center gap-1.5">
                                {isOverdue && (
                                  <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                                    Overdue
                                  </Badge>
                                )}
                                {action.escalation_level > 0 && (
                                  <Badge className="bg-purple-100 text-purple-700 text-[10px] h-4 px-1.5 border-0 gap-1">
                                    <TrendingUp className="h-2.5 w-2.5" />
                                    Esc.{action.escalation_level}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <Button
                              variant="link"
                              size="sm"
                              className="h-auto p-0 text-primary text-xs gap-1 font-normal"
                              onClick={() => navigate(`/suppliers/${action.supplier_id}?tab=remediation`)}
                            >
                              {action.supplier_name}
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          </TableCell>

                          <TableCell>
                            <Badge className={`${priorityCfg.bgColor} ${priorityCfg.color} text-xs font-medium border-0`}>
                              {priorityCfg.label}
                            </Badge>
                          </TableCell>

                          <TableCell>
                            <Select
                              value={action.status}
                              onValueChange={v =>
                                updateMutation.mutate({ id: action.id, status: v as RemediationStatus })
                              }
                            >
                              <SelectTrigger className="w-[130px] h-7 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="open">Open</SelectItem>
                                <SelectItem value="in_progress">In progress</SelectItem>
                                <SelectItem value="resolved">Resolved</SelectItem>
                                <SelectItem value="accepted">Accepted</SelectItem>
                                <SelectItem value="deferred">Deferred</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>

                          <TableCell>
                            {action.assigned_to ? (
                              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                <User className="h-3 w-3" />
                                {action.assigned_to}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground/50">—</span>
                            )}
                          </TableCell>

                          <TableCell>
                            {action.due_date ? (
                              <span className={`flex items-center gap-1 text-xs ${isOverdue ? 'text-orange-600 font-medium' : 'text-muted-foreground'}`}>
                                <CalendarDays className="h-3 w-3" />
                                {new Date(action.due_date).toLocaleDateString('en-US')}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground/50">—</span>
                            )}
                          </TableCell>

                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="View supplier"
                              onClick={() => navigate(`/suppliers/${action.supplier_id}?tab=remediation`)}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center p-3 rounded-lg bg-muted/50 border">
      <div className={`flex items-center gap-1.5 ${color}`}>
        {icon}
        <span className="text-lg font-bold">{value}</span>
      </div>
      <span className="text-xs text-muted-foreground mt-0.5">{label}</span>
    </div>
  );
}
