import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useRemediation } from '@/hooks/useRemediation';
import {
  STATUS_CONFIG,
  PRIORITY_CONFIG,
} from '@/types/remediation';
import type {
  RemediationAction,
  RemediationStatus,
  RemediationPriority,
} from '@/types/remediation';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Loader2,
  CalendarDays,
  User,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Target,
  Shield,
  FileText,
  Trash2,
  Link2,
  TrendingUp,
  LayoutList,
  Columns3,
} from 'lucide-react';

interface RemediationPanelProps {
  supplierId: string;
}

const PILLAR_ICONS: Record<string, React.ReactNode> = {
  questionnaire: <Shield className="h-3.5 w-3.5" />,
  criticality:   <Target className="h-3.5 w-3.5" />,
  documents:     <FileText className="h-3.5 w-3.5" />,
  sanctions:     <AlertTriangle className="h-3.5 w-3.5" />,
  general:       <ListChecks className="h-3.5 w-3.5" />,
};

const PILLAR_LABELS: Record<string, string> = {
  questionnaire: 'Questionnaire',
  criticality:   'Criticality',
  documents:     'Documents',
  sanctions:     'Sanctions',
  general:       'General',
};

export function RemediationPanel({ supplierId }: RemediationPanelProps) {
  const { actions, stats, isLoading, createAction, updateAction, removeAction } = useRemediation(supplierId);
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [contracts, setContracts] = useState<{ id: string; label: string; type: string }[]>([]);
  const [newAction, setNewAction] = useState({
    title: '', priority: 'medium' as RemediationPriority,
    assigned_to: '', due_date: '', contract_id: '', sla_obligation: '',
  });

  useEffect(() => {
    supabase
      .from('contracts')
      .select('id, label, type')
      .eq('supplier_id', supplierId)
      .eq('status', 'active')
      .then(({ data }) => setContracts(data ?? []));
  }, [supplierId]);

  const handleCreate = () => {
    if (!newAction.title.trim()) return;
    createAction.mutate({
      supplier_id: supplierId,
      title: newAction.title,
      priority: newAction.priority,
      assigned_to: newAction.assigned_to || undefined,
      due_date: newAction.due_date || undefined,
      contract_id: newAction.contract_id || null,
      sla_obligation: newAction.sla_obligation || undefined,
    });
    setNewAction({ title: '', priority: 'medium', assigned_to: '', due_date: '', contract_id: '', sla_obligation: '' });
    setShowAddForm(false);
  };

  const handleStatusChange = (actionId: string, newStatus: RemediationStatus) => {
    updateAction.mutate({ id: actionId, updates: { status: newStatus } });
  };

  const handlePriorityChange = (actionId: string, newPriority: RemediationPriority) => {
    updateAction.mutate({ id: actionId, updates: { priority: newPriority } });
  };

  const filteredActions = filterStatus === 'all'
    ? actions
    : actions.filter(a => a.status === filterStatus);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <StatCard label="Total" value={stats.total} icon={<ListChecks className="h-4 w-4" />} color="text-slate-600" />
        <StatCard label="Open" value={stats.open} icon={<AlertTriangle className="h-4 w-4" />} color="text-red-600" />
        <StatCard label="In progress" value={stats.in_progress} icon={<Clock className="h-4 w-4" />} color="text-blue-600" />
        <StatCard label="Resolved" value={stats.resolved + stats.accepted} icon={<CheckCircle2 className="h-4 w-4" />} color="text-green-600" />
        <StatCard label="Overdue" value={stats.overdue} icon={<CalendarDays className="h-4 w-4" />} color="text-orange-600" />
        <div className="flex flex-col items-center justify-center p-3 rounded-lg bg-muted/50 border">
          <span className="text-xs text-muted-foreground mb-1">Completion</span>
          <span className="text-lg font-bold">{Math.round(stats.completionRate * 100)}%</span>
          <Progress value={stats.completionRate * 100} className="h-1.5 w-full mt-1" />
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {viewMode === 'list' && (
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Filter by status" />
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
          )}
          <span className="text-sm text-muted-foreground">
            {filteredActions.length} action{filteredActions.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="flex items-center border rounded-md overflow-hidden">
            <Button
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              className="rounded-none h-8 px-2.5"
              onClick={() => setViewMode('list')}
              title="List view"
            >
              <LayoutList className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === 'kanban' ? 'secondary' : 'ghost'}
              size="sm"
              className="rounded-none h-8 px-2.5 border-l"
              onClick={() => setViewMode('kanban')}
              title="Kanban view"
            >
              <Columns3 className="h-4 w-4" />
            </Button>
          </div>

          <Button onClick={() => setShowAddForm(!showAddForm)} variant={showAddForm ? "secondary" : "default"} size="sm">
            <Plus className="h-4 w-4 mr-1" />
            Add an action
          </Button>
        </div>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="pt-4 pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input
                placeholder="Action title *"
                value={newAction.title}
                onChange={e => setNewAction({ ...newAction, title: e.target.value })}
                className="lg:col-span-2"
              />
              <Select value={newAction.priority} onValueChange={(v) => setNewAction({ ...newAction, priority: v as RemediationPriority })}>
                <SelectTrigger>
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="critical">🔴 Critical</SelectItem>
                  <SelectItem value="high">🟠 High</SelectItem>
                  <SelectItem value="medium">🟡 Medium</SelectItem>
                  <SelectItem value="low">🟢 Low</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="date"
                value={newAction.due_date}
                onChange={e => setNewAction({ ...newAction, due_date: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              <Input
                placeholder="Assigned to (optional)"
                value={newAction.assigned_to}
                onChange={e => setNewAction({ ...newAction, assigned_to: e.target.value })}
              />
              {contracts.length > 0 && (
                <Select value={newAction.contract_id} onValueChange={v => setNewAction({ ...newAction, contract_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Link a contract" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {contracts.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.type.toUpperCase()} — {c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Input
                placeholder="SLA obligation (optional)"
                value={newAction.sla_obligation}
                onChange={e => setNewAction({ ...newAction, sla_obligation: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-2 mt-3">
              <Button onClick={handleCreate} disabled={!newAction.title.trim() || createAction.isPending} size="sm">
                {createAction.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                Create
              </Button>
              <Button onClick={() => setShowAddForm(false)} variant="ghost" size="sm">Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action List / Kanban */}
      {viewMode === 'kanban' ? (
        <KanbanBoard
          actions={actions}
          onStatusChange={handleStatusChange}
          onDelete={(id) => removeAction.mutate(id)}
        />
      ) : filteredActions.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12">
            <ListChecks className="h-12 w-12 mx-auto mb-4 text-muted-foreground/40" />
            <p className="text-muted-foreground">
              {stats.total === 0
                ? "No remediation actions. They will be generated automatically during the next evaluation."
                : "No action matches the selected filter."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredActions.map(action => (
            <ActionRow
              key={action.id}
              action={action}
              expanded={expandedId === action.id}
              onToggle={() => setExpandedId(expandedId === action.id ? null : action.id)}
              onStatusChange={handleStatusChange}
              onPriorityChange={handlePriorityChange}
              onDelete={(id) => removeAction.mutate(id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────

// ── Kanban Board ─────────────────────────────

const KANBAN_COLUMNS: { status: RemediationStatus; label: string; headerCls: string; countCls: string }[] = [
  { status: 'open',        label: 'Open',        headerCls: 'bg-red-50 border-red-200',    countCls: 'bg-red-100 text-red-700' },
  { status: 'in_progress', label: 'In progress', headerCls: 'bg-blue-50 border-blue-200',  countCls: 'bg-blue-100 text-blue-700' },
  { status: 'resolved',    label: 'Resolved',    headerCls: 'bg-green-50 border-green-200',countCls: 'bg-green-100 text-green-700' },
  { status: 'accepted',    label: 'Accepted',    headerCls: 'bg-teal-50 border-teal-200',  countCls: 'bg-teal-100 text-teal-700' },
  { status: 'deferred',    label: 'Deferred',    headerCls: 'bg-slate-50 border-slate-200',countCls: 'bg-slate-100 text-slate-600' },
];

function KanbanBoard({
  actions,
  onStatusChange,
  onDelete,
}: {
  actions:        RemediationAction[];
  onStatusChange: (id: string, status: RemediationStatus) => void;
  onDelete:       (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex gap-3 min-w-[700px]">
        {KANBAN_COLUMNS.map(col => {
          const colActions = actions.filter(a => a.status === col.status);
          return (
            <div key={col.status} className="flex-1 min-w-[160px] space-y-2">
              {/* Column header */}
              <div className={`flex items-center justify-between px-3 py-2 rounded-lg border ${col.headerCls}`}>
                <span className="text-xs font-bold uppercase tracking-wide">{col.label}</span>
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${col.countCls}`}>
                  {colActions.length}
                </span>
              </div>

              {/* Cards */}
              <div className="space-y-2">
                {colActions.length === 0 ? (
                  <div className="border border-dashed rounded-lg p-3 text-center text-xs text-muted-foreground">
                    No actions
                  </div>
                ) : colActions.map(action => (
                  <KanbanCard
                    key={action.id}
                    action={action}
                    onStatusChange={onStatusChange}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function KanbanCard({
  action,
  onStatusChange,
  onDelete,
}: {
  action:         RemediationAction;
  onStatusChange: (id: string, status: RemediationStatus) => void;
  onDelete:       (id: string) => void;
}) {
  const priorityCfg = PRIORITY_CONFIG[action.priority];
  const isOverdue   = action.due_date && action.status !== 'resolved' && action.status !== 'accepted'
    && new Date(action.due_date) < new Date();

  return (
    <Card className={`text-sm transition-shadow hover:shadow-md ${isOverdue ? 'border-orange-300 bg-orange-50/30' : ''}`}>
      <CardContent className="p-3 space-y-2">
        {/* Priority + overdue */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge className={`${priorityCfg.bgColor} ${priorityCfg.color} text-[10px] font-semibold border-0 h-4 px-1.5`}>
            {priorityCfg.label}
          </Badge>
          {isOverdue && (
            <Badge variant="destructive" className="text-[10px] h-4 px-1.5">Overdue</Badge>
          )}
          {action.escalation_level > 0 && (
            <Badge className="bg-purple-100 text-purple-700 text-[10px] h-4 px-1.5 border-0 gap-1">
              <TrendingUp className="h-2.5 w-2.5" />
              Esc.{action.escalation_level}
            </Badge>
          )}
        </div>

        {/* Title */}
        <p className="font-medium leading-snug line-clamp-2">{action.title}</p>

        {/* Meta */}
        <div className="flex flex-col gap-0.5 text-[10px] text-muted-foreground">
          {action.assigned_to && (
            <span className="flex items-center gap-1">
              <User className="h-3 w-3" />{action.assigned_to}
            </span>
          )}
          {action.due_date && (
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3 w-3" />
              {new Date(action.due_date).toLocaleDateString('en-US')}
            </span>
          )}
        </div>

        {/* Move to column */}
        <Select value={action.status} onValueChange={v => onStatusChange(action.id, v as RemediationStatus)}>
          <SelectTrigger className="h-6 text-[10px] w-full">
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

        {/* Delete */}
        <Button
          variant="ghost"
          size="sm"
          className="w-full h-6 text-[10px] text-destructive hover:text-destructive hover:bg-destructive/10 p-0"
          onClick={() => onDelete(action.id)}
        >
          <Trash2 className="h-3 w-3 mr-1" />
          Delete
        </Button>
      </CardContent>
    </Card>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: string }) {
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

function ActionRow({
  action,
  expanded,
  onToggle,
  onStatusChange,
  onPriorityChange,
  onDelete,
}: {
  action: RemediationAction;
  expanded: boolean;
  onToggle: () => void;
  onStatusChange: (id: string, status: RemediationStatus) => void;
  onPriorityChange: (id: string, priority: RemediationPriority) => void;
  onDelete: (id: string) => void;
}) {
  const statusCfg = STATUS_CONFIG[action.status];
  const priorityCfg = PRIORITY_CONFIG[action.priority];
  const isOverdue = action.due_date && action.status !== 'resolved' && action.status !== 'accepted' && new Date(action.due_date) < new Date();

  return (
    <Card className={`transition-shadow hover:shadow-sm ${isOverdue ? 'border-orange-300 bg-orange-50/30' : ''}`}>
      <CardContent className="p-3 sm:p-4">
        {/* Main row */}
        <div className="flex items-start gap-3 cursor-pointer" onClick={onToggle}>
          <div className="mt-0.5">
            {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge className={`${priorityCfg.bgColor} ${priorityCfg.color} text-xs font-medium border-0`}>
                {priorityCfg.label}
              </Badge>
              <Badge className={`${statusCfg.bgColor} ${statusCfg.color} text-xs font-medium border-0`}>
                {statusCfg.label}
              </Badge>
              {action.source_pillar && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {PILLAR_ICONS[action.source_pillar]}
                  {PILLAR_LABELS[action.source_pillar]}
                </span>
              )}
              {isOverdue && (
                <Badge variant="destructive" className="text-xs">Overdue</Badge>
              )}
              {action.escalation_level > 0 && (
                <Badge className="bg-purple-100 text-purple-700 text-xs gap-1 border-0">
                  <TrendingUp className="h-3 w-3" />
                  Escalation lvl.{action.escalation_level}
                </Badge>
              )}
              {action.contract_id && (
                <Badge variant="outline" className="text-xs gap-1">
                  <Link2 className="h-3 w-3" />
                  Linked contract
                </Badge>
              )}
            </div>
            <p className="text-sm font-medium leading-snug">{action.title}</p>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-muted-foreground">
              {action.assigned_to && (
                <span className="flex items-center gap-1">
                  <User className="h-3 w-3" />
                  {action.assigned_to}
                </span>
              )}
              {action.due_date && (
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" />
                  {new Date(action.due_date).toLocaleDateString('en-US')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Expanded details */}
        {expanded && (
          <div className="mt-4 pt-3 border-t space-y-3 ml-7">
            {action.source_finding && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Source finding:</span>
                <p className="text-sm mt-0.5 text-muted-foreground italic">"{action.source_finding}"</p>
              </div>
            )}
            {action.description && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Description:</span>
                <p className="text-sm mt-0.5">{action.description}</p>
              </div>
            )}
            {action.resolution_notes && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">Resolution notes:</span>
                <p className="text-sm mt-0.5 text-green-700">{action.resolution_notes}</p>
              </div>
            )}
            {action.sla_obligation && (
              <div>
                <span className="text-xs font-medium text-muted-foreground">SLA obligation:</span>
                <p className="text-sm mt-0.5">{action.sla_obligation}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Select value={action.status} onValueChange={(v) => onStatusChange(action.id, v as RemediationStatus)}>
                <SelectTrigger className="w-[140px] h-8 text-xs">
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

              <Select value={action.priority} onValueChange={(v) => onPriorityChange(action.id, v as RemediationPriority)}>
                <SelectTrigger className="w-[120px] h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex-1" />

              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 text-xs"
                onClick={() => onDelete(action.id)}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Delete
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
