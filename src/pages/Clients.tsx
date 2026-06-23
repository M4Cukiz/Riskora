import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ClientCard } from '@/components/clients/ClientCard';
import { CreateClientDialog } from '@/components/clients/CreateClientDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useClients } from '@/hooks/useClients';
import { useSuppliers } from '@/hooks/useSuppliers';
import { Client, ClientFormData } from '@/types/database';
import { PlusCircle, Search, Building2, Loader2, FolderOpen } from 'lucide-react';

export default function Clients() {
  const navigate = useNavigate();
  const { clients, isLoading, createClient, updateClient, deleteClient } = useClients();
  const { suppliers } = useSuppliers();
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [deletingClient, setDeletingClient] = useState<Client | null>(null);

  const filteredClients = clients.filter(
    (client) =>
      client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      client.industry?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getSupplierCount = (clientId: string) =>
    suppliers.filter((s) => s.client_id === clientId).length;

  const handleCreateClient = (data: ClientFormData) => {
    createClient.mutate(data, { onSuccess: () => setIsCreateDialogOpen(false) });
  };

  const handleEditClient = (client: Client) => {
    setEditingClient(client);
    setIsEditDialogOpen(true);
  };

  const handleUpdateClient = (data: ClientFormData) => {
    if (!editingClient) return;
    updateClient.mutate(
      { id: editingClient.id, data },
      {
        onSuccess: () => {
          setIsEditDialogOpen(false);
          setEditingClient(null);
        },
      }
    );
  };

  const handleDeleteClient = (client: Client) => {
    setDeletingClient(client);
  };

  const confirmDelete = () => {
    if (!deletingClient) return;
    deleteClient.mutate(deletingClient.id, {
      onSuccess: () => setDeletingClient(null),
    });
  };

  return (
    <MainLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-[90rem] mx-auto w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-primary/10">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              My Clients
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Manage your clients and their suppliers
            </p>
          </div>
          <Button onClick={() => setIsCreateDialogOpen(true)} size="lg" className="gap-2 shrink-0">
            <PlusCircle className="h-5 w-5" />
            New Client
          </Button>
        </div>

        {/* Search */}
        <div className="relative max-w-md w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search for a client…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9"
          />
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              {searchQuery ? (
                <Search className="h-8 w-8 text-muted-foreground/50" />
              ) : (
                <FolderOpen className="h-8 w-8 text-muted-foreground/50" />
              )}
            </div>
            <h3 className="font-semibold text-foreground">
              {searchQuery ? 'No results' : 'No clients'}
            </h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              {searchQuery
                ? 'No client matches your search.'
                : 'Start by adding your first client.'}
            </p>
            {!searchQuery && (
              <Button
                onClick={() => setIsCreateDialogOpen(true)}
                className="gap-2 mt-4"
                size="sm"
              >
                <PlusCircle className="h-4 w-4" />
                Add a Client
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredClients.map((client) => (
              <ClientCard
                key={client.id}
                client={client}
                supplierCount={getSupplierCount(client.id)}
                onSelect={(c) => navigate(`/clients/${c.id}`)}
                onEdit={handleEditClient}
                onDelete={handleDeleteClient}
              />
            ))}
          </div>
        )}
      </div>

      {/* Create dialog */}
      <CreateClientDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onSubmit={handleCreateClient}
        isLoading={createClient.isPending}
      />

      {/* Edit dialog */}
      {editingClient && (
        <CreateClientDialog
          open={isEditDialogOpen}
          onOpenChange={(open) => {
            if (!open) setEditingClient(null);
            setIsEditDialogOpen(open);
          }}
          onSubmit={handleUpdateClient}
          initialData={editingClient}
          mode="edit"
          isLoading={updateClient.isPending}
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deletingClient}
        onOpenChange={(open) => !open && setDeletingClient(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deletingClient?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This action is irreversible. All data associated with this client
              (suppliers, assessments, documents) will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
