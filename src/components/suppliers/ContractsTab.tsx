import React, { useEffect, useRef, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2, FileText, Loader2, ExternalLink, AlertTriangle, Upload } from 'lucide-react';
import { toast } from 'sonner';

interface Contract {
  id: string;
  label: string;
  type: string;
  start_date: string | null;
  expiry_date: string | null;
  status: string;
  document_url: string | null;
}

interface Props {
  supplierId: string;
}

const TYPE_LABELS: Record<string, string> = {
  nda: 'NDA', dpa: 'DPA', msa: 'MSA', sla: 'SLA', other: 'Other',
};

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  expired: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  pending_renewal: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
  terminated: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400',
};

const STATUS_LABELS: Record<string, string> = {
  active: 'Active', expired: 'Expired', pending_renewal: 'Renewal', terminated: 'Terminated',
};

const ACCEPTED_TYPES = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png';
const STORAGE_BUCKET = 'supplier-evidence';

function isStoragePath(value: string): boolean {
  return !value.startsWith('http://') && !value.startsWith('https://');
}

function daysUntil(date: string | null): number | null {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

async function openDocument(documentUrl: string) {
  if (!isStoragePath(documentUrl)) {
    window.open(documentUrl, '_blank');
    return;
  }
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(documentUrl, 3600);
  if (error || !data?.signedUrl) {
    toast.error('Unable to open the document');
    return;
  }
  window.open(data.signedUrl, '_blank');
}

export function ContractsTab({ supplierId }: Props) {
  const { user } = useAuth();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [label, setLabel] = useState('');
  const [type, setType] = useState<string>('nda');
  const [startDate, setStartDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [status, setStatus] = useState('active');

  // File upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('contracts')
      .select('id, label, type, start_date, expiry_date, status, document_url')
      .eq('supplier_id', supplierId)
      .order('expiry_date', { ascending: true });
    if (error) toast.error('Error loading contracts');
    else setContracts(data ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [supplierId]); // eslint-disable-line

  const reset = () => {
    setLabel(''); setType('nda'); setStartDate(''); setExpiryDate('');
    setDocUrl(''); setStatus('active'); setSelectedFile(null); setUploadMode('file');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadFile = async (contractId: string): Promise<string | null> => {
    if (!selectedFile) return null;
    const ext = selectedFile.name.split('.').pop() ?? 'bin';
    const storagePath = `contracts/${supplierId}/${contractId}.${ext}`;
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, selectedFile, { upsert: true });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return storagePath;
  };

  const save = async () => {
    if (!label.trim()) { toast.error('Label required'); return; }
    if (uploadMode === 'url' && docUrl && !docUrl.startsWith('http')) {
      toast.error('Invalid URL (must start with http:// or https://)');
      return;
    }
    setSaving(true);
    setUploading(uploadMode === 'file' && !!selectedFile);
    try {
      // Insert row first to get an ID for the storage path
      const { data: inserted, error } = await supabase.from('contracts').insert({
        supplier_id: supplierId,
        label: label.trim(),
        type,
        start_date: startDate || null,
        expiry_date: expiryDate || null,
        status,
        document_url: null,
        created_by: user!.id,
      }).select('id').single();
      if (error) throw error;

      let finalDocUrl: string | null = null;
      if (uploadMode === 'file' && selectedFile) {
        finalDocUrl = await uploadFile(inserted.id);
      } else if (uploadMode === 'url' && docUrl.trim()) {
        finalDocUrl = docUrl.trim();
      }

      if (finalDocUrl) {
        await supabase.from('contracts').update({ document_url: finalDocUrl }).eq('id', inserted.id);
      }

      toast.success('Contract added');
      setOpen(false);
      reset();
      await load();
    } catch (err: any) {
      toast.error('Creation error', { description: err.message });
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const remove = async (contract: Contract) => {
    // Delete storage file if present
    if (contract.document_url && isStoragePath(contract.document_url)) {
      await supabase.storage.from(STORAGE_BUCKET).remove([contract.document_url]);
    }
    await supabase.from('contracts').delete().eq('id', contract.id);
    setContracts(prev => prev.filter(c => c.id !== contract.id));
    toast.success('Contract deleted');
  };

  const expiringCount = contracts.filter(c => {
    const d = daysUntil(c.expiry_date);
    return c.status === 'active' && d !== null && d <= 30 && d >= 0;
  }).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Contracts ({contracts.length})</h3>
          {expiringCount > 0 && (
            <Badge variant="outline" className="gap-1 text-yellow-600 border-yellow-400 text-xs">
              <AlertTriangle className="h-3 w-3" />
              {expiringCount} expiring within 30 days
            </Badge>
          )}
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : contracts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <FileText className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
            <p className="text-sm text-muted-foreground">No contracts recorded.</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>Expiration</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {contracts.map(c => {
                const days = daysUntil(c.expiry_date);
                const soonExpiring = c.status === 'active' && days !== null && days <= 30 && days >= 0;
                return (
                  <TableRow key={c.id} className={soonExpiring ? 'bg-yellow-50/50 dark:bg-yellow-900/10' : ''}>
                    <TableCell className="font-medium text-sm">{c.label}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{TYPE_LABELS[c.type] ?? c.type}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtDate(c.start_date)}</TableCell>
                    <TableCell className="text-xs">
                      <span className={soonExpiring ? 'text-yellow-600 font-semibold' : 'text-muted-foreground'}>
                        {fmtDate(c.expiry_date)}
                        {soonExpiring && ` (J-${days})`}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[c.status] ?? ''}`}>
                        {STATUS_LABELS[c.status] ?? c.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {c.document_url && (
                          <Button variant="ghost" size="icon" className="h-7 w-7"
                            onClick={() => openDocument(c.document_url!)}>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => remove(c)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) reset(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add a contract</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Label *</Label>
              <Input placeholder="e.g.: NDA 2024 — Supplier X" value={label} onChange={e => setLabel(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPE_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start date</Label>
                <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Expiration date</Label>
                <Input type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} />
              </div>
            </div>

            {/* Document attachment */}
            <div className="space-y-2">
              <Label>Document (optional)</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={uploadMode === 'file' ? 'default' : 'outline'}
                  className="text-xs"
                  onClick={() => setUploadMode('file')}
                >
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  File
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={uploadMode === 'url' ? 'default' : 'outline'}
                  className="text-xs"
                  onClick={() => setUploadMode('url')}
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                  External URL
                </Button>
              </div>
              {uploadMode === 'file' ? (
                <div
                  className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-all"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_TYPES}
                    aria-label="Select a contract document"
                    className="hidden"
                    onChange={e => setSelectedFile(e.target.files?.[0] ?? null)}
                  />
                  {selectedFile ? (
                    <p className="text-sm font-medium text-slate-700 truncate">{selectedFile.name}</p>
                  ) : (
                    <p className="text-xs text-slate-400">Click to select a file<br />(PDF, Word, Excel, Image — max 25 MB)</p>
                  )}
                </div>
              ) : (
                <Input
                  placeholder="https://..."
                  value={docUrl}
                  onChange={e => setDocUrl(e.target.value)}
                />
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving || !label.trim()} className="gap-2">
              {(saving || uploading) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {uploading ? 'Uploading...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
