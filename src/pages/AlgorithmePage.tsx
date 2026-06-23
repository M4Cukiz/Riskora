import React, { useState, useEffect, useRef } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Building2, Lock, Cpu, Package, Scale,
  FileText, Search, AlertTriangle, BarChart3,
  Layers, ArrowRight, ChevronRight, Zap,
  Shield, TrendingDown, Activity, CheckCircle,
} from 'lucide-react';

// ─── TOC SECTIONS ─────────────────────────────────────────────────────────────
const SECTIONS = [
  { id: 'architecture', label: 'Overall architecture' },
  { id: 'pillars', label: 'The 4 pillars' },
  { id: 'criticality', label: 'Criticality score' },
  { id: 'intelligence', label: "Intelligence mechanisms" },
  { id: 'levels', label: 'Risk levels' },
  { id: 'residual', label: 'Residual risk' },
];

// ─── WEIGHT BAR ───────────────────────────────────────────────────────────────
const PCT_WIDTH: Record<number, string> = {
  10: 'w-[10%]', 15: 'w-[15%]', 20: 'w-[20%]', 25: 'w-[25%]',
  30: 'w-[30%]', 35: 'w-[35%]', 40: 'w-[40%]', 45: 'w-[45%]',
  50: 'w-[50%]', 60: 'w-[60%]', 70: 'w-[70%]', 80: 'w-[80%]', 100: 'w-full',
};

