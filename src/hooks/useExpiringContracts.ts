import { useQuery } from '@tanstack/react-query';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface ExpiringContract {
  id: string;
  label: string;
  type: string;
  expiry_date: string;
  supplier_id: string;
  supplier_name: string;
  days_until: number;
}

export function useExpiringContracts(daysAhead = 90) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['expiring-contracts', user?.id, daysAhead],
    queryFn: async (): Promise<ExpiringContract[]> => {
      const { data: suppliers } = await supabase
        .from('suppliers')
        .select('id, name, client:clients!inner(consultant_id)')
        .eq('clients.consultant_id', user!.id);

      if (!suppliers?.length) return [];

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nameMap: Record<string, string> = Object.fromEntries(
        (suppliers as unknown[]).map((s) => [(s as any).id, (s as any).name])
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ids = (suppliers as unknown[]).map((s) => (s as any).id as string);

      const today = new Date().toISOString().slice(0, 10);
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() + daysAhead);
      const cutoffStr = cutoff.toISOString().slice(0, 10);

      const { data: contracts } = await supabase
        .from('contracts')
        .select('id, label, type, expiry_date, supplier_id')
        .in('supplier_id', ids)
        .eq('status', 'active')
        .not('expiry_date', 'is', null)
        .gte('expiry_date', today)
        .lte('expiry_date', cutoffStr)
        .order('expiry_date', { ascending: true });

      if (!contracts) return [];

      return contracts.map((c) => ({
        id: c.id,
        label: c.label,
        type: c.type,
        expiry_date: c.expiry_date!,
        supplier_id: c.supplier_id,
        supplier_name: nameMap[c.supplier_id] ?? '—',
        days_until: Math.ceil(
          (new Date(c.expiry_date!).getTime() - Date.now()) / 86_400_000
        ),
      }));
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });
}
