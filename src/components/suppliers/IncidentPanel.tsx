import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Plus, Loader2, AlertOctagon, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

interface Incident {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  status: string;
  detected_at: string;
  contained_at: string | null;
  resolved_at: string | null;
  root_cause: string | null;
  lessons_learned: string | null;
  mttd_hours?: number | null;
  mttr_hours?: number | null;
}

interface Props { supplierId: string }

const SEV_COLORS: Record<string, string> = {
  low: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  medium: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
  critical: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
};

const STATUS_COLORS: Record<string, string> = {
  open: 'bg-red-100 text-red-700',
  investigating: 'bg-orange-100 text-orange-700',
  contained: 'bg-yellow-100 text-yellow-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-600',
};

const SEV_LABELS: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
const STATUS_LABELS: Record<string, string> = {
  open: 'Open', investigating: 'Investigating', contained: 'Contained', resolved: 'Resolved', closed: 'Closed',
};

function fmtHours(h: number | null | undefined) {
  if (h == null) return '—';
  if (h < 1) return `${Math.round(h * 60)} min`;
  return `${h.toFixed(1)} h`;
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function IncidentPanel({ supplierId }: Props) {
  const { user } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Create form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [detectedAt, setDetectedAt] = useState(() => new Date().toISOString().slice(0, 16));

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('v_incidents')
      .select('id, title, description, severity, status, detected_at, contained_at, resolved_at, root_cause, lessons_learned, mttd_hours, mttr_hours')
      .eq('supplier_id', supplierId)
      .order('detected_at', { ascending: false });
    if (error) toast.error('Error loading incidents');
    else setIncidents(data ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [supplierId]); // eslint-disable-line

  const create = async () => {
    if (!title.trim()) { toast.error('Title required'); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('incidents').insert({
        supplier_id: supplierId,
        title: title.trim(),
        description: description.trim() || null,
        severity,
        detected_at: new Date(detectedAt).toISOString(),
        reported_by: user!.id,
      });
      if (error) throw error;
      toast.success('Incident created');
      setCreateOpen(false);
      setTitle(''); setDescription(''); setSeverity('medium');
      await load();
    } catch (err: any) {
      toast.error('Creation error', { description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    const patch: Record<string, unknown> = { status };
    if (status === 'contained') patch.contained_at = new Date().toISOString();
    if (status === 'resolved')  patch.resolved_at  = new Date().toISOString();
    await supabase.from('incidents').update(patch).eq('id', id);
    setIncidents(prev => prev.map(i => i.id === id ? { ...i, status, ...patch } : i));
    toast.success('Status updated');
  };

  const detail = incidents.find(i => i.id === detailId);

  const openCount  = incidents.filter(i => ['open','investigating'].includes(i.status)).length;
  const critCount  = incidents.filter(i => i.severity === 'critical' && i.status !== 'closed').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Incidents ({incidents.length})</h3>
          {critCount > 0 && (
            <Badge className="bg-red-100 text-red-700 gap-1 text-xs">
              <AlertOctagon className="h-3 w-3" />{critCount} critical
            </Badge>
          )}
          {openCount > 0 && (
            <Badge variant="outline" className="gap-1 text-xs">
              <Clock className="h-3 w-3" />{openCount} open
            </Badge>
          )}
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> Report
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : incidents.length === 0 ? (
        <Card><CardContent className="py-10 text-center">
          <AlertTriangle className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
          <p className="text-sm text-muted-foreground">No incidents recorded.</p>
        </CardContent></Card>
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Detected</TableHead>
                <TableHead className="hidden md:table-cell">MTTD</TableHead>
                <TableHead className="hidden md:table-cell">MTTR</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {incidents.map(i => (
                <TableRow key={i.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setDetailId(i.id)}>
                  <TableCell className="font-medium text-sm max-w-[140px] sm:max-w-[200px] truncate">{i.title}</TableCell>
                  <TableCell>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${SEV_COLORS[i.severity] ?? ''}`}>
                      {SEV_LABELS[i.severity] ?? i.severity}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS_COLORS[i.status] ?? ''}`}>
                      {STATUS_LABELS[i.status] ?? i.status}
                    </span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">{fmtDate(i.detected_at)}</TableCell>
                  <TableCell className="hidden md:table-cell text-xs">{fmtHours(i.mttd_hours)}</TableCell>
                  <TableCell className="hidden md:table-cell text-xs">{fmtHours(i.mttr_hours)}</TableCell>
                  <TableCell onClick={e => e.stopPropagation()}>
                    <Select value={i.status} onValueChange={v => updateStatus(i.id, v)}>
                      <SelectTrigger className="h-7 text-xs w-28 sm:w-32"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(STATUS_LABELS).map(([v, l]) => (
                          <SelectItem key={v} value={v}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </Card>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Report an incident</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Title *</Label>
              <Input placeholder="e.g.: API data leak" value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={3} placeholder="Describe the incident..." value={description} onChange={e => setDescription(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Severity</Label>
                <Select value={severity} onValueChange={setSeverity}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SEV_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Detected on</Label>
                <Input type="datetime-local" value={detectedAt} onChange={e => setDetectedAt(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={create} disabled={saving || !title.trim()} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail sheet */}
      {detail && (
        <Sheet open={!!detailId} onOpenChange={v => { if (!v) setDetailId(null); }}>
          <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
            <SheetHeader className="mb-4">
              <SheetTitle className="text-base">{detail.title}</SheetTitle>
            </SheetHeader>
            <div className="space-y-4 text-sm">
              <div className="flex gap-2">
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${SEV_COLORS[detail.severity] ?? ''}`}>
                  {SEV_LABELS[detail.severity]}
                </span>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[detail.status] ?? ''}`}>
                  {STATUS_LABELS[detail.status]}
                </span>
              </div>

              {detail.description && <p className="text-muted-foreground">{detail.description}</p>}

              <div className="grid grid-cols-2 gap-4 border rounded-lg p-3 bg-muted/30">
                <div>
                  <p className="text-xs text-muted-foreground">MTTD (Detection)</p>
                  <p className="font-semibold">{fmtHours(detail.mttd_hours)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">MTTR (Resolution)</p>
                  <p className="font-semibold">{fmtHours(detail.mttr_hours)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Detected</p>
                  <p className="font-medium">{fmtDate(detail.detected_at)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Resolved</p>
                  <p className="font-medium">{fmtDate(detail.resolved_at)}</p>
                </div>
              </div>

              {(detail.root_cause || detail.lessons_learned) && (
                <div className="space-y-2">
                  {detail.root_cause && (
                    <div>
                      <p className="font-medium text-xs uppercase text-muted-foreground mb-1">Root cause</p>
                      <p>{detail.root_cause}</p>
                    </div>
                  )}
                  {detail.lessons_learned && (
                    <div>
                      <p className="font-medium text-xs uppercase text-muted-foreground mb-1">Lessons learned</p>
                      <p>{detail.lessons_learned}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">Change status</Label>
                <Select value={detail.status} onValueChange={v => { updateStatus(detail.id, v); setDetailId(null); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