function WeightBar({ pct, color = 'bg-primary' }: { pct: number; color?: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} ${PCT_WIDTH[pct] ?? 'w-0'}`} />
      </div>
      <span className="text-xs font-bold w-8 text-right">{pct}%</span>
    </div>
  );
}

// ─── FORMULA BLOCK ────────────────────────────────────────────────────────────
function Formula({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-slate-950 rounded-xl px-5 py-4 font-mono text-sm leading-7 overflow-x-auto">
      {children}
    </div>
  );
}
function FVar({ c, children }: { c: string; children: React.ReactNode }) {
  const cls: Record<string, string> = {
    blue: 'text-sky-400', orange: 'text-orange-400', green: 'text-emerald-400',
    red: 'text-red-400', yellow: 'text-yellow-300', white: 'text-slate-100',
    gray: 'text-slate-400', purple: 'text-purple-400',
  };
  return <span className={cls[c] ?? 'text-slate-100'}>{children}</span>;
}

// ─── SECTION WRAPPER ──────────────────────────────────────────────────────────
function Section({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-5">
      {children}
    </section>
  );
}

function SectionTitle({ icon: Icon, title, subtitle, color = 'text-primary' }: {
  icon: React.ElementType; title: string; subtitle?: string; color?: string;
}) {
  return (
    <div className="flex items-start gap-3 pb-1 border-b">
      <div className={`p-2 rounded-lg bg-muted shrink-0 ${color}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {subtitle && <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

// ─── LEVEL BADGE ──────────────────────────────────────────────────────────────
const LEVEL_STYLES: Record<string, { bg: string; text: string; border: string; label: string }> = {
  critical: { bg: 'bg-red-50',    text: 'text-red-700',    border: 'border-red-200',    label: 'Critical' },
  high:     { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200', label: 'High'    },
  medium:   { bg: 'bg-amber-50',  text: 'text-amber-700',  border: 'border-amber-200',  label: 'Medium'  },
  low:      { bg: 'bg-green-50',  text: 'text-green-700',  border: 'border-green-200',  label: 'Low'     },
};

function LevelChip({ level }: { level: string }) {
  const s = LEVEL_STYLES[level] ?? LEVEL_STYLES.medium;
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${s.bg} ${s.text} ${s.border}`}>{s.label}</span>;
}

// ─── PILLAR CARD ──────────────────────────────────────────────────────────────
function PillarCard({
  num, icon: Icon, title, description, formula, weights, accent,
}: {
  num: number; icon: React.ElementType; title: string; description: string;
  formula: string; weights: { default: number; it: number; nonit: number };
  accent: string;
}) {
  return (
    <div className={`rounded-xl border-l-4 ${accent} bg-muted/20 p-5 space-y-4`}>
      <div className="flex items-start gap-3">
        <div className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm">
          {num}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
            <h3 className="font-semibold text-sm">{title}</h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="bg-background rounded-lg px-3 py-2 font-mono text-xs text-muted-foreground">
        {formula}
      </div>

      <div className="space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Weight by sector</p>
        {([['Default', weights.default], ['IT', weights.it], ['Non-IT', weights.nonit]] as [string, number][]).map(([label, val]) => (
          <div key={label} className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground w-12">{label}</span>
            <WeightBar pct={val} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── CRITICALITY DIMENSION ────────────────────────────────────────────────────
function DimCard({
  icon: Icon, title, itW, defaultW, nonitW, criteria, colorClass,
}: {
  icon: React.ElementType; title: string; itW: number; defaultW: number; nonitW: number;
  criteria: { label: string; max: string }[]; colorClass: string;
}) {
  return (
    <div className="rounded-xl border bg-background p-4 space-y-3">
      <div className="flex items-center gap-2">
        <div className={`p-1.5 rounded-lg ${colorClass}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        <h4 className="font-semibold text-sm">{title}</h4>
      </div>
      <div className="space-y-1">
        {([['IT', itW], ['Default', defaultW], ['Non-IT', nonitW]] as [string, number][]).map(([l, v]) => (
          <div key={l} className="flex items-center gap-1.5">
            <span className="text-[10px] text-muted-foreground w-10">{l}</span>
            <WeightBar pct={v} color={colorClass.includes('blue') ? 'bg-blue-500' : colorClass.includes('red') ? 'bg-red-500' : colorClass.includes('yellow') ? 'bg-yellow-500' : colorClass.includes('orange') ? 'bg-orange-500' : 'bg-green-500'} />
          </div>
        ))}
      </div>
      <div className="border-t pt-2 space-y-1">
        {criteria.map((c) => (
          <div key={c.label} className="flex justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{c.label}</span>
            <span className="font-medium text-right shrink-0">{c.max}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── INTELLIGENCE BLOCK ───────────────────────────────────────────────────────
function IntelBlock({ icon: Icon, title, description, children, color = 'bg-primary/10 text-primary' }: {
  icon: React.ElementType; title: string; description: string;
  children?: React.ReactNode; color?: string;
}) {
  return (
    <div className="rounded-xl border p-5 space-y-3">
      <div className="flex items-start gap-3">
        <div className={`p-2 rounded-lg shrink-0 ${color}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAGE
// ═══════════════════════════════════════════════════════════════════════════════
export default function AlgorithmePage() {
  const [active, setActive] = useState('architecture');
  const contentRef = useRef<HTMLDivElement>(null);

  // Scrollspy
  useEffect(() => {
    const handler = () => {
      const offset = 80;
      for (const s of [...SECTIONS].reverse()) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= offset) {
          setActive(s.id);
          return;
        }
      }
      setActive(SECTIONS[0].id);
    };
    const scroller = contentRef.current?.closest('[data-radix-scroll-area-viewport]') ?? window;
    scroller.addEventListener('scroll', handler, { passive: true });
    return () => scroller.removeEventListener('scroll', handler);
  }, []);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <MainLayout>
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-6">
        <div className="flex gap-8 items-start">

          {/* ── STICKY TOC ──────────────────────────────────────────────── */}
          <aside className="hidden xl:block w-48 shrink-0 sticky top-6 space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3 px-2">
              Contents
            </p>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollTo(s.id)}
                className={`w-full text-left text-xs px-2 py-1.5 rounded transition-colors ${
                  active === s.id
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </aside>

          {/* ── MAIN CONTENT ────────────────────────────────────────────── */}
          <div ref={contentRef} className="flex-1 min-w-0 space-y-14">

            {/* HERO */}
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                <BarChart3 className="h-3.5 w-3.5" />
                TPRM scoring algorithm — Riskora
              </div>
              <h1 className="text-3xl font-bold tracking-tight">
                How Riskora calculates supplier risk
              </h1>
              <p className="text-muted-foreground text-base leading-relaxed max-w-2xl">
                The algorithm combines four independent pillars into a single composite score (0–100),
                automatically adapted to the supplier's sector. Each pillar measures a
                complementary dimension of third-party risk.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  '4 scoring pillars', '5 criticality dimensions',
                  'Adaptive IT / Non-IT weights', 'Cross-amplification',
                  'Confidence score', 'Residual risk',
                ].map((tag) => (
                  <Badge key={tag} variant="secondary" className="font-normal">{tag}</Badge>
                ))}
              </div>
            </div>

            {/* ── SECTION 1: ARCHITECTURE ─────────────────────────────── */}
            <Section id="architecture">
              <SectionTitle icon={Layers} title="Overall architecture" subtitle="The 4 pillars that feed the composite score" />

              {/* Architecture diagram */}
              <div className="rounded-2xl border bg-muted/20 p-6">
                <div className="flex flex-col md:flex-row items-stretch gap-4">
                  {/* Piliers */}
                  <div className="flex flex-col gap-3 flex-1">
                    {[
                      { icon: FileText,      label: 'Questionnaire maturity', pct: 35, color: 'border-blue-400   bg-blue-50   text-blue-700' },
                      { icon: AlertTriangle, label: 'Criticality exposure',    pct: 30, color: 'border-orange-400 bg-orange-50 text-orange-700' },
                      { icon: FileText,      label: 'Document compliance', pct: 15, color: 'border-green-400  bg-green-50  text-green-700' },
                      { icon: Search,        label: 'Sanctions & Intelligence',pct: 20, color: 'border-purple-400 bg-purple-50 text-purple-700' },
                    ].map(({ icon: Icon, label, pct, color }) => (
                      <div key={label} className={`flex items-center gap-3 rounded-lg border-l-4 px-4 py-2.5 ${color}`}>
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="text-sm font-medium flex-1">{label}</span>
                        <span className="text-sm font-bold">{pct}%</span>
                      </div>
                    ))}
                  </div>

                  {/* Arrow */}
                  <div className="hidden md:flex flex-col items-center justify-center px-2">
                    <div className="flex flex-col items-center gap-1">
                      {[0,1,2,3].map((i) => (
                        <div key={i} className="flex items-center">
                          <div className="w-8 h-px bg-border" />
                          <ChevronRight className="h-4 w-4 text-muted-foreground -ml-1" />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Composite box */}
                  <div className="flex flex-col items-center justify-center rounded-xl border-2 border-primary bg-primary/5 px-8 py-6 min-w-[160px]">
                    <BarChart3 className="h-8 w-8 text-primary mb-2" />
                    <div className="text-2xl font-bold text-primary">0 – 100</div>
                    <div className="text-xs font-semibold mt-1">Composite score</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 text-center">Σ (score × weight)</div>
                    <div className="mt-3 flex flex-wrap gap-1 justify-center">
                      <LevelChip level="low" />
                      <LevelChip level="medium" />
                      <LevelChip level="high" />
                      <LevelChip level="critical" />
                    </div>
                  </div>
                </div>

                {/* Formula */}
                <div className="mt-5">
                  <Formula>
                    <FVar c="blue">Score<sub>questionnaire</sub></FVar> × W₁ +{' '}
                    <FVar c="orange">Score<sub>criticality</sub></FVar> × W₂ +{' '}
                    <FVar c="green">Score<sub>documents</sub></FVar> × W₃ +{' '}
                    <FVar c="purple">Score<sub>sanctions</sub></FVar> × W₄{' '}
                    <FVar c="gray">{'  // W₁+W₂+W₃+W₄ = 100%'}</FVar>
                    <br />
                    <FVar c="gray">{'// With adaptive weights by sector (IT / Non-IT)'}</FVar>
                  </Formula>
                </div>
              </div>

              {/* Sector adaptation overview */}
              <div className="rounded-xl border overflow-hidden">
                <div className="grid grid-cols-4 bg-muted/60 px-4 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  <span>Pillar</span><span className="text-center">Default</span><span className="text-center text-blue-600">IT</span><span className="text-center text-amber-600">Non-IT</span>
                </div>
                {[
                  { label: 'Questionnaire maturity', d: 35, it: 40, n: 30 },
                  { label: 'Criticality exposure',    d: 30, it: 25, n: 30 },
                  { label: 'Document compliance', d: 15, it: 15, n: 20 },
                  { label: 'Sanctions & Intelligence',d: 20, it: 20, n: 20 },
                ].map((row, i) => (
                  <div key={row.label} className={`grid grid-cols-4 px-4 py-2.5 text-sm items-center ${i % 2 === 0 ? '' : 'bg-muted/20'}`}>
                    <span className="font-medium">{row.label}</span>
                    <span className="text-center text-muted-foreground">{row.d}%</span>
                    <span className="text-center text-blue-600 font-semibold">{row.it}%</span>
                    <span className="text-center text-amber-600 font-semibold">{row.n}%</span>
                  </div>
                ))}
              </div>
            </Section>

            {/* ── SECTION 2: PILLARS ──────────────────────────────────── */}
            <Section id="pillars">
              <SectionTitle icon={Activity} title="The 4 pillars of the composite score" subtitle="Each pillar measures an independent facet of supplier risk" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <PillarCard
                  num={1} icon={FileText} title="Questionnaire maturity"
                  description="Assesses the security and compliance controls declared by the supplier. Each question is weighted by a risk index (1–5). A partial response rate triggers a progressive penalty."
                  formula="score = (Σ answers × weight_q) / max_possible × completion_penalty"
                  weights={{ default: 35, it: 40, nonit: 30 }}
                  accent="border-l-blue-500"
                />
                <PillarCard
                  num={2} icon={AlertTriangle} title="Criticality exposure"
                  description="Measures risk exposure derived from the criticality score calculated across 5 dimensions. The raw criticality score (0–100) is inverted: a highly critical supplier gets a low exposure score."
                  formula="exposure = 100 − raw_criticality_score"
                  weights={{ default: 30, it: 25, nonit: 30 }}
                  accent="border-l-orange-500"
                />
                <PillarCard
                  num={3} icon={FileText} title="Document compliance"
                  description="Checks the collection of contractual and compliance documents. Mandatory documents account for 80% of the score. A bonus of up to 10 pts rewards verification and authentication."
                  formula="score = (mandatory_docs × 80%) + (optional_docs × 20%) + verification_bonus"
                  weights={{ default: 15, it: 15, nonit: 20 }}
                  accent="border-l-green-500"
                />
                <PillarCard
                  num={4} icon={Search} title="Sanctions & Intelligence"
                  description="Incorporates the result of sanctions screening (OFAC, EU, UN…). A critical match forces the composite score to ≤ 10/100. The absence of screening applies an unfavorable neutral score of 40/100."
                  formula="score = screening_result  |  if critical_match → final_score ≤ 10"
                  weights={{ default: 20, it: 20, nonit: 20 }}
                  accent="border-l-purple-500"
                />
              </div>

              {/* Questionnaire scoring detail */}
              <div className="rounded-xl border p-5 space-y-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  Detail: questionnaire scoring
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { type: 'Boolean (yes/no)', rule: 'Yes = 100% of points · No = 0 pt (critical question → finding)', icon: '☑' },
                    { type: 'Single choice', rule: 'Option.riskScore set → (100 − riskScore)/100 × max · Otherwise: position in the list', icon: '⊙' },
                    { type: 'Multiple choice', rule: 'Points ∝ number of controls selected / total options', icon: '☰' },
                    { type: 'Text / Date', rule: 'Any non-empty answer = 60% of points (partial credit)', icon: '✏' },
                  ].map((item) => (
                    <div key={item.type} className="bg-muted/30 rounded-lg p-3 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-base">{item.icon}</span>
                        <span className="text-sm font-semibold">{item.type}</span>
                      </div>
                      <p className="text-xs text-muted-foreground pl-6">{item.rule}</p>
                    </div>
                  ))}
                </div>
                <Formula>
                  <FVar c="gray">{'// Penalty for incomplete questionnaire (steeper penalty)'}</FVar>
                  <br />
                  <FVar c="blue">response_rate</FVar> = answers_given / applicable_questions
                  <br />
                  <FVar c="orange">penalty</FVar> = 1 − 0.5 × (1 − <FVar c="blue">response_rate</FVar>)
                  <br />
                  <FVar c="green">final_score</FVar> = raw_score × <FVar c="orange">penalty</FVar>
                  <br />
                  <FVar c="gray">{'// rate=100% → ×1.0 · rate=50% → ×0.75 · rate=0% → ×0.50'}</FVar>
                </Formula>
              </div>
            </Section>

            {/* ── SECTION 3: CRITICALITY ──────────────────────────────── */}
            <Section id="criticality">
              <SectionTitle icon={AlertTriangle} title="Criticality score — 5 dimensions" subtitle="Calculated before feeding the Exposure pillar. The higher the score, the riskier the supplier." color="text-orange-600" />

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <DimCard
                  icon={Building2} title="Business impact" colorClass="bg-red-100 text-red-700"
                  itW={20} defaultW={25} nonitW={30}
                  criteria={[
                    { label: 'Essential to continuity', max: '+30 pts' },
                    { label: "Interruption impact (total → minor)", max: 'up to 30 pts' },
                    { label: 'Financial impact (critical → low)', max: 'up to 25 pts' },
                    { label: 'Revenue dependency (>50% / >25%)', max: 'up to 15 pts' },
                  ]}
                />
                <DimCard
                  icon={Lock} title="Data access" colorClass="bg-blue-100 text-blue-700"
                  itW={30} defaultW={25} nonitW={15}
                  criteria={[
                    { label: 'Health / financial / personal data', max: 'up to 33 pts' },
                    { label: 'Financial data (transactions, payroll)', max: 'up to 25 pts' },
                    { label: 'IP / trade secrets', max: 'up to 26 pts' },
                    { label: 'Cross-border transfer / unknown location', max: 'up to 20 pts' },
                  ]}
                />
                <DimCard
                  icon={Cpu} title="System access" colorClass="bg-yellow-100 text-yellow-800"
                  itW={20} defaultW={15} nonitW={10}
                  criteria={[
                    { label: 'LAN network access / dedicated link', max: 'up to 25 pts' },
                    { label: 'Full / restricted VPN', max: 'up to 25 pts' },
                    { label: 'DB, ERP, API integration', max: 'up to 25 pts' },
                    { label: 'Admin access + production systems', max: 'up to 25 pts' },
                  ]}
                />
                <DimCard
                  icon={Package} title="Operational dependency" colorClass="bg-orange-100 text-orange-700"
                  itW={15} defaultW={20} nonitW={25}
                  criteria={[
                    { label: 'Single supplier (single-sourced)', max: '+30 pts' },
                    { label: 'Alternatives (0 / 1 / ≤3 / >3)', max: 'up to 25 pts' },
                    { label: 'Replacement lead time (>6 months, 3–6 mo…)', max: 'up to 25 pts' },
                    { label: 'Complexity + contractual clauses', max: 'up to 20 pts' },
                  ]}
                />
                <DimCard
                  icon={Scale} title="Regulatory compliance" colorClass="bg-green-100 text-green-800"
                  itW={15} defaultW={15} nonitW={20}
                  criteria={[
                    { label: 'GDPR, PCI-DSS, HIPAA, SOX (×10 pts/reg.)', max: 'up to 40 pts' },
                    { label: 'Missing / unverified certifications', max: 'up to 20 pts' },
                    { label: 'Legal impact in case of incident', max: 'up to 25 pts' },
                    { label: 'No audit rights in the contract', max: '+15 pts' },
                  ]}
                />
                {/* Criticality formula card */}
                <div className="rounded-xl border bg-muted/20 p-4 space-y-3 flex flex-col justify-between">
                  <div>
                    <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-primary" />
                      Aggregation formula
                    </h4>
                    <Formula>
                      <FVar c="blue">S</FVar> = Σ (dim<sub>i</sub> × w<sub>i</sub>)
                      <br />
                      <FVar c="orange">n</FVar> = dims with score ≥ 70
                      <br />
                      <FVar c="green">amp</FVar> = 1 + max(0, <FVar c="orange">n</FVar>−1) × 0.07
                      <br />
                      <FVar c="yellow">criticality</FVar> = min(100, <FVar c="blue">S</FVar> × <FVar c="green">amp</FVar>)
                    </Formula>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The cross-amplification detailed below penalizes multi-risk profiles.
                  </p>
                </div>
              </div>
            </Section>

            {/* ── SECTION 4: INTELLIGENCE ─────────────────────────────── */}
            <Section id="intelligence">
              <SectionTitle icon={Zap} title="Intelligence mechanisms" subtitle="What sets the algorithm apart from a simple weighted sum" color="text-yellow-600" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Adaptive weights */}
                <IntelBlock
                  icon={Layers} title="Adaptive weights by sector"
                  description="The algorithm recognizes that the cyber risk of a SaaS provider isn't comparable to the operational dependency of a logistics company. Weights recalibrate automatically based on the declared sector."
                  color="bg-blue-100 text-blue-700"
                >
                  <div className="rounded-lg overflow-hidden border text-xs">
                    <div className="grid grid-cols-3 bg-muted/60 px-3 py-1.5 font-semibold text-muted-foreground">
                      <span>Dimension</span><span className="text-center text-blue-600">IT</span><span className="text-center text-amber-600">Non-IT</span>
                    </div>
                    {[
                      ['Data access', '30%', '15%'],
                      ['System access', '20%', '10%'],
                      ['Business impact', '20%', '30%'],
                      ['Operational dep.', '15%', '25%'],
                      ['Regulatory compliance', '15%', '20%'],
                    ].map(([d, it, n]) => (
                      <div key={d} className="grid grid-cols-3 px-3 py-1.5 border-t">
                        <span className="text-muted-foreground">{d}</span>
                        <span className="text-center font-semibold text-blue-600">{it}</span>
                        <span className="text-center font-semibold text-amber-600">{n}</span>
                      </div>
                    ))}
                  </div>
                </IntelBlock>

                {/* Cross-dimension amplification */}
                <IntelBlock
                  icon={TrendingDown} title="Cross-risk amplification"
                  description="A supplier that combines several high-risk dimensions is inherently more dangerous than the simple sum of the scores. The algorithm applies an increasing multiplier for each additional high dimension (score ≥ 70)."
                  color="bg-orange-100 text-orange-700"
                >
                  <div className="grid grid-cols-5 gap-1.5">
                    {[
                      { n: 0, mult: '×1.00', cls: 'bg-green-50 border-green-200 text-green-700' },
                      { n: 1, mult: '×1.00', cls: 'bg-green-50 border-green-200 text-green-700' },
                      { n: 2, mult: '×1.07', cls: 'bg-yellow-50 border-yellow-200 text-yellow-700' },
                      { n: 3, mult: '×1.14', cls: 'bg-orange-50 border-orange-200 text-orange-700' },
                      { n: 4, mult: '×1.21', cls: 'bg-red-50 border-red-200 text-red-700' },
                    ].map(({ n, mult, cls }) => (
                      <div key={n} className={`rounded-lg border text-center py-2 px-1 ${cls}`}>
                        <div className="text-[10px] text-muted-foreground">{n} dim. ≥ 70</div>
                        <div className="font-bold text-xs mt-0.5">{mult}</div>
                      </div>
                    ))}
                  </div>
                  <Formula>
                    <FVar c="orange">multiplier</FVar> = 1 + max(0, nb_high_dims − 1) × 0.07
                  </Formula>
                </IntelBlock>

                {/* Soft-cap */}
                <IntelBlock
                  icon={Shield} title="Soft-cap function (anti-compression)"
                  description="Without a soft cap, very different profiles could all reach 100. The soft-cap function maintains linear progression below 70, then slows asymptotically toward 100 beyond that."
                  color="bg-purple-100 text-purple-700"
                >
                  <Formula>
                    <FVar c="gray">{'// Raw ≤ 70: linear'}</FVar>
                    <br />
                    <FVar c="green">if</FVar> raw ≤ 70 → softCap = raw
                    <br />
                    <FVar c="gray">{'// Raw > 70: asymptotic'}</FVar>
                    <br />
                    <FVar c="green">else</FVar> → 70 + 30 × (1 − e<sup>−(raw−70)/30</sup>)
                  </Formula>
                  <div className="flex flex-wrap gap-2">
                    {[[50,50],[70,70],[85,81],[100,91],[120,96]].map(([raw,soft]) => (
                      <div key={raw} className="bg-muted/40 rounded px-2.5 py-1 text-center">
                        <div className="text-[10px] text-muted-foreground">raw {raw}</div>
                        <div className="text-sm font-bold">→ {soft}</div>
                      </div>
                    ))}
                  </div>
                </IntelBlock>

                {/* Confidence score */}
                <IntelBlock
                  icon={CheckCircle} title="Confidence score"
                  description="An independent reliability score (0–100) indicates whether the data collected is sufficient for the composite score to be interpretable. A high but unreliable score is flagged explicitly."
                  color="bg-green-100 text-green-700"
                >
                  <div className="space-y-2">
                    {[
                      { label: 'Questionnaire completed', max: 40, note: 'response_rate × 40 pts' },
                      { label: 'Criticality assessed', max: 25, note: '25 pts if assessment present' },
                      { label: 'Documents verified', max: 20, note: 'verif_rate × 20 pts' },
                      { label: 'Sanctions screening', max: 15, note: '15 pts if performed' },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-2 text-xs">
                        <span className="text-muted-foreground flex-1">{item.label}</span>
                        <span className="font-bold text-primary shrink-0">+{item.max} pts</span>
                        <span className="text-muted-foreground text-[10px] hidden sm:block">{item.note}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[['≥ 80', 'High', 'bg-green-100 text-green-700'], ['60–79', 'Medium', 'bg-yellow-100 text-yellow-700'], ['40–59', 'Low', 'bg-orange-100 text-orange-700'], ['< 40', 'Very low', 'bg-red-100 text-red-700']].map(([range, label, cls]) => (
                      <span key={range} className={`px-2 py-0.5 rounded text-xs font-medium ${cls}`}>{label} ({range})</span>
                    ))}
                  </div>
                </IntelBlock>
              </div>

              {/* Missing data penalty detail */}
              <Card>
                <CardContent className="pt-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-2">
                      <p className="text-sm font-semibold">Absence of data ≠ absence of risk</p>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        The algorithm treats the absence of sanctions screening as a moderate risk (score 40/100) rather than a safe situation.
                        Similarly, an incomplete questionnaire penalizes the maturity score by up to 50% of its maximum value.
                        This principle prevents a supplier from getting a good score simply by providing no information.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Section>

            {/* ── SECTION 5: RISK LEVELS ──────────────────────────────── */}
            <Section id="levels">
              <SectionTitle icon={BarChart3} title="Risk levels" subtitle="Two score scales — criticality measures danger, the composite measures maturity" />

              {/* Dual scale explanation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border p-4 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-orange-500" />
                    Criticality score (0–100)
                    <span className="text-xs text-muted-foreground font-normal">· higher = riskier</span>
                  </h3>
                  <div className="h-3 rounded-full overflow-hidden bg-gradient-to-r from-green-400 via-yellow-400 via-orange-400 to-red-500" />
                  <div className="grid grid-cols-4 text-[10px] text-center text-muted-foreground">
                    <span>0<br />Low</span><span>25</span><span>50</span><span className="text-right">75–100<br />Critical</span>
                  </div>
                </div>
                <div className="rounded-xl border p-4 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Shield className="h-4 w-4 text-green-500" />
                    Composite score (0–100)
                    <span className="text-xs text-muted-foreground font-normal">· higher = safer</span>
                  </h3>
                  <div className="h-3 rounded-full overflow-hidden bg-gradient-to-r from-red-500 via-orange-400 via-yellow-400 to-green-400" />
                  <div className="grid grid-cols-4 text-[10px] text-center text-muted-foreground">
                    <span>0<br />Critical</span><span>40</span><span>60</span><span className="text-right">80–100<br />Low</span>
                  </div>
                </div>
              </div>

              {/* Level table */}
              <div className="space-y-3">
                {[
                  {
                    level: 'critical', composite: '< 40', criticality: '≥ 75',
                    frequency: 'Monthly', approval: 'Executive management',
                    actions: ['Immediate full security audit', 'Exit plan to be drawn up and tested', 'Mandatory monthly KPI tracking'],
                  },
                  {
                    level: 'high', composite: '40 – 59', criticality: '50 – 74',
                    frequency: 'Quarterly', approval: 'Risk management',
                    actions: ['In-depth assessment every 6 months', 'Quarterly security reports', 'Mitigation plan within 30 days'],
                  },
                  {
                    level: 'medium', composite: '60 – 79', criticality: '25 – 49',
                    frequency: 'Semi-annual', approval: 'Manager',
                    actions: ['Annual assessment recommended', 'Documentation to be maintained', 'Mitigation plan within 90 days'],
                  },
                  {
                    level: 'low', composite: '≥ 80', criticality: '< 25',
                    frequency: 'Annual', approval: 'Project team',
                    actions: ['Annual monitoring sufficient', 'Maintain standard controls'],
                  },
                ].map((row) => {
                  const s = LEVEL_STYLES[row.level];
                  return (
                    <div key={row.level} className={`rounded-xl border p-4 ${s.bg} ${s.border}`}>
                      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                        <div className="shrink-0">
                          <LevelChip level={row.level} />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 text-sm">
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Composite score</p>
                            <p className={`font-bold ${s.text}`}>{row.composite}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Criticality score</p>
                            <p className={`font-bold ${s.text}`}>{row.criticality}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Review</p>
                            <p className="font-semibold">{row.frequency}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Approval</p>
                            <p className="font-semibold">{row.approval}</p>
                          </div>
                          <div className="col-span-2 sm:col-span-4">
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Required actions</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                              {row.actions.map((a) => (
                                <div key={a} className="flex items-start gap-1.5 text-xs">
                                  <ArrowRight className={`h-3 w-3 mt-0.5 shrink-0 ${s.text}`} />
                                  <span>{a}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>

            {/* ── SECTION 6: RESIDUAL ─────────────────────────────────── */}
            <Section id="residual">
              <SectionTitle icon={TrendingDown} title="Residual risk & reassessment" subtitle="How remediation actions improve the risk position" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    The <strong>residual risk</strong> is calculated from the initial composite score (inherent risk)
                    taking into account resolved remediation actions. Critical and high actions carry
                    double weight in this calculation.
                  </p>
                  <Formula>
                    <FVar c="blue">rate</FVar> = (critical×2 + others) / (total_critical×2 + total_others)
                    <br />
                    <FVar c="orange">gain</FVar> = min(30, 30 × √<FVar c="blue">rate</FVar>)
                    <br />
                    <FVar c="green">residual_score</FVar> = min(100, inherent_score + <FVar c="orange">gain</FVar>)
                    <br />
                    <FVar c="gray">{'// max gain: +30 pts · √ curve = diminishing returns'}</FVar>
                  </Formula>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: 'Maximum gain', val: '+30 pts', note: 'all actions resolved' },
                      { label: 'Critical priority', val: '×2', note: 'double weight' },
                      { label: 'Curve', val: '√ rate', note: 'diminishing returns' },
                    ].map(({ label, val, note }) => (
                      <div key={label} className="bg-muted/30 rounded-lg p-3">
                        <div className="text-[10px] text-muted-foreground">{label}</div>
                        <div className="text-lg font-bold text-primary my-0.5">{val}</div>
                        <div className="text-[10px] text-muted-foreground">{note}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Re-evaluation triggers */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Reassessment triggers</h3>
                  {[
                    { trigger: 'Assessment expiration', desc: 'Based on the frequency set by the risk level (monthly → annual)', icon: '🔄' },
                    { trigger: 'Scope change', desc: 'New service, added access, supplier merger / acquisition', icon: '📋' },
                    { trigger: 'Security incident', desc: 'Breach, sanctions alert, observed contractual failure', icon: '⚠️' },
                    { trigger: 'Contract renewal', desc: 'Every major renewal triggers a full assessment', icon: '📄' },
                  ].map(({ trigger, desc, icon }) => (
                    <div key={trigger} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 border">
                      <span className="text-xl shrink-0 leading-none mt-0.5">{icon}</span>
                      <div>
                        <p className="text-sm font-medium">{trigger}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Section>

          </div>
        </div>
      </div>
    </MainLayout>
  );
}
