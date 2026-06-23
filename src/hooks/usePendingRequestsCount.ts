import { useState, useEffect } from 'react';
import { supabase } from 'integrations/supabase/client';

/**
 * Returns the number of client requests in 'pending' or 'under_review' state.
 * Subscribes to real-time changes so the badge stays current without a page refresh.
 */
export function usePendingRequestsCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const fetch = async () => {
      const { count: n } = await supabase
        .from('client_requests')
        .select('*', { count: 'exact', head: true })
        .in('status', ['pending', 'under_review']);
      setCount(n ?? 0);
    };

    fetch();

    const channel = supabase
      .channel('pending-requests-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'client_requests' }, fetch)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  return count;
}
