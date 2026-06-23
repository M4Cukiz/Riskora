/**
 * useRealtimeSubscription
 * ─────────────────────────────────────────────────────────────────────────
 * A reusable hook that subscribes to Supabase Realtime Postgres Changes for
 * one or more tables and fires an optional callback on every change event.
 *
 * Usage:
 *   const { isConnected } = useRealtimeSubscription({
 *     channelName: 'my-channel',
 *     tables: [{ table: 'suppliers', schema: 'public' }],
 *     onchange: () => queryClient.invalidateQueries({ queryKey: ['suppliers'] }),
 *   });
 */

import { useEffect, useRef, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

export type RealtimeTableConfig = {
  /** Table name to listen to (required) */
  table: string;
  /** Postgres schema – defaults to 'public' */
  schema?: string;
  /** Optional filter expression, e.g. "client_id=eq.abc123" */
  filter?: string;
  /** Which events to listen for – defaults to all ('*') */
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
};

export type RealtimeConnectionStatus =
  | 'CONNECTING'
  | 'SUBSCRIBED'
  | 'TIMED_OUT'
  | 'CLOSED'
  | 'CHANNEL_ERROR';

export interface UseRealtimeSubscriptionOptions {
  /** A unique name for the Realtime channel */
  channelName: string;
  /** One or more tables to subscribe to */
  tables: RealtimeTableConfig[];
  /**
   * Called whenever any subscribed table emits a change event.
   * Receives the raw Supabase payload plus the table name that fired it.
   */
  onchange?: (
    payload: RealtimePostgresChangesPayload<Record<string, unknown>>,
    table: string,
  ) => void;
  /** If false the subscription is not started (useful to gate on auth). */
  enabled?: boolean;
}

export interface UseRealtimeSubscriptionResult {
  /** Whether the channel is currently SUBSCRIBED */
  isConnected: boolean;
  /** Full connection status string from Supabase */
  status: RealtimeConnectionStatus;
}

export function useRealtimeSubscription({
  channelName,
  tables,
  onchange,
  enabled = true,
}: UseRealtimeSubscriptionOptions): UseRealtimeSubscriptionResult {
  const [status, setStatus] = useState<RealtimeConnectionStatus>('CONNECTING');
  // Keep a stable ref to the callback so we don't need to re-subscribe when
  // the parent re-renders and the function identity changes.
  const onchangeRef = useRef(onchange);
  useEffect(() => { onchangeRef.current = onchange; }, [onchange]);

  useEffect(() => {
    if (!enabled || tables.length === 0) return;

    let channel = supabase.channel(channelName);

    for (const cfg of tables) {
      channel = channel.on(
        // @ts-ignore – Supabase typings require a literal here, '*' works at runtime
        'postgres_changes',
        {
          event: cfg.event ?? '*',
          schema: cfg.schema ?? 'public',
          table: cfg.table,
          ...(cfg.filter ? { filter: cfg.filter } : {}),
        },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          onchangeRef.current?.(payload, cfg.table);
        },
      );
    }

    channel.subscribe((channelStatus) => {
      setStatus(channelStatus as RealtimeConnectionStatus);
    });

    return () => {
      supabase.removeChannel(channel);
    };
    // We deliberately exclude `onchange` from deps (handled via ref).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, enabled, JSON.stringify(tables)]);

  return {
    isConnected: status === 'SUBSCRIBED',
    status,
  };
}
