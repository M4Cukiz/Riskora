/**
 * RealtimeBadge
 * ─────────────────────────────────────────────────────────────────────────────
 * A compact visual indicator that shows the Supabase Realtime connection
 * status.  When connected it shows an animated green pulse ("🔴 LIVE").
 * When disconnected / connecting it shows a muted grey dot.
 *
 * Props
 * ─────
 *  isConnected  – whether the Realtime channel has status SUBSCRIBED
 *  label        – override the default "En direct" text
 *  className    – extra classes for the wrapper span
 */

import React from 'react';
import { cn } from '@/lib/utils';

interface RealtimeBadgeProps {
    isConnected: boolean;
    label?: string;
    className?: string;
    /** Show a compact dot-only version (no text) */
    dotOnly?: boolean;
}

export function RealtimeBadge({
    isConnected,
    label = 'En direct',
    className,
    dotOnly = false,
}: RealtimeBadgeProps) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 select-none',
                dotOnly ? 'h-5' : 'px-2 py-0.5 rounded-full text-xs font-medium',
                isConnected
                    ? dotOnly
                        ? ''
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : dotOnly
                        ? ''
                        : 'bg-muted text-muted-foreground',
                className,
            )}
            title={isConnected ? 'Mises à jour en temps réel actives' : 'Connexion en cours…'}
        >
            {/* Animated dot */}
            <span className="relative flex h-2 w-2 shrink-0">
                {isConnected && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                )}
                <span
                    className={cn(
                        'relative inline-flex rounded-full h-2 w-2',
                        isConnected ? 'bg-emerald-500' : 'bg-muted-foreground/50',
                    )}
                />
            </span>

            {/* Label (hidden in dotOnly mode) */}
            {!dotOnly && (
                <span>{isConnected ? label : 'Connexion…'}</span>
            )}
        </span>
    );
}
