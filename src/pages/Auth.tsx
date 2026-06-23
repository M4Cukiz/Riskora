import React, { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Eye, EyeOff, ShieldCheck, HelpCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ActivityLog } from '@/services/activityLogger';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import { supabase } from 'integrations/supabase/client';

/* ── Mini dashboard mockup shown in the right panel ── */
const BARS: { heightClass: string; colorClass: string; label: string }[] = [
  { heightClass: 'h-[42%]', colorClass: 'bg-white/25',        label: 'Jan' },
  { heightClass: 'h-[65%]', colorClass: 'bg-[#48c9b0]/85',    label: 'Feb' },
  { heightClass: 'h-[38%]', colorClass: 'bg-white/25',        label: 'Mar' },
  { heightClass: 'h-[78%]', colorClass: 'bg-red-400/75',      label: 'Apr' },
  { heightClass: 'h-[55%]', colorClass: 'bg-white/25',        label: 'May' },
  { heightClass: 'h-[90%]', colorClass: 'bg-red-400/75',      label: 'Jun' },
  { heightClass: 'h-[48%]', colorClass: 'bg-white/25',        label: 'Jul' },
  { heightClass: 'h-[72%]', colorClass: 'bg-[#48c9b0]/85',    label: 'Aug' },
  { heightClass: 'h-[60%]', colorClass: 'bg-[#48c9b0]/85',    label: 'Sep' },
  { heightClass: 'h-[85%]', colorClass: 'bg-red-400/75',      label: 'Oct' },
];

