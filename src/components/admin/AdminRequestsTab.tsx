import React, { useState, useMemo } from 'react';
import { supabase } from 'integrations/supabase/client';
import { sendWelcomeEmail, sendRejectionEmail } from '@/services/emailService';
import { provisionAuthUser } from '@/services/authProvisioning';
import {
    Search, Building2, Mail, Calendar, CheckCircle2, XCircle, Loader2, Eye, User, Settings2, AlertTriangle, Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { ActivityLog } from '@/services/activityLogger';
import type { ClientRequest, UserRow } from './adminTypes';

interface AdminRequestsTabProps {
    requests: ClientRequest[];
    consultants: UserRow[];
    onRefresh: () => void;
}

export function AdminRequestsTab({ requests, consultants, onRefresh }: AdminRequestsTabProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    // Accept / Reject State
    const [acceptOpen, setAcceptOpen] = useState(false);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [viewOpen, setViewOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [rejectionReason, setRejectionReason] = useState('');
    const [selectedRequest, setSelectedRequest] = useState<ClientRequest | null>(null);

    // Onboarding Form State
    const [consultantId, setConsultantId] = useState('');
    const [serviceScenario, setServiceScenario] = useState<'full_managed' | 'assisted'>('full_managed');
    const [maxEvaluations, setMaxEvaluations] = useState(10);

    const filtered = useMemo(() => {
        return requests.filter(r => {
            const matchSearch = !searchTerm ||
                r.organization_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                r.contact_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                r.contact_email.toLowerCase().includes(searchTerm.toLowerCase());
            const matchStatus = statusFilter === 'all' || r.status === statusFilter;
            return matchSearch && matchStatus;
        });
    }, [requests, searchTerm, statusFilter]);

    const handleMarkUnderReview = async (request: ClientRequest) => {
        try {
            const { error } = await supabase.from('client_requests')
                .update({ status: 'under_review' })
                .eq('id', request.id);
            if (error) throw error;
            ActivityLog.requestUnderReview(request.id, request.organization_name);
            toast.success('Request moved to review');
            onRefresh();
        } catch (error: any) {
            toast.error('Error', { description: error.message });
        }
    };

    const generateTempPassword = () => {
        const randomChunk = Math.random().toString(36).slice(-8);
        return `Rs!${randomChunk}9A`;
    };

    const handleAccept = async () => {
        if (!selectedRequest || !consultantId) {
            toast.error('Please assign a consultant');
            return;
        }

        setSubmitting(true);
        try {
            const email = selectedRequest.contact_email.trim().toLowerCase();
            let tempPassword: string | undefined;
            let realUserId: string | null = null;

            // 1. Check if profile already exists by email (case insensitive)
            const { data: existingProfile, error: profileErr } = await supabase
                .from('profiles')
                .select('user_id')
                .ilike('email', email)
                .maybeSingle();

            if (profileErr && profileErr.code !== 'PGRST116') {
                console.error("Profile check error:", profileErr);
            }

            if (existingProfile) {
                realUserId = existingProfile.user_id;
            } else {
                tempPassword = generateTempPassword();
                const provisioned = await provisionAuthUser({
                    email,
                    password: tempPassword,
                    fullName: selectedRequest.contact_name,
                    allowExisting: true,
                });
                realUserId = provisioned.userId;
            }

            if (!realUserId) {
                throw new Error("Unable to resolve the user ID. Check that the SQL migration (admin_view_profiles) has been applied or use the correct casing for the email.");
            }

            // 3. Assign / Update 'client' role
            // The database trigger automatically creates a 'consultant' role for new users.
            // So instead of inserting, we aggressively overwrite whatever role exists, or insert if none exists.
            const { error: deleteRoleErr } = await supabase
                .from('user_roles')
                .delete()
                .eq('user_id', realUserId);
            
            if (deleteRoleErr) console.error("Error clearing old roles:", deleteRoleErr);

            const { error: roleErr } = await supabase.from('user_roles').insert([
                { user_id: realUserId, role: 'client' }
            ]);
            
            if (roleErr) console.error("Error assigning client role:", roleErr);

            // 4. Create the client record
            // We check if a client with this auth_user_id already exists to avoid 409
            const clientsTable = (supabase as any).from('clients');

            const { data: existingClient } = await clientsTable
                .select('id')
                .eq('auth_user_id', realUserId)
                .maybeSingle();

            const clientPayload = {
                name: selectedRequest.organization_name,
                contact_name: selectedRequest.contact_name,
                contact_email: email,
                auth_user_id: realUserId,
                consultant_id: consultantId,
                service_scenario: serviceScenario,
                max_evaluations: maxEvaluations,
                notes: selectedRequest.additional_notes
            };

            if (existingClient) {
                // Update existing client
                const { error: updateErr } = await clientsTable
                    .update(clientPayload)
                    .eq('id', existingClient.id);
                if (updateErr) throw updateErr;
            } else {
                // Insert new client
                const { error: insertErr } = await clientsTable
                    .insert([clientPayload]);
                if (insertErr) {
                    // Final fallback to handle concurrent insert 409
                    if ((insertErr as any).status === 409 || insertErr.code === '23505') {
                        await clientsTable.update(clientPayload).eq('auth_user_id', realUserId);
                    } else {
                        throw insertErr;
                    }
                }
            }

            // 5. Send Welcome Email
            await sendWelcomeEmail({
                to: email,
                clientName: selectedRequest.contact_name,
                tempPassword: tempPassword || undefined
            });

            // 6. Update request status
            const { error: statusError } = await supabase.from('client_requests')
                .update({ status: 'approved' })
                .eq('id', selectedRequest.id);

            if (statusError) throw statusError;

            ActivityLog.requestApproved(selectedRequest.id, selectedRequest.organization_name, consultantId);
            toast.success('Request accepted!', {
                description: `Client account configured.`,
                duration: 5000,
            });
            setAcceptOpen(false);
            onRefresh();
        } catch (error: any) {
            toast.error('Error', { description: error.message });
        } finally {
            setSubmitting(false);
        }
    };

    const handleReject = async () => {
        if (!selectedRequest) return;
        setSubmitting(true);
        try {
            const updatePayload: any = { status: 'rejected' };
            if (rejectionReason.trim()) {
                updatePayload.rejection_reason = rejectionReason.trim();
            }

            const { error } = await supabase.from('client_requests')
                .update(updatePayload)
                .eq('id', selectedRequest.id);

            if (error) throw error;

            // Send rejection email
            await sendRejectionEmail({
                to: selectedRequest.contact_email,
                clientName: selectedRequest.contact_name,
                organizationName: selectedRequest.organization_name,
                reason: rejectionReason.trim() || undefined,
            });

            ActivityLog.requestRejected(selectedRequest.id, selectedRequest.organization_name, rejectionReason.trim() || undefined);
            toast.success('Request rejected', {
                description: 'A notification email has been sent to the client.',
            });
            setRejectOpen(false);
            setRejectionReason('');
            onRefresh();
        } catch (error: any) {
            toast.error('Error', { description: error.message });
        } finally {
            setSubmitting(false);
        }
    };

    const formatDate = (d: string) =>
        new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

    const statusBadge = (status: string) => {
        switch (status) {
            case 'pending': return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">Pending</Badge>;
            case 'approved':
                return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">Approved</Badge>;
            case 'under_review':
                return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">Under Review</Badge>;
            case 'rejected': return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">Rejected</Badge>;
            default: return <Badge variant="secondary">{status}</Badge>;
        }
    };

    return (
        <>
            <Card className="border-none shadow-sm ring-1 ring-slate-200">
                <CardHeader className="border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-xl flex items-center gap-2">
                                <Building2 className="h-6 w-6 text-primary" />
                                Registration Requests
                            </CardTitle>
                            <CardDescription>
                                Manage incoming requests from prospective new clients.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by organization, contact..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="pl-9 bg-slate-50/50 border-slate-200"
                            />
                        </div>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-full sm:w-[180px] bg-slate-50/50 border-slate-200">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All statuses</SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="under_review">Under Review</SelectItem>
                                <SelectItem value="approved">Approved</SelectItem>
                                <SelectItem value="rejected">Rejected</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                        <Table>
                            <TableHeader className="bg-slate-50/50">
                                <TableRow>
                                    <TableHead className="font-semibold text-slate-700">Organization</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Contact</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Service</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Suppliers</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Plan</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Status</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Date</TableHead>
                                    <TableHead className="text-right font-semibold text-slate-700">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center py-16 text-slate-400">
                                            <div className="flex flex-col items-center gap-3">
                                                <div className="h-16 w-16 rounded-full bg-slate-50 flex items-center justify-center">
                                                    <Building2 size={32} strokeWidth={1} />
                                                </div>
                                                <p className="text-sm font-medium">No requests found</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : filtered.map(r => (
                                    <TableRow key={r.id} className="group hover:bg-slate-50/80 transition-colors">
                                        <TableCell>
                                            <div className="font-bold text-slate-900">{r.organization_name}</div>
                                            <div className="text-xs text-slate-400 font-mono truncate max-w-[120px]">{r.id.slice(0, 8)}</div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><User size={12} className="text-slate-400" /> {r.contact_name}</span>
                                                <span className="text-xs text-slate-500 flex items-center gap-1.5"><Mail size={12} className="text-slate-400" /> {r.contact_email}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-sm text-slate-600">{r.service_type}</span>
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-sm font-medium text-slate-700">{r.estimated_suppliers || '—'}</span>
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-sm font-medium capitalize text-slate-700">{r.selected_tier || 'Starter'}</span>
                                        </TableCell>
                                        <TableCell>
                                            {statusBadge(r.status)}
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-sm text-slate-500 flex items-center gap-1.5"><Calendar size={12} className="text-slate-400" /> {formatDate(r.created_at)}</span>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1 px-2">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-slate-400 hover:text-primary transition-opacity"
                                                    onClick={() => { setSelectedRequest(r); setViewOpen(true); }}
                                                    title="Details"
                                                >
                                                    <Eye size={16} />
                                                </Button>
                                                {r.status === 'pending' && (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-slate-400 hover:text-blue-600"
                                                        onClick={() => handleMarkUnderReview(r)}
                                                        title="Move to review"
                                                    >
                                                        <Clock size={16} />
                                                    </Button>
                                                )}
                                                {(r.status === 'pending' || r.status === 'under_review') && (
                                                    <>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-slate-400 hover:text-green-600"
                                                            onClick={() => { setSelectedRequest(r); setAcceptOpen(true); setMaxEvaluations(r.requested_evaluations || 10); }}
                                                            title="Accept"
                                                        >
                                                            <CheckCircle2 size={16} />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-slate-400 hover:text-red-600"
                                                            onClick={() => { setSelectedRequest(r); setRejectOpen(true); }}
                                                            title="Reject"
                                                        >
                                                            <XCircle size={16} />
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            {/* View Details Dialog */}
            <Dialog open={viewOpen} onOpenChange={setViewOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Building2 className="h-5 w-5 text-primary" />
                            Request Details
                        </DialogTitle>
                        <DialogDescription>Full information for the client request.</DialogDescription>
                    </DialogHeader>
                    {selectedRequest && (
                        <div className="space-y-6 pt-4">
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                                <h3 className="text-lg font-bold text-slate-900 mb-1">{selectedRequest.organization_name}</h3>
                                <div className="flex items-center gap-2">
                                    {statusBadge(selectedRequest.status)}
                                    <span className="text-xs text-slate-400">• Received on {formatDate(selectedRequest.created_at)}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <span className="text-xs font-semibold text-slate-500 uppercase">Contact</span>
                                    <p className="text-sm font-medium">{selectedRequest.contact_name}</p>
                                    <p className="text-xs text-slate-400 truncate">{selectedRequest.contact_email}</p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-xs font-semibold text-slate-500 uppercase">Service</span>
                                    <p className="text-sm font-medium">{selectedRequest.service_type}</p>
                                    <p className="text-xs text-slate-400">{selectedRequest.estimated_suppliers || 0} estimated suppliers</p>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <span className="text-xs font-semibold text-slate-500 uppercase">Additional Notes</span>
                                <div className="bg-white p-3 rounded-lg border border-slate-100 min-h-[80px] text-sm text-slate-600">
                                    {selectedRequest.additional_notes || "No notes provided."}
                                </div>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
                        {(selectedRequest?.status === 'pending' || selectedRequest?.status === 'under_review') && (
                            <Button onClick={() => { setViewOpen(false); setAcceptOpen(true); setMaxEvaluations(selectedRequest?.requested_evaluations || 10); }}>Continue to onboarding</Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Accept Request / Onboarding Dialog */}
            <Dialog open={acceptOpen} onOpenChange={setAcceptOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-green-600">
                            <CheckCircle2 className="h-5 w-5" />
                            Onboarding Process
                        </DialogTitle>
                        <DialogDescription>
                            Configure the client account and assign a consultant.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-6 py-4">
                        <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 bg-white rounded-lg border border-slate-200 flex items-center justify-center text-primary font-bold">
                                    {selectedRequest?.organization_name[0]}
                                </div>
                                <div>
                                    <p className="font-bold text-slate-900">{selectedRequest?.organization_name}</p>
                                    <p className="text-xs text-slate-500">{selectedRequest?.contact_email}</p>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="o-consultant" className="text-sm font-semibold flex items-center gap-1.5 text-slate-700">
                                    <User size={14} className="text-slate-400" /> Responsible Consultant
                                </Label>
                                <Select value={consultantId} onValueChange={setConsultantId}>
                                    <SelectTrigger id="o-consultant" className="bg-slate-50/50 border-slate-200">
                                        <SelectValue placeholder="Select a consultant" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {consultants.map(c => (
                                            <SelectItem key={c.user_id} value={c.user_id}>{c.full_name || c.email}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="o-scenario" className="text-sm font-semibold flex items-center gap-1.5 text-slate-700">
                                    <Settings2 size={14} className="text-slate-400" /> Service Scenario
                                </Label>
                                <Select value={serviceScenario} onValueChange={(v: any) => setServiceScenario(v)}>
                                    <SelectTrigger id="o-scenario" className="bg-slate-50/50 border-slate-200">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="full_managed">Managed Service</SelectItem>
                                        <SelectItem value="assisted">Assisted Service</SelectItem>
                                    </SelectContent>
                                </Select>
                                <p className="text-[10px] text-slate-500 px-1 pt-1 italic">
                                    {serviceScenario === 'full_managed'
                                        ? "The consultant manages onboarding, assessments, and operations for the client."
                                        : "The client manages their own processes; the consultant provides support and oversight."}
                                </p>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="o-max-evals" className="text-sm font-semibold flex items-center gap-1.5 text-slate-700">
                                    Maximum number of assessments
                                </Label>
                                <Input
                                    id="o-max-evals"
                                    type="number"
                                    min={1}
                                    value={maxEvaluations}
                                    onChange={e => setMaxEvaluations(parseInt(e.target.value) || 10)}
                                    className="bg-slate-50/50 border-slate-200"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAcceptOpen(false)} disabled={submitting}>Cancel</Button>
                        <Button onClick={handleAccept} disabled={submitting} className="bg-green-600 hover:bg-green-700 text-white shadow-lg">
                            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Finalize Onboarding
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reject Confirmation Dialog */}
            <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600">
                            <AlertTriangle className="h-5 w-5" />
                            Reject Request
                        </DialogTitle>
                        <DialogDescription>
                            Confirm rejection of the request from <strong>{selectedRequest?.organization_name}</strong>. An email will be sent to the client.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="rejection-reason" className="text-sm font-semibold text-slate-700">
                                Reason for rejection (optional)
                            </Label>
                            <textarea
                                id="rejection-reason"
                                placeholder="E.g.: The number of suppliers does not match our current offering..."
                                rows={3}
                                value={rejectionReason}
                                onChange={e => setRejectionReason(e.target.value)}
                                className="flex w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors focus:bg-white"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => { setRejectOpen(false); setRejectionReason(''); }} disabled={submitting}>Cancel</Button>
                        <Button onClick={handleReject} disabled={submitting} variant="destructive">
                            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                            Confirm Rejection
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
