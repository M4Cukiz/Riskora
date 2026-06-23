import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useSuppliers } from '@/hooks/useSuppliers';
import { useClients } from '@/hooks/useClients';
import { 
  Play, 
  Building2, 
  Search,
  Filter,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Users
} from 'lucide-react';

const statusConfig = {
  pending: { label: 'En attente', color: 'bg-yellow-500', icon: Clock },
  approved: { label: 'Approuvé', color: 'bg-green-500', icon: CheckCircle2 },
  rejected: { label: 'Refusé', color: 'bg-red-500', icon: AlertTriangle },
  under_review: { label: 'En cours', color: 'bg-blue-500', icon: Building2 },
};

export default function Evaluate() {
  const navigate = useNavigate();
  const { suppliers, isLoading: suppliersLoading } = useSuppliers();
  const { clients, isLoading: clientsLoading } = useClients();
  const [searchQuery, setSearchQuery] = React.useState('');

  // Filter suppliers that need evaluation (pending or under_review)
  const suppliersToEvaluate = suppliers?.filter(
    s => s.status === 'pending' || s.status === 'under_review'
  ) || [];

  // Filter by search query
  const filteredSuppliers = suppliersToEvaluate.filter(supplier =>
    supplier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    supplier.industry?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Get client name by ID
  const getClientName = (clientId: string | null) => {
    if (!clientId) return 'Non assigné';
    const client = clients?.find(c => c.id === clientId);
    return client?.name || 'Client inconnu';
  };

  const isLoading = suppliersLoading || clientsLoading;

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">Évaluation des fournisseurs</h1>
            <p className="text-muted-foreground mt-1">
              Sélectionnez un fournisseur pour démarrer ou continuer son évaluation TPRM
            </p>
          </div>
          <Badge variant="outline" className="text-lg px-4 py-2 w-fit">
            {suppliersToEvaluate.length} fournisseur{suppliersToEvaluate.length > 1 ? 's' : ''} à évaluer
          </Badge>
        </div>

        {/* Search */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher un fournisseur..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Button variant="outline" className="gap-2">
                <Filter className="h-4 w-4" />
                Filtres
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Suppliers List */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredSuppliers.length === 0 ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center">
                <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-4" />
                <h3 className="text-lg font-semibold">Aucun fournisseur en attente</h3>
                <p className="text-muted-foreground mt-2">
                  Tous les fournisseurs ont été évalués ou il n'y a pas de fournisseurs correspondant à votre recherche.
                </p>
                <Button asChild variant="outline" className="mt-4">
                  <Link to="/clients">
                    <Users className="h-4 w-4 mr-2" />
                    Voir les clients
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {filteredSuppliers.map((supplier) => {
              const statusInfo = statusConfig[supplier.status];
              const StatusIcon = statusInfo.icon;

              return (
                <Card 
                  key={supplier.id}
                  className="hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => navigate(`/evaluate/${supplier.id}`)}
                >
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <Building2 className="h-6 w-6 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold truncate">{supplier.name}</h3>
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <span>{supplier.industry || 'Secteur non spécifié'}</span>
                            <span>•</span>
                            <span>{getClientName(supplier.client_id)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Badge className={statusInfo.color}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {statusInfo.label}
                        </Badge>
                        {supplier.is_it_supplier ? (
                          <Badge variant="outline">IT</Badge>
                        ) : (
                          <Badge variant="outline">Non-IT</Badge>
                        )}
                        <Button size="sm" className="gap-2">
                          <Play className="h-4 w-4" />
                          Évaluer
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Info Card */}
        <Card className="bg-muted/50">
          <CardHeader>
            <CardTitle className="text-lg">Processus d'évaluation TPRM</CardTitle>
            <CardDescription>
              L'évaluation suit une méthodologie en 8 étapes pour garantir une analyse complète des risques tiers.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { step: 1, title: 'Identification', desc: 'Type de fournisseur' },
                { step: 2, title: 'Secteur', desc: 'IT ou Non-IT' },
                { step: 3, title: 'Collecte', desc: 'Données disponibles' },
                { step: 4, title: 'Questionnaire', desc: 'Évaluation détaillée' },
                { step: 5, title: 'Documents', desc: 'Pièces justificatives' },
                { step: 6, title: 'Criticité', desc: 'Analyse 5 dimensions' },
                { step: 7, title: 'Score', desc: 'Calcul du risque' },
                { step: 8, title: 'Validation', desc: 'Approbation finale' },
              ].map(({ step, title, desc }) => (
                <div key={step} className="flex items-start gap-3 p-3 rounded-lg bg-background">
                  <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold flex-shrink-0">
                    {step}
                  </div>
                  <div>
                    <p className="font-medium text-sm">{title}</p>
                    <p className="text-xs text-muted-foreground">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
