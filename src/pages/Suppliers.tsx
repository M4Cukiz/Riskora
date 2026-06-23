import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { useSuppliers } from '@/hooks/useSuppliers';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from 'integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CreateSupplierDialog } from '@/components/suppliers/CreateSupplierDialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Building2,
  Search,
  MapPin,
  Globe,
  Eye,
  Loader2,
  Truck,
  Server,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Shield,
  Play,
  Plus,
} from 'lucide-react';

const statusConfig: Record<string, { label: string; color: string; dot: string; icon: React.ElementType }> = {
  pending: {
    label: 'Pending',
    color: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800',
    dot: 'bg-amber-500',
    icon: Clock,
  },
  approved: {
    label: 'Approved',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800',
    dot: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  rejected: {
    label: 'Rejected',
    color: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800',
    dot: 'bg-red-500',
    icon: AlertTriangle,
  },
  under_review: {
    label: 'In Progress',
    color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-800',
    dot: 'bg-blue-500',
    icon: Shield,
  },
};

export default function Suppliers() {
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const [clientId, setClientId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (role === 'client' && user) {
      supabase
        .from('clients')
        .select('id')
        .eq('auth_user_id', user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) setClientId(data.id);
        });
    }
  }, [user, role]);

  const { suppliers, isLoading, createSupplier } = useSuppliers(clientId);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  const filtered = (suppliers || []).filter((s) => {
    const q = search.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(q) ||
      (s.industry || '').toLowerCase().includes(q) ||
      (s.country || '').toLowerCase().includes(q) ||
      (s.client?.name || '').toLowerCase().includes(q);

    if (activeTab === 'all') return matchesSearch;
    if (activeTab === 'it') return matchesSearch && s.is_it_supplier;
    if (activeTab === 'non-it') return matchesSearch && !s.is_it_supplier;
    if (activeTab === 'pending') return matchesSearch && s.status === 'pending';
    return matchesSearch;
  });

  return (
    <MainLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-[90rem] mx-auto w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-primary/10">
                <Truck className="h-5 w-5 text-primary" />
              </div>
              Suppliers
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              View all suppliers across your clients
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Badge
              variant="secondary"
              className="text-sm px-3 py-1 font-medium rounded-lg"
            >
              {filtered.length} supplier{filtered.length !== 1 ? 's' : ''}
            </Badge>
            {role === 'client' && clientId && (
              <Button onClick={() => setCreateOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                Add
              </Button>
            )}
          </div>
        </div>

        {/* Search + Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Name, industry, country, client…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto">
            <TabsList className="grid grid-cols-4 sm:w-[360px]">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="it">IT</TabsTrigger>
              <TabsTrigger value="non-it">Non-IT</TabsTrigger>
              <TabsTrigger value="pending">Pending</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <Building2 className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <p className="font-semibold text-foreground">No supplier found</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              {search
                ? 'Try a different search term.'
                : "Add suppliers from a client's page."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((supplier) => {
              const status = statusConfig[supplier.status] ?? statusConfig.pending;
              const StatusIcon = status.icon;
              return (
                <Card
                  key={supplier.id}
                  className="group relative overflow-hidden border border-border/60 hover:border-primary/30 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer bg-card"
                  onClick={() => navigate(`/suppliers/${supplier.id}`)}
                >
                  {/* Top color accent */}
                  <div className={`absolute top-0 left-0 right-0 h-0.5 ${status.dot}`} />

                  <CardContent className="p-5 space-y-4">
                    {/* Name + Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/15 transition-colors">
                          <span className="text-sm font-bold text-primary">
                            {supplier.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate group-hover:text-primary transition-colors leading-tight">
                            {supplier.name}
                          </p>
                          {supplier.client?.name && (
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                              {supplier.client.name}
                            </p>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full border ${status.color}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot} mr-1.5 inline-block`} />
                        {status.label}
                      </Badge>
                    </div>

                    {/* Meta info */}
                    <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                      {supplier.country && (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {supplier.country}
                        </span>
                      )}
                      {supplier.industry && (
                        <span className="flex items-center gap-1">
                          <Globe className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[120px]">{supplier.industry}</span>
                        </span>
                      )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between pt-1 border-t border-border/50">
                      <Badge
                        variant={supplier.is_it_supplier ? 'default' : 'secondary'}
                        className="text-[10px] px-2 py-0.5 font-medium gap-1"
                      >
                        {supplier.is_it_supplier ? (
                          <>
                            <Server className="h-2.5 w-2.5" /> IT
                          </>
                        ) : (
                          <>
                            <Truck className="h-2.5 w-2.5" /> Non-IT
                          </>
                        )}
                      </Badge>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10"
                          title="View details"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/suppliers/${supplier.id}`);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                          title="Start the evaluation"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/evaluate/${supplier.id}`);
                          }}
                        >
                          <Play className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {role === 'client' && clientId && (
        <CreateSupplierDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          clientId={clientId}
          onSubmit={(data) => {
            createSupplier.mutate(
              { clientId, data },
              { onSuccess: () => setCreateOpen(false) }
            );
          }}
          isLoading={createSupplier.isPending}
        />
      )}
    </MainLayout>
  );
}
