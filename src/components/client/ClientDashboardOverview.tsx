import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Shield, Users, Clock, AlertTriangle, Building2, TrendingUp, ListPlus, UserCircle2, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ClientOnboardingWizard } from './ClientOnboardingWizard';
import type { Client, Supplier, SupplierAssessment } from '@/types/database';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';

export function ClientDashboardOverview() {
    const { user } = useAuth();
    const [client, setClient] = useState<Client | null>(null);
    const [consultant, setConsultant] = useState<{ full_name: string | null; email: string | null } | null>(null);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [assessments, setAssessments] = useState<SupplierAssessment[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            if (!user) return;
            try {
                // Fetch the client profile for the logged in user
                const { data: clientData, error: clientError } = await supabase.from('clients').select('*').eq('auth_user_id', user.id).single();

                if (clientError && clientError.code !== 'PGRST116') {
                    console.error('Error fetching client record:', clientError);
                }

                if (clientData) {
                    setClient(clientData as Client);

                    // Fetch the assigned consultant's profile
                    const consultantId = clientData.consultant_id || clientData.assigned_consultant_id;
                    if (consultantId) {
                        const { data: profileData } = await supabase
                            .from('profiles')
                            .select('full_name, email')
                            .eq('user_id', consultantId)
                            .single();
                        if (profileData) setConsultant(profileData);
                    }

                    // Fetch suppliers associated with this client
                    const { data: supplierData } = await supabase
                        .from('suppliers')
                        .select('*')
                        .eq('client_id', clientData.id);

                    if (supplierData) {
                        setSuppliers(supplierData as Supplier[]);

                        // Fetch assessments
                        const supplierIds = supplierData.map(s => s.id);
                        if (supplierIds.length > 0) {
                            const { data: assessmentData } = await supabase
                                .from('supplier_assessments')
                                .select('*')
                                .in('supplier_id', supplierIds);

                            if (assessmentData) {
                                setAssessments(assessmentData as SupplierAssessment[]);
                            }
                        }
                    }
                }
            } catch (err) {
                console.error('Unexpected error fetching client dashboard data:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [user]);

    if (loading) {
        return (
            <div className="flex items-center justify-center p-24">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!client) {
        return (
            <div className="p-8 text-center text-muted-foreground">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <h2 className="text-xl font-semibold text-foreground mb-2">Incomplete Profile</h2>
                <p>Your client account has not yet been properly linked to an organization.</p>
            </div>
        );
    }

    const pendingCount = suppliers.filter(s => s.status === 'pending' || s.status === 'under_review').length;
    const approvedCount = suppliers.filter(s => s.status === 'approved').length;

    // Evaluation usage logic
    const evalsUsed = suppliers.length;
    const maxEvals = client.max_evaluations || 10;
    const evalsRemaining = Math.max(0, maxEvals - evalsUsed);
    const usagePercent = Math.min(100, (evalsUsed / maxEvals) * 100);

    // ── Chart data ──────────────────────────────────────────────────────────
    const statusChartData = [
      { name: 'Approved',  value: suppliers.filter(s => s.status === 'approved').length,                              color: '#22c55e' },
      { name: 'Pending', value: suppliers.filter(s => s.status === 'pending' || s.status === 'under_review').length, color: '#eab308' },
      { name: 'Rejected',    value: suppliers.filter(s => s.status === 'rejected').length,                              color: '#ef4444' },
    ].filter(d => d.value > 0);

    const criticalityChartData = [
      { name: 'Critical', value: assessments.filter(a => a.criticality_level === 'very_high').length, fill: '#ef4444' },
      { name: 'High',    value: assessments.filter(a => a.criticality_level === 'high').length,      fill: '#f97316' },
      { name: 'Medium',    value: assessments.filter(a => a.criticality_level === 'medium').length,    fill: '#eab308' },
      { name: 'Low',   value: assessments.filter(a => a.criticality_level === 'low').length,       fill: '#22c55e' },
    ].filter(d => d.value > 0);

    return (
        <div className="space-y-6">
            {!client.onboarding_completed && (
                <ClientOnboardingWizard
                    client={client}
                    onComplete={() => setClient({ ...client, onboarding_completed: true })}
                />
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Hello, {client.contact_name}</h2>
                    <p className="text-muted-foreground">{client.name} - Client Portal</p>
                </div>
                <div className="flex gap-2">
                    <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium border border-blue-200 text-blue-700 ring-1 ring-inset ring-blue-700/10">
                        {client.service_scenario === 'full_managed' ? 'Fully Managed Service' : 'Assisted Service'}
                    </span>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Active Suppliers</CardTitle>
                        <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{suppliers.length}</div>
                        <p className="text-xs text-muted-foreground">
                            {approvedCount} secured
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Pending</CardTitle>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{pendingCount}</div>
                        <p className="text-xs text-muted-foreground">
                            Under assessment
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Assessment Plan</CardTitle>
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{evalsRemaining} <span className="text-base font-normal text-muted-foreground">remaining</span></div>
                        <div className="mt-2 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                                className={`h-full ${usagePercent > 90 ? 'bg-red-500' : usagePercent > 75 ? 'bg-yellow-500' : 'bg-primary'}`}
                                style={{ width: `${usagePercent}%` }}
                            />
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                            {evalsUsed} out of {maxEvals} used
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Last Activity</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{assessments.length > 0 ? new Date(assessments[0].updated_at).toLocaleDateString('fr-FR') : '—'}</div>
                        <p className="text-xs text-muted-foreground">
                            New assessment
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* ── Charts row ───────────────────────────────────────────────── */}
            {(statusChartData.length > 0 || criticalityChartData.length > 0) && (
                <div className="grid gap-4 md:grid-cols-2">
                    {statusChartData.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-medium">Supplier Status</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ResponsiveContainer width="100%" height={200}>
                                    <PieChart>
                                        <Pie
                                            data={statusChartData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={55}
                                            outerRadius={80}
                                            paddingAngle={3}
                                            dataKey="value"
                                        >
                                            {statusChartData.map((entry, index) => (
                                                <Cell key={index} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(value: number) => [value, 'Suppliers']} />
                                        <Legend iconType="circle" iconSize={8} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>
                    )}
                    {criticalityChartData.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-medium">Criticality Level</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ResponsiveContainer width="100%" height={200}>
                                    <BarChart data={criticalityChartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <YAxis type="category" dataKey="name" width={55} tick={{ fontSize: 11 }} />
                                        <Tooltip formatter={(value: number) => [value, 'Suppliers']} />
                                        <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                                            {criticalityChartData.map((entry, index) => (
                                                <Cell key={index} fill={entry.fill} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>
                    )}
                </div>
            )}

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
                <Card className="col-span-4">
                    <CardHeader>
                        <CardTitle>Your Suppliers</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {suppliers.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-center animate-in fade-in zoom-in-95 duration-500">
                                <div className="h-20 w-20 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mb-4">
                                    <Building2 size={40} />
                                </div>
                                <h3 className="text-xl font-bold text-slate-900 mb-2">No suppliers secured</h3>
                                <p className="text-sm text-slate-500 max-w-sm mb-6">
                                    Start mapping and assessing the risks of your third parties now by adding your first supplier.
                                </p>
                                <Link to="/suppliers">
                                    <Button className="h-12 px-6 shadow-md hover:scale-105 transition-transform bg-primary text-white font-semibold">
                                        <ListPlus className="mr-2 h-5 w-5" />
                                        Add a Supplier
                                    </Button>
                                </Link>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {suppliers.slice(0, 5).map(supplier => (
                                    <Link
                                        key={supplier.id}
                                        to={`/suppliers/${supplier.id}`}
                                        className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0 rounded-md px-2 py-1 -mx-2 hover:bg-slate-50 transition-colors"
                                    >
                                        <div className="space-y-1">
                                            <p className="font-medium leading-none">{supplier.name}</p>
                                            <p className="text-xs text-muted-foreground">{supplier.industry || supplier.country || 'Industry not specified'}</p>
                                        </div>
                                        <div>
                                            {supplier.status === 'approved' && <span className="inline-flex items-center rounded-md bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">Approved</span>}
                                            {supplier.status === 'pending' && <span className="inline-flex items-center rounded-md bg-yellow-50 px-2 py-1 text-xs font-medium text-yellow-800 ring-1 ring-inset ring-yellow-600/20">Pending</span>}
                                            {supplier.status === 'under_review' && <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20">In Progress</span>}
                                            {supplier.status === 'rejected' && <span className="inline-flex items-center rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/20">Rejected</span>}
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="col-span-3">
                    <CardHeader>
                        <CardTitle>Your Support</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                            <h3 className="font-semibold text-sm mb-1 flex items-center gap-2">
                                <Building2 className="h-4 w-4 text-primary" />
                                {client.service_scenario === 'full_managed' ? 'Fully Managed Service' : 'Assisted Service'}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                {client.service_scenario === 'full_managed'
                                    ? "You fully manage your suppliers' assessment cycle through the platform."
                                    : "Your consultant supports you throughout the assessment cycle, from setup to final validation."}
                            </p>
                        </div>

                        {consultant && (
                            <div className="rounded-xl border border-slate-200 p-4 bg-white space-y-2">
                                <h4 className="text-sm font-semibold flex items-center gap-2 text-slate-700">
                                    <UserCircle2 className="h-4 w-4 text-primary" />
                                    Your Consultant
                                </h4>
                                <p className="text-sm font-medium text-slate-900">{consultant.full_name || '—'}</p>
                                {consultant.email && (
                                    <a
                                        href={`mailto:${consultant.email}`}
                                        className="text-xs text-primary flex items-center gap-1.5 hover:underline"
                                    >
                                        <Mail className="h-3 w-3" />
                                        {consultant.email}
                                    </a>
                                )}
                            </div>
                        )}

                        <div className="pt-2">
                            <div className="space-y-2">
                                <p className="text-sm text-muted-foreground flex items-center gap-2">
                                    <Shield className="h-4 w-4" />
                                    Your workspace is secure and ISO 27001 compliant.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
