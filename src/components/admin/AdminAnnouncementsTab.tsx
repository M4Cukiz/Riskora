import React, { useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useAnnouncements, type Announcement, type AnnouncementType } from '@/hooks/useAnnouncements';
import { toast } from 'sonner';
import {
    Megaphone, Send, Trash2, Loader2, Info, AlertTriangle,
    AlertOctagon, CheckCircle2, Clock, Users, Infinity,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Separator } from '@/components/ui/separator';

// ── Type meta ──────────────────────────────────────────────────────────────

const TYPE_CONFIG: Record<AnnouncementType, { label: string; icon: React.ElementType; color: string; bg: string }> = {
    info: { label: 'Information', icon: Info, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800' },
    warning: { label: 'Warning', icon: AlertTriangle, color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800' },
    critical: { label: 'Critical', icon: AlertOctagon, color: 'text-red-500', bg: 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800' },
    success: { label: 'Success', icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800' },
};

const EXPIRY_OPTIONS = [
    { value: 'never', label: 'Never (permanent)' },
    { value: '1h', label: '1 hour' },
    { value: '6h', label: '6 hours' },
    { value: '24h', label: '24 hours' },
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' },
];

function expiryToDate(value: string): string | null {
    if (value === 'never') return null;
    const now = new Date();
    const map: Record<string, number> = { '1h': 3600, '6h': 21600, '24h': 86400, '7d': 604800, '30d': 2592000 };
    now.setSeconds(now.getSeconds() + (map[value] ?? 0));
    return now.toISOString();
}

// ── AnnouncementCard ───────────────────────────────────────────────────────

function AnnouncementCard({
    ann,
    onDelete,
}: {
    ann: Announcement;
    onDelete: (id: string) => void;
}) {
    const cfg = TYPE_CONFIG[ann.type] ?? TYPE_CONFIG.info;
    const Icon = cfg.icon;
    const isExpired = ann.expires_at ? new Date(ann.expires_at) < new Date() : false;

    return (
        <div className={`rounded-lg border p-4 ${cfg.bg} ${isExpired ? 'opacity-50' : ''}`}>
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                    <Icon className={`h-5 w-5 mt-0.5 shrink-0 ${cfg.color}`} />
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm">{ann.title}</p>
                            <Badge variant="outline" className={`text-xs ${cfg.color}`}>{cfg.label}</Badge>
                            {ann.target_role && (
                                <Badge variant="secondary" className="text-xs gap-1">
                                    <Users className="h-2.5 w-2.5" />
                                    {ann.target_role === 'admin' ? 'Admins' : 'Consultants'}
                                </Badge>
                            )}
                            {isExpired && <Badge variant="destructive" className="text-xs">Expired</Badge>}
                        </div>
                        <p className="text-sm text-muted-foreground mt-1 break-words">{ann.message}</p>
                        <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground flex-wrap">
                            <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {new Date(ann.created_at).toLocaleString('en-US', {
                                    day: '2-digit', month: 'short', year: 'numeric',
                                    hour: '2-digit', minute: '2-digit',
                                })}
                            </span>
                            {ann.admin_email && <span>by {ann.admin_email}</span>}
                            {ann.expires_at ? (
                                <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    expires {new Date(ann.expires_at).toLocaleString('en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                </span>
                            ) : (
                                <span className="flex items-center gap-1"><Infinity className="h-3 w-3" /> permanent</span>
                            )}
                        </div>
                    </div>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() => onDelete(ann.id)}
                    title="Delete / Retract"
                >
                    <Trash2 className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
}

// ── AdminAnnouncementsTab ──────────────────────────────────────────────────

export function AdminAnnouncementsTab() {
    const { user } = useAuth();
    const { announcements, loading, removeAnnouncement, refresh } = useAnnouncements({ enabled: true });

    // Form state
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [type, setType] = useState<AnnouncementType>('info');
    const [targetRole, setTargetRole] = useState<string>('all');
    const [expiry, setExpiry] = useState('never');
    const [sending, setSending] = useState(false);

    // Delete dialog
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    // ── Send ──────────────────────────────────────────────────────────────

    const handleSend = async () => {
        if (!title.trim() || !message.trim()) {
            toast.error('Please fill in the title and message.');
            return;
        }
        setSending(true);
        try {
            const { error } = await supabase.from('admin_announcements').insert({
                admin_id: user?.id ?? null,
                admin_email: user?.email ?? null,
                title: title.trim(),
                message: message.trim(),
                type,
                target_role: targetRole === 'all' ? null : targetRole,
                expires_at: expiryToDate(expiry),
            });
            if (error) throw error;
            toast.success('Announcement sent!', { description: 'All connected users will see it immediately.' });
            setTitle('');
            setMessage('');
            setType('info');
            setTargetRole('all');
            setExpiry('never');
        } catch (err: any) {
            toast.error('Send error', { description: err.message });
        } finally {
            setSending(false);
        }
    };

    // ── Delete ────────────────────────────────────────────────────────────

    const confirmDelete = async () => {
        if (!deleteId) return;
        setDeleting(true);
        try {
            const { error } = await supabase.from('admin_announcements').delete().eq('id', deleteId);
            if (error) throw error;
            removeAnnouncement(deleteId);
            toast.success('Announcement retracted.');
        } catch (err: any) {
            toast.error('Delete error', { description: err.message });
        } finally {
            setDeleting(false);
            setDeleteId(null);
        }
    };

    // ── Preview badge ──────────────────────────────────────────────────────

    const PreviewIcon = TYPE_CONFIG[type].icon;

    return (
        <div className="space-y-6">
            {/* ── Compose ── */}
            <Card>
                <CardHeader className="border-b border-border">
                    <CardTitle className="text-lg flex items-center gap-2">
                        <Megaphone className="h-5 w-5 text-primary" />
                        Broadcast an Announcement
                    </CardTitle>
                    <CardDescription>
                        The announcement will be sent in real time to all connected users.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-5">
                    {/* Title */}
                    <div className="space-y-2">
                        <Label htmlFor="ann-title">Title *</Label>
                        <Input
                            id="ann-title"
                            placeholder="E.g.: Scheduled maintenance this Friday…"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            maxLength={120}
                        />
                        <p className="text-xs text-muted-foreground text-right">{title.length}/120</p>
                    </div>

                    {/* Message */}
                    <div className="space-y-2">
                        <Label htmlFor="ann-message">Message *</Label>
                        <Textarea
                            id="ann-message"
                            placeholder="Write your message here…"
                            rows={4}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={1000}
                        />
                        <p className="text-xs text-muted-foreground text-right">{message.length}/1000</p>
                    </div>

                    {/* Type + Target + Expiry in a row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="ann-type">Type</Label>
                            <Select value={type} onValueChange={(v) => setType(v as AnnouncementType)}>
                                <SelectTrigger id="ann-type">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.entries(TYPE_CONFIG) as [AnnouncementType, typeof TYPE_CONFIG['info']][]).map(([k, v]) => {
                                        const Ico = v.icon;
                                        return (
                                            <SelectItem key={k} value={k}>
                                                <span className={`flex items-center gap-2 ${v.color}`}>
                                                    <Ico className="h-4 w-4" />
                                                    {v.label}
                                                </span>
                                            </SelectItem>
                                        );
                                    })}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="ann-target">Recipients</Label>
                            <Select value={targetRole} onValueChange={setTargetRole}>
                                <SelectTrigger id="ann-target">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All users</SelectItem>
                                    <SelectItem value="consultant">Consultants only</SelectItem>
                                    <SelectItem value="admin">Admins only</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="ann-expiry">Expiration</Label>
                            <Select value={expiry} onValueChange={setExpiry}>
                                <SelectTrigger id="ann-expiry">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {EXPIRY_OPTIONS.map((o) => (
                                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Preview */}
                    {(title || message) && (
                        <div className={`rounded-lg border p-4 ${TYPE_CONFIG[type].bg}`}>
                            <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">Preview</p>
                            <div className="flex items-start gap-3">
                                <PreviewIcon className={`h-5 w-5 mt-0.5 shrink-0 ${TYPE_CONFIG[type].color}`} />
                                <div>
                                    <p className="font-semibold text-sm">{title || '—'}</p>
                                    <p className="text-sm text-muted-foreground mt-0.5">{message || '—'}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    <Separator />

                    <div className="flex justify-end">
                        <Button onClick={handleSend} disabled={sending || !title.trim() || !message.trim()} className="gap-2">
                            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                            Broadcast Announcement
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* ── History ── */}
            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Clock className="h-5 w-5 text-primary" />
                                Announcement History
                            </CardTitle>
                            <CardDescription>
                                {announcements.length} announcement{announcements.length !== 1 ? 's' : ''} total
                            </CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={refresh} disabled={loading} className="gap-1.5">
                            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                            Refresh
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-6">
                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : announcements.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                            <Megaphone className="h-10 w-10 mb-3 opacity-30" />
                            <p className="text-sm">No announcements yet.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {announcements.map((ann) => (
                                <AnnouncementCard
                                    key={ann.id}
                                    ann={ann}
                                    onDelete={(id) => setDeleteId(id)}
                                />
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Delete confirm */}
            <AlertDialog open={!!deleteId} onOpenChange={(o) => { if (!o) setDeleteId(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                            <Trash2 className="h-5 w-5" /> Retract this announcement?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            The announcement will be removed immediately for all connected users.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            disabled={deleting}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
