import React, { useEffect, useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layout/MainLayout';
import {
  Loader2, Users, Search, UserPlus, Pencil, Trash2,
  ShieldCheck, UserCog, RefreshCw, Mail, Calendar, AlertCircle, MessageSquare, Key, Eye, Briefcase,
  PowerOff, Power
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import type { AppRole } from '@/types/database';
import { ActivityLog } from '@/services/activityLogger';
import { provisionAuthUser } from '@/services/authProvisioning';
import { sendWelcomeEmail } from '@/services/emailService';

import { AdminOverview } from '@/components/admin/AdminOverview';
import { AdminClientsTab } from '@/components/admin/AdminClientsTab';
import { AdminSuppliersTab } from '@/components/admin/AdminSuppliersTab';
import { AdminAssessmentsTab } from '@/components/admin/AdminAssessmentsTab';
import { AdminSettingsTab } from '@/components/admin/AdminSettingsTab';
import { AdminTicketsTab } from '@/components/admin/AdminTicketsTab';
import { AdminLogsTab } from '@/components/admin/AdminLogsTab';
import { AdminRequestsTab } from '@/components/admin/AdminRequestsTab';
import { AdminAnnouncementsTab } from '@/components/admin/AdminAnnouncementsTab';
import { AdminDeduplicationTab } from '@/components/admin/AdminDeduplicationTab';
import { AdminPortfolioTab } from '@/components/admin/AdminPortfolioTab';
import { AdminWebhookKeysTab } from '@/components/admin/AdminWebhookKeysTab';
import type { UserRow, AdminStats, RecentClient, RecentSupplier, AssessmentRow, SupportTicketRow, ClientRequest } from '@/components/admin/adminTypes';

export default function AdminDashboard() {
  const { user } = useAuth();
  const { section } = useParams<{ section?: string }>();
  const activeSection = section || 'overview';

  const [users, setUsers] = useState<UserRow[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [clients, setClients] = useState<RecentClient[]>([]);
  const [suppliers, setSuppliers] = useState<RecentSupplier[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRow[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [requests, setRequests] = useState<ClientRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // User management state
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'consultant' | 'client' | 'none'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [addEmail, setAddEmail] = useState('');
  const [addName, setAddName] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addRole, setAddRole] = useState<AppRole>('consultant');
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editRole, setEditRole] = useState<AppRole>('consultant');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteUser, setDeleteUser] = useState<UserRow | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const [viewUser, setViewUser] = useState<UserRow | null>(null);
  const [viewOpen, setViewOpen] = useState(false);

  const [resettingPasswordUserId, setResettingPasswordUserId] = useState<string | null>(null);

  // ─── Data fetching ─────────────────────────────────────────────────────

  const fetchData = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [profilesRes, rolesRes, clientsRes, suppliersRes, assessmentsRes, ticketsRes, requestsRes] =
        await Promise.all([
          supabase.from('profiles').select('*'),
          supabase.from('user_roles').select('*'),
          supabase.from('clients').select('*'),
          supabase.from('suppliers').select('*, clients(name)'),
          supabase.from('supplier_assessments').select('*, suppliers(name)'),
          supabase.from('support_tickets').select('*'),
          supabase.from('client_requests').select('*'),
        ]);

      const [profiles, roles, clientsData, suppliersData, assessmentsData, ticketsData, requestsData] = [
        profilesRes.data ?? [], rolesRes.data ?? [], clientsRes.data ?? [],
        suppliersRes.data ?? [], assessmentsRes.data ?? [], ticketsRes.data ?? [],
        requestsRes.data ?? []
      ];

      const roleMap = new Map<string, AppRole>();
      for (const r of roles) {
        const current = roleMap.get(r.user_id);
        if (!current || r.role === 'admin') roleMap.set(r.user_id, r.role as AppRole);
      }

      const userRows: UserRow[] = profiles.map(p => ({
        user_id: p.user_id, email: p.email, full_name: p.full_name,
        role: roleMap.get(p.user_id) ?? null, created_at: p.created_at,
        is_active: (p as any).is_active !== false,
      }));
      userRows.sort((a, b) => {
        if (a.role === 'admin' && b.role !== 'admin') return -1;
        if (a.role !== 'admin' && b.role === 'admin') return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      setUsers(userRows);

      const clientRows: RecentClient[] = (clientsRes.data ?? []).map((c: any) => ({
        id: c.id, name: c.name, industry: c.industry, country: c.country,
        consultant_id: c.consultant_id, contact_name: c.contact_name,
        contact_email: c.contact_email, size: c.size,
        service_scenario: c.service_scenario ?? null,
        max_evaluations: c.max_evaluations ?? 10,
        created_at: c.created_at,
      }));
      clientRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setClients(clientRows);

      const supplierRows: RecentSupplier[] = (suppliersRes.data ?? []).map((s: any) => ({
        id: s.id, name: s.name, country: s.country, status: s.status,
        client_id: s.client_id, client_name: s.clients?.name || null,
        industry: s.industry, is_it_supplier: s.is_it_supplier,
        contact_name: s.contact_name, contact_email: s.contact_email,
        website: s.website, created_at: s.created_at,
      }));
      supplierRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setSuppliers(supplierRows);

      const assessmentRows: AssessmentRow[] = (assessmentsRes.data ?? []).map((a: any) => ({
        id: a.id, supplier_id: a.supplier_id, supplier_name: a.suppliers?.name || null,
        assessment_type: a.assessment_type, status: a.status || 'in_progress',
        overall_score: a.overall_score, criticality_level: a.criticality_level,
        created_at: a.created_at, updated_at: a.updated_at,
      }));
      assessmentRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setAssessments(assessmentRows);

      const ticketRows: SupportTicketRow[] = (ticketsRes.data ?? []).map((t: any) => ({
        id: t.id, user_id: t.user_id, user_email: t.user_email,
        subject: t.subject, category: t.category, priority: t.priority,
        description: t.description, status: t.status,
        admin_response: t.admin_response,
        created_at: t.created_at, updated_at: t.updated_at,
      }));
      ticketRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setTickets(ticketRows);

      const requestRows: ClientRequest[] = requestsData.map((r: any) => ({ ...r }));
      requestRows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setRequests(requestRows);

      const totalAdmins = userRows.filter(u => u.role === 'admin').length;
      const totalConsultants = userRows.filter(u => u.role === 'consultant').length;
      setStats({
        totalUsers: userRows.length, totalAdmins, totalConsultants,
        totalNoRole: userRows.filter(u => !u.role).length,
        totalClients: clientRows.length, totalSuppliers: supplierRows.length,
        totalAssessments: assessmentRows.length,
        totalPendingRequests: requestRows.filter(r => r.status === 'pending').length,
      });
    } catch (err) {
      console.error('Error fetching admin data:', err);
      toast.error('Error loading data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // ─── Realtime: auto-refresh when any key table changes ─────────────────

  useEffect(() => {
    const channel = supabase.channel('admin-dashboard-changes');
    const tables = ['suppliers', 'clients', 'supplier_assessments', 'support_tickets'];

    tables.forEach(table => {
      channel.on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table },
        () => { fetchData(true); }
      );
    });

    // client_requests: also show a toast on new pending requests
    channel.on(
      'postgres_changes' as any,
      { event: 'INSERT', schema: 'public', table: 'client_requests' },
      (payload: any) => {
        fetchData(true);
        if (payload.new?.status === 'pending') {
          toast('New request received', {
            description: `${payload.new.organization_name} submitted a registration request.`,
            duration: 8000,
          });
        }
      }
    );
    channel.on(
      'postgres_changes' as any,
      { event: 'UPDATE', schema: 'public', table: 'client_requests' },
      () => { fetchData(true); }
    );

    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchData]);


  // ─── User Filtering ────────────────────────────────────────────────────

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchesSearch = !searchTerm ||
        u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.user_id.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesRole = roleFilter === 'all' ||
        (roleFilter === 'none' ? !u.role : u.role === roleFilter);
      return matchesSearch && matchesRole;
    });
  }, [users, searchTerm, roleFilter]);

  // ─── User CRUD ─────────────────────────────────────────────────────────

  const handleAddUser = async () => {
    if (!addEmail || !addPassword || !addName) { toast.error('Please fill in all fields'); return; }
    setAddSubmitting(true);
    try {
      const provisioned = await provisionAuthUser({
        email: addEmail,
        password: addPassword,
        fullName: addName,
        allowExisting: false,
      });
      const newUserId = provisioned.userId;

      await new Promise(r => setTimeout(r, 500));
      await supabase.from('user_roles').delete().eq('user_id', newUserId);
      const { error: roleInsertError } = await supabase
        .from('user_roles')
        .insert({ user_id: newUserId, role: addRole });
      if (roleInsertError) throw roleInsertError;

      // Send credentials email after account provisioning.
      try {
        await sendWelcomeEmail({
          to: addEmail,
          clientName: addName,
          tempPassword: addPassword,
        });
      } catch (emailError) {
        console.warn('Welcome email failed:', emailError);
      }

      toast.success('User created successfully', {
        description: `${addName} (${addEmail}) added as ${addRole}.`,
      });
      ActivityLog.userCreated(newUserId, addEmail, addRole);
      setAddEmail(''); setAddName(''); setAddPassword('');
      setAddRole('consultant'); setAddOpen(false);
      await fetchData(true);
    } catch (err: any) {
      toast.error('Error creating user', { description: err.message });
    } finally { setAddSubmitting(false); }
  };

  const openEditDialog = (u: UserRow) => { setEditUser(u); setEditRole(u.role ?? 'consultant'); setEditOpen(true); };

  const handleEditRole = async () => {
    if (!editUser) return;
    setEditSubmitting(true);
    try {
      await supabase.from('user_roles').delete().eq('user_id', editUser.user_id);
      const { error } = await supabase.from('user_roles').insert({ user_id: editUser.user_id, role: editRole });
      if (error) throw error;
      toast.success('Role updated');
      ActivityLog.userRoleChanged(editUser.user_id, editUser.email || '', editUser.role || 'none', editRole);
      setEditOpen(false);
      await fetchData(true);
    } catch (err: any) {
      toast.error('Error', { description: err.message });
    } finally { setEditSubmitting(false); }
  };

  const openDeleteDialog = (u: UserRow) => { setDeleteUser(u); setDeleteOpen(true); };

  const handleDeactivateUser = async (u: UserRow) => {
    try {
      const { error } = await supabase.from('profiles').update({ is_active: false } as any).eq('user_id', u.user_id);
      if (error) throw error;
      toast.success('Account deactivated', { description: `${u.full_name || u.email} can no longer sign in.` });
      ActivityLog.userDeleted(u.user_id, u.email || '');
      await fetchData(true);
    } catch (err: any) {
      toast.error('Error', { description: err.message });
    }
  };

  const handleReactivateUser = async (u: UserRow) => {
    try {
      const { error } = await supabase.from('profiles').update({ is_active: true } as any).eq('user_id', u.user_id);
      if (error) throw error;
      toast.success('Account reactivated', { description: `${u.full_name || u.email} can sign in again.` });
      await fetchData(true);
    } catch (err: any) {
      toast.error('Error', { description: err.message });
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUser) return;
    setDeleteSubmitting(true);
    try {
      await supabase.from('user_roles').delete().eq('user_id', deleteUser.user_id);
      const { error } = await supabase.from('profiles').delete().eq('user_id', deleteUser.user_id);
      if (error) throw error;
      toast.success('User permanently deleted');
      ActivityLog.userDeleted(deleteUser.user_id, deleteUser.email || '');
      setDeleteOpen(false);
      await fetchData(true);
    } catch (err: any) {
      toast.error('Error', { description: err.message });
    } finally { setDeleteSubmitting(false); }
  };

  const handleResetPassword = async (u: UserRow) => {
    if (!u.email) return;
    setResettingPasswordUserId(u.user_id);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(u.email, {
        redirectTo: window.location.origin + '/reset-password',
      });
      if (error) throw error;
      toast.success('Password reset email sent', { description: `An email has been sent to ${u.email}` });
    } catch (err: any) {
      toast.error('Error', { description: err.message });
    } finally {
      setResettingPasswordUserId(null);
    }
  };

  // ─── Helpers ───────────────────────────────────────────────────────────

  const roleBadge = (role: AppRole | null) => {
    if (role === 'admin') return <Badge variant="default" className="gap-1"><ShieldCheck className="h-3 w-3" />Admin</Badge>;
    if (role === 'consultant') return <Badge variant="secondary" className="gap-1"><UserCog className="h-3 w-3" />Consultant</Badge>;
    if (role === 'client') return <Badge variant="secondary" className="gap-1 bg-blue-50 text-blue-700 border-blue-200"><Briefcase className="h-3 w-3" />Client</Badge>;
    return <Badge variant="outline" className="gap-1"><AlertCircle className="h-3 w-3" />No role</Badge>;
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });

  // ─── Loading ───────────────────────────────────────────────────────────

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center py-24">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-muted-foreground text-sm font-medium">Loading dashboard…</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  // ─── Users Tab ─────────────────────────────────────────────────────────

  const renderUsersTab = () => (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              User Management
            </CardTitle>
            <CardDescription>
              {filteredUsers.length} user{filteredUsers.length !== 1 ? 's' : ''}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => fetchData(true)} disabled={refreshing} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)} className="gap-1.5">
              <UserPlus className="h-4 w-4" /> Add
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name, email, or ID…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
          </div>
          <Select value={roleFilter} onValueChange={v => setRoleFilter(v as typeof roleFilter)}>
            <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="Filter by role" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="consultant">Consultant</SelectItem>
              <SelectItem value="client">Client</SelectItem>
              <SelectItem value="none">No role</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="rounded-lg border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                  <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />No users found
                </TableCell></TableRow>
              ) : filteredUsers.map(u => (
                <TableRow key={u.user_id} className={`group ${!u.is_active ? 'opacity-50' : ''}`}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center text-primary-foreground text-xs font-bold ${u.is_active ? 'gradient-primary' : 'bg-slate-300'}`}>
                        {(u.full_name?.[0] || u.email?.[0] || '?').toUpperCase()}
                      </div>
                      <div>
                        <p className="font-medium text-sm flex items-center gap-2">
                          {u.full_name || '—'}
                          {!u.is_active && <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-orange-300 text-orange-600 bg-orange-50">Deactivated</Badge>}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono truncate max-w-[140px]">{u.user_id.slice(0, 8)}…</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-1.5 text-sm"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{u.email || '—'}</span>
                  </TableCell>
                  <TableCell>{roleBadge(u.role)}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Calendar className="h-3.5 w-3.5" />{formatDate(u.created_at)}</span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" onClick={() => { setViewUser(u); setViewOpen(true); }} title="View profile">
                        <Eye className="h-4 w-4" />
                      </Button>
                      {u.is_active ? (
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-orange-500" onClick={() => handleDeactivateUser(u)} title="Deactivate account" disabled={u.user_id === user?.id}>
                          <PowerOff className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-green-600" onClick={() => handleReactivateUser(u)} title="Reactivate account">
                          <Power className="h-4 w-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" onClick={() => handleResetPassword(u)} title="Reset password" disabled={resettingPasswordUserId === u.user_id}>
                        {resettingPasswordUserId === u.user_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Key className="h-4 w-4" />}
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" onClick={() => openEditDialog(u)} title="Edit role">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => openDeleteDialog(u)} title="Delete" disabled={u.user_id === user?.id}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );

  // ─── Section titles ────────────────────────────────────────────────────

  const sectionTitles: Record<string, { title: string; description: string }> = {
    overview: { title: 'Overview', description: 'Administrator dashboard' },
    requests: { title: 'Client Requests', description: 'Manage new prospects and onboarding' },
    users: { title: 'Users', description: 'User and role management' },
    clients: { title: 'Clients', description: 'All clients on the platform' },
    suppliers: { title: 'Suppliers', description: 'All registered suppliers' },
    assessments: { title: 'Assessments', description: 'History of risk assessments' },
    tickets: { title: 'Support Tickets', description: 'Manage user support requests' },
    logs: { title: 'Activity Log', description: 'Audit trail of all actions on the platform' },
    settings: { title: 'Settings', description: 'Platform configuration' },
    announcements:   { title: 'Announcements',           description: 'Broadcast real-time messages to all users' },
    portfolio:       { title: 'Global Portfolio',        description: 'CISO view — all suppliers across all clients' },
    deduplication:   { title: 'Deduplication',           description: 'Detect duplicate suppliers across clients' },
    webhookkeys:     { title: 'Webhook API Keys',        description: 'Manage access keys for ERP / procurement integrations' },
  };

  const currentSection = sectionTitles[activeSection] || sectionTitles.overview;

  // ─── Render ────────────────────────────────────────────────────────────

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold">{currentSection.title}</h1>
          <p className="text-muted-foreground">{currentSection.description}</p>
        </div>

        {activeSection === 'overview' && (
          <AdminOverview stats={stats} recentClients={clients} recentSuppliers={suppliers} assessments={assessments} />
        )}
        {activeSection === 'requests' && (
          <AdminRequestsTab requests={requests} consultants={users.filter(u => u.role === 'consultant')} onRefresh={() => fetchData(true)} />
        )}
        {activeSection === 'users' && renderUsersTab()}
        {activeSection === 'clients' && (
          <AdminClientsTab clients={clients} consultants={users.filter(u => u.role === 'consultant')} onRefresh={() => fetchData(true)} />
        )}
        {activeSection === 'suppliers' && (
          <AdminSuppliersTab suppliers={suppliers} clients={clients} consultants={users.filter(u => u.role === 'consultant')} onRefresh={() => fetchData(true)} />
        )}
        {activeSection === 'assessments' && (
          <AdminAssessmentsTab assessments={assessments} />
        )}
        {activeSection === 'tickets' && (
          <AdminTicketsTab tickets={tickets} onRefresh={() => fetchData(true)} />
        )}
        {activeSection === 'logs' && (
          <AdminLogsTab />
        )}
        {activeSection === 'settings' && (
          <AdminSettingsTab stats={stats} />
        )}
        {activeSection === 'announcements' && (
          <AdminAnnouncementsTab />
        )}
        {activeSection === 'portfolio' && (
          <AdminPortfolioTab />
        )}
        {activeSection === 'deduplication' && (
          <AdminDeduplicationTab />
        )}
        {activeSection === 'webhookkeys' && (
          <AdminWebhookKeysTab />
        )}
      </div>

      {/* Add User Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5 text-primary" />Add User</DialogTitle>
            <DialogDescription>Create a new account and assign a role.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2"><Label htmlFor="add-name">Full name</Label>
              <Input id="add-name" placeholder="John Doe" value={addName} onChange={e => setAddName(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="add-email">Email</Label>
              <Input id="add-email" type="email" placeholder="john@example.com" value={addEmail} onChange={e => setAddEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="add-password">Password</Label>
              <Input id="add-password" type="password" placeholder="••••••••" value={addPassword} onChange={e => setAddPassword(e.target.value)} minLength={6} /></div>
            <div className="space-y-2"><Label htmlFor="add-role">Role</Label>
              <Select value={addRole} onValueChange={v => setAddRole(v as AppRole)}>
                <SelectTrigger id="add-role"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="consultant">Consultant</SelectItem><SelectItem value="client">Client</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
              </Select></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={addSubmitting}>Cancel</Button>
            <Button onClick={handleAddUser} disabled={addSubmitting}>
              {addSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Role Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5 text-primary" />Edit Role</DialogTitle>
            <DialogDescription>{editUser?.full_name || editUser?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2"><Label htmlFor="edit-role">New role</Label>
              <Select value={editRole} onValueChange={v => setEditRole(v as AppRole)}>
                <SelectTrigger id="edit-role"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="consultant">Consultant</SelectItem><SelectItem value="client">Client</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
              </Select></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)} disabled={editSubmitting}>Cancel</Button>
            <Button onClick={handleEditRole} disabled={editSubmitting}>
              {editSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive"><Trash2 className="h-5 w-5" />Delete Permanently</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteUser?.full_name || deleteUser?.email}</strong>? All data will be erased. Consider deactivating instead (icon <PowerOff className="inline h-3 w-3" />) to keep the data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteUser} disabled={deleteSubmitting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleteSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* View User Dialog */}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-primary">
              <Users className="h-5 w-5" />
              User Profile
            </DialogTitle>
            <DialogDescription>User account details.</DialogDescription>
          </DialogHeader>
          {viewUser && (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-4 border-b pb-4">
                <div className="h-12 w-12 rounded-full gradient-primary flex items-center justify-center text-primary-foreground text-lg font-bold">
                  {(viewUser.full_name?.[0] || viewUser.email?.[0] || '?').toUpperCase()}
                </div>
                <div>
                  <h3 className="text-xl font-bold">{viewUser.full_name || 'Unnamed user'}</h3>
                  <div className="text-sm text-muted-foreground font-mono">{viewUser.user_id}</div>
                </div>
              </div>

              <div className="grid gap-3 pt-2">
                <div className="flex items-center justify-between p-2 rounded-lg border bg-muted/30">
                  <span className="text-sm font-medium text-muted-foreground">Email</span>
                  <span className="text-sm font-semibold">{viewUser.email || '—'}</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg border bg-muted/30">
                  <span className="text-sm font-medium text-muted-foreground">Current role</span>
                  <span>{roleBadge(viewUser.role)}</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg border bg-muted/30">
                  <span className="text-sm font-medium text-muted-foreground">Registration date</span>
                  <span className="text-sm">{new Date(viewUser.created_at).toLocaleDateString('en-US', {
                    year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
                  })}</span>
                </div>
              </div>

              <DialogFooter className="mt-4 border-t pt-4">
                <Button variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
