/**
 * useRemediation.ts
 *
 * React Query hooks for remediation actions and risk score trends.
 * Follows the same patterns as useAssessments.ts and useSuppliers.ts.
 */

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import {
  getRemediationActions,
  createRemediationAction,
  updateRemediationAction,
  deleteRemediationAction,
  computeRemediationStats,
  getRiskScoreHistory,
} from '@/services/remediationService';
import type {
  RemediationActionCreate,
  RemediationActionUpdate,
} from '@/types/remediation';

// ============================================
// useRemediation — Actions CRUD + Stats
// ============================================

export function useRemediation(supplierId: string | undefined) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // ── Realtime: invalidate on any DB change ─────────────
  useEffect(() => {
    if (!supplierId) return;
    const channel = supabase
      .channel(`remediation-realtime-${supplierId}`)
      .on(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        'postgres_changes' as any,
        {
          event: '*',
          schema: 'public',
          table: 'remediation_actions',
          filter: `supplier_id=eq.${supplierId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['remediation', supplierId] });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supplierId, queryClient]);

  // ── Query: all actions for this supplier ──────────────
  const actionsQuery = useQuery({
    queryKey: ['remediation', supplierId],
    queryFn: () => getRemediationActions(supplierId!),
    enabled: !!supplierId,
  });

  // ── Derived: stats ────────────────────────────────────
  const stats = computeRemediationStats(actionsQuery.data || []);

  // ── Mutation: create action ───────────────────────────
  const createAction = useMutation({
    mutationFn: async (action: RemediationActionCreate) => {
      if (!user?.id) throw new Error('User not authenticated');
      return createRemediationAction(action, user.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remediation', supplierId] });
      toast.success('Remediation action created');
    },
    onError: (error: Error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  // ── Mutation: update action ───────────────────────────
  const updateAction = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: RemediationActionUpdate }) => {
      // If resolving, auto-fill resolved_at and resolved_by
      if (updates.status === 'resolved' && !updates.resolved_at) {
        updates.resolved_at = new Date().toISOString();
        updates.resolved_by = user?.id;
      }
      return updateRemediationAction(id, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remediation', supplierId] });
      toast.success('Action updated');
    },
    onError: (error: Error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  // ── Mutation: delete action ───────────────────────────
  const removeAction = useMutation({
    mutationFn: async (id: string) => deleteRemediationAction(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remediation', supplierId] });
      toast.success('Action deleted');
    },
    onError: (error: Error) => {
      toast.error(`Error: ${error.message}`);
    },
  });

  return {
    actions: actionsQuery.data || [],
    stats,
    isLoading: actionsQuery.isLoading,
    error: actionsQuery.error,
    refetch: actionsQuery.refetch,
    createAction,
    updateAction,
    removeAction,
  };
}

// ============================================
// useAllRemediations — Cross-supplier view
// ============================================

export interface AllRemediationAction {
  id: string;
  title: string;
  status: import('@/types/remediation').RemediationStatus;
  priority: import('@/types/remediation').RemediationPriority;
  assigned_to: string | null;
  due_date: string | null;
  source_pillar: string | null;
  escalation_level: number;
  supplier_id: string;
  supplier_name: string;
}

async function fetchAllRemediationActions(userId: string): Promise<AllRemediationAction[]> {
  const { data: suppliers } = await supabase
    .from('suppliers')
    .select('id, name, client:clients!inner(consultant_id)')
    .eq('clients.consultant_id', userId);

  if (!suppliers || suppliers.length === 0) return [];

  const supplierIds = (suppliers as any[]).map((s) => s.id);

  const { data: actions } = await supabase
    .from('remediation_actions')
    .select('*')
    .in('supplier_id', supplierIds)
    .order('priority', { ascending: true })
    .order('due_date', { ascending: true, nullsFirst: false });

  if (!actions) return [];

  const nameMap: Record<string, string> = {};
  for (const s of suppliers as any[]) nameMap[s.id] = s.name;

  return (actions as any[]).map((a) => ({
    ...a,
    supplier_name: nameMap[a.supplier_id] ?? '—',
  }));
}

export function useAllRemediations() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['all-remediations', user?.id],
    queryFn: () => fetchAllRemediationActions(user!.id),
    enabled: !!user?.id,
  });
}

// ============================================
// useOverdueRemediationsCount — sidebar badge
// ============================================

export function useOverdueRemediationsCount(): number {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user?.id) return;

    const fetch = async () => {
      const { data: suppliers } = await supabase
        .from('suppliers')
        .select('id, client:clients!inner(consultant_id)')
        .eq('clients.consultant_id', user.id);

      if (!suppliers?.length) { setCount(0); return; }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ids = (suppliers as unknown[]).map((s) => (s as any).id as string);
      const today = new Date().toISOString().slice(0, 10);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { count: n } = await (supabase as any)
        .from('remediation_actions')
        .select('*', { count: 'exact', head: true })
        .in('supplier_id', ids)
        .lt('due_date', today)
        .not('status', 'in', '(resolved,accepted,deferred)');

      setCount(n ?? 0);
    };

    fetch();

    const channel = supabase
      .channel(`overdue-rem-count-${user.id}`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'remediation_actions' }, fetch)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user?.id]);

  return count;
}

// ============================================
// useRiskTrend — Score History for Chart
// ============================================

export function useRiskTrend(supplierId: string | undefined) {
  const queryClient = useQueryClient();

  // ── Realtime: invalidate on history changes ───────────
  useEffect(() => {
    if (!supplierId) return;
    const channel = supabase
      .channel(`risk-trend-realtime-${supplierId}`)
      .on(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        'postgres_changes' as any,
        {
          event: '*',
          schema: 'public',
          table: 'risk_score_history',
          filter: `supplier_id=eq.${supplierId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['risk-trend', supplierId] });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supplierId, queryClient]);

  const trendQuery = useQuery({
    queryKey: ['risk-trend', supplierId],
    queryFn: () => getRiskScoreHistory(supplierId!),
    enabled: !!supplierId,
  });

  return {
    history: trendQuery.data || [],
    isLoading: trendQuery.isLoading,
    error: trendQuery.error,
    refetch: trendQuery.refetch,
  };
}
