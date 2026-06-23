import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { supabase } from 'integrations/supabase/client';
import {
    Activity, Search, RefreshCw, Download, Filter,
    User, Building2, Truck, ClipboardCheck, HelpCircle,
    LogIn, ChevronLeft, ChevronRight, Calendar, Clock,
    AlertCircle, CheckCircle2, Trash2, PlusCircle, Pencil,
    Send, FileText, Shield, Radio,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { RealtimeBadge } from '@/components/ui/RealtimeBadge';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ActivityLogRow {
    id: string;
    user_id: string | null;
    user_email: string | null;
    action: string;
    entity_type: string | null;
    entity_id: string | null;
    entity_name: string | null;
    details: Record<string, unknown> | null;
    ip_address: string | null;
    created_at: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PAGE_SIZE = 25;

const actionMeta: Record<string, { label: string; color: string; Icon: React.ElementType }> = {
    'auth.signed_in': { label: 'Signed in', color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', Icon: LogIn },
    'auth.signed_out': { label: 'Signed out', color: 'bg-slate-500/10 text-slate-600 dark:text-slate-400', Icon: LogIn },
    'client.created': { label: 'Client created', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: PlusCircle },
    'client.updated': { label: 'Client updated', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: Pencil },
    'client.deleted': { label: 'Client deleted', color: 'bg-red-500/10 text-red-600 dark:text-red-400', Icon: Trash2 },
    'supplier.created': { label: 'Supplier created', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: PlusCircle },
    'supplier.updated': { label: 'Supplier updated', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: Pencil },
    'supplier.deleted': { label: 'Supplier deleted', color: 'bg-red-500/10 text-red-600 dark:text-red-400', Icon: Trash2 },
    'assessment.started': { label: 'Assessment started', color: 'bg-violet-500/10 text-violet-600 dark:text-violet-400', Icon: ClipboardCheck },
    'assessment.completed': { label: 'Assessment completed', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: CheckCircle2 },
    'user.created': { label: 'User created', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: PlusCircle },
    'user.role_changed': { label: 'Role changed', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: Shield },
    'user.deleted': { label: 'User deleted', color: 'bg-red-500/10 text-red-600 dark:text-red-400', Icon: Trash2 },
    'support.ticket_created': { label: 'Ticket created', color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', Icon: PlusCircle },
    'support.ticket_replied': { label: 'Ticket replied', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: Send },
    'support.ticket_status_changed': { label: 'Ticket status changed', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: AlertCircle },
    'questionnaire.sent': { label: 'Questionnaire sent', color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', Icon: Send },
    'questionnaire.submitted': { label: 'Questionnaire submitted', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: FileText },
};

const entityIcons: Record<string, React.ElementType> = {
    auth: LogIn,
    client: Building2,
    supplier: Truck,
    assessment: ClipboardCheck,
    user: User,
    support: HelpCircle,
};

function ActionBadge({ action }: { action: string }) {
    const meta = actionMeta[action];
    if (!meta) {
        return (
            <Badge variant="outline" className="font-mono text-xs gap-1">
                <Activity className="h-3 w-3" />
                {action}
            </Badge>
        );
    }
    const Icon = meta.Icon;
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${meta.color}`}>
            <Icon className="h-3 w-3 shrink-0" />
            {meta.label}
        </span>
    );
}

function EntityIcon({ type }: { type: string | null }) {
    if (!type) return <Activity className="h-4 w-4 text-muted-foreground" />;
    const Icon = entityIcons[type] ?? Activity;
    return <Icon className="h-4 w-4 text-muted-foreground" />;
}

function formatRelative(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const s = Math.floor(diff / 1000);
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 7) return `${d}d ago`;
    return new Date(dateStr).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatFull(dateStr: string): string {
    return new Date(dateStr).toLocaleString('en-US', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AdminLogsTab() {
    const [logs, setLogs] = useState<ActivityLogRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [totalCount, setTotalCount] = useState(0);
    const [page, setPage] = useState(0);
    const [realtimeConnected, setRealtimeConnected] = useState(false);
    // Track IDs of rows that just arrived via realtime so we can animate them
    const [newLogIds, setNewLogIds] = useState<Set<string>>(new Set());
    const pageRef = useRef(page);

    // Filters
    const [search, setSearch] = useState('');
    const [actionFilter, setActionFilter] = useState<string>('all');
    const [entityFilter, setEntityFilter] = useState<string>('all');
    const [dateFilter, setDateFilter] = useState<string>('all');

    // ── fetch ───────────────────────────────────────────────────────────────────

    const fetchLogs = useCallback(async (fresh = false) => {
        try {
            if (fresh) { setRefreshing(true); setPage(0); }
            else setLoading(true);

            const offset = fresh ? 0 : page * PAGE_SIZE;

            let query = supabase
                .from('activity_logs')
                .select('*', { count: 'exact' })
                .order('created_at', { ascending: false })
                .range(offset, offset + PAGE_SIZE - 1);

            // Date filter
            if (dateFilter !== 'all') {
                const now = new Date();
                if (dateFilter === '1h') now.setHours(now.getHours() - 1);
                if (dateFilter === '24h') now.setDate(now.getDate() - 1);
                if (dateFilter === '7d') now.setDate(now.getDate() - 7);
                if (dateFilter === '30d') now.setDate(now.getDate() - 30);
                query = query.gte('created_at', now.toISOString());
            }

            // Entity type filter
            if (entityFilter !== 'all') query = query.eq('entity_type', entityFilter);

            // Action filter
            if (actionFilter !== 'all') query = query.eq('action', actionFilter);

            const { data, count, error } = await query;
            if (error) throw error;

            setLogs((data ?? []) as ActivityLogRow[]);
            setTotalCount(count ?? 0);
        } catch (err: any) {
            toast.error('Error loading logs', { description: err.message });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [page, dateFilter, entityFilter, actionFilter]);

    useEffect(() => { fetchLogs(); }, [fetchLogs]);

    // ── Realtime subscription ──────────────────────────────────────────────────
    // Prepend new activity_logs rows to the top of page 0 without a full refetch.

    useEffect(() => {
        pageRef.current = page;
    }, [page]);

    useEffect(() => {
        const channel = supabase
            .channel('admin-activity-logs-realtime')
            .on(
                'postgres_changes' as any,
                { event: 'INSERT', schema: 'public', table: 'activity_logs' },
                (payload: any) => {
                    const newRow = payload.new as ActivityLogRow;
                    // Only prepend on page 0 to keep paging coherent
                    if (pageRef.current === 0) {
                        setLogs(prev => [newRow, ...prev].slice(0, PAGE_SIZE));
                        setTotalCount(c => c + 1);
                        // Mark for highlight animation
                        setNewLogIds(prev => {
                            const next = new Set(prev);
                            next.add(newRow.id);
                            return next;
                        });
                        // Remove highlight after 2 s
                        setTimeout(() => {
                            setNewLogIds(prev => {
                                const next = new Set(prev);
                                next.delete(newRow.id);
                                return next;
                            });
                        }, 2000);
                    }
                },
            )
            .subscribe((status) => {
                setRealtimeConnected(status === 'SUBSCRIBED');
            });

        return () => { supabase.removeChannel(channel); };
    }, []);

    // ── client-side search (on top of server-side filters) ────────────────────

    const filteredLogs = useMemo(() => {
        if (!search.trim()) return logs;
        const q = search.toLowerCase();
        return logs.filter(l =>
            l.user_email?.toLowerCase().includes(q) ||
            l.action.toLowerCase().includes(q) ||
            l.entity_name?.toLowerCase().includes(q) ||
            l.entity_type?.toLowerCase().includes(q) ||
            l.entity_id?.toLowerCase().includes(q)
        );
    }, [logs, search]);

    // ── export ────────────────────────────────────────────────────────────────

    const exportCsv = () => {
        const header = ['Date', 'User', 'Action', 'Type', 'Entity', 'ID', 'Details'];
        const rows = filteredLogs.map(l => [
            formatFull(l.created_at),
            l.user_email ?? '',
            l.action,
            l.entity_type ?? '',
            l.entity_name ?? '',
            l.entity_id ?? '',
            JSON.stringify(l.details ?? {}),
        ]);
        const csv = [header, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `activity_logs_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click(); URL.revokeObjectURL(url);
        toast.success('CSV export downloaded');
    };

    // ── pagination ────────────────────────────────────────────────────────────

    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

    // ── render ────────────────────────────────────────────────────────────────

    return (
        <div className="space-y-4">

            {/* Stats strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { label: 'Total entries', value: totalCount, icon: Activity, color: 'text-primary' },
                    { label: 'This page', value: filteredLogs.length, icon: FileText, color: 'text-blue-500' },
                    { label: 'Page', value: `${page + 1} / ${totalPages}`, icon: Calendar, color: 'text-violet-500' },
                    { label: 'Per page', value: PAGE_SIZE, icon: Clock, color: 'text-emerald-500' },
                ].map(({ label, value, icon: Icon, color }) => (
                    <Card key={label} className="py-3 px-4">
                        <div className="flex items-center gap-2">
                            <Icon className={`h-4 w-4 ${color}`} />
                            <div>
                                <p className="text-xs text-muted-foreground">{label}</p>
                                <p className="text-lg font-bold leading-tight">{value}</p>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            {/* Main card */}
            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Activity className="h-5 w-5 text-primary" />
                                Activity Log
                            </CardTitle>
                            <CardDescription className="flex items-center gap-2 mt-0.5">
                                Audit trail of all actions performed on the platform
                                <RealtimeBadge isConnected={realtimeConnected} />
                            </CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline" size="sm"
                                onClick={() => fetchLogs(true)}
                                disabled={refreshing}
                                className="gap-1.5"
                            >
                                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                                Refresh
                            </Button>
                            <Button
                                variant="outline" size="sm"
                                onClick={exportCsv}
                                disabled={filteredLogs.length === 0}
                                className="gap-1.5"
                            >
                                <Download className="h-4 w-4" />
                                Export CSV
                            </Button>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-4 space-y-4">
                    {/* Filters row */}
                    <div className="flex flex-wrap gap-3">

                        {/* Search */}
                        <div className="relative flex-1 min-w-[220px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by email, action, entity…"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="pl-9"
                            />
                        </div>

                        {/* Entity type */}
                        <Select value={entityFilter} onValueChange={v => { setEntityFilter(v); setPage(0); }}>
                            <SelectTrigger className="w-[170px]">
                                <Filter className="h-3.5 w-3.5 mr-1" />
                                <SelectValue placeholder="Entity type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All types</SelectItem>
                                <SelectItem value="auth">Authentication</SelectItem>
                                <SelectItem value="client">Clients</SelectItem>
                                <SelectItem value="supplier">Suppliers</SelectItem>
                                <SelectItem value="assessment">Assessments</SelectItem>
                                <SelectItem value="user">Users</SelectItem>
                                <SelectItem value="support">Support</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Action */}
                        <Select value={actionFilter} onValueChange={v => { setActionFilter(v); setPage(0); }}>
                            <SelectTrigger className="w-[200px]">
                                <Activity className="h-3.5 w-3.5 mr-1" />
                                <SelectValue placeholder="Action" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All actions</SelectItem>
                                {Object.entries(actionMeta).map(([key, meta]) => (
                                    <SelectItem key={key} value={key}>{meta.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        {/* Date range */}
                        <Select value={dateFilter} onValueChange={v => { setDateFilter(v); setPage(0); }}>
                            <SelectTrigger className="w-[160px]">
                                <Calendar className="h-3.5 w-3.5 mr-1" />
                                <SelectValue placeholder="Period" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All time</SelectItem>
                                <SelectItem value="1h">Last hour</SelectItem>
                                <SelectItem value="24h">Last 24h</SelectItem>
                                <SelectItem value="7d">Last 7 days</SelectItem>
                                <SelectItem value="30d">Last 30 days</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Table */}
                    <div className="rounded-lg border border-border overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[160px]">Date</TableHead>
                                    <TableHead>User</TableHead>
                                    <TableHead>Action</TableHead>
                                    <TableHead>Entity</TableHead>
                                    <TableHead>Details</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    Array.from({ length: 8 }).map((_, i) => (
                                        <TableRow key={i}>
                                            {Array.from({ length: 5 }).map((_, j) => (
                                                <TableCell key={j}>
                                                    <div className="h-4 bg-muted animate-pulse rounded" />
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    ))
                                ) : filteredLogs.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center py-16 text-muted-foreground">
                                            <Activity className="h-8 w-8 mx-auto mb-2 opacity-40" />
                                            <p className="text-sm">No entries found</p>
                                        </TableCell>
                                    </TableRow>
                                ) : filteredLogs.map(log => (
                                    <TableRow
                                        key={log.id}
                                        className={[
                                            'group hover:bg-muted/40 transition-colors',
                                            newLogIds.has(log.id)
                                                ? 'animate-[realtime-flash_2s_ease-out]'
                                                : '',
                                        ].join(' ')}
                                        style={newLogIds.has(log.id) ? {
                                            animation: 'realtimeFlash 2s ease-out'
                                        } : undefined}
                                    >

                                        {/* Date */}
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="text-xs font-medium text-foreground" title={formatFull(log.created_at)}>
                                                    {formatRelative(log.created_at)}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground font-mono">
                                                    {new Date(log.created_at).toLocaleTimeString('en-US')}
                                                </span>
                                            </div>
                                        </TableCell>

                                        {/* User */}
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold shrink-0">
                                                    {(log.user_email?.[0] ?? '?').toUpperCase()}
                                                </div>
                                                <span className="text-xs truncate max-w-[160px]" title={log.user_email ?? undefined}>
                                                    {log.user_email ?? <span className="text-muted-foreground italic">System</span>}
                                                </span>
                                            </div>
                                        </TableCell>

                                        {/* Action */}
                                        <TableCell>
                                            <ActionBadge action={log.action} />
                                        </TableCell>

                                        {/* Entity */}
                                        <TableCell>
                                            {log.entity_type ? (
                                                <div className="flex items-center gap-1.5">
                                                    <EntityIcon type={log.entity_type} />
                                                    <div className="flex flex-col">
                                                        <span className="text-xs font-medium leading-tight">{log.entity_name || '—'}</span>
                                                        {log.entity_id && (
                                                            <span className="text-[10px] text-muted-foreground font-mono">{log.entity_id.slice(0, 8)}…</span>
                                                        )}
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-muted-foreground text-xs">—</span>
                                            )}
                                        </TableCell>

                                        {/* Details */}
                                        <TableCell>
                                            {log.details && Object.keys(log.details).length > 0 ? (
                                                <div className="flex flex-wrap gap-1 max-w-[240px]">
                                                    {Object.entries(log.details).map(([k, v]) => (
                                                        <span key={k} className="text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded border border-border">
                                                            {k}: <span className="font-semibold">{String(v)}</span>
                                                        </span>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-muted-foreground text-xs">—</span>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Pagination */}
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>
                            {totalCount} entr{totalCount !== 1 ? 'ies' : 'y'} total
                            {search ? ` • ${filteredLogs.length} shown` : ''}
                        </span>
                        <div className="flex items-center gap-1">
                            <Button
                                variant="outline" size="icon" className="h-8 w-8"
                                disabled={page === 0 || loading}
                                onClick={() => setPage(p => Math.max(0, p - 1))}
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <span className="px-2 text-xs font-medium">
                                Page {page + 1} / {totalPages}
                            </span>
                            <Button
                                variant="outline" size="icon" className="h-8 w-8"
                                disabled={page >= totalPages - 1 || loading}
                                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                            >
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div >
    );
}
