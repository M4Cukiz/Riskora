import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from 'integrations/supabase/client';
import { SupplierAssessment, AssessmentType } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

export function useAssessments(supplierId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // ── Realtime: invalidate assessments cache on any DB change ──────────────
  useEffect(() => {
    const channelName = supplierId
      ? `assessments-realtime-${supplierId}`
      : 'assessments-realtime-all';
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes' as any,
        {
          event: '*',
          schema: 'public',
          table: 'supplier_assessments',
          ...(supplierId ? { filter: `supplier_id=eq.${supplierId}` } : {}),
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['assessments', supplierId] });
          queryClient.invalidateQueries({ queryKey: ['assessments'] });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supplierId, queryClient]);

  const assessmentsQuery = useQuery({
    queryKey: ['assessments', supplierId],
    queryFn: async () => {
      let query = supabase
        .from('supplier_assessments')
        .select(`
          *,
          supplier:suppliers(*, client:clients(*))
        `)
        .order('created_at', { ascending: false });

      if (supplierId) {
        query = query.eq('supplier_id', supplierId);
      }

      const { data, error } = await query;
      if (error) {
        console.error('[useAssessments] Supabase error:', error);
        throw error;
      }
      if (import.meta.env.DEV) {
        console.debug('[useAssessments] fetched', data?.length ?? 0, 'assessments', supplierId ? `for supplier ${supplierId}` : '(all)');
      }
      return data as SupplierAssessment[];
    },
  });

  const createAssessment = useMutation({
    mutationFn: async ({
      supplierId,
      assessmentType
    }: {
      supplierId: string;
      assessmentType: AssessmentType;
    }) => {
      const { data, error } = await supabase
        .from('supplier_assessments')
        .insert({
          supplier_id: supplierId,
          assessment_type: assessmentType,
          assessed_by: user?.id,
          status: 'in_progress',
        })
        .select()
        .single();

      if (error) throw error;
      return data as SupplierAssessment;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      toast.success('Assessment created');
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  const updateAssessment = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<SupplierAssessment> }) => {
      const { data: updated, error } = await supabase
        .from('supplier_assessments')
        .update(data)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return updated as SupplierAssessment;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  const completeAssessment = useMutation({
    mutationFn: async ({
      id,
      overallScore,
      criticalityLevel,
      recommendations
    }: {
      id: string;
      overallScore: number;
      criticalityLevel: 'very_high' | 'high' | 'medium' | 'low';
      recommendations: string[];
    }) => {
      const { data: updated, error } = await supabase
        .from('supplier_assessments')
        .update({
          overall_score: overallScore,
          criticality_level: criticalityLevel,
          recommendations,
          status: 'completed',
          assessed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return updated as SupplierAssessment;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      toast.success('Assessment completed');
    },
    onError: (error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  return {
    assessments: assessmentsQuery.data || [],
    isLoading: assessmentsQuery.isLoading,
    error: assessmentsQuery.error,
    refetch: assessmentsQuery.refetch,
    createAssessment,
    updateAssessment,
    completeAssessment,
  };
}

export function useAssessment(assessmentId: string | undefined) {
  const queryClient = useQueryClient();

  // Realtime: keep single-assessment view fresh
  useEffect(() => {
    if (!assessmentId) return;
    const channel = supabase
      .channel(`assessment-realtime-${assessmentId}`)
      .on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table: 'supplier_assessments', filter: `id=eq.${assessmentId}` },
        () => { queryClient.invalidateQueries({ queryKey: ['assessment', assessmentId] }); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [assessmentId, queryClient]);

  return useQuery({
    queryKey: ['assessment', assessmentId],
    queryFn: async () => {
      if (!assessmentId) return null;

      const { data, error } = await supabase
        .from('supplier_assessments')
        .select(`
          *,
          supplier:suppliers(*, client:clients(*))
        `)
        .eq('id', assessmentId)
        .single();

      if (error) throw error;
      return data as SupplierAssessment;
    },
    enabled: !!assessmentId,
  });
}
