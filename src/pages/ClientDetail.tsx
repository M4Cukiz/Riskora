import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CreateSupplierDialog } from '@/components/suppliers/CreateSupplierDialog';
import { CreateClientDialog } from '@/components/clients/CreateClientDialog';
import { useClient, useClients } from '@/hooks/useClients';
import { useSuppliers } from '@/hooks/useSuppliers';
import { useAssessments } from '@/hooks/useAssessments';
import { useAuth } from '@/contexts/AuthContext';
import { Supplier, SupplierFormData, ClientFormData } from '@/types/database';
import {
  ArrowLeft,
  PlusCircle,
  Search,
  Building2,
  Shield,
  CheckCircle2,
  AlertTriangle,
  Clock,
  MoreVertical,
  ChevronRight,
  Loader2,
  Users,
  MapPin,
  BarChart3,
  Pencil,
  Zap
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const statusConfig = {
  pending: { label: 'Pending', color: 'bg-yellow-500', icon: Clock },
  approved: { label: 'Approved', color: 'bg-green-500', icon: CheckCircle2 },
  rejected: { label: 'Rejected', color: 'bg-red-500', icon: AlertTriangle },
  under_review: { label: 'In Progress', color: 'bg-blue-500', icon: Shield },
};

const criticalityColors = {
  very_high: 'bg-risk-very-high text-white',
  high: 'bg-risk-high text-white',
  medium: 'bg-risk-medium text-white',
  low: 'bg-risk-low text-white',
};

const sizeLabels = {
  startup: 'Startup (< 50 employees)',
  pme: 'SME (50-250 employees)',
  eti: 'Mid-sized company (250-5000 employees)',
  grande_entreprise: 'Large enterprise (> 5000 employees)',
};

export default function ClientDetail() {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const { role } = useAuth();
  const { data: client, isLoading: clientLoading } = useClient(clientId);
  const { suppliers, isLoading: suppliersLoading, createSupplier, updateSupplierStatus, deleteSupplier, updateSupplier } = useSuppliers(clientId);
  const { updateClient } = useClients();
  const { assessments } = useAssessments();
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isEditClientDialogOpen, setIsEditClientDialogOpen] = useState(false);

  const handleUpdateClient = (data: ClientFormData) => {
    if (!clientId) return;
    updateClient.mutate({ id: clientId, data }, {
      onSuccess: () => {
        setIsEditClientDialogOpen(false);
      }
    });
  };

  const isClientRole = role === 'client';
  const clientScenario = client?.service_scenario ?? 'assisted';
  const isClientAssisted = isClientRole && clientScenario === 'assisted';
  const isClientFullManaged = isClientRole && clientScenario === 'full_managed';
  const canEditClient = !isClientRole || isClientFullManaged;
  const canManageSuppliers = !isClientRole || isClientFullManaged || isClientAssisted;
  const canDeleteSuppliers = !isClientRole;

  const filteredSuppliers = suppliers?.filter(supplier =>
    supplier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    supplier.industry?.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const getLatestAssessment = (supplierId: string) => {
    return assessments?.find(assessment => assessment.supplier_id === supplierId);
  };

  const handleCreateSupplier = (data: SupplierFormData & { _crawlResults?: any[] }) => {
    if (!clientId) return;
    const { _crawlResults, ...supplierData } = data;

    createSupplier.mutate({ clientId, data: supplierData, crawlResults: _crawlResults }, {
      onSuccess: () => {
        setIsCreateDialogOpen(false);
      }
    });
  };

  const handleUpdateSupplier = (data: SupplierFormData) => {
    if (!editingSupplier) return;
    updateSupplier.mutate({ id: editingSupplier.id, data }, {
      onSuccess: () => {
        setIsEditDialogOpen(false);
        setEditingSupplier(null);
      }
    });
  };

  if (clientLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </MainLayout>
    );
  }

  if (!client) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold text-gray-900">Client not found</h2>
          <p className="text-gray-600 mt-2">The requested client does not exist or has been deleted.</p>
          <Button onClick={() => navigate('/clients')} className="mt-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to clients
          </Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-xl border shadow-sm">
          <div className="flex items-center space-x-4">
            <Button variant="ghost" size="icon" onClick={() => navigate('/clients')} className="rounded-full hover:bg-slate-100">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Building2 className="h-6 w-6 text-primary shrink-0" />
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 truncate">{client.name}</h1>
              </div>
              <p className="text-slate-500 text-sm mt-1">
                {client.industry} • {client.country}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 w-full md:w-auto">
            {canEditClient && (
              <Button variant="outline" onClick={() => setIsEditClientDialogOpen(true)} className="gap-2 flex-1 md:flex-initial">
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            )}
            {canManageSuppliers && (
              <Button onClick={() => setIsCreateDialogOpen(true)} className="gap-2 flex-1 md:flex-initial bg-primary hover:bg-primary/90 shadow-md">
                <PlusCircle className="h-4 w-4" />
                Add a Supplier
              </Button>
            )}
          </div>
        </div>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="bg-slate-100/50 p-1 mb-6 border w-full sm:w-auto overflow-x-auto justify-start h-auto">
            <TabsTrigger value="overview" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <BarChart3 className="h-4 w-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="suppliers" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Users className="h-4 w-4" />
              Suppliers ({suppliers?.length || 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6 animate-in fade-in-50 duration-500">
            {/* Client Details Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card className="shadow-sm border-slate-200">
                <CardHeader className="pb-3 border-b bg-slate-50/50">
                  <CardTitle className="flex items-center text-sm font-semibold uppercase tracking-wider text-slate-500">
                    <Building2 className="h-4 w-4 mr-2" />
                    Company
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div>
                    <label className="text-xs font-medium text-slate-400 uppercase tracking-tight">Industry</label>
                    <p className="text-sm font-medium mt-0.5">{client.industry || '—'}</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-400 uppercase tracking-tight">Size</label>
                    <p className="text-sm font-medium mt-0.5">{client.size ? sizeLabels[client.size] : '—'}</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-400 uppercase tracking-tight">Headquarters</label>
                    <p className="text-sm font-medium mt-0.5 flex items-center">
                      <MapPin className="h-3.5 w-3.5 mr-1.5 text-slate-400" />
                      {client.country}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm border-slate-200">
                <CardHeader className="pb-3 border-b bg-slate-50/50">
                  <CardTitle className="flex items-center text-sm font-semibold uppercase tracking-wider text-slate-500">
                    <Users className="h-4 w-4 mr-2" />
                    Client Contact
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div>
                    <label className="text-xs font-medium text-slate-400 uppercase tracking-tight">Name</label>
                    <p className="text-sm font-medium mt-0.5">{client.contact_name || '—'}</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-400 uppercase tracking-tight">Email</label>
                    <p className="text-sm font-medium mt-0.5 text-primary break-all">{client.contact_email || '—'}</p>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm border-slate-200">
                <CardHeader className="pb-3 border-b bg-slate-50/50">
                  <CardTitle className="flex items-center text-sm font-semibold uppercase tracking-wider text-slate-500">
                    <Zap className="h-4 w-4 mr-2" />
                    Engagement
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div>
                    <label className="text-xs font-medium text-slate-400 uppercase tracking-tight">Service Mode</label>
                    <div className="mt-1.5">
                      <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100 px-2.5 py-0.5 text-xs font-semibold">
                        {client.service_scenario === 'full_managed'
                          ? 'Full Managed'
                          : client.service_scenario === 'assisted'
                            ? 'Assisted Service'
                            : 'Standard'}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Assessments are managed by the consultant dedicated to this account.
                  </p>
                </CardContent>
              </Card>

              <Card className="shadow-sm border-slate-200 bg-gradient-to-br from-slate-900 to-slate-800 text-white">
                <CardHeader className="pb-3 border-b border-white/10">
                  <CardTitle className="flex items-center text-sm font-semibold uppercase tracking-wider text-white/70">
                    <BarChart3 className="h-4 w-4 mr-2" />
                    Statistics
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-6">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-white/60 uppercase tracking-tight">Total Suppliers</label>
                    <span className="text-2xl font-bold text-white">{suppliers?.length || 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-white/60 uppercase tracking-tight">Assessed</label>
                    <span className="text-2xl font-bold text-emerald-400">
                      {suppliers?.filter(s => getLatestAssessment(s.id)).length || 0}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="suppliers" className="animate-in slide-in-from-bottom-4 duration-500">
            {/* Suppliers List */}
            <Card className="shadow-sm border-slate-200 overflow-hidden">
              <CardHeader className="pb-6 bg-slate-50/30 border-b">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl font-bold text-slate-900">Supplier Portfolio</CardTitle>
                    <CardDescription className="text-slate-500">
                      Management and tracking of third parties associated with {client.name}
                    </CardDescription>
                  </div>
                  <div className="relative w-full sm:w-80">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Search by name or industry..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 border-slate-200 bg-white focus-visible:ring-primary shadow-sm"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {suppliersLoading ? (
                  <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                    <Loader2 className="h-10 w-10 animate-spin mb-4" />
                    <p>Loading suppliers...</p>
                  </div>
                ) : filteredSuppliers.length === 0 ? (
                  <div className="text-center py-20 bg-slate-50/30">
                    <div className="bg-slate-100 h-16 w-16 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Users className="h-8 w-8 text-slate-300" />
                    </div>
                    <p className="text-slate-500 font-medium">
                      {searchQuery ? 'No results for this search' : 'No suppliers registered'}
                    </p>
                    {!searchQuery && canManageSuppliers && (
                      <Button onClick={() => setIsCreateDialogOpen(true)} variant="outline" className="mt-4 gap-2 border-primary/20 text-primary">
                        <PlusCircle className="h-4 w-4" />
                        Add your first supplier
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredSuppliers.map((supplier) => {
                      const status = statusConfig[supplier.status];
                      const StatusIcon = status.icon;
                      const assessment = getLatestAssessment(supplier.id);

                      return (
                        <div
                          key={supplier.id}
                          className="group flex flex-col sm:flex-row sm:items-center sm:justify-between p-5 hover:bg-slate-50 transition-all duration-200 gap-4"
                        >
                          <div 
                            className="flex items-center gap-5 flex-1 cursor-pointer min-w-0" 
                            onClick={() => navigate(`/suppliers/${supplier.id}`)}
                          >
                            <div className="h-12 w-12 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0 group-hover:bg-primary group-hover:text-white transition-colors duration-200">
                              <Building2 className="h-6 w-6 text-slate-500 group-hover:text-white" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <p className="font-bold text-slate-900 truncate text-lg">{supplier.name}</p>
                                {supplier.is_it_supplier && (
                                  <Badge variant="outline" className="text-[10px] uppercase font-bold text-blue-600 border-blue-200 bg-blue-50 py-0 px-1.5 h-4">IT</Badge>
                                )}
                              </div>
                              <p className="text-sm text-slate-500 flex items-center gap-2">
                                <span className="font-medium text-slate-400 uppercase text-[10px] tracking-wider">{supplier.industry}</span>
                                <span className="text-slate-200">•</span>
                                <span>{supplier.supplier_type === 'new' ? 'New' : supplier.supplier_type === 'referenced' ? 'Referenced' : 'Existing'}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-6 flex-shrink-0">
                            <div className="flex items-center gap-3">
                              {assessment?.criticality_level && (
                                <div className="text-right hidden md:block">
                                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter mb-1">Criticality</p>
                                  <Badge className={`${criticalityColors[assessment.criticality_level]} text-[10px] font-bold py-0.5 px-2.5`}>
                                    {assessment.criticality_level === 'very_high' ? 'CRITICAL' :
                                      assessment.criticality_level === 'high' ? 'HIGH' :
                                        assessment.criticality_level === 'medium' ? 'MEDIUM' : 'LOW'}
                                  </Badge>
                                </div>
                              )}
                              <div className="text-right">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter mb-1">Status</p>
                                <Badge variant="secondary" className={`${status.color.replace('bg-', 'text-').replace('-500', '-700')} bg-white border-current/10 gap-1.5 text-[10px] font-bold py-0.5 px-2.5 shadow-sm`}>
                                  <StatusIcon className="h-3 w-3" />
                                  {status.label.toUpperCase()}
                                </Badge>
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                  <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-slate-200">
                                    <MoreVertical className="h-4 w-4 text-slate-500" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48 p-1">
                                  {canManageSuppliers && (
                                    <DropdownMenuItem onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingSupplier(supplier);
                                      setIsEditDialogOpen(true);
                                    }} className="gap-2">
                                      <Pencil className="h-4 w-4 text-slate-400" />
                                      Edit Info
                                    </DropdownMenuItem>
                                  )}
                                  {canDeleteSuppliers && (
                                    <DropdownMenuItem
                                      className="text-destructive gap-2 focus:bg-destructive/10"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (window.confirm(`Are you sure you want to delete ${supplier.name}?`)) {
                                          deleteSupplier.mutate(supplier.id);
                                        }
                                      }}
                                    >
                                      <AlertTriangle className="h-4 w-4" />
                                      Delete Third Party
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>

                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-9 w-9 rounded-full text-slate-400 hover:text-primary hover:bg-primary/10"
                                onClick={() => navigate(`/suppliers/${supplier.id}`)}
                              >
                                <ChevronRight className="h-5 w-5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Create Supplier Dialog */}
        <CreateSupplierDialog
          open={isCreateDialogOpen}
          onOpenChange={setIsCreateDialogOpen}
          onSubmit={handleCreateSupplier}
          clientId={clientId!}
        />

        {/* Edit Supplier Dialog */}
        {editingSupplier && (
          <CreateSupplierDialog
            open={isEditDialogOpen}
            onOpenChange={(open) => {
              if (!open) setEditingSupplier(null);
              setIsEditDialogOpen(open);
            }}
            onUpdate={(data) => handleUpdateSupplier(data)}
            onSubmit={handleCreateSupplier}
            clientId={clientId!}
            initialData={editingSupplier}
            editing={true}
          />
        )}

        {/* Edit Client Dialog */}
        {client && (
          <CreateClientDialog
            open={isEditClientDialogOpen}
            onOpenChange={setIsEditClientDialogOpen}
            onSubmit={handleUpdateClient}
            isLoading={updateClient.isPending}
            initialData={client}
            mode="edit"
          />
        )}
      </div>
    </MainLayout>
  );
}