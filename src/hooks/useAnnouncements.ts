/**
 * useAnnouncements
 * ──────────────────────────────────────────────────────────────────────────
 * Fetches the current (non-expired) admin announcements AND subscribes to
 * the Supabase Realtime channel so every new INSERT appears immediately.
 *
 * Usage (in any component that should display announcements):
 *   const { announcements, loading } = useAnnouncements();
 *
 * The hook also fires a toast for every *new* announcement received via
 * Realtime, so users get an instant notification even when the banner is
 * not visible.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from 'integrations/supabase/client';
import { toast } from 'sonner';

// ── Types ──────────────────────────────────────────────────────────────────

export type AnnouncementType = 'info' | 'warning' | 'critical' | 'success';

export interface Announcement {
    id: string;
    admin_id: string | null;
    admin_email: string | null;
    title: string;
    message: string;
    type: AnnouncementType;
    target_role: string | null;
    created_at: string;
    expires_at: string | null;
}

// ── Toast helpers ──────────────────────────────────────────────────────────

const TYPE_LABELS: Record<AnnouncementType, string> = {
    info: '📢 Annonce',
    warning: '⚠️ Avertissement',
    critical: '🚨 Critique',
    success: '✅ Information',
};

function fireToast(a: Announcement) {
    const label = TYPE_LABELS[a.type] ?? '📢 Annonce';
    const toastFn =
        a.type === 'critical'
            ? toast.error
            : a.type === 'warning'
                ? toast.warning
                : a.type === 'success'
                    ? toast.success
                    : toast.info;

    toastFn(`${label}: ${a.title}`, {
        description: a.message,
        duration: a.type === 'critical' ? 12000 : 7000,
    });
}

// ── Hook ───────────────────────────────────────────────────────────────────

export interface UseAnnouncementsOptions {
    /** Only subscribe when the user is authenticated */
    enabled?: boolean;
    /** Current user's role – used to filter target_role announcements */
    userRole?: string | null;
}

export interface UseAnnouncementsResult {
    announcements: Announcement[];
    loading: boolean;
    /** Remove a single announcement from the local list (admin delete) */
    removeAnnouncement: (id: string) => void;
    /** Refresh from DB */
    refresh: () => Promise<void>;
}

export function useAnnouncements({
    enabled = true,
    userRole = null,
}: UseAnnouncementsOptions = {}): UseAnnouncementsResult {
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);
    const [loading, setLoading] = useState(false);
    const seenIds = useRef<Set<string>>(new Set());

    // ── Fetch from DB ──────────────────────────────────────────────────────

    const fetchAnnouncements = useCallback(async () => {
        if (!enabled) return;
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from('admin_announcements')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;

            const rows = (data ?? []) as Announcement[];
            // Seed the seenIds so we don't re-toast existing announcements
            rows.forEach((r) => seenIds.current.add(r.id));
            setAnnouncements(rows);
        } catch (err: any) {
            console.error('[useAnnouncements] fetch error:', err);
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    useEffect(() => {
        fetchAnnouncements();
    }, [fetchAnnouncements]);

    // ── Realtime subscription ──────────────────────────────────────────────

    useEffect(() => {
        if (!enabled) return;

        const channel = supabase
            .channel('announcements-global')
            .on(
                // @ts-ignore
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'admin_announcements' },
                (payload: any) => {
                    const newRow = payload.new as Announcement;
                    if (!newRow || seenIds.current.has(newRow.id)) return;

                    // Filter by target_role if set
                    const target = newRow.target_role;
                    if (target && target !== userRole) return;

                    seenIds.current.add(newRow.id);
                    setAnnouncements((prev) => [newRow, ...prev]);
                    fireToast(newRow);
                },
            )
            .on(
                // @ts-ignore
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'admin_announcements' },
                (payload: any) => {
                    const deletedId = payload.old?.id;
                    if (!deletedId) return;
                    seenIds.current.delete(deletedId);
                    setAnnouncements((prev) => prev.filter((a) => a.id !== deletedId));
                },
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [enabled, userRole]);

    // ── removeAnnouncement (local only, caller does the DB delete) ─────────

    const removeAnnouncement = useCallback((id: string) => {
        seenIds.current.delete(id);
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    }, []);

    return { announcements, loading, removeAnnouncement, refresh: fetchAnnouncements };
}
