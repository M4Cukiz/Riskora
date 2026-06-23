import React, { useState, useMemo } from 'react';
import { Search, ClipboardCheck, Calendar, CheckCircle2, Clock, XCircle, AlertTriangle, Eye } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { AssessmentRow } from './adminTypes';

interface AdminAssessmentsTabProps {
    assessments: AssessmentRow[];
}

export function AdminAssessmentsTab({ assessments }: AdminAssessmentsTabProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [criticalityFilter, setCriticalityFilter] = useState('all');

    const filtered = useMemo(() => {
        return assessments.filter(a => {
            const matchSearch = !searchTerm ||
                a.supplier_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                a.id.toLowerCase().includes(searchTerm.toLowerCase());
            const matchStatus = statusFilter === 'all' || a.status === statusFilter;
            const matchCriticality = criticalityFilter === 'all' || a.criticality_level === criticalityFilter;
            return matchSearch && matchStatus && matchCriticality;
        });
    }, [assessments, searchTerm, statusFilter, criticalityFilter]);

    const formatDate = (d: string) =>
        new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

    const statusBadge = (status: string) => {
        const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
            completed: { label: 'Completed', variant: 'secondary' },
            approved: { label: 'Approved', variant: 'default' },
            in_progress: { label: 'In Progress', variant: 'outline' },
            pending_questionnaire: { label: 'Questionnaire', variant: 'outline' },
            rejected: { label: 'Rejected', variant: 'destructive' },
            escalated: { label: 'Escalated', variant: 'secondary' },
        };
        const s = map[status] || { label: status, variant: 'outline' as const };
        return <Badge variant={s.variant}>{s.label}</Badge>;
    };

    const criticalityBadge = (level: string | null) => {
        if (!level) return <span className="text-muted-foreground">—</span>;
        const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
            very_high: { label: 'Very High', variant: 'destructive' },
            high: { label: 'High', variant: 'destructive' },
            medium: { label: 'Medium', variant: 'outline' },
            low: { label: 'Low', variant: 'secondary' },
        };
        const s = map[level] || { label: level, variant: 'outline' as const };
        return <Badge variant={s.variant}>{s.label}</Badge>;
    };

    const scoreDisplay = (score: number | null) => {
        if (score === null || score === undefined) return <span className="text-muted-foreground">—</span>;
        const variant = score >= 80 ? 'default' : score >= 60 ? 'secondary' : 'destructive';
        return <Badge variant={variant}>{score.toFixed(0)}%</Badge>;
    };

    return (
        <Card>
            <CardHeader className="border-b border-border">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <ClipboardCheck className="h-5 w-5 text-primary" />
                            Assessment Management
                        </CardTitle>
                        <CardDescription>
                            {filtered.length} assessment{filtered.length !== 1 ? 's' : ''} shown
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input placeholder="Search by supplier…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
                    </div>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All statuses</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                            <SelectItem value="approved">Approved</SelectItem>
                            <SelectItem value="rejected">Rejected</SelectItem>
                            <SelectItem value="pending_questionnaire">Questionnaire</SelectItem>
                            <SelectItem value="escalated">Escalated</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select value={criticalityFilter} onValueChange={setCriticalityFilter}>
                        <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="Criticality" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All criticalities</SelectItem>
                            <SelectItem value="very_high">Very High</SelectItem>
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
                                <TableHead>Supplier</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Score</TableHead>
                                <TableHead>Criticality</TableHead>
                                <TableHead>Created</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.length === 0 ? (
                                <TableRow><TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                                    <ClipboardCheck className="h-8 w-8 mx-auto mb-2 opacity-40" />No assessments found
                                </TableCell></TableRow>
                            ) : filtered.map(a => (
                                <TableRow key={a.id} className="group">
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <div className="h-8 w-8 rounded-full bg-rose-500 flex items-center justify-center text-white text-xs font-bold">
                                                {(a.supplier_name?.[0] || '?').toUpperCase()}
                                            </div>
                                            <span className="font-medium text-sm">{a.supplier_name || a.supplier_id.slice(0, 8)}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell><Badge variant="outline" className="text-xs capitalize">{a.assessment_type}</Badge></TableCell>
                                    <TableCell>{statusBadge(a.status)}</TableCell>
                                    <TableCell>{scoreDisplay(a.overall_score)}</TableCell>
                                    <TableCell>{criticalityBadge(a.criticality_level)}</TableCell>
                                    <TableCell><span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Calendar className="h-3.5 w-3.5" />{formatDate(a.created_at)}</span></TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
