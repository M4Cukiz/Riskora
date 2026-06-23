import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from 'integrations/supabase/client';
import { Supplier, SupplierFormData, SupplierStatus, CrawlResult } from '@/types/database';
import { toast } from 'sonner';
import { ActivityLog } from '@/services/activityLogger';

export function useSuppliers(clientId?: string) {
  const queryClient = useQueryClient();

  // ── Realtime: invalidate suppliers cache on any DB change ──────────────────
  useEffect(() => {
    const channelName = clientId
      ? `suppliers-realtime-${clientId}`
      : 'suppliers-realtime-all';

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes' as any,
        {
          event: '*',
          schema: 'public',
          table: 'suppliers',
          ...(clientId ? { filter: `client_id=eq.${clientId}` } : {}),
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['suppliers', clientId] });
          queryClient.invalidateQueries({ queryKey: ['suppliers'] });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [clientId, queryClient]);

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', clientId],
    queryFn: async () => {
      let query = supabase
        .from('suppliers')
        .select(`
          *,
          client:clients(*)
        `)
        .order('created_at', { ascending: false });

      if (clientId) {
        query = query.eq('client_id', clientId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Supplier[];
    },
  });

  const createSupplier = useMutation({
    mutationFn: async ({ clientId, data, crawlResults }: { clientId: string; data: SupplierFormData; crawlResults?: CrawlResult[] }) => {


      const { data: created, error } = await supabase
        .from('suppliers')
        .insert({
          client_id: clientId,
          name: data.name,
          website: data.website,
          linkedin_url: data.linkedin_url,
          industry: data.industry,
          country: data.country || 'France',
          size: data.size,
          supplier_type: data.supplier_type,
          is_it_supplier: data.is_it_supplier,
          non_it_category: data.non_it_category,
          contact_name: data.contact_name,
          contact_email: data.contact_email,
          notes: data.notes,
        })
        .select()
        .single();

      if (error) throw error;

      // Save crawl results / intelligence data if provided
      if (crawlResults && crawlResults.length > 0 && created.id) {
        const intelligenceRecords = crawlResults.map(result => ({
          supplier_id: created.id,
          source: result.source,
          data_type: result.dataType,
          title: result.title,
          content: result.content,
          confidence_score: result.confidenceScore,
          collected_at: result.foundAt,
          metadata: {
            ...(result.severity ? { severity: result.severity } : {}),
            ...(result.url ? { url: result.url } : {}),
          } as any,
          expires_at: null, // Intelligence doesn't expire by default
        }));

        const { error: intelligenceError } = await supabase
          .from('supplier_intelligence')
          .insert(intelligenceRecords);

        if (intelligenceError) {
          console.error('[useSuppliers] Error saving intelligence:', intelligenceError);
          toast.warning('⚠️ Supplier created, but collected data was not saved');
        } else {
          toast.success('📊 Intelligence and supplier saved');
        }
      }

      return created as Supplier;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier created successfully');
      ActivityLog.supplierCreated(data.id, data.name);
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  const updateSupplier = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<SupplierFormData> }) => {
      const { data: updated, error } = await supabase
        .from('suppliers')
        .update(data)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return updated as Supplier;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier updated');
      ActivityLog.supplierUpdated(data.id, data.name);
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  const updateSupplierStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: SupplierStatus }) => {
      const { data: updated, error } = await supabase
        .from('suppliers')
        .update({ status })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return updated as Supplier;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      const statusMessages: Record<SupplierStatus, string> = {
        approved: 'Supplier approved',
        rejected: 'Supplier rejected',
        pending: 'Supplier pending',
        under_review: 'Supplier under evaluation',
      };
      toast.success(statusMessages[variables.status]);
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  const deleteSupplier = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('suppliers')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier deleted');
      ActivityLog.supplierDeleted(deletedId, deletedId);
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  return {
    suppliers: suppliersQuery.data || [],
    isLoading: suppliersQuery.isLoading,
    error: suppliersQuery.error,
    refetch: suppliersQuery.refetch,
    createSupplier,
    updateSupplier,
    updateSupplierStatus,
    deleteSupplier,
  };
}

export function useSupplier(supplierId: string | undefined) {
  const queryClient = useQueryClient();

  // Realtime: keep single-supplier view fresh
  useEffect(() => {
    if (!supplierId) return;
    const channel = supabase
      .channel(`supplier-realtime-${supplierId}`)
      .on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table: 'suppliers', filter: `id=eq.${supplierId}` },
        () => { queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] }); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supplierId, queryClient]);

  return useQuery({
    queryKey: ['supplier', supplierId],
    queryFn: async () => {
      if (!supplierId) return null;

      const { data, error } = await supabase
        .from('suppliers')
        .select(`
          *,
          client:clients(*)
        `)
        .eq('id', supplierId)
        .single();

      if (error) throw error;
      return data as Supplier;
    },
    enabled: !!supplierId,
  });
}
