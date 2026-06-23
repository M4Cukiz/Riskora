import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Building2, Users, Shield, Bell, ChevronRight,
  Sparkles, X, CheckCircle2,
} from 'lucide-react';

const STEPS = [
  {
    number: 1,
    icon:   Building2,
    title:  'Create your first client',
    desc:   "Add the organization that mandates you to manage its third parties.",
    cta:    'Add a client',
    path:   '/clients',
    color:  'text-blue-600',
    bg:     'bg-blue-50',
    ring:   'ring-blue-200',
  },
  {
    number: 2,
    icon:   Users,
    title:  'Register a supplier',
    desc:   "Add a third party to assess — the OSINT agent will automatically collect public data.",
    cta:    'Add a supplier',
    path:   '/suppliers/new',
    color:  'text-purple-600',
    bg:     'bg-purple-50',
    ring:   'ring-purple-200',
  },
  {
    number: 3,
    icon:   Shield,
    title:  'Launch a TPRM assessment',
    desc:   'Assess the supplier\'s cyber, compliance, and operational risk.',
    cta:    'View suppliers',
    path:   '/suppliers',
    color:  'text-emerald-600',
    bg:     'bg-emerald-50',
    ring:   'ring-emerald-200',
  },
  {
    number: 4,
    icon:   Bell,
    title:  'Activate continuous monitoring',
    desc:   'Adverse-media alerts and scheduled reassessments trigger automatically.',
    cta:    'View reports',
    path:   '/reports',
    color:  'text-orange-600',
    bg:     'bg-orange-50',
    ring:   'ring-orange-200',
  },
];

const DISMISS_KEY = 'consultant_onboarding_dismissed';

interface Props {
  clientCount:   number;
  supplierCount: number;
}

export function ConsultantOnboardingBanner({ clientCount, supplierCount }: Props) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(DISMISS_KEY) === 'true',
  );

  // Only show when there are no clients yet
  if (dismissed || clientCount > 0) return null;

  const completedStep = supplierCount > 0 ? 2 : clientCount > 0 ? 1 : 0;

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, 'true');
    setDismissed(true);
  };

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-purple-50/30 shadow-sm">
      <CardContent className="p-6">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Welcome to Riskora</h2>
              <p className="text-sm text-muted-foreground">Follow these 4 steps to start your first TPRM program.</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
            onClick={handleDismiss}
            title="Hide"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Steps */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((step, idx) => {
            const Icon      = step.icon;
            const isDone    = idx < completedStep;
            const isActive  = idx === completedStep;

            return (
              <div
                key={step.number}
                className={`relative rounded-xl p-4 ring-1 transition-all ${
                  isDone
                    ? 'bg-white ring-green-200 opacity-75'
                    : isActive
                      ? `${step.bg} ${step.ring} shadow-sm`
                      : 'bg-white ring-slate-100 opacity-50'
                }`}
              >
                {/* Step number / done indicator */}
                <div className="flex items-center justify-between mb-3">
                  <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    isDone
                      ? 'bg-green-100 text-green-600'
                      : isActive
                        ? `${step.bg} ${step.color}`
                        : 'bg-slate-100 text-slate-400'
                  }`}>
                    {isDone ? <CheckCircle2 className="h-4 w-4" /> : step.number}
                  </div>
                  {isActive && (
                    <Badge className="text-[10px] bg-primary/10 text-primary border-none font-bold">
                      In Progress
                    </Badge>
                  )}
                </div>

                <div className={`p-2 rounded-lg w-fit mb-3 ${isDone ? 'bg-green-50' : step.bg}`}>
                  <Icon className={`h-4 w-4 ${isDone ? 'text-green-500' : step.color}`} />
                </div>

                <h3 className="text-sm font-bold text-slate-900 mb-1 leading-tight">{step.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed mb-4">{step.desc}</p>

                {isActive && (
                  <Button
                    size="sm"
                    className="w-full gap-1.5 h-8 text-xs"
                    onClick={() => navigate(step.path)}
                  >
                    {step.cta}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {/* Progress bar */}
        <div className="mt-5 space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{completedStep} / {STEPS.length} steps completed</span>
            <button
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
              onClick={handleDismiss}
            >
              Hide this guide
            </button>
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${(completedStep / STEPS.length) * 100}%` }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
