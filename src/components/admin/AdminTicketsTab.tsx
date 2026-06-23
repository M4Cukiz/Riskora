import React, { useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import {
    Loader2, MessageSquare, Search, RefreshCw, Send, Eye,
    Bug, Lightbulb, ShieldQuestion, HelpCircle, Clock,
    CheckCircle2, AlertTriangle, XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import type { SupportTicketRow } from './adminTypes';
import { ActivityLog } from '@/services/activityLogger';

interface AdminTicketsTabProps {
    tickets: SupportTicketRow[];
    onRefresh: () => void;
}

const categoryLabels: Record<string, { label: string; icon: React.ElementType }> = {
    bug: { label: 'Bug / Error', icon: Bug },
    feature: { label: 'Suggestion', icon: Lightbulb },
    access: { label: 'Access', icon: ShieldQuestion },
    question: { label: 'Question', icon: HelpCircle },
    other: { label: 'Other', icon: MessageSquare },
};

const priorityConfig: Record<string, { label: string; color: string }> = {
    low: { label: 'Low', color: 'bg-green-100 text-green-800 border-green-200' },
    medium: { label: 'Medium', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    high: { label: 'High', color: 'bg-orange-100 text-orange-800 border-orange-200' },
    critical: { label: 'Critical', color: 'bg-red-100 text-red-800 border-red-200' },
};

const statusConfig: Record<string, { label: string; icon: React.ElementType; color: string }> = {
    open: { label: 'Open', icon: AlertTriangle, color: 'bg-blue-100 text-blue-800 border-blue-200' },
    in_progress: { label: 'In Progress', icon: Clock, color: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    resolved: { label: 'Resolved', icon: CheckCircle2, color: 'bg-green-100 text-green-800 border-green-200' },
    closed: { label: 'Closed', icon: XCircle, color: 'bg-gray-100 text-gray-800 border-gray-200' },
};

export function AdminTicketsTab({ tickets, onRefresh }: AdminTicketsTabProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [priorityFilter, setPriorityFilter] = useState<string>('all');
    const [selectedTicket, setSelectedTicket] = useState<SupportTicketRow | null>(null);
    const [detailOpen, setDetailOpen] = useState(false);
    const [adminResponse, setAdminResponse] = useState('');
    const [newStatus, setNewStatus] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const filteredTickets = tickets.filter(t => {
        const matchesSearch = !searchTerm ||
            t.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
            t.user_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            t.description.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
        const matchesPriority = priorityFilter === 'all' || t.priority === priorityFilter;
        return matchesSearch && matchesStatus && matchesPriority;
    });

    const openTicketDetail = (ticket: SupportTicketRow) => {
        setSelectedTicket(ticket);
        setAdminResponse(ticket.admin_response || '');
        setNewStatus(ticket.status);
        setDetailOpen(true);
    };

    const handleUpdateTicket = async () => {
        if (!selectedTicket) return;
        setSubmitting(true);
        try {
            const { error } = await supabase
                .from('support_tickets')
                .update({
                    status: newStatus,
                    admin_response: adminResponse || null,
                })
                .eq('id', selectedTicket.id);

            if (error) throw error;

            toast.success('Ticket updated');
            // Log the ticket activity
            if (adminResponse && adminResponse !== selectedTicket.admin_response) {
                ActivityLog.ticketReplied(selectedTicket.id, selectedTicket.subject);
            }
            if (newStatus !== selectedTicket.status) {
                ActivityLog.ticketStatusChanged(selectedTicket.id, selectedTicket.subject, newStatus);
            }
            setDetailOpen(false);
            onRefresh();
        } catch (err: any) {
            toast.error('Error', { description: err.message });
        } finally {
            setSubmitting(false);
        }
    };

    const handleRefresh = async () => {
        setRefreshing(true);
        await onRefresh();
        setRefreshing(false);
    };

    const formatDate = (d: string) =>
        new Date(d).toLocaleDateString('en-US', {
            day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        });

    const openCount = tickets.filter(t => t.status === 'open').length;
    const inProgressCount = tickets.filter(t => t.status === 'in_progress').length;
    const criticalCount = tickets.filter(t => t.priority === 'critical' && t.status !== 'closed' && t.status !== 'resolved').length;

    return (
        <>
            {/* Stats row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
                <Card>
                    <CardContent className="pt-4 pb-3 px-4">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                                <MessageSquare className="h-5 w-5 text-blue-600" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{tickets.length}</p>
                                <p className="text-xs text-muted-foreground">Total Tickets</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-4 pb-3 px-4">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center">
                                <AlertTriangle className="h-5 w-5 text-amber-600" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{openCount}</p>
                                <p className="text-xs text-muted-foreground">Open</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-4 pb-3 px-4">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-yellow-100 flex items-center justify-center">
                                <Clock className="h-5 w-5 text-yellow-600" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{inProgressCount}</p>
                                <p className="text-xs text-muted-foreground">In Progress</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-4 pb-3 px-4">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-red-100 flex items-center justify-center">
                                <AlertTriangle className="h-5 w-5 text-red-600" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{criticalCount}</p>
                                <p className="text-xs text-muted-foreground">Critical</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <MessageSquare className="h-5 w-5 text-primary" />
                                Support Tickets
                            </CardTitle>
                            <CardDescription>
                                {filteredTickets.length} ticket{filteredTickets.length !== 1 ? 's' : ''}
                            </CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing} className="gap-1.5">
                            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by subject, email, or description…"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="pl-9"
                            />
                        </div>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-full sm:w-[160px]">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All statuses</SelectItem>
                                <SelectItem value="open">Open</SelectItem>
                                <SelectItem value="in_progress">In Progress</SelectItem>
                                <SelectItem value="resolved">Resolved</SelectItem>
                                <SelectItem value="closed">Closed</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                            <SelectTrigger className="w-full sm:w-[160px]">
                                <SelectValue placeholder="Priority" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All priorities</SelectItem>
                                <SelectItem value="critical">Critical</SelectItem>
                                <SelectItem value="high">High</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="low">Low</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="rounded-lg border border-border overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Subject</TableHead>
                                    <TableHead>User</TableHead>
                                    <TableHead>Category</TableHead>
                                    <TableHead>Priority</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredTickets.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                                            <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-40" />
                                            No tickets found
                                        </TableCell>
                                    </TableRow>
                                ) : filteredTickets.map(ticket => {
                                    const cat = categoryLabels[ticket.category] || categoryLabels.other;
                                    const pri = priorityConfig[ticket.priority] || priorityConfig.medium;
                                    const sts = statusConfig[ticket.status] || statusConfig.open;
                                    const StatusIcon = sts.icon;
                                    const CatIcon = cat.icon;

                                    return (
                                        <TableRow key={ticket.id} className="group cursor-pointer hover:bg-muted/50" onClick={() => openTicketDetail(ticket)}>
                                            <TableCell>
                                                <div className="max-w-[250px]">
                                                    <p className="font-medium text-sm truncate">{ticket.subject}</p>
                                                    <p className="text-xs text-muted-foreground truncate">{ticket.description}</p>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <span className="text-sm">{ticket.user_email || '—'}</span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="flex items-center gap-1.5 text-sm">
                                                    <CatIcon className="h-3.5 w-3.5 text-muted-foreground" />
                                                    {cat.label}
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={pri.color}>
                                                    {pri.label}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={`gap-1 ${sts.color}`}>
                                                    <StatusIcon className="h-3 w-3" />
                                                    {sts.label}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <span className="text-sm text-muted-foreground whitespace-nowrap">
                                                    {formatDate(ticket.created_at)}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-muted-foreground hover:text-primary"
                                                    onClick={(e) => { e.stopPropagation(); openTicketDetail(ticket); }}
                                                    title="View details"
                                                >
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            {/* Ticket Detail / Response Dialog */}
            <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
                <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <MessageSquare className="h-5 w-5 text-primary" />
                            Ticket Details
                        </DialogTitle>
                        <DialogDescription>
                            Ticket from {selectedTicket?.user_email || 'unknown user'}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedTicket && (
                        <div className="space-y-5 py-2">
                            {/* Ticket info */}
                            <div className="space-y-3">
                                <div>
                                    <Label className="text-xs text-muted-foreground">Subject</Label>
                                    <p className="font-medium">{selectedTicket.subject}</p>
                                </div>

                                <div className="flex gap-3 flex-wrap">
                                    <div>
                                        <Label className="text-xs text-muted-foreground">Category</Label>
                                        <p className="text-sm">
                                            {categoryLabels[selectedTicket.category]?.label || selectedTicket.category}
                                        </p>
                                    </div>
                                    <div>
                                        <Label className="text-xs text-muted-foreground">Priority</Label>
                                        <div className="mt-0.5">
                                            <Badge variant="outline" className={priorityConfig[selectedTicket.priority]?.color}>
                                                {priorityConfig[selectedTicket.priority]?.label || selectedTicket.priority}
                                            </Badge>
                                        </div>
                                    </div>
                                    <div>
                                        <Label className="text-xs text-muted-foreground">Created</Label>
                                        <p className="text-sm">{formatDate(selectedTicket.created_at)}</p>
                                    </div>
                                </div>

                                <div>
                                    <Label className="text-xs text-muted-foreground">Description</Label>
                                    <div className="mt-1 p-3 rounded-lg bg-muted/50 text-sm whitespace-pre-wrap">
                                        {selectedTicket.description}
                                    </div>
                                </div>
                            </div>

                            <hr />

                            {/* Admin response section */}
                            <div className="space-y-3">
                                <div className="space-y-2">
                                    <Label htmlFor="ticket-status">Status</Label>
                                    <Select value={newStatus} onValueChange={setNewStatus}>
                                        <SelectTrigger id="ticket-status">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="open">Open</SelectItem>
                                            <SelectItem value="in_progress">In Progress</SelectItem>
                                            <SelectItem value="resolved">Resolved</SelectItem>
                                            <SelectItem value="closed">Closed</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="admin-response">Admin Response</Label>
                                    <Textarea
                                        id="admin-response"
                                        value={adminResponse}
                                        onChange={e => setAdminResponse(e.target.value)}
                                        placeholder="Write your response to the ticket..."
                                        rows={4}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDetailOpen(false)} disabled={submitting}>
                            Cancel
                        </Button>
                        <Button onClick={handleUpdateTicket} disabled={submitting}>
                            {submitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                            <Send className="h-4 w-4 mr-2" />
                            Update
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
