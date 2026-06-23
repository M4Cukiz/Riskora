import React from 'react';
import {
    Users,
    Building2,
    Truck,
    ClipboardCheck,
    UserCog,
    ShieldCheck,
    TrendingUp,
    CheckCircle2,
    Clock,
    XCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { AdminStats, RecentClient, RecentSupplier, AssessmentRow } from './adminTypes';

interface AdminOverviewProps {
    stats: AdminStats | null;
    recentClients: RecentClient[];
    recentSuppliers: RecentSupplier[];
    assessments: AssessmentRow[];
}

export function AdminOverview({ stats, recentClients, recentSuppliers, assessments }: AdminOverviewProps) {
    const completedAssessments = assessments.filter(a => a.status === 'completed' || a.status === 'approved').length;
    const pendingAssessments = assessments.filter(a => a.status === 'in_progress' || a.status === 'pending_questionnaire').length;
    const rejectedAssessments = assessments.filter(a => a.status === 'rejected').length;

    const statCards = [
        { label: 'Users', value: stats?.totalUsers ?? 0, icon: Users, color: 'text-primary' },
        { label: 'Consultants', value: stats?.totalConsultants ?? 0, icon: UserCog, color: 'text-emerald-500' },
        { label: 'Admins', value: stats?.totalAdmins ?? 0, icon: ShieldCheck, color: 'text-violet-500' },
        { label: 'Clients', value: stats?.totalClients ?? 0, icon: Building2, color: 'text-blue-500' },
        { label: 'Suppliers', value: stats?.totalSuppliers ?? 0, icon: Truck, color: 'text-amber-500' },
        { label: 'Assessments', value: stats?.totalAssessments ?? 0, icon: ClipboardCheck, color: 'text-rose-500' },
    ];

    const formatDate = (d: string) =>
        new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

    const statusBadge = (status: string) => {
        const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
            approved: { label: 'Approved', variant: 'default' },
            completed: { label: 'Completed', variant: 'secondary' },
            in_progress: { label: 'In Progress', variant: 'outline' },
            pending_questionnaire: { label: 'Questionnaire', variant: 'outline' },
            rejected: { label: 'Rejected', variant: 'destructive' },
            pending: { label: 'Pending', variant: 'outline' },
            under_review: { label: 'Under Review', variant: 'secondary' },
        };
        const s = map[status] || { label: status, variant: 'outline' as const };
        return <Badge variant={s.variant}>{s.label}</Badge>;
    };

    return (
        <div className="space-y-6">
            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {statCards.map((s) => (
                    <Card key={s.label} className="hover:shadow-md transition-shadow">
                        <CardContent className="pt-5 pb-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{s.label}</p>
                                    <p className="text-2xl font-bold mt-0.5">{s.value}</p>
                                </div>
                                <div className={`p-2.5 rounded-xl bg-muted ${s.color}`}>
                                    <s.icon className="h-5 w-5" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Assessment Breakdown */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        Assessment Breakdown
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/50 border border-border">
                            <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                                <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{completedAssessments}</p>
                                <p className="text-xs text-muted-foreground">Completed</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/50 border border-border">
                            <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/30">
                                <Clock className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{pendingAssessments}</p>
                                <p className="text-xs text-muted-foreground">In Progress</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/50 border border-border">
                            <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30">
                                <XCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{rejectedAssessments}</p>
                                <p className="text-xs text-muted-foreground">Rejected</p>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Recent Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-primary" />
                            Recent Clients
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {recentClients.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-6">No clients</p>
                        ) : (
                            <div className="space-y-2">
                                {recentClients.slice(0, 5).map((c) => (
                                    <div key={c.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                                        <div className="flex items-center gap-3">
                                            <div className="h-8 w-8 rounded-lg gradient-primary flex items-center justify-center text-primary-foreground text-xs font-bold">
                                                {c.name[0]?.toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium">{c.name}</p>
                                                <p className="text-xs text-muted-foreground">{c.industry || '—'} · {c.country || '—'}</p>
                                            </div>
                                        </div>
                                        <span className="text-xs text-muted-foreground">{formatDate(c.created_at)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Truck className="h-4 w-4 text-primary" />
                            Recent Suppliers
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {recentSuppliers.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-6">No suppliers</p>
                        ) : (
                            <div className="space-y-2">
                                {recentSuppliers.slice(0, 5).map((s) => (
                                    <div key={s.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                                        <div className="flex items-center gap-3">
                                            <div className="h-8 w-8 rounded-lg bg-amber-500 flex items-center justify-center text-white text-xs font-bold">
                                                {s.name[0]?.toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium">{s.name}</p>
                                                <p className="text-xs text-muted-foreground">{s.country || '—'}</p>
                                            </div>
                                        </div>
                                        {statusBadge(s.status || 'pending')}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
