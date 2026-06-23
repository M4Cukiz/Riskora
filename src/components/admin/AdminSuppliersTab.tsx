import React, { useState, useMemo } from 'react';
import { supabase } from 'integrations/supabase/client';
import {
    Search, Truck, Globe, Calendar, Trash2, ExternalLink, CheckCircle2, Clock, XCircle, Eye,
    Plus, Pencil, Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { ActivityLog } from '@/services/activityLogger';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useNavigate } from 'react-router-dom';
import type { RecentSupplier, RecentClient, UserRow } from './adminTypes';

interface AdminSuppliersTabProps {
    suppliers: RecentSupplier[];
    clients: RecentClient[];
    consultants: UserRow[];
    onRefresh: () => void;
}

export function AdminSuppliersTab({ suppliers, clients, consultants, onRefresh }: AdminSuppliersTabProps) {
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteSupplier, setDeleteSupplier] = useState<RecentSupplier | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Add / Edit State
    const [addOpen, setAddOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Form State
    const [currentSupplier, setCurrentSupplier] = useState<Partial<RecentSupplier> & { supplier_type?: string }>({});
    const [selectedConsultantId, setSelectedConsultantId] = useState<string>('');

    const filtered = useMemo(() => {
        return suppliers.filter(s => {
            const matchSearch = !searchTerm ||
                s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                s.client_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                s.contact_name?.toLowerCase().includes(searchTerm.toLowerCase());
            const matchStatus = statusFilter === 'all' || s.status === statusFilter;
            return matchSearch && matchStatus;
        });
    }, [suppliers, searchTerm, statusFilter]);

    const handleDelete = async () => {
        if (!deleteSupplier) return;
        setDeleting(true);
        try {
            await supabase.from('supplier_assessments').delete().eq('supplier_id', deleteSupplier.id);
            await supabase.from('questionnaire_responses').delete().eq('supplier_id', deleteSupplier.id);
            await supabase.from('supplier_intelligence').delete().eq('supplier_id', deleteSupplier.id);
            const { error } = await supabase.from('suppliers').delete().eq('id', deleteSupplier.id);
            if (error) throw error;
            toast.success('Supplier deleted');
            setDeleteOpen(false);
            onRefresh();
        } catch (err: any) {
            toast.error('Error', { description: err.message });
        } finally { setDeleting(false); }
    };

    const handleStatusChange = async (supplier: RecentSupplier, newStatus: string) => {
        const oldStatus = supplier.status || 'pending';
        try {
            const { error } = await supabase.from('suppliers').update({ status: newStatus }).eq('id', supplier.id);
            if (error) throw error;
            ActivityLog.supplierStatusChanged(supplier.id, supplier.name, oldStatus, newStatus);
            toast.success('Status updated');
            onRefresh();
        } catch (err: any) {
            toast.error('Error', { description: err.message });
        }
    };

    const handleSaveSupplier = async () => {
        if (!currentSupplier.name || !currentSupplier.client_id) {
            toast.error('Name and client are required');
            return;
        }
        setSubmitting(true);
        try {
            const payload = {
                name: currentSupplier.name,
                client_id: currentSupplier.client_id,
                country: currentSupplier.country || null,
                industry: currentSupplier.industry || null,
                is_it_supplier: currentSupplier.is_it_supplier ?? true,
                supplier_type: (currentSupplier.supplier_type as "new" | "existing" | "referenced") || 'new',
                contact_name: currentSupplier.contact_name || null,
                contact_email: currentSupplier.contact_email || null,
                website: currentSupplier.website || null,
            };

            if (currentSupplier.id) {
                // Update
                const { error } = await supabase.from('suppliers').update(payload).eq('id', currentSupplier.id);
                if (error) throw error;
                toast.success('Supplier updated');
                setEditOpen(false);
            } else {
                // Insert
                const { error } = await supabase.from('suppliers').insert([payload]);
                if (error) throw error;
                toast.success('Supplier added');
                setAddOpen(false);
            }
            onRefresh();
        } catch (err: any) {
            toast.error('Error', { description: err.message });
        } finally {
            setSubmitting(false);
        }
    };

    const openAddDialog = () => {
        setCurrentSupplier({ client_id: '', is_it_supplier: true, supplier_type: 'new' });
        setSelectedConsultantId('');
        setAddOpen(true);
    };

    const openEditDialog = (s: RecentSupplier) => {
        // Find which consultant this client belongs to
        const client = clients.find(c => c.id === s.client_id);
        setSelectedConsultantId(client?.consultant_id || '');
        setCurrentSupplier({ ...s, supplier_type: 'existing' }); // default fallback
        setEditOpen(true);
    };

    // Filter available clients based on selected consultant
    const filteredClients = useMemo(() => {
        if (!selectedConsultantId) return clients;
        return clients.filter(c => c.consultant_id === selectedConsultantId);
    }, [clients, selectedConsultantId]);

    const formatDate = (d: string) =>
        new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

    const statusBadge = (status: string | null) => {
        const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
            approved: { label: 'Approved', variant: 'default' },
            pending: { label: 'Pending', variant: 'outline' },
            rejected: { label: 'Rejected', variant: 'destructive' },
            under_review: { label: 'Under Review', variant: 'secondary' },
        };
        const s = map[status || 'pending'] || map.pending;
        return <Badge variant={s.variant}>{s.label}</Badge>;
    };

    return (
        <>
            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Truck className="h-5 w-5 text-primary" />
                                Supplier Management
                            </CardTitle>
                            <CardDescription>
                                {filtered.length} supplier{filtered.length !== 1 ? 's' : ''} shown
                            </CardDescription>
                        </div>
                        <Button onClick={openAddDialog} className="gap-2 shrink-0">
                            <Plus className="h-4 w-4" /> Add Supplier
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search by name, client, contact…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
                        </div>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All statuses</SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="approved">Approved</SelectItem>
                                <SelectItem value="rejected">Rejected</SelectItem>
                                <SelectItem value="under_review">Under Review</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="rounded-lg border border-border overflow-hidden">
                        <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Supplier</TableHead>
                                    <TableHead className="hidden sm:table-cell">Client</TableHead>
                                    <TableHead className="hidden md:table-cell">Country</TableHead>
                                    <TableHead className="hidden md:table-cell">Type</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="hidden sm:table-cell">Created</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableRow><TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                                        <Truck className="h-8 w-8 mx-auto mb-2 opacity-40" />No suppliers found
                                    </TableCell></TableRow>
                                ) : filtered.map(s => (
                                    <TableRow key={s.id} className="group">
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <div className="h-8 w-8 rounded-full bg-amber-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
                                                    {s.name[0]?.toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-medium text-sm truncate max-w-[130px] sm:max-w-none">{s.name}</p>
                                                    {s.website && (
                                                        <a href={s.website} target="_blank" rel="noopener" className="text-xs text-primary hover:underline flex items-center gap-1">
                                                            <ExternalLink className="h-3 w-3" /> Website
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="hidden sm:table-cell text-sm">{s.client_name || '—'}</TableCell>
                                        <TableCell className="hidden md:table-cell">{s.country ? <span className="flex items-center gap-1.5 text-sm"><Globe className="h-3.5 w-3.5 text-muted-foreground" />{s.country}</span> : <span className="text-muted-foreground">—</span>}</TableCell>
                                        <TableCell className="hidden md:table-cell"><Badge variant={s.is_it_supplier ? 'default' : 'secondary'}>{s.is_it_supplier ? 'IT' : 'Non-IT'}</Badge></TableCell>
                                        <TableCell>{statusBadge(s.status)}</TableCell>
                                        <TableCell className="hidden sm:table-cell"><span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Calendar className="h-3.5 w-3.5" />{formatDate(s.created_at)}</span></TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Select value={s.status || 'pending'} onValueChange={v => handleStatusChange(s, v)}>
                                                    <SelectTrigger className="h-8 w-[110px] text-xs"><SelectValue /></SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="pending">Pending</SelectItem>
                                                        <SelectItem value="approved">Approved</SelectItem>
                                                        <SelectItem value="rejected">Rejected</SelectItem>
                                                        <SelectItem value="under_review">Under Review</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" onClick={() => openEditDialog(s)}>
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => { setDeleteSupplier(s); setDeleteOpen(true); }}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-destructive"><Trash2 className="h-5 w-5" />Delete Supplier</AlertDialogTitle>
                        <AlertDialogDescription>Are you sure you want to delete <strong>{deleteSupplier?.name}</strong>? Their assessments and questionnaires will also be deleted.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={addOpen || editOpen} onOpenChange={(open) => {
                if (!open) { setAddOpen(false); setEditOpen(false); }
            }}>
                <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{addOpen ? 'Add Supplier' : 'Edit Supplier'}</DialogTitle>
                        <DialogDescription>Enter the supplier's information and associate them with a client.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-2 gap-4 bg-muted/30 p-4 rounded-lg border">
                            <div className="space-y-2">
                                <Label htmlFor="s-consultant">1. Filter by Consultant</Label>
                                <Select value={selectedConsultantId} onValueChange={setSelectedConsultantId}>
                                    <SelectTrigger id="s-consultant"><SelectValue placeholder="All consultants" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All consultants</SelectItem>
                                        {consultants.map(c => (
                                            <SelectItem key={c.user_id} value={c.user_id}>{c.full_name || c.email}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="s-client">2. Assigned Client <span className="text-destructive">*</span></Label>
                                <Select value={currentSupplier?.client_id || ''} onValueChange={v => setCurrentSupplier(p => ({ ...p, client_id: v }))}>
                                    <SelectTrigger id="s-client"><SelectValue placeholder="Select client" /></SelectTrigger>
                                    <SelectContent>
                                        {filteredClients.map(c => (
                                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="s-name">Supplier name <span className="text-destructive">*</span></Label>
                            <Input id="s-name" value={currentSupplier?.name || ''} onChange={e => setCurrentSupplier(p => ({ ...p, name: e.target.value }))} placeholder="E.g.: TechCorp" />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="s-type-it">Service type</Label>
                                <Select value={currentSupplier?.is_it_supplier ? 'true' : 'false'} onValueChange={v => setCurrentSupplier(p => ({ ...p, is_it_supplier: v === 'true' }))}>
                                    <SelectTrigger id="s-type-it"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="true">IT Supplier</SelectItem>
                                        <SelectItem value="false">Non-IT Supplier</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="s-sup-type">Relationship type</Label>
                                <Select value={currentSupplier?.supplier_type || 'new'} onValueChange={v => setCurrentSupplier(p => ({ ...p, supplier_type: v }))}>
                                    <SelectTrigger id="s-sup-type"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="new">New project</SelectItem>
                                        <SelectItem value="existing">Existing supplier</SelectItem>
                                        <SelectItem value="referenced">Already referenced</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="s-country">Country</Label>
                                <Input id="s-country" value={currentSupplier?.country || ''} onChange={e => setCurrentSupplier(p => ({ ...p, country: e.target.value }))} placeholder="E.g.: France" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="s-website">Website</Label>
                                <Input id="s-website" value={currentSupplier?.website || ''} onChange={e => setCurrentSupplier(p => ({ ...p, website: e.target.value }))} placeholder="https://..." />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="s-contact">Contact (Name)</Label>
                                <Input id="s-contact" value={currentSupplier?.contact_name || ''} onChange={e => setCurrentSupplier(p => ({ ...p, contact_name: e.target.value }))} placeholder="E.g.: Alice Martin" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="s-email">Contact (Email)</Label>
                                <Input id="s-email" type="email" value={currentSupplier?.contact_email || ''} onChange={e => setCurrentSupplier(p => ({ ...p, contact_email: e.target.value }))} placeholder="E.g.: alice@techcorp.com" />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => { setAddOpen(false); setEditOpen(false); }} disabled={submitting}>Cancel</Button>
                        <Button onClick={handleSaveSupplier} disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
