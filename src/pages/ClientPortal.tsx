import React, { useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Shield, ChevronRight, CheckCircle2, Loader2, Building2, User, Mail, MessageSquare,
  ListPlus, BarChart3, FileSearch, Bell, Lock, Star, ArrowRight, TrendingUp
} from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { SEO } from '@/components/SEO';

// ── Mini Dashboard Preview ────────────────────────────────────────────────────
function MiniDashboardPreview() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden text-xs select-none">
      {/* Browser chrome */}
      <div className="bg-slate-100 px-3 py-2 flex items-center gap-2 border-b border-slate-200">
        <div className="flex gap-1.5">
          <div className="h-2 w-2 rounded-full bg-red-400" />
          <div className="h-2 w-2 rounded-full bg-yellow-400" />
          <div className="h-2 w-2 rounded-full bg-green-400" />
        </div>
        <div className="flex-1 bg-white rounded px-2 py-0.5 text-[9px] text-slate-400 text-center">
          app.riskora.io/dashboard
        </div>
      </div>
      {/* App content */}
      <div className="flex">
        {/* Sidebar */}
        <div className="w-8 bg-slate-900 flex flex-col items-center py-2 gap-2">
          <Shield className="h-3 w-3 text-white" />
          <div className="h-2 w-2 rounded bg-blue-500" />
          <div className="h-2 w-2 rounded bg-slate-700" />
          <div className="h-2 w-2 rounded bg-slate-700" />
          <div className="h-2 w-2 rounded bg-slate-700" />
        </div>
        {/* Main area */}
        <div className="flex-1 bg-slate-50 p-2 space-y-2">
          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: 'Suppliers', val: '24', color: 'text-blue-600' },
              { label: 'Pending', val: '3', color: 'text-yellow-600' },
              { label: 'Evals remaining', val: '47', color: 'text-green-600' },
            ].map((s, i) => (
              <div key={i} className="bg-white rounded p-1.5 border border-slate-100">
                <div className={`font-bold text-sm ${s.color}`}>{s.val}</div>
                <div className="text-[8px] text-slate-400 leading-tight">{s.label}</div>
              </div>
            ))}
          </div>
          {/* Supplier list */}
          <div className="bg-white rounded border border-slate-100 p-1.5 space-y-1">
            <div className="text-[8px] font-semibold text-slate-500 mb-1">Recent suppliers</div>
            {[
              { name: 'TechVision SA', score: 87, color: 'bg-green-500' },
              { name: 'LogiPro France', score: 62, color: 'bg-yellow-500' },
              { name: 'DataCore SAS', score: 91, color: 'bg-green-500' },
            ].map((s, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-[8px] text-slate-700">{s.name}</span>
                <div className="flex items-center gap-1">
                  <div className="h-1 w-10 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${s.color}`} style={{ width: `${s.score}%` }} />
                  </div>
                  <span className="text-[8px] font-medium text-slate-600">{s.score}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ClientPortal() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [trackingToken, setTrackingToken] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    organization_name: '',
    contact_name: '',
    contact_email: '',
    service_type: '',
    estimated_suppliers: '',
    additional_notes: '',
    selected_tier: 'starter',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const requested_evaluations =
        formData.selected_tier === 'starter' ? 1 :
          formData.selected_tier === 'pro' ? 50 : 999;

      const generatedToken = crypto.randomUUID();

      const { error } = await supabase.from('client_requests').insert([
        {
          organization_name: formData.organization_name,
          contact_name: formData.contact_name,
          contact_email: formData.contact_email,
          service_type: formData.service_type,
          estimated_suppliers: formData.estimated_suppliers ? parseInt(formData.estimated_suppliers) : null,
          additional_notes: formData.additional_notes,
          selected_tier: formData.selected_tier,
          requested_evaluations,
          status: 'pending',
          tracking_token: generatedToken
        },
      ]);

      if (error) throw error;

      setTrackingToken(generatedToken);
      setSubmitted(true);
      toast.success('Request sent successfully!');
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error submitting request:', error);
      toast.error('Error sending the request', { description: errorMessage });
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 flex items-center justify-center p-4">
        <Card className="max-w-lg w-full text-center border-none shadow-2xl rounded-2xl overflow-hidden">
          <div className="h-2 bg-primary w-full" />
          <div className="p-10">
            <div className="flex justify-center mb-6">
              <div className="h-20 w-20 bg-green-100 rounded-full flex items-center justify-center text-green-600">
                <CheckCircle2 size={40} />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Request sent!</h2>
            <p className="text-slate-600 leading-relaxed">
              Our team will review your request and contact you within <strong>24 hours</strong> to finalize your access.
            </p>

            {trackingToken && (
              <div className="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-xl text-left">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Tracking number</p>
                <code className="block p-3 bg-white border border-slate-200 rounded-lg text-xs text-center font-mono break-all select-all text-slate-700">
                  {trackingToken}
                </code>
                <p className="text-xs text-slate-400 mt-2 text-center">
                  Keep this number to track the status of your request.
                </p>
              </div>
            )}

            <div className="mt-6 p-4 bg-blue-50 border border-blue-100 rounded-xl text-left space-y-2">
              <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Next steps</p>
              {['Review of your file by our team', 'Assignment of a dedicated consultant', 'Sending of your login credentials'].map((step, i) => (
                <div key={i} className="flex items-center gap-2 text-sm text-blue-800">
                  <div className="h-5 w-5 rounded-full bg-blue-200 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</div>
                  {step}
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-col gap-3">
              <Link to={`/tracking${trackingToken ? `?token=${trackingToken}` : ''}`}>
                <Button className="w-full h-11">
                  Track my request
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/presentation">
                <Button variant="outline" className="w-full h-11">Back to home</Button>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/20 flex flex-col">
      <SEO
        title="Access Request"
        description="Join Riskora and gain access to the leading TPRM platform. Submit your request and get a response within 24h."
        url="https://riskora.dna-trust.com/portal"
      />
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-slate-200 py-4 px-6 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link to="/presentation" className="flex items-center gap-2">
            <Shield className="h-7 w-7 text-primary" />
            <span className="text-xl font-bold text-slate-900 tracking-tight">Riskora</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/tracking">
              <Button variant="ghost" size="sm" className="text-slate-600">Track my request</Button>
            </Link>
            <Link to="/auth">
              <Button variant="outline" size="sm">Log in</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 py-12 px-4 md:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">

          {/* ── Left Column ─────────────────────────────────────────────── */}
          <div className="hidden lg:flex flex-col gap-8">
            {/* Heading */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4 border border-primary/20">
                <Star className="h-3 w-3" />
                Leading TPRM platform
              </div>
              <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                Master your <span className="text-primary">supplier risks</span> from a single dashboard
              </h1>
              <p className="mt-3 text-slate-600 text-lg leading-relaxed">
                Riskora centralizes the assessment, tracking, and compliance of all your third parties in one intuitive interface.
              </p>
            </div>

            {/* Dashboard preview */}
            <MiniDashboardPreview />

            {/* Feature highlights */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: <BarChart3 className="h-4 w-4 text-blue-600" />, title: 'Risk scores', desc: 'Automated multi-criteria analysis', bg: 'bg-blue-50' },
                { icon: <FileSearch className="h-4 w-4 text-purple-600" />, title: 'Questionnaires', desc: 'Automatic sending by email', bg: 'bg-purple-50' },
                { icon: <Bell className="h-4 w-4 text-orange-600" />, title: 'Real-time alerts', desc: 'Notifications on changes', bg: 'bg-orange-50' },
                { icon: <Lock className="h-4 w-4 text-green-600" />, title: 'ISO 27001 Security', desc: 'Encrypted and audited data', bg: 'bg-green-50' },
              ].map((f, i) => (
                <div key={i} className={`${f.bg} rounded-xl p-3 border border-white shadow-sm`}>
                  <div className="flex items-center gap-2 mb-1">
                    {f.icon}
                    <span className="text-sm font-semibold text-slate-800">{f.title}</span>
                  </div>
                  <p className="text-xs text-slate-500">{f.desc}</p>
                </div>
              ))}
            </div>

            {/* Stats */}
            <div className="flex items-center gap-6 p-4 bg-slate-900 rounded-xl text-white">
              {[
                { val: '< 24h', label: 'Response time' },
                { val: '99.9%', label: 'SLA availability' },
                { val: 'ISO 27001', label: 'Certification' },
              ].map((s, i) => (
                <div key={i} className={`flex-1 text-center ${i < 2 ? 'border-r border-slate-700' : ''}`}>
                  <div className="text-lg font-bold text-white">{s.val}</div>
                  <div className="text-xs text-slate-400">{s.label}</div>
                </div>
              ))}
            </div>

            {/* What happens next */}
            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                What happens next?
              </h3>
              <div className="space-y-3">
                {[
                  { num: '1', text: 'Our team reviews your request within 24h', color: 'bg-blue-500' },
                  { num: '2', text: 'An expert consultant is assigned to your account', color: 'bg-purple-500' },
                  { num: '3', text: 'You receive your credentials and are ready to go', color: 'bg-green-500' },
                ].map((step, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className={`h-5 w-5 rounded-full ${step.color} text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5`}>
                      {step.num}
                    </div>
                    <p className="text-sm text-slate-600">{step.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Right Column: Form ───────────────────────────────────────── */}
          <div className="lg:sticky lg:top-24">
            <Card className="border-none shadow-2xl overflow-hidden rounded-2xl ring-1 ring-slate-200/60">
              <div className="h-1.5 bg-gradient-to-r from-primary via-blue-500 to-indigo-500 w-full" />
              <CardHeader className="px-8 pt-8 pb-4">
                <CardTitle className="text-2xl font-bold text-slate-900">Access Request</CardTitle>
                <CardDescription className="text-base">
                  Fill out this form and receive a response within 24h.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-8 pb-8">
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="organization_name" className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                        <Building2 size={13} className="text-slate-400" /> Organization
                      </Label>
                      <Input
                        id="organization_name"
                        placeholder="Acme Corp"
                        required
                        value={formData.organization_name}
                        onChange={handleChange}
                        className="bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="contact_name" className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                        <User size={13} className="text-slate-400" /> Contact name
                      </Label>
                      <Input
                        id="contact_name"
                        placeholder="John Smith"
                        required
                        value={formData.contact_name}
                        onChange={handleChange}
                        className="bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact_email" className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                      <Mail size={13} className="text-slate-400" /> Business email
                    </Label>
                    <Input
                      id="contact_email"
                      type="email"
                      placeholder="john@acme.com"
                      required
                      value={formData.contact_email}
                      onChange={handleChange}
                      className="bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="service_type" className="text-sm font-medium text-slate-700">
                        Service type
                      </Label>
                      <Input
                        id="service_type"
                        placeholder="Ex: Third-Party Audit, Compliance…"
                        required
                        value={formData.service_type}
                        onChange={handleChange}
                        className="bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="estimated_suppliers" className="text-sm font-medium text-slate-700">
                        Suppliers (estimated)
                      </Label>
                      <Input
                        id="estimated_suppliers"
                        type="number"
                        placeholder="Ex: 50"
                        value={formData.estimated_suppliers}
                        onChange={handleChange}
                        className="bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  {/* Tier selector cards */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-slate-700">Desired plan</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { value: 'starter', label: 'Starter', desc: '1 evaluation', color: 'border-slate-200' },
                        { value: 'pro', label: 'Pro', desc: '50 evaluations', color: 'border-blue-400', highlight: true },
                        { value: 'enterprise', label: 'Enterprise', desc: 'Unlimited', color: 'border-slate-200' },
                      ].map(tier => (
                        <button
                          key={tier.value}
                          type="button"
                          onClick={() => setFormData(p => ({ ...p, selected_tier: tier.value }))}
                          className={`p-2.5 rounded-lg border-2 text-center transition-all ${
                            formData.selected_tier === tier.value
                              ? `${tier.highlight ? 'border-blue-500 bg-blue-50' : 'border-primary bg-primary/5'} shadow-sm`
                              : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <div className={`text-xs font-bold ${formData.selected_tier === tier.value ? (tier.highlight ? 'text-blue-700' : 'text-primary') : 'text-slate-700'}`}>
                            {tier.label}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{tier.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="additional_notes" className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                      <MessageSquare size={13} className="text-slate-400" /> Notes or specific needs
                    </Label>
                    <Textarea
                      id="additional_notes"
                      placeholder="Describe your project or specific constraints…"
                      rows={3}
                      value={formData.additional_notes}
                      onChange={handleChange}
                      className="bg-slate-50 border-slate-200 focus:bg-white transition-colors resize-none"
                    />
                  </div>

                  <Button type="submit" className="w-full h-12 text-base font-semibold shadow-md hover:shadow-lg transition-all" disabled={loading}>
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending…
                      </>
                    ) : (
                      <>
                        Send my request
                        <ChevronRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>

                  <p className="text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
                    <Lock className="h-3 w-3" />
                    Your data is secure and will never be shared.
                  </p>
                </form>
              </CardContent>
            </Card>

            {/* Mobile feature list */}
            <div className="lg:hidden mt-6 grid grid-cols-2 gap-3">
              {[
                { icon: <BarChart3 className="h-4 w-4 text-blue-600" />, title: 'Risk scores', bg: 'bg-blue-50' },
                { icon: <FileSearch className="h-4 w-4 text-purple-600" />, title: 'Auto questionnaires', bg: 'bg-purple-50' },
                { icon: <Bell className="h-4 w-4 text-orange-600" />, title: 'Real-time alerts', bg: 'bg-orange-50' },
                { icon: <Lock className="h-4 w-4 text-green-600" />, title: 'ISO 27001', bg: 'bg-green-50' },
              ].map((f, i) => (
                <div key={i} className={`${f.bg} rounded-xl p-3 flex items-center gap-2`}>
                  {f.icon}
                  <span className="text-sm font-medium text-slate-700">{f.title}</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </main>

      <footer className="py-6 px-6 text-center text-slate-400 text-xs border-t border-slate-200 bg-white">
        <div className="flex items-center justify-center gap-1 mb-1">
          <Shield className="h-3 w-3 text-primary" />
          <span className="font-semibold text-slate-600">Riskora</span>
        </div>
        © 2026 Riskora. All rights reserved. ·{' '}
        <Link to="/presentation" className="hover:text-primary transition-colors">About</Link>
        {' · '}
        <Link to="/tracking" className="hover:text-primary transition-colors">Track request</Link>
      </footer>
    </div>
  );
}
