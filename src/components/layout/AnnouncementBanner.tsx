/**
 * AnnouncementBanner
 * ──────────────────────────────────────────────────────────────────────────
 * Sits at the top of MainLayout (below the topbar) and shows a dismissible
 * banner for the most recent non-expired admin announcement.
 *
 * It uses useAnnouncements() which already handles Realtime and toast
 * notifications — so new messages pop in immediately without any polling.
 */

import React, { useState, useEffect } from 'react';
import { X, Info, AlertTriangle, AlertOctagon, CheckCircle2 } from 'lucide-react';
import { useAnnouncements, type AnnouncementType, type Announcement } from '@/hooks/useAnnouncements';
import { useAuth } from '@/contexts/AuthContext';

// ── Style config per type ──────────────────────────────────────────────────

const TYPE_STYLE: Record<
    AnnouncementType,
    { icon: React.ElementType; bar: string; iconColor: string }
> = {
    info: {
        icon: Info,
        bar: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100',
        iconColor: 'text-blue-500',
    },
    warning: {
        icon: AlertTriangle,
        bar: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100',
        iconColor: 'text-amber-500',
    },
    critical: {
        icon: AlertOctagon,
        bar: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100',
        iconColor: 'text-red-500',
    },
    success: {
        icon: CheckCircle2,
        bar: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100',
        iconColor: 'text-emerald-500',
    },
};

// ── SingleBanner ──────────────────────────────────────────────────────────

function SingleBanner({
    ann,
    onDismiss,
}: {
    ann: Announcement;
    onDismiss: (id: string) => void;
}) {
    const cfg = TYPE_STYLE[ann.type] ?? TYPE_STYLE.info;
    const Icon = cfg.icon;

    return (
        <div
            className={`flex items-start gap-3 border-b px-4 py-2.5 text-sm animate-in slide-in-from-top-1 duration-300 ${cfg.bar}`}
            role="alert"
            aria-live="assertive"
        >
            <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${cfg.iconColor}`} />
            <div className="flex-1 min-w-0">
                <span className="font-semibold mr-1.5">{ann.title}</span>
                <span className="opacity-80">{ann.message}</span>
            </div>
            <button
                onClick={() => onDismiss(ann.id)}
                className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100 transition-opacity"
                aria-label="Close announcement"
            >
                <X className="h-4 w-4" />
            </button>
        </div>
    );
}

// ── AnnouncementBanner ────────────────────────────────────────────────────

export function AnnouncementBanner() {
    const { user } = useAuth();
    const [userRole, setUserRole] = useState<string | null>(null);
    const [dismissed, setDismissed] = useState<Set<string>>(new Set());

    // Fetch user role so we can filter target_role announcements
    useEffect(() => {
        if (!user) return;
        import('integrations/supabase/client').then(({ supabase }) => {
            supabase
                .from('user_roles')
                .select('role')
                .eq('user_id', user.id)
                .maybeSingle()
                .then(({ data }) => {
                    setUserRole(data?.role ?? null);
                });
        });
    }, [user?.id]);

    const { announcements } = useAnnouncements({
        enabled: !!user,
        userRole,
    });

    const handleDismiss = (id: string) => {
        setDismissed((prev) => new Set([...prev, id]));
    };

    // Show announcements relevant to this user, not yet dismissed
    const visible = announcements.filter((a) => {
        if (dismissed.has(a.id)) return false;
        if (a.target_role && a.target_role !== userRole) return false;
        return true;
    });

    if (!visible.length) return null;

    return (
        <div className="w-full">
            {visible.map((ann) => (
                <SingleBanner key={ann.id} ann={ann} onDismiss={handleDismiss} />
            ))}
        </div>
    );
}
