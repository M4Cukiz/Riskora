import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from 'integrations/supabase/client';
import { Client, ClientFormData } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ActivityLog } from '@/services/activityLogger';
import { sendWelcomeEmail } from '@/services/emailService';
import { provisionAuthUser } from '@/services/authProvisioning';

function generateTempPassword() {
  const randomChunk = Math.random().toString(36).slice(-8);
  return `Rs!${randomChunk}9A`;
}

export function useClients() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // ── Realtime: invalidate clients cache on any DB change ───────────────────
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`clients-realtime-${user.id}`)
      .on(
        'postgres_changes' as any,
        {
          event: '*',
          schema: 'public',
          table: 'clients',
          filter: `consultant_id=eq.${user.id}`,
        },
        () => { queryClient.invalidateQueries({ queryKey: ['clients'] }); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, queryClient]);

  const clientsQuery = useQuery({
    queryKey: ['clients', user?.id],
    queryFn: async () => {
      if (!user) return [];

      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('consultant_id', user.id)
        .order('name', { ascending: true });

      if (error) throw error;
      return data as Client[];
    },
    enabled: !!user,
  });

  const createClient = useMutation({
    mutationFn: async (formData: ClientFormData) => {
      if (!user) throw new Error('User not authenticated');

      const contactEmail = formData.contact_email?.trim().toLowerCase();
      if (!contactEmail) {
        throw new Error('Contact email is required to create the client account.');
      }

      const tempPassword = generateTempPassword();

      let authUserId: string;
      try {
        const provisioned = await provisionAuthUser({
          email: contactEmail,
          password: tempPassword,
          fullName: formData.contact_name || formData.name,
          allowExisting: false,
        });
        authUserId = provisioned.userId;
      } catch (e: any) {
        if (String(e?.message || '').toLowerCase().includes('already')) {
          throw new Error('This email is already in use. Please use the portal request flow or ask an admin to link this account.');
        }
        throw e;
      }

      const clientsTable = (supabase as any).from('clients');
      const { data, error } = await clientsTable
        .insert({
          consultant_id: user.id,
          name: formData.name,
          industry: formData.industry,
          size: formData.size,
          country: formData.country || 'France',
          contact_name: formData.contact_name,
          contact_email: contactEmail,
          notes: formData.notes,
          auth_user_id: authUserId,
        })
        .select()
        .single();

      if (error) throw error;

      // Assigning role can fail for non-admin users due RLS. We keep account creation successful.
      try {
        const { error: roleUpdateError } = await supabase
          .from('user_roles')
          .update({ role: 'client' })
          .eq('user_id', authUserId)
          .eq('role', 'consultant');

        if (roleUpdateError) {
          console.warn('Role update to client failed:', roleUpdateError.message);
        }
      } catch (roleError) {
        console.warn('Role assignment skipped:', roleError);
      }

      try {
        await sendWelcomeEmail({
          to: contactEmail,
          clientName: formData.contact_name || formData.name,
          tempPassword,
        });
      } catch (emailError) {
        console.warn('Welcome email failed:', emailError);
      }

      return data as Client;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Client created successfully');
      ActivityLog.clientCreated(data.id, data.name);
    },
    onError: (error) => {
      toast.error(`Error creating client: ${error.message}`);
    },
  });

  const updateClient = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<ClientFormData> }) => {
      const { data: updated, error } = await supabase
        .from('clients')
        .update(data)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return updated as Client;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Client updated');
      ActivityLog.clientUpdated(data.id, data.name);
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  const deleteClient = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('clients')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Client deleted');
      ActivityLog.clientDeleted(deletedId, deletedId);
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  return {
    clients: clientsQuery.data || [],
    isLoading: clientsQuery.isLoading,
    error: clientsQuery.error,
    createClient,
    updateClient,
    deleteClient,
  };
}

export function useClient(clientId: string | undefined) {
  const queryClient = useQueryClient();

  // Realtime: keep single-client view fresh
  useEffect(() => {
    if (!clientId) return;
    const channel = supabase
      .channel(`client-realtime-${clientId}`)
      .on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table: 'clients', filter: `id=eq.${clientId}` },
        () => { queryClient.invalidateQueries({ queryKey: ['client', clientId] }); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [clientId, queryClient]);

  return useQuery({
    queryKey: ['client', clientId],
    queryFn: async () => {
      if (!clientId) return null;

      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('id', clientId)
        .single();

      if (error) throw error;
      return data as Client;
    },
    enabled: !!clientId,
  });
}
