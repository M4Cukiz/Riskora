import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Copy, Plus, Trash2, RefreshCw, KeyRound, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

interface KeyRow {
  id: string;
  label: string;
  client_id: string | null;
  client_name?: string;
  active: boolean;
  last_used_at: string | null;
  created_at: string;
}

interface Client {
  id: string;
  name: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function generateRawKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  return `rc_wh_${b64}`;
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-US', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AdminWebhookKeysTab() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form
  const [label, setLabel] = useState('');
  const [clientId, setClientId] = useState('');
  const [creating, setCreating] = useState(false);

  // Reveal modal
  const [revealKey, setRevealKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // ── Fetch ───────────────────────────────────────────────────────────────────

  const fetchKeys = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('webhook_api_keys')
      .select('id, label, client_id, active, last_used_at, created_at')
      .order('created_at', { ascending: false });

    if (error) { toast.error('Error loading keys', { description: error.message }); setLoading(false); return; }

    // Enrich with client names
    const clientIds = [...new Set((data ?? []).map(k => k.client_id).filter(Boolean))] as string[];
    let clientMap: Record<string, string> = {};
    if (clientIds.length > 0) {
      const { data: cRows } = await supabase.from('clients').select('id, name').in('id', clientIds);
      for (const c of cRows ?? []) clientMap[c.id] = c.name;
    }

    setKeys((data ?? []).map(k => ({ ...k, client_name: k.client_id ? clientMap[k.client_id] : undefined })));
    setLoading(false);
  };

  const fetchClients = async () => {
    const { data } = await supabase.from('clients').select('id, name').order('name');
    setClients(data ?? []);
  };

  useEffect(() => { fetchKeys(); fetchClients(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Create key ──────────────────────────────────────────────────────────────

  const createKey = async () => {
    if (!label.trim()) { toast.error('Label is required'); return; }

    setCreating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const raw  = generateRawKey();
      const hash = await sha256hex(raw);

      const { error } = await supabase.from('webhook_api_keys').insert({
        key_hash:      hash,
        label:         label.trim(),
        client_id:     clientId || null,
        consultant_id: user.id,
        active:        true,
      });

      if (error) throw error;

      setLabel('');
      setClientId('');
      setRevealKey(raw);
      await fetchKeys();
      toast.success('API key created');
    } catch (err: any) {
      toast.error('Error creating key', { description: err.message });
    } finally {
      setCreating(false);
    }
  };

  // ── Revoke key ──────────────────────────────────────────────────────────────

  const revokeKey = async (id: string, keyLabel: string) => {
    const { error } = await supabase
      .from('webhook_api_keys')
      .update({ active: false })
      .eq('id', id);
    if (error) { toast.error('Error revoking key'); return; }
    toast.success(`Key "${keyLabel}" revoked`);
    await fetchKeys();
  };

  const deleteKey = async (id: string) => {
    const { error } = await supabase.from('webhook_api_keys').delete().eq('id', id);
    if (error) { toast.error('Error deleting key'); return; }
    await fetchKeys();
  };

  // ── Copy helper ─────────────────────────────────────────────────────────────

  const copyKey = () => {
    if (!revealKey) return;
    navigator.clipboard.writeText(revealKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* Create new key */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            New Webhook API Key
          </CardTitle>
          <CardDescription>
            Generate a key to allow SAP, Coupa, or Oracle to call
            <code className="mx-1 text-xs bg-muted px-1 py-0.5 rounded">POST /functions/v1/procurement-webhook</code>
            with the header <code className="text-xs bg-muted px-1 py-0.5 rounded">X-Api-Key</code>.
            The raw key is shown only once.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="key-label">Label *</Label>
              <Input
                id="key-label"
                placeholder="e.g.: SAP S/4HANA – Acme Corp"
                value={label}
                onChange={e => setLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Client (optional)</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="All clients" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All clients</SelectItem>
                  {clients.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={createKey} disabled={creating || !label.trim()} className="gap-2">
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Generate Key
          </Button>
        </CardContent>
      </Card>

      {/* Existing keys */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Existing Keys
              <Badge variant="secondary">{keys.length}</Badge>
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchKeys} disabled={loading} className="gap-1.5">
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
          ) : keys.length === 0 ? (
            <p className="text-center py-10 text-sm text-muted-foreground">No API keys created.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Label</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Used</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {keys.map(k => (
                  <TableRow key={k.id} className={!k.active ? 'opacity-50' : ''}>
                    <TableCell className="font-medium text-sm">{k.label}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{k.client_name ?? 'All'}</TableCell>
                    <TableCell>
                      {k.active
                        ? <span className="flex items-center gap-1 text-xs text-green-600"><CheckCircle2 className="h-3.5 w-3.5" />Active</span>
                        : <span className="flex items-center gap-1 text-xs text-red-500"><AlertTriangle className="h-3.5 w-3.5" />Revoked</span>
                      }
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDate(k.last_used_at)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDate(k.created_at)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {k.active && (
                          <Button variant="ghost" size="sm" className="h-7 text-xs text-orange-600 hover:text-orange-700"
                            onClick={() => revokeKey(k.id, k.label)}>
                            Revoke
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => deleteKey(k.id)}>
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

      {/* Reveal modal — shown once after creation */}
      <Dialog open={!!revealKey} onOpenChange={open => { if (!open) { setRevealKey(null); setCopied(false); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Your API Key
            </DialogTitle>
            <DialogDescription>
              Copy this key now — it will <strong>never be shown again</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center gap-2 bg-muted rounded-lg p-3 border border-border">
              <code className="flex-1 text-sm font-mono break-all select-all">{revealKey}</code>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={copyKey}>
                {copied
                  ? <CheckCircle2 className="h-4 w-4 text-green-500" />
                  : <Copy className="h-4 w-4" />
                }
              </Button>
            </div>

            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3 text-sm text-amber-800 dark:text-amber-300 space-y-1">
              <p className="font-semibold">Usage:</p>
              <p>Add this header to every request:</p>
              <code className="block text-xs bg-amber-100 dark:bg-amber-900/40 px-2 py-1 rounded mt-1">
                X-Api-Key: {revealKey}
              </code>
              <p className="mt-2">Endpoint:</p>
              <code className="block text-xs bg-amber-100 dark:bg-amber-900/40 px-2 py-1 rounded">
                POST /functions/v1/procurement-webhook
              </code>
            </div>

            <Button className="w-full" onClick={() => { setRevealKey(null); setCopied(false); }}>
              I've saved my key
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
