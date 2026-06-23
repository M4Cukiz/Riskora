import React, { useState, useMemo } from 'react';
import { supabase } from 'integrations/supabase/client';
import {
    Search, Building2, Mail, Calendar, Globe, Briefcase, Trash2, Plus, Pencil, Loader2, Eye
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
import { sendWelcomeEmail } from '@/services/emailService';
import { provisionAuthUser } from '@/services/authProvisioning';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import type { RecentClient, UserRow } from './adminTypes';

function generateTempPassword() {
    const randomChunk = Math.random().toString(36).slice(-8);
    return `Rs!${randomChunk}9A`;
}

interface AdminClientsTabProps {
    clients: RecentClient[];
    consultants: UserRow[];
    onRefresh: () => void;
}

type ClientFormState = Partial<RecentClient> & {
    service_scenario?: 'full_managed' | 'assisted';
    max_evaluations?: number;
};

export function AdminClientsTab({ clients, consultants, onRefresh }: AdminClientsTabProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [industryFilter, setIndustryFilter] = useState('all');
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteClient, setDeleteClient] = useState<RecentClient | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Add / Edit State
    const [addOpen, setAddOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [viewOpen, setViewOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Form State
    const [currentClient, setCurrentClient] = useState<ClientFormState | null>(null);
    const [viewClient, setViewClient] = useState<RecentClient | null>(null);

    const industries = useMemo(() => {
        const set = new Set<string>();
        clients.forEach(c => { if (c.industry) set.add(c.industry); });
        return Array.from(set).sort();
    }, [clients]);

    const filtered = useMemo(() => {
        return clients.filter(c => {
            const matchSearch = !searchTerm ||
                c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                c.contact_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                c.contact_name?.toLowerCase().includes(searchTerm.toLowerCase());
            const matchIndustry = industryFilter === 'all' || c.industry === industryFilter;
            return matchSearch && matchIndustry;
        });
    }, [clients, searchTerm, industryFilter]);

    const handleDelete = async () => {
        if (!deleteClient) return;
        setDeleting(true);
        try {
            const { error } = await supabase.from('clients').delete().eq('id', deleteClient.id);
            if (error) throw error;
            toast.success('Client deleted');
            setDeleteOpen(false);
            onRefresh();
        } catch (err: any) {
            toast.error('Error', { description: err.message });
        } finally { setDeleting(false); }
    };

    const handleSaveClient = async () => {
        if (!currentClient?.name || !currentClient?.consultant_id) {
            toast.error('Name and consultant are required');
            return;
        }

        if (!currentClient.id && !currentClient?.contact_email?.trim()) {
            toast.error('Contact email is required to create the client account');
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                name: currentClient.name,
                industry: currentClient.industry || null,
                country: currentClient.country || null,
                size: currentClient.size || null,
                contact_name: currentClient.contact_name || null,
                contact_email: currentClient.contact_email || null,
                consultant_id: currentClient.consultant_id,
                service_scenario: currentClient.service_scenario || 'full_managed',
                max_evaluations: Math.max(1, Number(currentClient.max_evaluations || 10)),
            };

            if (currentClient.id) {
                // Update
                const { error } = await supabase.from('clients').update(payload).eq('id', currentClient.id);
                if (error) throw error;
                toast.success('Client updated');
                setEditOpen(false);
            } else {
                const email = currentClient.contact_email!.trim().toLowerCase();

                let tempPassword: string | undefined;
                let realUserId: string | null = null;

                const { data: existingProfile, error: profileErr } = await supabase
                    .from('profiles')
                    .select('user_id')
                    .ilike('email', email)
                    .maybeSingle();

                if (profileErr && profileErr.code !== 'PGRST116') {
                    console.error('Profile check error:', profileErr);
                }

                if (existingProfile) {
                    realUserId = existingProfile.user_id;
                } else {
                    tempPassword = generateTempPassword();
                    const provisioned = await provisionAuthUser({
                        email,
                        password: tempPassword,
                        fullName: currentClient.contact_name || currentClient.name,
                        allowExisting: true,
                    });
                    realUserId = provisioned.userId;
                }

                if (!realUserId) {
                    throw new Error('Unable to resolve the client user account.');
                }

                const { error: clearRoleError } = await supabase
                    .from('user_roles')
                    .delete()
                    .eq('user_id', realUserId);
                if (clearRoleError) {
                    console.error('Error clearing old roles:', clearRoleError);
                }

                const { error: roleError } = await supabase
                    .from('user_roles')
                    .insert([{ user_id: realUserId, role: 'client' }]);
                if (roleError) {
                    console.error('Error assigning client role:', roleError);
                }

                const clientPayload = {
                    ...payload,
                    contact_email: email,
                    auth_user_id: realUserId,
                };

                const clientsTable = (supabase as any).from('clients');
                const { data: existingClient } = await clientsTable
                    .select('id')
                    .eq('auth_user_id', realUserId)
                    .maybeSingle();

                if (existingClient) {
                    const { error: updateErr } = await clientsTable
                        .update(clientPayload)
                        .eq('id', existingClient.id);
                    if (updateErr) throw updateErr;
                } else {
                    const { error: insertErr } = await clientsTable.insert([clientPayload]);
                    if (insertErr) {
                        if ((insertErr as any).status === 409 || insertErr.code === '23505') {
                            await clientsTable.update(clientPayload).eq('auth_user_id', realUserId);
                        } else {
                            throw insertErr;
                        }
                    }
                }

                try {
                    await sendWelcomeEmail({
                        to: email,
                        clientName: currentClient.contact_name || currentClient.name,
                        tempPassword,
                    });
                } catch (emailError) {
                    console.warn('Welcome email failed:', emailError);
                }

                toast.success('Client added with account and access sent');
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
        setCurrentClient({ consultant_id: '', service_scenario: 'full_managed', max_evaluations: 10 });
        setAddOpen(true);
    };

    const openEditDialog = (c: RecentClient) => {
        setCurrentClient({
            ...c,
            service_scenario: c.service_scenario || 'full_managed',
            max_evaluations: c.max_evaluations ?? 10,
        });
        setEditOpen(true);
    };

    const formatDate = (d: string) =>
        new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

    const sizeBadge = (size: string | null) => {
        const map: Record<string, string> = { startup: 'Startup', pme: 'SME', eti: 'Mid-size', grande_entreprise: 'Large Enterprise' };
        return size ? <Badge variant="secondary" className="text-xs">{map[size] || size}</Badge> : null;
    };

    return (
        <>
            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Building2 className="h-5 w-5 text-primary" />
                                Client Management
                            </CardTitle>
                            <CardDescription>
                                {filtered.length} client{filtered.length !== 1 ? 's' : ''} shown
                            </CardDescription>
                        </div>
                        <Button onClick={openAddDialog} className="gap-2 shrink-0">
                            <Plus className="h-4 w-4" /> Add Client
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search by name, contact…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
                        </div>
                        <Select value={industryFilter} onValueChange={setIndustryFilter}>
                            <SelectTrigger className="w-full sm:w-[200px]"><SelectValue placeholder="Industry" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All industries</SelectItem>
                                {industries.map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="rounded-lg border border-border overflow-hidden">
                        <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Client</TableHead>
                                    <TableHead className="hidden sm:table-cell">Industry</TableHead>
                                    <TableHead className="hidden md:table-cell">Country</TableHead>
                                    <TableHead className="hidden md:table-cell">Size</TableHead>
                                    <TableHead className="hidden lg:table-cell">Contact</TableHead>
                                    <TableHead className="hidden sm:table-cell">Created</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableRow><TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                                        <Building2 className="h-8 w-8 mx-auto mb-2 opacity-40" />No clients found
                                    </TableCell></TableRow>
                                ) : filtered.map(c => (
                                    <TableRow key={c.id} className="group">
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <div className="h-8 w-8 rounded-full gradient-primary flex items-center justify-center text-primary-foreground text-xs font-bold shrink-0">
                                                    {c.name[0]?.toUpperCase()}
                                                </div>
                                                <span className="font-medium text-sm truncate max-w-[140px] sm:max-w-none">{c.name}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="hidden sm:table-cell">{c.industry ? <span className="flex items-center gap-1.5 text-sm"><Briefcase className="h-3.5 w-3.5 text-muted-foreground" />{c.industry}</span> : <span className="text-muted-foreground">—</span>}</TableCell>
                                        <TableCell className="hidden md:table-cell">{c.country ? <span className="flex items-center gap-1.5 text-sm"><Globe className="h-3.5 w-3.5 text-muted-foreground" />{c.country}</span> : <span className="text-muted-foreground">—</span>}</TableCell>
                                        <TableCell className="hidden md:table-cell">{sizeBadge(c.size)}</TableCell>
                                        <TableCell className="hidden lg:table-cell">{c.contact_email ? <span className="flex items-center gap-1.5 text-sm"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{c.contact_email}</span> : <span className="text-muted-foreground">—</span>}</TableCell>
                                        <TableCell className="hidden sm:table-cell"><span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Calendar className="h-3.5 w-3.5" />{formatDate(c.created_at)}</span></TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" onClick={() => { setViewClient(c); setViewOpen(true); }} title="View profile">
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" onClick={() => openEditDialog(c)} title="Edit">
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => { setDeleteClient(c); setDeleteOpen(true); }} title="Delete">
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
                        <AlertDialogTitle className="flex items-center gap-2 text-destructive"><Trash2 className="h-5 w-5" />Delete Client</AlertDialogTitle>
                        <AlertDialogDescription>Are you sure you want to delete <strong>{deleteClient?.name}</strong>? Their suppliers and assessments will also be deleted.</AlertDialogDescription>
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
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>{addOpen ? 'Add Client' : 'Edit Client'}</DialogTitle>
                        <DialogDescription>Fill in the client's information and assign them to a consultant.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="c-name">Client name <span className="text-destructive">*</span></Label>
                            <Input id="c-name" value={currentClient?.name || ''} onChange={e => setCurrentClient(p => ({ ...p, name: e.target.value }))} placeholder="E.g.: Acme Corp" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="c-consultant">Assigned Consultant <span className="text-destructive">*</span></Label>
                                <Select value={currentClient?.consultant_id || ''} onValueChange={v => setCurrentClient(p => ({ ...p, consultant_id: v }))}>
                                    <SelectTrigger id="c-consultant"><SelectValue placeholder="Select" /></SelectTrigger>
                                    <SelectContent>
                                        {consultants.map(c => (
                                            <SelectItem key={c.user_id} value={c.user_id}>{c.full_name || c.email}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="c-industry">Industry</Label>
                                <Input id="c-industry" value={currentClient?.industry || ''} onChange={e => setCurrentClient(p => ({ ...p, industry: e.target.value }))} placeholder="E.g.: Finance" />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="c-country">Country</Label>
                                <Input id="c-country" value={currentClient?.country || ''} onChange={e => setCurrentClient(p => ({ ...p, country: e.target.value }))} placeholder="E.g.: France" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="c-size">Size</Label>
                                <Select value={currentClient?.size || ''} onValueChange={v => setCurrentClient(p => ({ ...p, size: v }))}>
                                    <SelectTrigger id="c-size"><SelectValue placeholder="Select" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="startup">Startup</SelectItem>
                                        <SelectItem value="pme">SME</SelectItem>
                                        <SelectItem value="eti">Mid-size</SelectItem>
                                        <SelectItem value="grande_entreprise">Large Enterprise</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="c-contact">Contact (Name)</Label>
                                <Input id="c-contact" value={currentClient?.contact_name || ''} onChange={e => setCurrentClient(p => ({ ...p, contact_name: e.target.value }))} placeholder="E.g.: John Doe" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="c-email">Contact (Email)</Label>
                                <Input id="c-email" type="email" value={currentClient?.contact_email || ''} onChange={e => setCurrentClient(p => ({ ...p, contact_email: e.target.value }))} placeholder="E.g.: john@acme.com" />
                                {addOpen && <p className="text-xs text-muted-foreground">Required to create the client account and send access credentials.</p>}
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="c-service">Service</Label>
                                <Select
                                    value={currentClient?.service_scenario || 'full_managed'}
                                    onValueChange={v => setCurrentClient(p => ({ ...p, service_scenario: v as 'full_managed' | 'assisted' }))}
                                >
                                    <SelectTrigger id="c-service"><SelectValue placeholder="Select" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="full_managed">Full managed</SelectItem>
                                        <SelectItem value="assisted">Assisted</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="c-max-evals">Max number of assessments</Label>
                                <Input
                                    id="c-max-evals"
                                    type="number"
                                    min={1}
                                    value={currentClient?.max_evaluations ?? 10}
                                    onChange={e => setCurrentClient(p => ({
                                        ...p,
                                        max_evaluations: Number.isNaN(parseInt(e.target.value, 10)) ? 10 : parseInt(e.target.value, 10),
                                    }))}
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => { setAddOpen(false); setEditOpen(false); }} disabled={submitting}>Cancel</Button>
                        <Button onClick={handleSaveClient} disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* View Client Profile Dialog */}
            <Dialog open={viewOpen} onOpenChange={setViewOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Building2 className="h-5 w-5 text-primary" />
                            Client Profile
                        </DialogTitle>
                    </DialogHeader>
                    {viewClient && (
                        <div className="space-y-4 py-4">
                            <div>
                                <h3 className="text-xl font-bold">{viewClient.name}</h3>
                                {viewClient.industry && <p className="text-muted-foreground">{viewClient.industry}</p>}
                            </div>

                            <div className="grid grid-cols-2 gap-y-4 text-sm">
                                <div>
                                    <span className="font-semibold text-muted-foreground block mb-1">Consultant</span>
                                    <span>
                                        {consultants.find(c => c.user_id === viewClient.consultant_id)?.full_name || viewClient.consultant_id}
                                    </span>
                                </div>
                                <div>
                                    <span className="font-semibold text-muted-foreground block mb-1">Date added</span>
                                    <span>{formatDate(viewClient.created_at)}</span>
                                </div>

                                <div>
                                    <span className="font-semibold text-muted-foreground block mb-1">Country</span>
                                    <span className="flex items-center gap-1.5 whitespace-nowrap"><Globe className="h-3.5 w-3.5 text-muted-foreground" /> {viewClient.country || '—'}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-muted-foreground block mb-1">Size</span>
                                    <span>{sizeBadge(viewClient.size) || '—'}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-muted-foreground block mb-1">Service</span>
                                    <span className="capitalize">{viewClient.service_scenario || '—'}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-muted-foreground block mb-1">Max assessments</span>
                                    <span>{viewClient.max_evaluations ?? '—'}</span>
                                </div>
                            </div>

                            <div className="pt-4 border-t">
                                <h4 className="font-semibold mb-2 flex items-center gap-2"><Briefcase className="h-4 w-4" /> Contact</h4>
                                <div className="space-y-2 text-sm">
                                    <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground w-12">Name:</span>
                                        <span>{viewClient.contact_name || '—'}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground w-12">Email:</span>
                                        {viewClient.contact_email ? (
                                            <a href={`mailto:${viewClient.contact_email}`} className="flex items-center gap-1.5 text-primary hover:underline">
                                                <Mail className="h-3.5 w-3.5" />
                                                {viewClient.contact_email}
                                            </a>
                                        ) : <span>—</span>}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
