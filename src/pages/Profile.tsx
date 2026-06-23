import React, { useState, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from 'integrations/supabase/client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Building2, Loader2, Shield, KeyRound, Eye, EyeOff } from 'lucide-react';

export default function Profile() {
  const { user, role } = useAuth();
  const { toast } = useToast();

  const fullName = (user as any)?.user_metadata?.full_name ?? '';
  const userInitial = user?.email?.[0]?.toUpperCase() ?? 'U';
  const roleLabel = role === 'admin' ? 'Admin' : role === 'client' ? 'Client' : 'Consultant';

  const [clientId, setClientId] = useState<string | null>(null);
  const [clientForm, setClientForm] = useState({
    name: '',
    industry: '',
    size: '',
    country: '',
    contact_name: '',
    contact_email: '',
  });
  const [savingClient, setSavingClient] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ newPassword: '', confirmPassword: '' });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleChangePassword = async () => {
    if (passwordForm.newPassword.length < 8) {
      toast({ title: 'Password too short', description: 'Minimum 8 characters required.', variant: 'destructive' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast({ title: 'Passwords do not match', variant: 'destructive' });
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword });
      if (error) throw error;
      toast({ title: 'Password updated', description: 'Your password has been changed successfully.' });
      setPasswordForm({ newPassword: '', confirmPassword: '' });
      setShowPasswordForm(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSavingPassword(false);
    }
  };

  useEffect(() => {
    if (role !== 'client' || !user) return;
    supabase
      .from('clients')
      .select('id, name, industry, size, country, contact_name, contact_email')
      .eq('auth_user_id', user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setClientId(data.id);
          setClientForm({
            name: data.name ?? '',
            industry: data.industry ?? '',
            size: data.size ?? '',
            country: data.country ?? '',
            contact_name: data.contact_name ?? '',
            contact_email: data.contact_email ?? '',
          });
        }
      });
  }, [user, role]);

  const handleSaveClient = async () => {
    if (!clientId) return;
    setSavingClient(true);
    try {
      const { error } = await (supabase as any)
        .from('clients')
        .update({
          name: clientForm.name,
          industry: clientForm.industry || null,
          size: clientForm.size || null,
          country: clientForm.country || null,
          contact_name: clientForm.contact_name || null,
          contact_email: clientForm.contact_email || null,
        })
        .eq('id', clientId);
      if (error) throw error;
      toast({ title: 'Profile updated', description: 'Your information has been saved.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSavingClient(false);
    }
  };

  return (
    <MainLayout>
      <div className="p-6 md:p-8 max-w-2xl w-full mx-auto space-y-6">
        {/* Page header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My profile</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Account information and preferences
          </p>
        </div>

        {/* Identity card */}
        <Card className="border border-border">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-primary/15 flex items-center justify-center text-xl font-bold text-primary shrink-0 select-none">
                {userInitial}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-base truncate">
                  {fullName || user?.email || 'User'}
                </p>
                <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
                <Badge variant="secondary" className="mt-2 text-xs font-medium">
                  {roleLabel}
                </Badge>
              </div>
            </div>

            <Separator className="my-5" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground font-medium mb-1.5">
                  User ID
                </p>
                <p className="text-xs font-mono text-foreground/60 break-all leading-relaxed">
                  {user?.id}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-medium mb-1.5">
                  Authentication method
                </p>
                <div className="flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-primary" />
                  <p className="text-xs text-foreground/70">Email / Password</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Security */}
        <Card className="border border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              Security
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Password</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Change your login password
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowPasswordForm((v) => !v);
                  setPasswordForm({ newPassword: '', confirmPassword: '' });
                }}
              >
                {showPasswordForm ? 'Cancel' : 'Edit'}
              </Button>
            </div>

            {showPasswordForm && (
              <>
                <Separator />
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password" className="text-xs font-medium">
                      New password
                    </Label>
                    <div className="relative">
                      <Input
                        id="new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={passwordForm.newPassword}
                        onChange={(e) =>
                          setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                        }
                        placeholder="Minimum 8 characters"
                        className="pr-9"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-password" className="text-xs font-medium">
                      Confirm password
                    </Label>
                    <div className="relative">
                      <Input
                        id="confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={passwordForm.confirmPassword}
                        onChange={(e) =>
                          setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                        }
                        placeholder="Repeat the password"
                        className="pr-9"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    {passwordForm.confirmPassword &&
                      passwordForm.newPassword !== passwordForm.confirmPassword && (
                        <p className="text-[11px] text-destructive mt-1">
                          Passwords do not match
                        </p>
                      )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={handleChangePassword}
                    disabled={
                      savingPassword ||
                      passwordForm.newPassword.length < 8 ||
                      passwordForm.newPassword !== passwordForm.confirmPassword
                    }
                    className="gap-2"
                  >
                    {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save new password
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Client company info (client role only) */}
        {role === 'client' && (
          <Card className="border border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                Company information
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="c-name" className="text-xs font-medium">
                    Organization name
                  </Label>
                  <Input
                    id="c-name"
                    value={clientForm.name}
                    onChange={(e) => setClientForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Acme Corp"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-industry" className="text-xs font-medium">
                    Industry
                  </Label>
                  <Input
                    id="c-industry"
                    value={clientForm.industry}
                    onChange={(e) => setClientForm((p) => ({ ...p, industry: e.target.value }))}
                    placeholder="Finance, Healthcare, Manufacturing…"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-size" className="text-xs font-medium">
                    Company size
                  </Label>
                  <Select
                    value={clientForm.size}
                    onValueChange={(v) => setClientForm((p) => ({ ...p, size: v }))}
                  >
                    <SelectTrigger id="c-size">
                      <SelectValue placeholder="Select…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="startup">Startup</SelectItem>
                      <SelectItem value="pme">SMB</SelectItem>
                      <SelectItem value="eti">Mid-cap</SelectItem>
                      <SelectItem value="grande_entreprise">Large enterprise</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-country" className="text-xs font-medium">
                    Country
                  </Label>
                  <Input
                    id="c-country"
                    value={clientForm.country}
                    onChange={(e) => setClientForm((p) => ({ ...p, country: e.target.value }))}
                    placeholder="France"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-contact-name" className="text-xs font-medium">
                    Contact name
                  </Label>
                  <Input
                    id="c-contact-name"
                    value={clientForm.contact_name}
                    onChange={(e) => setClientForm((p) => ({ ...p, contact_name: e.target.value }))}
                    placeholder="Jean Dupont"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-contact-email" className="text-xs font-medium">
                    Contact email
                  </Label>
                  <Input
                    id="c-contact-email"
                    type="email"
                    value={clientForm.contact_email}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, contact_email: e.target.value }))
                    }
                    placeholder="jean@acme.com"
                  />
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleSaveClient}
                disabled={savingClient || !clientId}
              >
                {savingClient && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
                Save changes
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