function DashboardMockup() {
  return (
    <div className="relative w-full max-w-md mx-auto mt-8">
      {/* Main floating card */}
      <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 shadow-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold text-white">Risk Assessment</p>
          <div className="flex gap-2 text-xs text-white/60">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#48c9b0] inline-block" />Compliant</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" />Critical</span>
          </div>
        </div>
        {/* Bar chart */}
        <div className="flex items-end gap-1.5 h-24">
          {BARS.map((bar) => (
            <div key={bar.label} className="flex-1 flex flex-col items-center justify-end">
              <div className={`w-full rounded-t-sm transition-all ${bar.heightClass} ${bar.colorClass}`} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-white/35 mt-1.5">
          {BARS.map((bar) => (
            <span key={bar.label}>{bar.label}</span>
          ))}
        </div>
      </div>

      {/* Floating score badge */}
      <div className="absolute -top-4 -right-4 bg-white rounded-2xl shadow-xl px-4 py-3 border border-gray-100">
        <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wide">Average Score</p>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-black text-[#1a5276]">72</span>
          <span className="text-xs text-[#48c9b0] font-semibold">/100</span>
        </div>
        <div className="mt-1 h-1.5 w-24 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full w-[72%] rounded-full bg-gradient-to-r from-[#48c9b0] to-[#1abc9c]" />
        </div>
      </div>

      {/* Floating vendors badge */}
      <div className="absolute -bottom-4 -left-4 bg-white rounded-2xl shadow-xl px-4 py-3 border border-gray-100">
        <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wide">Active Suppliers</p>
        <span className="text-2xl font-black text-[#1a5276]">50+</span>
        <div className="flex gap-1 mt-1">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="w-5 h-5 rounded-full bg-gradient-to-br from-[#1a5276] to-[#48c9b0] border-2 border-white -ml-1 first:ml-0" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Auth() {
  const { user, role, loading, signIn, signOut } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [needsMfa, setNeedsMfa] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user) {
    if (!role) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 gradient-surface">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl font-bold">Access Denied</CardTitle>
              <CardDescription>
                Your account is authenticated but no role has been assigned. Please contact an
                administrator to verify your access rights.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" variant="outline" onClick={signOut}>
                Sign Out
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    if (role === 'admin') return <Navigate to="/admin" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const { error } = await signIn(loginEmail, loginPassword);

    if (error) {
      if (error.message.includes('AAL2') || error.message.includes('MFA')) {
        try {
          const factors = await supabase.auth.mfa.listFactors();
          if (factors.error) throw factors.error;

          const totpFactor = factors.data.totp[0];
          if (!totpFactor) throw new Error('No TOTP factor found');

          setMfaFactorId(totpFactor.id);
          setNeedsMfa(true);
        } catch (mfaErr) {
          console.error('Error fetching MFA factors:', mfaErr);
          toast.error('Error retrieving MFA factors');
        }
      } else if (
        (error as any).status === 429 ||
        error.message.toLowerCase().includes('rate limit') ||
        error.message.toLowerCase().includes('too many requests')
      ) {
        toast.error('Too many attempts', {
          description:
            'You have made too many login attempts. Please try again later.',
        });
      } else {
        toast.error('Login error', { description: error.message });
      }
    } else {
      toast.success('Login successful');
      ActivityLog.signedIn();
    }

    setIsSubmitting(false);
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const challenge = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (challenge.error) throw challenge.error;

      const verify = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.data.id,
        code: mfaCode,
      });

      if (verify.error) throw verify.error;

      toast.success('Login successful');
      ActivityLog.signedIn();
    } catch (error: any) {
      console.error('Error verifying MFA:', error);
      toast.error('Invalid code', { description: 'Please try again' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#f5f6fa]">

      {/* ── Left: Form panel ─────────────────────────────────── */}
      <div className="flex-1 lg:max-w-[44%] flex flex-col justify-center items-center px-8 py-10 bg-white shadow-lg relative z-10">

        {/* Logo */}
        <div className="w-full max-w-sm mb-10">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="Riskora" className="h-10 w-10 object-contain" />
            <div>
              <span className="font-bold text-xl tracking-tight text-[#1a5276]">Riskora</span>
              <p className="text-[10px] text-gray-400 tracking-widest uppercase">TPRM Solution</p>
            </div>
          </div>
          <div className="mt-1 h-px w-32 bg-gradient-to-r from-[#1a5276] to-transparent" />
        </div>

        <div className="w-full max-w-sm">
          {needsMfa ? (
            /* ── MFA form ── */
            <form onSubmit={handleVerifyMfa} className="space-y-6">
              <div className="space-y-1 mb-2">
                <h2 className="text-2xl font-bold text-gray-900">Verification</h2>
                <p className="text-sm text-gray-500">Enter your authentication code</p>
              </div>
              <div className="flex flex-col items-center space-y-4">
                <div className="h-14 w-14 bg-primary/10 rounded-2xl flex items-center justify-center">
                  <ShieldCheck className="h-7 w-7 text-primary" />
                </div>
                <p className="text-sm text-gray-500 text-center max-w-xs">
                  Enter the 6-digit code generated by your authentication app.
                </p>
                <InputOTP maxLength={6} value={mfaCode} onChange={setMfaCode}>
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
              <Button
                type="submit"
                className="w-full h-11 bg-[#1a5276] hover:bg-[#154360] text-white font-semibold rounded-lg"
                disabled={mfaCode.length !== 6 || isSubmitting}
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Verify
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => setNeedsMfa(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
            </form>
          ) : (
            /* ── Login form ── */
            <form onSubmit={handleLogin} className="space-y-5">
              <div className="space-y-1 mb-6">
                <h2 className="text-2xl font-bold text-gray-900">Login</h2>
                <p className="text-sm text-gray-500">Welcome! Please enter your details.</p>
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <Label htmlFor="login-email" className="text-sm font-medium text-gray-700">
                  Email
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="h-11 border-gray-200 focus:border-[#1a5276] focus:ring-[#1a5276] rounded-lg bg-gray-50 placeholder:text-gray-400"
                  required
                  autoComplete="email"
                />
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <Label htmlFor="login-password" className="text-sm font-medium text-gray-700">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 pr-10 border-gray-200 focus:border-[#1a5276] focus:ring-[#1a5276] rounded-lg bg-gray-50 placeholder:text-gray-400"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Remember me + Forgot password */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="remember"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(checked === true)}
                    className="border-gray-300 data-[state=checked]:bg-[#1a5276] data-[state=checked]:border-[#1a5276]"
                  />
                  <label htmlFor="remember" className="text-sm text-gray-600 cursor-pointer select-none">
                    Remember me
                  </label>
                </div>
                <Link
                  to="/support"
                  className="text-sm text-[#1a5276] hover:text-[#154360] font-medium transition-colors"
                >
                  Forgot password?
                </Link>
              </div>

              {/* Submit */}
              <Button
                type="submit"
                className="w-full h-11 bg-[#1a5276] hover:bg-[#154360] text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition-all"
                disabled={isSubmitting}
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Sign In
              </Button>

              {/* Divider */}
              <div className="relative flex items-center gap-3 my-1">
                <div className="flex-1 h-px bg-gray-200" />
                <span className="text-xs text-gray-400 font-medium">OR</span>
                <div className="flex-1 h-px bg-gray-200" />
              </div>

              {/* Help link */}
              <Link
                to="/support"
                className="flex items-center justify-center gap-2 w-full h-11 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <HelpCircle className="h-4 w-4 text-gray-500" />
                Contact Support
              </Link>
            </form>
          )}

          {/* Footer */}
          <p className="mt-8 text-center text-sm text-gray-500">
            Don't have an account yet?{' '}
            <Link to="/support" className="text-[#1a5276] font-semibold hover:underline">
              Contact the administrator
            </Link>
          </p>
        </div>
      </div>

      {/* ── Right: Branding panel (desktop only) ──────────────── */}
      <div className="hidden lg:flex flex-1 gradient-hero flex-col justify-between p-12 relative overflow-hidden">

        {/* Background blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-32 -right-32 h-[32rem] w-[32rem] rounded-full bg-white/5 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 h-[36rem] w-[36rem] rounded-full bg-white/5 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-96 w-96 rounded-full bg-white/3 blur-3xl" />
        </div>

        {/* Top content */}
        <div className="relative" />

        {/* Center welcome text + mockup */}
        <div className="relative flex flex-col items-center text-center space-y-6 px-4">
          <h1 className="text-4xl font-black text-white leading-tight max-w-lg">
            Welcome!<br />
            Sign in to your{' '}
            <span className="underline decoration-[#48c9b0] decoration-4 underline-offset-4">
              Riskora workspace
            </span>
          </h1>
          <p className="text-base text-white/70 max-w-md leading-relaxed">
            Manage your supplier risks, track your assessments, and ensure the compliance
            of your third-party portfolio with confidence.
          </p>

          <DashboardMockup />
        </div>

        {/* Bottom footer */}
        <p className="relative text-xs text-white/35 text-center">
          © {new Date().getFullYear()} Riskora — Enterprise TPRM Solution
        </p>
      </div>
    </div>
  );
}
