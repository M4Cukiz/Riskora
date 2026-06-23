import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Building2, Globe, Linkedin, MapPin, Users,
  CheckCircle2, AlertTriangle, ExternalLink, Play, RefreshCw, Zap, Info, TrendingUp,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { format } from 'date-fns';
import { useRiskTrend } from '@/hooks/useRemediation';

const sizeLabels: Record<string, string> = {
  startup:          'Startup (< 50 employees)',
  pme:              'SMB (50-250 employees)',
  eti:              'Mid-size company (250-5000 employees)',
  grande_entreprise: 'Large enterprise (> 5000 employees)',
};

const criticalityColors: Record<string, string> = {
  very_high: 'bg-red-500 text-white',
  high:      'bg-orange-500 text-white',
  medium:    'bg-yellow-500 text-white',
  low:       'bg-green-500 text-white',
};

interface Props {
  supplier:             any;
  latestAssessment:     any | null;
  canManageEvaluation:  boolean;
  supplierId:           string;
}

export function OverviewTab({ supplier, latestAssessment, canManageEvaluation, supplierId }: Props) {
  const navigate = useNavigate();
  const { history } = useRiskTrend(supplierId);

  const trendData = history.map(s => ({
    date: format(new Date(s.recorded_at), 'dd MMM yy'),
    Inherent: s.inherent_score,
    Residual: s.residual_score,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Profile side */}
      <div className="lg:col-span-2 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Identity card */}
          <Card className="shadow-sm border-slate-200">
            <CardHeader className="pb-3 border-b bg-slate-50/50">
              <CardTitle className="flex items-center text-xs font-bold uppercase tracking-wider text-slate-500">
                <Building2 className="h-4 w-4 mr-2" />
                Third-Party Identity
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Sector</label>
                  <p className="text-sm font-medium mt-0.5">{supplier.industry || '—'}</p>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Size</label>
                  <p className="text-sm font-medium mt-0.5">{supplier.size ? sizeLabels[supplier.size] : '—'}</p>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Country</label>
                  <p className="text-sm font-medium mt-0.5 flex items-center">
                    <MapPin className="h-3.5 w-3.5 mr-1.5 text-slate-400" />
                    {supplier.country}
                  </p>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Relationship</label>
                  <p className="text-sm font-medium mt-0.5">
                    {supplier.supplier_type === 'new' ? 'New' : supplier.supplier_type === 'referenced' ? 'Referenced' : 'Existing'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Contact card */}
          <Card className="shadow-sm border-slate-200">
            <CardHeader className="pb-3 border-b bg-slate-50/50">
              <CardTitle className="flex items-center text-xs font-bold uppercase tracking-wider text-slate-500">
                <Users className="h-4 w-4 mr-2" />
                Contact Channels
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Main contact</label>
                <p className="text-sm font-medium mt-0.5">{supplier.contact_name || '—'}</p>
                <p className="text-xs text-primary font-medium mt-0.5 break-all underline decoration-primary/30">{supplier.contact_email}</p>
              </div>
              <div className="flex gap-2 pt-1">
                {supplier.website && (
                  <a href={supplier.website} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-slate-50 border border-slate-100 hover:bg-primary/10 hover:text-primary transition-all">
                    <Globe size={16} />
                  </a>
                )}
                {supplier.linkedin_url && (
                  <a href={supplier.linkedin_url} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-slate-50 border border-slate-100 hover:bg-primary/10 hover:text-primary transition-all">
                    <Linkedin size={16} />
                  </a>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Ownership context */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {supplier.client && (
            <Card className="shadow-sm border-primary/10 bg-primary/5">
              <CardHeader className="pb-3 border-b border-primary/10">
                <CardTitle className="flex items-center text-[10px] font-bold uppercase tracking-widest text-primary/70">
                  <Building2 className="h-3.5 w-3.5 mr-2" />
                  Sponsoring Client
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{supplier.client.name}</p>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">
                    {supplier.client.industry} • {supplier.client.country}
                  </p>
                </div>
                <Button variant="ghost" size="icon" asChild className="h-9 w-9 rounded-full hover:bg-white shadow-sm transition-transform hover:scale-110">
                  <Link to={`/clients/${supplier.client.id}`}>
                    <ExternalLink className="h-4 w-4 text-primary" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}

          <Card className={`shadow-sm border-none ring-1 ${supplier.client?.service_scenario === 'full_managed' ? 'ring-purple-100 bg-purple-50/50' : 'ring-blue-100 bg-blue-50/50'}`}>
            <CardHeader className="pb-3 border-b border-white/40">
              <CardTitle className={`flex items-center text-[10px] font-bold uppercase tracking-widest ${supplier.client?.service_scenario === 'full_managed' ? 'text-purple-600' : 'text-blue-600'}`}>
                <Zap className="h-3.5 w-3.5 mr-2" />
                Engagement
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-900">
                  {supplier.client?.service_scenario === 'full_managed' ? 'Full Managed' : 'Assisted'}
                </p>
                <p className={`text-[10px] font-medium leading-tight mt-0.5 ${supplier.client?.service_scenario === 'full_managed' ? 'text-purple-500' : 'text-blue-500'}`}>
                  {supplier.client?.service_scenario === 'full_managed' ? "Operated by the TPRM expert" : "Supervised by the client"}
                </p>
              </div>
              <div className={`p-2 rounded-xl ${supplier.client?.service_scenario === 'full_managed' ? 'bg-purple-100/50 text-purple-600' : 'bg-blue-100/50 text-blue-600'}`}>
                <Info size={16} />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Risk summary column */}
      <div className="space-y-6">
        <Card className="shadow-sm border-slate-200 overflow-hidden">
          <CardHeader className="pb-4 border-b bg-slate-50/50">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">Overall Risk Posture</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            {latestAssessment ? (
              <div className="space-y-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Overall Score</span>
                    <span className="text-3xl font-black text-slate-900 leading-none">{latestAssessment.overall_score || 0}%</span>
                  </div>
                  <div className="h-14 w-14 rounded-full border-4 border-emerald-500 border-t-emerald-100 flex items-center justify-center">
                    <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                  </div>
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-tighter mb-1">
                      <span className="text-slate-500">Risk score</span>
                      <span className="text-blue-600">{latestAssessment.overall_score || 0}%</span>
                    </div>
                    <Progress value={latestAssessment.overall_score || 0} className="h-1.5 bg-slate-100 [&>div]:bg-blue-500" />
                  </div>
                </div>
                <Badge className={`w-full py-2.5 justify-center text-[10px] font-black tracking-[0.2em] shadow-sm ${criticalityColors[latestAssessment.criticality_level || 'low'] || criticalityColors.low}`}>
                  CRITICALITY: {latestAssessment.criticality_level?.toUpperCase() || 'NOT ASSESSED'}
                </Badge>
              </div>
            ) : (
              <div className="text-center py-6">
                <div className="h-12 w-12 rounded-full bg-amber-50 flex items-center justify-center mx-auto mb-3">
                  <AlertTriangle className="h-6 w-6 text-amber-500" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">Audit Required</h4>
                <p className="text-[10px] text-slate-500 mt-2 px-4 leading-relaxed italic">
                  "This third party has not yet undergone a formal risk audit."
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {canManageEvaluation && (
          <div className="space-y-3">
            {latestAssessment ? (
              <Button
                variant="outline"
                className="w-full h-10 gap-3 border-dashed border-primary/30 hover:border-primary hover:bg-primary/5 text-primary text-xs font-bold"
                onClick={() => navigate(`/evaluate/${supplierId}?new=true`)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Start a new evaluation
              </Button>
            ) : (
              <Button
                className="w-full h-12 gap-3 shadow-lg shadow-primary/20"
                onClick={() => navigate(`/evaluate/${supplierId}?new=true`)}
              >
                <Play className="h-4 w-4" />
                Start the evaluation
              </Button>
            )}
          </div>
        )}

        {/* Score trend */}
        <Card className="shadow-sm border-slate-200">
          <CardHeader className="pb-3 border-b bg-slate-50/50">
            <CardTitle className="flex items-center text-xs font-bold uppercase tracking-wider text-slate-500">
              <TrendingUp className="h-4 w-4 mr-2" />
              Score trend
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {trendData.length < 2 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center gap-2">
                <TrendingUp className="h-7 w-7 text-muted-foreground/30" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {trendData.length === 0
                    ? 'No history available.'
                    : 'Only one evaluation — run another audit to see the trend.'}
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={trendData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid hsl(var(--border))' }}
                    formatter={(v: number, name: string) => [`${v}`, name]}
                  />
                  <Legend iconType="circle" iconSize={6} wrapperStyle={{ fontSize: 10 }} />
                  <Line type="monotone" dataKey="Inherent" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} />
                  <Line type="monotone" dataKey="Residual" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} strokeDasharray="4 2" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
