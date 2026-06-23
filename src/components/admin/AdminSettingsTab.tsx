import React, { useState, useEffect } from 'react';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import {
    Shield, Database, Globe, Loader2, Server, Lock, Info, QrCode, KeyRound, Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSlot,
} from '@/components/ui/input-otp';
import { toast } from 'sonner';
import type { AdminStats } from './adminTypes';

interface AdminSettingsTabProps {
    stats: AdminStats | null;
}

export function AdminSettingsTab({ stats }: AdminSettingsTabProps) {
    const { user } = useAuth();

    const [mfaEnrolled, setMfaEnrolled] = useState(false);
    const [mfaFactorId, setMfaFactorId] = useState('');
    const [qrCode, setQrCode] = useState('');
    const [verifyCode, setVerifyCode] = useState('');
    const [isMfaLoading, setIsMfaLoading] = useState(false);

    useEffect(() => {
        checkMfaStatus();
    }, []);

    const checkMfaStatus = async () => {
        try {
            const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
            if (error) throw error;
            setMfaEnrolled(data.currentLevel === 'aal2' || data.nextLevel === 'aal2');
        } catch (error) {
            console.error('Error checking MFA status:', error);
        }
    };

    const handleEnrollMfa = async () => {
        setIsMfaLoading(true);
        try {
            const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
            if (error) throw error;
            setMfaFactorId(data.id);
            setQrCode(data.totp.qr_code);
        } catch (error) {
            console.error('Error enrolling MFA:', error);
            toast.error('Error configuring MFA');
        } finally {
            setIsMfaLoading(false);
        }
    };

    const handleVerifyMfa = async () => {
        setIsMfaLoading(true);
        try {
            const challenge = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
            if (challenge.error) throw challenge.error;
            const verify = await supabase.auth.mfa.verify({
                factorId: mfaFactorId,
                challengeId: challenge.data.id,
                code: verifyCode,
            });
            if (verify.error) throw verify.error;
            setMfaEnrolled(true);
            setQrCode('');
            toast.success('Two-factor authentication enabled');
        } catch (error) {
            console.error('MFA Verification failed:', error);
            toast.error('Invalid code. Please try again.');
        } finally {
            setIsMfaLoading(false);
        }
    };

    const handleUnenrollMfa = async () => {
        setIsMfaLoading(true);
        try {
            const { data: factors, error: fError } = await supabase.auth.mfa.listFactors();
            if (fError) throw fError;
            const totpFactor = factors.totp[0];
            if (!totpFactor) { setMfaEnrolled(false); return; }
            const { error } = await supabase.auth.mfa.unenroll({ factorId: totpFactor.id });
            if (error) throw error;
            setMfaEnrolled(false);
            toast.success('MFA disabled');
        } catch (error) {
            console.error('MFA Unenroll failed:', error);
            toast.error('Error disabling MFA');
        } finally {
            setIsMfaLoading(false);
        }
    };

    return (
        <div className="space-y-5">
            {/* System Info */}
            <Card className="border border-border">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <Info className="h-4 w-4 text-muted-foreground" />
                        System Information
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Overview of the Riskora platform
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {[
                            { label: 'Platform', value: 'Riskora TPRM' },
                            { label: 'Version', value: '1.0.0' },
                            { label: 'Backend', value: 'Supabase' },
                            { label: 'Admin', value: user?.email ?? '—' },
                        ].map((item) => (
                            <div key={item.label} className="p-3 rounded-lg bg-muted/40 border border-border">
                                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-1">
                                    {item.label}
                                </p>
                                <p className="text-sm font-semibold truncate">{item.value}</p>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Database Stats */}
            <Card className="border border-border">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <Database className="h-4 w-4 text-muted-foreground" />
                        Database Statistics
                    </CardTitle>
                    <CardDescription className="text-xs">Volume of stored data</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                            { label: 'Profiles',      value: stats?.totalUsers ?? 0 },
                            { label: 'Clients',       value: stats?.totalClients ?? 0 },
                            { label: 'Suppliers',     value: stats?.totalSuppliers ?? 0 },
                            { label: 'Assessments',   value: stats?.totalAssessments ?? 0 },
                        ].map((item) => (
                            <div key={item.label} className="p-3 rounded-lg bg-muted/40 border border-border">
                                <p className="text-xl font-bold tabular-nums">{item.value}</p>
                                <p className="text-xs text-muted-foreground mt-0.5">{item.label}</p>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Security */}
            <Card className="border border-border">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <Shield className="h-4 w-4 text-muted-foreground" />
                        Security & Access
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Platform security configuration
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                            {
                                icon: Lock,
                                title: 'Authentication',
                                sub: 'Supabase Auth (Email/Password)',
                                badge: <Badge variant="default" className="text-xs">Active</Badge>,
                            },
                            {
                                icon: Shield,
                                title: 'RLS (Row Level Security)',
                                sub: 'Per-user data protection',
                                badge: <Badge variant="default" className="text-xs">Active</Badge>,
                            },
                            {
                                icon: Globe,
                                title: 'System Roles',
                                sub: `${stats?.totalAdmins ?? 0} admin(s), ${stats?.totalConsultants ?? 0} consultant(s)`,
                                badge: (
                                    <Badge variant="secondary" className="text-xs">
                                        {(stats?.totalAdmins ?? 0) + (stats?.totalConsultants ?? 0)} total
                                    </Badge>
                                ),
                            },
                            {
                                icon: Server,
                                title: 'Active Sessions',
                                sub: 'User session management',
                                badge: <Badge variant="default" className="text-xs">Secure</Badge>,
                            },
                        ].map(({ icon: Icon, title, sub, badge }) => (
                            <div
                                key={title}
                                className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border gap-3"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium truncate">{title}</p>
                                        <p className="text-xs text-muted-foreground truncate">{sub}</p>
                                    </div>
                                </div>
                                {badge}
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* MFA */}
            <Card className="border border-border">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <KeyRound className="h-4 w-4 text-muted-foreground" />
                        Two-Factor Authentication (MFA)
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Secure your account with Google Authenticator, Authy, etc.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {mfaEnrolled ? (
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
                            <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center shrink-0">
                                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                                        MFA enabled
                                    </p>
                                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                                        Your account is protected by two-factor authentication.
                                    </p>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={handleUnenrollMfa}
                                disabled={isMfaLoading}
                            >
                                {isMfaLoading && <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />}
                                Disable
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {!qrCode ? (
                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 rounded-full bg-amber-100 dark:bg-amber-900 flex items-center justify-center shrink-0">
                                            <Shield className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                                                MFA not enabled
                                            </p>
                                            <p className="text-xs text-amber-700 dark:text-amber-400">
                                                It is recommended to enable two-factor authentication.
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={handleEnrollMfa}
                                        disabled={isMfaLoading}
                                        className="gap-2 shrink-0"
                                    >
                                        {isMfaLoading
                                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            : <QrCode className="h-3.5 w-3.5" />}
                                        Set up MFA
                                    </Button>
                                </div>
                            ) : (
                                <div className="p-4 rounded-lg border border-border space-y-5">
                                    <div>
                                        <p className="text-sm font-medium mb-1">
                                            1. Scan the QR Code
                                        </p>
                                        <p className="text-xs text-muted-foreground mb-3">
                                            Use your authentication app to scan this QR Code.
                                        </p>
                                        <div
                                            className="bg-white p-3 inline-block rounded-md border"
                                            dangerouslySetInnerHTML={{ __html: qrCode }}
                                        />
                                    </div>
                                    <div className="space-y-3 max-w-xs">
                                        <p className="text-sm font-medium">2. Enter the code</p>
                                        <p className="text-xs text-muted-foreground">
                                            Enter the 6-digit code generated by your app.
                                        </p>
                                        <InputOTP maxLength={6} value={verifyCode} onChange={setVerifyCode}>
                                            <InputOTPGroup>
                                                <InputOTPSlot index={0} />
                                                <InputOTPSlot index={1} />
                                                <InputOTPSlot index={2} />
                                                <InputOTPSlot index={3} />
                                                <InputOTPSlot index={4} />
                                                <InputOTPSlot index={5} />
                                            </InputOTPGroup>
                                        </InputOTP>
                                        <div className="flex gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={handleVerifyMfa}
                                                disabled={verifyCode.length !== 6 || isMfaLoading}
                                                className="gap-2"
                                            >
                                                {isMfaLoading && (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                )}
                                                Verify and enable
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setQrCode('')}
                                                disabled={isMfaLoading}
                                            >
                                                Cancel
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
