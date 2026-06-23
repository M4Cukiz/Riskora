import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertTriangle,
  RefreshCw,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Newspaper,
  Eye,
  XCircle,
  ChevronRight,
  Loader2,
  Radio,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getMonitoringDashboard,
  getAdverseMedia,
  resolveAdverseMediaEvent,
  markAdverseMediaFalsePositive,
  triggerAdverseMediaIngest,
  triggerMonitoringScheduler,
  type MonitoringEntry,
  type AdverseMediaEvent,
} from '@/services/monitoringService';

// ── Helpers ──────────────────────────────────────────────────

const STATUS_CONFIG = {
  overdue:  { label: 'Overdue',    color: 'bg-red-100 text-red-700 border-red-200',      dot: 'bg-red-500'    },
  due_soon: { label: 'Due soon',   color: 'bg-orange-100 text-orange-700 border-orange-200', dot: 'bg-orange-500' },
  ok:       { label: 'Up to date', color: 'bg-emerald-100 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
};

const SEVERITY_CONFIG = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700 border-red-200' },
  high:     { label: 'High',     color: 'bg-orange-100 text-orange-700 border-orange-200' },
  medium:   { label: 'Medium',   color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  low:      { label: 'Low',      color: 'bg-blue-100 text-blue-700 border-blue-200' },
  info:     { label: 'Info',     color: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const FREQ_LABEL: Record<string, string> = {
  monthly:       'Monthly',
  quarterly:     'Quarterly',
  'semi-annually': 'Semi-annual',
  annually:      'Annual',
};

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Sub-components ────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4">
        <div className="flex items-center gap-3">
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-2xl font-bold leading-none">{value}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AdverseMediaRow({
  event,
  onResolve,
  onFalsePositive,
}: {
  event: AdverseMediaEvent;
  onResolve: (id: string) => void;
  onFalsePositive: (id: string) => void;
}) {
  const sev = SEVERITY_CONFIG[event.severity] ?? SEVERITY_CONFIG.info;
  return (
    <TableRow>
      <TableCell className="w-28">
        <Badge variant="outline" className={`text-xs ${sev.color}`}>{sev.label}</Badge>
      </TableCell>
      <TableCell className="max-w-xs">
        <p className="font-medium text-sm truncate">{event.headline}</p>
        {event.source_name && (
          <p className="text-xs text-muted-foreground mt-0.5">{event.source_name}</p>
        )}
      </TableCell>
      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDate(event.detected_at)}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1">
          {event.source_url && (
            <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
              <a href={event.source_url} target="_blank" rel="noopener noreferrer">
                <Eye className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
            onClick={() => onResolve(event.id)}
            title="Mark as resolved"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-slate-400 hover:text-slate-600"
            onClick={() => onFalsePositive(event.id)}
            title="False positive"
          >
            <XCircle className="h-3.5 w-3.5" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

// ── Main page ─────────────────────────────────────────────────

export default function MonitoringPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [entries, setEntries] = useState<MonitoringEntry[]>([]);
  const [allAdverseMedia, setAllAdverseMedia] = useState<(AdverseMediaEvent & { supplier_name?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [ingestRunning, setIngestRunning] = useState(false);
  const [schedulerRunning, setSchedulerRunning] = useState(false);
  const [expandedSupplier, setExpandedSupplier] = useState<string | null>(null);
  const [supplierMedia, setSupplierMedia] = useState<AdverseMediaEvent[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await getMonitoringDashboard(user.id);
      setEntries(data);

      // Load all open adverse media across all monitored suppliers
      const mediaPromises = data.map(async (e) => {
        const events = await getAdverseMedia(e.supplier_id);
        return events.map(ev => ({ ...ev, supplier_name: e.supplier_name }));
      });
      const allMedia = (await Promise.all(mediaPromises)).flat();
      allMedia.sort((a, b) => {
        const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
        return (order[a.severity] ?? 5) - (order[b.severity] ?? 5);
      });
      setAllAdverseMedia(allMedia);
    } catch (err) {
      toast.error('Unable to load monitoring data');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  async function expandSupplier(supplierId: string) {
    if (expandedSupplier === supplierId) {
      setExpandedSupplier(null);
      setSupplierMedia([]);
      return;
    }
    setExpandedSupplier(supplierId);
    setMediaLoading(true);
    try {
      const events = await getAdverseMedia(supplierId);
      setSupplierMedia(events);
    } finally {
      setMediaLoading(false);
    }
  }

  async function handleResolve(eventId: string) {
    if (!user) return;
    await resolveAdverseMediaEvent(eventId, user.id);
    toast.success('Event marked as resolved');
    load();
    if (expandedSupplier) {
      const events = await getAdverseMedia(expandedSupplier);
      setSupplierMedia(events);
    }
  }

  async function handleFalsePositive(eventId: string) {
    await markAdverseMediaFalsePositive(eventId);
    toast.success('Marked as false positive');
    load();
  }

  async function handleRunIngest() {
    setIngestRunning(true);
    try {
      const result = await triggerAdverseMediaIngest();
      toast.success(`Monitoring started — ${result.new_events} new events detected`);
      await load();
    } catch {
      toast.error("Error starting monitoring");
    } finally {
      setIngestRunning(false);
    }
  }

  async function handleRunScheduler() {
    setSchedulerRunning(true);
    try {
      const result = await triggerMonitoringScheduler();
      toast.success(`Scheduler run — ${result.suppliers_due} supplier(s) due`);
      await load();
    } catch {
      toast.error("Error running the scheduler");
    } finally {
      setSchedulerRunning(false);
    }
  }

  // Stats
  const overdue  = entries.filter(e => e.monitoring_status === 'overdue').length;
  const dueSoon  = entries.filter(e => e.monitoring_status === 'due_soon').length;
  const critMedia = allAdverseMedia.filter(e => e.severity === 'critical').length;
  const highMedia = allAdverseMedia.filter(e => e.severity === 'high').length;

  return (
    <MainLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Radio className="h-6 w-6 text-primary" />
              Continuous monitoring
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Scheduled reassessments, media alerts, and threat intelligence
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRunIngest}
              disabled={ingestRunning}
            >
              {ingestRunning
                ? <Loader2 className="h-4 w-4 animate-spin mr-2" />
                : <Newspaper className="h-4 w-4 mr-2" />}
              Scan media
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRunScheduler}
              disabled={schedulerRunning}
            >
              {schedulerRunning
                ? <Loader2 className="h-4 w-4 animate-spin mr-2" />
                : <Zap className="h-4 w-4 mr-2" />}
              Run scheduler
            </Button>
            <Button variant="ghost" size="icon" onClick={load} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard icon={AlertTriangle}  label="Overdue reassessments"     value={overdue}   color="bg-red-100 text-red-600"      />
          <StatCard icon={Clock}          label="Due for reassessment within 14 days" value={dueSoon}   color="bg-orange-100 text-orange-600" />
          <StatCard icon={ShieldAlert}    label="Critical media alerts"     value={critMedia} color="bg-red-100 text-red-600"      />
          <StatCard icon={Newspaper}      label="High media alerts"         value={highMedia} color="bg-orange-100 text-orange-600" />
        </div>

        {/* Tabs */}
        <Tabs defaultValue="suppliers">
          <TabsList>
            <TabsTrigger value="suppliers">
              Monitored suppliers
              {overdue > 0 && (
                <Badge className="ml-2 h-5 px-1.5 text-[10px] bg-red-500 text-white border-0">{overdue}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="media">
              Adverse media
              {(critMedia + highMedia) > 0 && (
                <Badge className="ml-2 h-5 px-1.5 text-[10px] bg-red-500 text-white border-0">
                  {critMedia + highMedia}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Tab 1 — Suppliers */}
          <TabsContent value="suppliers" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : entries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                    <Radio className="h-10 w-10 text-muted-foreground/30 mb-3" />
                    <p className="font-medium text-muted-foreground">No supplier under monitoring</p>
                    <p className="text-sm text-muted-foreground/60 mt-1">
                      Set a monitoring frequency during an assessment to enable automatic tracking.
                    </p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Supplier</TableHead>
                        <TableHead>Client</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Frequency</TableHead>
                        <TableHead>Next due date</TableHead>
                        <TableHead>Score</TableHead>
                        <TableHead>Alerts</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.map((entry) => {
                        const st = STATUS_CONFIG[entry.monitoring_status];
                        const isExpanded = expandedSupplier === entry.supplier_id;
                        return (
                          <React.Fragment key={entry.supplier_id}>
                            <TableRow
                              className="cursor-pointer hover:bg-muted/40"
                              onClick={() => expandSupplier(entry.supplier_id)}
                            >
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2">
                                  <span className={`h-2 w-2 rounded-full shrink-0 ${st.dot}`} />
                                  {entry.supplier_name}
                                </div>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {entry.client_name}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={`text-xs ${st.color}`}>
                                  {st.label}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm">
                                {FREQ_LABEL[entry.monitoring_frequency] ?? entry.monitoring_frequency}
                              </TableCell>
                              <TableCell className="text-sm">
                                {formatDate(entry.next_assessment_date)}
                              </TableCell>
                              <TableCell>
                                {entry.last_score != null ? (
                                  <span className={`font-semibold text-sm ${
                                    entry.last_score >= 75 ? 'text-emerald-600'
                                    : entry.last_score >= 50 ? 'text-yellow-600'
                                    : 'text-red-600'
                                  }`}>
                                    {entry.last_score}
                                  </span>
                                ) : '—'}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1.5">
                                  {entry.open_adverse_media_count > 0 && (
                                    <Badge
                                      variant="outline"
                                      className="text-xs bg-red-50 text-red-600 border-red-200 cursor-pointer hover:bg-red-100 transition-colors"
                                      onClick={(e) => { e.stopPropagation(); navigate(`/suppliers/${entry.supplier_id}?tab=intelligence`); }}
                                      title="View in the Intelligence tab"
                                    >
                                      {entry.open_adverse_media_count} media item{entry.open_adverse_media_count > 1 ? 's' : ''}
                                    </Badge>
                                  )}
                                  {entry.open_actions_count > 0 && (
                                    <Badge
                                      variant="outline"
                                      className="text-xs bg-orange-50 text-orange-600 border-orange-200 cursor-pointer hover:bg-orange-100 transition-colors"
                                      onClick={(e) => { e.stopPropagation(); navigate(`/suppliers/${entry.supplier_id}?tab=remediation`); }}
                                      title="View the remediation plan"
                                    >
                                      {entry.open_actions_count} action{entry.open_actions_count > 1 ? 's' : ''}
                                    </Badge>
                                  )}
                                  {entry.open_adverse_media_count === 0 && entry.open_actions_count === 0 && (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    onClick={(e) => { e.stopPropagation(); navigate(`/suppliers/${entry.supplier_id}`); }}
                                    title="View supplier"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </Button>
                                  <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                                </div>
                              </TableCell>
                            </TableRow>

                            {/* Expanded: adverse media for this supplier */}
                            {isExpanded && (
                              <TableRow>
                                <TableCell colSpan={8} className="bg-muted/20 p-0">
                                  <div className="px-6 py-4">
                                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                                      Media events — {entry.supplier_name}
                                    </p>
                                    {mediaLoading ? (
                                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                                      </div>
                                    ) : supplierMedia.length === 0 ? (
                                      <p className="text-sm text-muted-foreground">No open media events.</p>
                                    ) : (
                                      <Table>
                                        <TableHeader>
                                          <TableRow>
                                            <TableHead className="w-28">Severity</TableHead>
                                            <TableHead>Title</TableHead>
                                            <TableHead>Detected on</TableHead>
                                            <TableHead>Actions</TableHead>
                                          </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                          {supplierMedia.map(ev => (
                                            <AdverseMediaRow
                                              key={ev.id}
                                              event={ev}
                                              onResolve={handleResolve}
                                              onFalsePositive={handleFalsePositive}
                                            />
                                          ))}
                                        </TableBody>
                                      </Table>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2 — All adverse media */}
          <TabsContent value="media" className="mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  All open media events
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    ({allAdverseMedia.length} event{allAdverseMedia.length !== 1 ? 's' : ''})
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : allAdverseMedia.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                    <CheckCircle2 className="h-10 w-10 text-emerald-400 mb-3" />
                    <p className="font-medium text-muted-foreground">No open media events</p>
                    <p className="text-sm text-muted-foreground/60 mt-1">
                      Click "Scan media" to run a new search.
                    </p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-28">Severity</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead>Detected on</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allAdverseMedia.map((event) => {
                        const sev = SEVERITY_CONFIG[event.severity] ?? SEVERITY_CONFIG.info;
                        return (
                          <TableRow key={event.id}>
                            <TableCell>
                              <Badge variant="outline" className={`text-xs ${sev.color}`}>{sev.label}</Badge>
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {event.supplier_name ?? '—'}
                            </TableCell>
                            <TableCell className="max-w-xs">
                              <p className="text-sm truncate">{event.headline}</p>
                              {event.source_name && (
                                <p className="text-xs text-muted-foreground">{event.source_name}</p>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(event.detected_at)}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                {event.source_url && (
                                  <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                                    <a href={event.source_url} target="_blank" rel="noopener noreferrer">
                                      <Eye className="h-3.5 w-3.5" />
                                    </a>
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-emerald-600 hover:bg-emerald-50"
                                  onClick={() => handleResolve(event.id)}
                                  title="Resolved"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-slate-400"
                                  onClick={() => handleFalsePositive(event.id)}
                                  title="False positive"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
