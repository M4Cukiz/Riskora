import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, Trash2, RefreshCw, Send, Mail, Loader2, Clock } from 'lucide-react';
import { toast } from 'sonner';

interface Schedule {
  id: string;
  label: string;
  frequency: string;
  day_of_week: number | null;
  day_of_month: number | null;
  recipients: string[];
  active: boolean;
  last_sent_at: string | null;
}

const DOW_LABELS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

function fmtDate(d: string | null) {
  if (!d) return 'Never';
  return new Date(d).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function ScheduledReports() {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState<string | null>(null);

  // Form state
  const [label, setLabel]       = useState('');
  const [freq, setFreq]         = useState<'weekly'|'monthly'>('weekly');
  const [dow, setDow]           = useState('1');
  const [dom, setDom]           = useState('1');
  const [emailInput, setEmail]  = useState('');
  const [recipients, setRecips] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const fetch = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('report_schedules')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) toast.error('Error loading schedules');
    else setSchedules(data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetch(); }, []); // eslint-disable-line

  const addRecipient = () => {
    const e = emailInput.trim().toLowerCase();
    if (!e.includes('@')) { toast.error('Invalid email address'); return; }
    if (recipients.includes(e)) return;
    setRecips(prev => [...prev, e]);
    setEmail('');
  };

  const create = async () => {
    if (!label.trim()) { toast.error('Label required'); return; }
    if (recipients.length === 0) { toast.error('At least one recipient required'); return; }
    setCreating(true);
    try {
      const { error } = await supabase.from('report_schedules').insert({
        consultant_id: user!.id,
        label: label.trim(),
        frequency: freq,
        day_of_week:  freq === 'weekly'  ? parseInt(dow) : null,
        day_of_month: freq === 'monthly' ? parseInt(dom) : null,
        recipients,
        active: true,
      });
      if (error) throw error;
      toast.success('Schedule created');
      setLabel(''); setRecips([]); setEmail('');
      await fetch();
    } catch (err: any) {
      toast.error('Error creating schedule', { description: err.message });
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (id: string, active: boolean) => {
    await supabase.from('report_schedules').update({ active }).eq('id', id);
    setSchedules(prev => prev.map(s => s.id === id ? { ...s, active } : s));
  };

  const deleteSchedule = async (id: string) => {
    await supabase.from('report_schedules').delete().eq('id', id);
    setSchedules(prev => prev.filter(s => s.id !== id));
    toast.success('Schedule deleted');
  };

  const sendNow = async (id: string) => {
    setSending(id);
    try {
      const { error } = await supabase.functions.invoke('scheduled-report', {
        body: { schedule_id: id },
      });
      if (error) throw error;
      toast.success('Report sent');
      await fetch();
    } catch (err: any) {
      toast.error('Error sending', { description: err.message });
    } finally {
      setSending(null);
    }
  };

  return (
    <div className="space-y-6">

      {/* Create form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            New schedule
          </CardTitle>
          <CardDescription>
            Automatic sending of a PDF summary by email to stakeholders.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Label *</Label>
              <Input placeholder="e.g.: Monthly report — Management" value={label} onChange={e => setLabel(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Frequency</Label>
              <Select value={freq} onValueChange={v => setFreq(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {freq === 'weekly' ? (
            <div className="space-y-1.5">
              <Label>Sending day</Label>
              <Select value={dow} onValueChange={setDow}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DOW_LABELS.map((d, i) => <SelectItem key={i} value={String(i)}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Day of month (1–28)</Label>
              <Input type="number" min={1} max={28} value={dom}
                onChange={e => setDom(e.target.value)} className="w-32" />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Recipients</Label>
            <div className="flex gap-2">
              <Input placeholder="email@example.com" value={emailInput}
                onChange={e => setEmail(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addRecipient()}
                className="flex-1" />
              <Button variant="outline" onClick={addRecipient} type="button">Add</Button>
            </div>
            {recipients.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1">
                {recipients.map(r => (
                  <Badge key={r} variant="secondary" className="gap-1.5 cursor-pointer"
                    onClick={() => setRecips(prev => prev.filter(x => x !== r))}>
                    <Mail className="h-3 w-3" />
                    {r}
                    <span className="text-muted-foreground">×</span>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <Button onClick={create} disabled={creating || !label.trim() || recipients.length === 0} className="gap-2">
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Create schedule
          </Button>
        </CardContent>
      </Card>

      {/* Existing schedules */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Active schedules
              <Badge variant="secondary">{schedules.length}</Badge>
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetch} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : schedules.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-10">No schedule configured.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Label</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead>Recipients</TableHead>
                  <TableHead>Last sent</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium text-sm">{s.label}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.frequency === 'weekly'
                        ? `Every ${DOW_LABELS[s.day_of_week ?? 1]}`
                        : `Day ${s.day_of_month} of the month`}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {s.recipients.slice(0, 2).map(r => (
                          <span key={r} className="text-xs bg-muted rounded px-1.5 py-0.5">{r}</span>
                        ))}
                        {s.recipients.length > 2 && (
                          <span className="text-xs text-muted-foreground">+{s.recipients.length - 2}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDate(s.last_sent_at)}</TableCell>
                    <TableCell>
                      <Switch checked={s.active} onCheckedChange={v => toggleActive(s.id, v)} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" className="h-7 text-xs gap-1"
                          disabled={sending === s.id} onClick={() => sendNow(s.id)}>
                          {sending === s.id
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <Send className="h-3 w-3" />}
                          Send
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => deleteSchedule(s.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
