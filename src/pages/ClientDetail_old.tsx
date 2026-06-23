import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CreateSupplierDialog } from '@/components/suppliers/CreateSupplierDialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useClient } from '@/hooks/useClients';
import { useSuppliers } from '@/hooks/useSuppliers';
import { useAssessments } from '@/hooks/useAssessments';
import { Supplier, SupplierFormData } from '@/types/database';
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
  Loader2
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const statusConfig = {
  pending: { label: 'En attente', color: 'bg-yellow-500', icon: Clock },
  approved: { label: 'Approuvé', color: 'bg-green-500', icon: CheckCircle2 },
  rejected: { label: 'Refusé', color: 'bg-red-500', icon: AlertTriangle },
  under_review: { label: 'En cours', color: 'bg-blue-500', icon: Shield },
};

const criticalityColors = {
  very_high: 'bg-risk-very-high text-white',
  high: 'bg-risk-high text-white',
  medium: 'bg-risk-medium text-white',
  low: 'bg-risk-low text-white',
};

export default function ClientDetail() {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const { data: client, isLoading: clientLoading } = useClient(clientId);
  const { suppliers, isLoading: suppliersLoading, createSupplier, updateSupplierStatus, deleteSupplier, updateSupplier } = useSuppliers(clientId);
  const { assessments } = useAssessments();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const filteredSuppliers = suppliers.filter(supplier =>
    supplier.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getLatestAssessment = (supplierId: string) => {
    return assessments.find(a => a.supplier_id === supplierId);
  };

  const handleEvaluateSupplier = (supplier: Supplier) => {
    navigate(`/evaluate/${supplier.id}`);
  };

  if (clientLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  if (!client) {
    return (
      <MainLayout>
        <div className="p-6">
          <p className="text-muted-foreground">Client non trouvé</p>
          <Button variant="link" onClick={() => navigate('/clients')}>
            Retour aux clients
          </Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/clients')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold">{client.name}</h1>
            <p className="text-muted-foreground">
              {client.industry} • {client.country}
            </p>
          </div>
          <Button onClick={() => navigate(`/clients/${clientId}/create-supplier`)} className="gap-2">
            <PlusCircle className="h-5 w-5" />
            Nouveau fournisseur
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold">{suppliers.length}</div>
              <p className="text-sm text-muted-foreground">Fournisseurs total</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-green-600">
                {suppliers.filter(s => s.status === 'approved').length}
              </div>
              <p className="text-sm text-muted-foreground">Approuvés</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-yellow-600">
                {suppliers.filter(s => s.status === 'pending' || s.status === 'under_review').length}
              </div>
              <p className="text-sm text-muted-foreground">En attente</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-red-600">
                {suppliers.filter(s => s.status === 'rejected').length}
              </div>
              <p className="text-sm text-muted-foreground">Refusés</p>
            </CardContent>
          </Card>
        </div>

        {/* Suppliers list */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Fournisseurs</CardTitle>
              <div className="relative w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {suppliersLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : filteredSuppliers.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">
                  {searchQuery ? 'Aucun fournisseur trouvé' : 'Aucun fournisseur pour ce client'}
                </p>
                {!searchQuery && (
                  <Button onClick={() => navigate(`/clients/${clientId}/create-supplier`)} variant="outline" className="gap-2">
                    <PlusCircle className="h-4 w-4" />
                    Ajouter un fournisseur
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSuppliers.map((supplier) => {
                  const status = statusConfig[supplier.status];
                  const StatusIcon = status.icon;
                  const assessment = getLatestAssessment(supplier.id);

                  return (
                    <div
                      key={supplier.id}
                      className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => navigate(`/suppliers/${supplier.id}`)}
                    >
                      <div className="flex items-center gap-4">
                        <div className="p-2 rounded-lg bg-primary/10">
                          <Building2 className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium">{supplier.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {supplier.is_it_supplier ? 'IT' : 'Non-IT'} • {supplier.supplier_type === 'new' ? 'Nouveau' : supplier.supplier_type === 'referenced' ? 'Référencé' : 'Existant'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {assessment?.criticality_level && (
                          <Badge className={criticalityColors[assessment.criticality_level]}>
                            {assessment.criticality_level === 'very_high' ? 'Très élevé' :
                              assessment.criticality_level === 'high' ? 'Élevé' :
                                assessment.criticality_level === 'medium' ? 'Moyen' : 'Faible'}
                          </Badge>
                        )}
                        <Badge variant="secondary" className="gap-1">
                          <StatusIcon className="h-3 w-3" />
                          {status.label}
                        </Badge>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Supplier details dialog (viewer) */}
        {selectedSupplier && (
          <Dialog open={isDetailsOpen} onOpenChange={(open) => { if (!open) setSelectedSupplier(null); setIsDetailsOpen(open); }}>
            <DialogContent className="sm:max-w-[650px]">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">{selectedSupplier.name}</DialogTitle>
                <DialogDescription>
                  Détails du fournisseur
                </DialogDescription>
              </DialogHeader>

              <div className="p-4">
                <p className="text-sm text-muted-foreground mb-2">{selectedSupplier.industry} • {selectedSupplier.country}</p>
                {selectedSupplier.website && (
                  <a href={selectedSupplier.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">Visiter le site</a>
                )}
                <div className="mt-4 flex gap-2">
                  <Button variant="outline" onClick={() => {
                    setEditingSupplier(selectedSupplier);
                    setIsEditDialogOpen(true);
                  }}>
                    Modifier
                  </Button>
                  <Button variant="destructive" onClick={() => {
                    if (!selectedSupplier) return;
                    if (window.confirm('Supprimer ce fournisseur ? Cette action est irréversible.')) {
                      deleteSupplier.mutate(selectedSupplier.id, {
                        onSuccess: () => {
                          setIsDetailsOpen(false);
                          setSelectedSupplier(null);
                        }
                      });
                    }
                  }}>
                    Supprimer
                  </Button>
                  <Button onClick={() => navigate(`/evaluate/${selectedSupplier.id}`)}>
                    Évaluer
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </MainLayout>
  );
}
