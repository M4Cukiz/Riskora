import React, { useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield, KeyRound, CheckCircle2, ChevronRight, Loader2, PartyPopper } from 'lucide-react';
import { toast } from 'sonner';
import type { Client } from '@/types/database';
import { Progress } from '@/components/ui/progress';

interface WizardProps {
  client: Client;
  onComplete: () => void;
}

export function ClientOnboardingWizard({ client, onComplete }: WizardProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const nextStep = () => setStep(s => Math.min(3, s + 1));

  const handlePasswordChange = async () => {
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters long');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success('Password updated successfully');
      nextStep();
    } catch (error: any) {
      toast.error('Error', { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = async () => {
    setLoading(true);
    try {
      // @ts-ignore - The property onboarding_completed was just added
      const { error } = await supabase.from('clients')
        .update({ onboarding_completed: true })
        .eq('id', client.id);

      if (error) throw error;
      toast.success('Setup complete!');
      onComplete();
    } catch (error: any) {
      toast.error('Error', { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <Card className="max-w-xl w-full border-none shadow-2xl overflow-hidden rounded-2xl animate-in zoom-in-95 duration-300">
        <div className="h-2 bg-primary w-full" />
        <CardHeader className="p-8 pb-4">
          <div className="mb-4">
            <Progress value={(step / 3) * 100} className="h-2" />
          </div>
          <CardTitle className="text-2xl font-bold flex items-center gap-2">
            {step === 1 && <><Shield className="text-primary" /> Verification</>}
            {step === 2 && <><KeyRound className="text-blue-500" /> Account Security</>}
            {step === 3 && <><PartyPopper className="text-green-500" /> Ready to Start!</>}
          </CardTitle>
          <CardDescription className="text-lg">
            {step === 1 && `Welcome to your workspace, ${client.contact_name}. Set up your account in a few steps.`}
            {step === 2 && "Please set a personal, secure password."}
            {step === 3 && "Your workspace is now fully configured."}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-8 pt-4">
          {step === 1 && (
            <div className="space-y-6">
              <div className="bg-slate-50 p-6 rounded-xl border border-slate-200">
                <h3 className="font-semibold text-slate-800 mb-2">Terms and Conditions of Use</h3>
                <div className="h-32 overflow-y-auto text-sm text-slate-600 bg-white p-3 rounded border border-slate-100 pr-2">
                  <p className="mb-2">By using the Riskora platform, you agree to our terms of use regarding the management of third-party assessments.</p>
                  <p className="mb-2">All data entered remains your property and is handled confidentially in accordance with our ISO 27001 privacy policy.</p>
                  <p>Use of this workspace is restricted to authorized users of {client.name}.</p>
                </div>
              </div>
              <Button onClick={nextStep} className="w-full h-12 text-lg">
                I accept and continue <ChevronRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>New password</Label>
                  <Input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Confirm password</Label>
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>
              <Button onClick={handlePasswordChange} disabled={loading || !password} className="w-full h-12">
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Secure my account
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 text-center">
              <div className="flex justify-center mb-4">
                <div className="h-20 w-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center animate-bounce">
                  <CheckCircle2 size={40} />
                </div>
              </div>
              <p className="text-slate-600">
                You are now ready to launch your first assessments and invite your suppliers to the assessment portal.
              </p>
              <Button onClick={handleFinish} disabled={loading} className="w-full h-12 bg-green-600 hover:bg-green-700 font-bold text-lg text-white">
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Go to my dashboard
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
