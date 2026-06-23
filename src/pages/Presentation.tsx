import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Shield, Users, Search, FileText, BarChart3, CheckCircle, ArrowRight,
  Building2, Lock, Zap, Globe, ChevronRight, Star, AlertTriangle,
  ClipboardCheck, TrendingUp, Bell, Eye, Layers, Mail
} from "lucide-react";
import { Link } from "react-router-dom";
import { SEO } from "@/components/SEO";

/* ─── tiny inline components ─────────────────────────────────────────────── */

function NavBar() {
  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200/60">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="Riskora" className="h-9 w-9 object-contain" />
          <span className="text-xl font-bold">
            <span className="text-[#1a5276]">Risk</span>
            <span className="text-[#48c9b0]">ora</span>
          </span>
        </div>
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
          <a href="#features" className="hover:text-slate-900 transition-colors">Features</a>
          <a href="#how" className="hover:text-slate-900 transition-colors">How It Works</a>
          <a href="#pricing" className="hover:text-slate-900 transition-colors">Pricing</a>
          <Link to="/methode" className="hover:text-slate-900 transition-colors">Methodology</Link>
          <Link to="/documentation" className="hover:text-slate-900 transition-colors">Documentation</Link>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/portal">
            <Button variant="outline" size="sm">Request Access</Button>
          </Link>
          <Link to="/auth">
            <Button size="sm" className="bg-[#1a5276] hover:bg-[#154360] text-white">
              Sign In
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Fake mini dashboard card used inside the platform mockup */
function MiniStatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-100 p-3 shadow-sm">
      <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wide">{label}</p>
      <p className={`text-xl font-bold mt-0.5 ${color}`}>{value}</p>
    </div>
  );
}

/** Simulated risk score ring */
function RiskRing({ score, color }: { score: number; color: string }) {
  const r = 20;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56">
      <circle cx="28" cy="28" r={r} fill="none" stroke="#f1f5f9" strokeWidth="6" />
      <circle cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth="6"
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
        transform="rotate(-90 28 28)" />
      <text x="28" y="33" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e293b">{score}</text>
    </svg>
  );
}

/** Platform UI mockup shown in the hero */
function DashboardMockup() {
  return (
    <div className="relative w-full max-w-2xl mx-auto">
      {/* glow */}
      <div className="absolute inset-0 bg-gradient-to-br from-blue-400/20 to-teal-400/20 rounded-3xl blur-3xl scale-110" />

      <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* top bar */}
        <div className="h-8 bg-slate-100 flex items-center px-4 gap-1.5 border-b border-slate-200">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
          <span className="ml-3 text-[10px] text-slate-400 font-mono">app.riskora.com/dashboard</span>
        </div>

        <div className="flex h-72">
          {/* sidebar */}
          <div className="w-36 bg-slate-50 border-r border-slate-100 p-3 flex flex-col gap-1">
            {[
              { icon: <BarChart3 size={12} />, label: "Overview", active: true },
              { icon: <Building2 size={12} />, label: "Clients" },
              { icon: <Users size={12} />, label: "Suppliers" },
              { icon: <ClipboardCheck size={12} />, label: "Assessments" },
              { icon: <FileText size={12} />, label: "Reports" },
              { icon: <Bell size={12} />, label: "Alerts" },
            ].map((item, i) => (
              <div key={i} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[10px] font-medium cursor-pointer
                ${item.active ? 'bg-[#1a5276] text-white' : 'text-slate-500 hover:bg-slate-100'}`}>
                {item.icon} {item.label}
              </div>
            ))}
          </div>

          {/* main content */}
          <div className="flex-1 p-4 bg-slate-50/50 space-y-3 overflow-hidden">
            {/* stat row */}
            <div className="grid grid-cols-3 gap-2">
              <MiniStatCard label="Suppliers" value="47" color="text-slate-800" />
              <MiniStatCard label="Assessments" value="12" color="text-blue-600" />
              <MiniStatCard label="Alerts" value="3" color="text-red-500" />
            </div>

            {/* supplier list */}
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-3 space-y-2">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Recent Suppliers</p>
              {[
                { name: "TechCorp SAS", country: "France", score: 82, color: "#22c55e" },
                { name: "DataSoft Ltd", country: "Morocco", score: 61, color: "#f59e0b" },
                { name: "CloudBase Inc", country: "USA", score: 34, color: "#ef4444" },
              ].map((s, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-800">{s.name}</p>
                    <p className="text-[9px] text-slate-400">{s.country}</p>
                  </div>
                  <RiskRing score={s.score} color={s.color} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* floating notification badge */}
      <div className="absolute -top-3 -right-3 bg-red-500 text-white text-[10px] font-bold rounded-full px-2.5 py-1 shadow-lg animate-bounce">
        3 alerts
      </div>

      {/* floating score badge */}
      <div className="absolute -bottom-3 -left-3 bg-white border border-slate-200 rounded-xl shadow-lg p-2.5 flex items-center gap-2">
        <div className="h-8 w-8 rounded-lg bg-green-100 flex items-center justify-center">
          <TrendingUp size={14} className="text-green-600" />
        </div>
        <div>
          <p className="text-[9px] text-slate-400">Overall Score</p>
          <p className="text-sm font-bold text-slate-800">72 / 100</p>
        </div>
      </div>
    </div>
  );
}

/** Questionnaire mockup for features section */
function QuestionnaireMockup() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
      <div className="bg-gradient-to-r from-[#1a5276] to-[#2e86c1] px-5 py-4">
        <p className="text-white font-bold text-sm">TPRM Questionnaire · TechCorp SAS</p>
        <p className="text-blue-200 text-xs mt-0.5">Section 3/6 — Data Security</p>
        <div className="mt-2 h-1.5 bg-blue-900/40 rounded-full">
          <div className="h-full w-1/2 bg-[#48c9b0] rounded-full" />
        </div>
      </div>
      <div className="p-5 space-y-4">
        {[
          "Is customer data encrypted at rest?",
          "Do you hold an ISO 27001 certification?",
          "Is a business continuity plan in place?",
        ].map((q, i) => (
          <div key={i} className="flex items-start gap-3">
            <div className={`h-5 w-5 rounded border-2 flex items-center justify-center shrink-0 mt-0.5
              ${i < 2 ? 'bg-[#1a5276] border-[#1a5276]' : 'border-slate-300'}`}>
              {i < 2 && <CheckCircle size={12} className="text-white" />}
            </div>
            <p className="text-sm text-slate-700 leading-snug">{q}</p>
          </div>
        ))}
        <div className="flex gap-2 pt-2">
          <div className="flex-1 h-8 bg-slate-100 rounded-lg" />
          <Button size="sm" className="bg-[#1a5276] text-white text-xs px-4">Next →</Button>
        </div>
      </div>
    </div>
  );
}

/** Report mockup for features section */
function ReportMockup() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div>
          <p className="font-bold text-slate-800 text-sm">Assessment Report</p>
          <p className="text-xs text-slate-400">TechCorp SAS · Generated on Apr 6, 2026</p>
        </div>
        <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">Approved</span>
      </div>
      <div className="p-5 space-y-3">
        {[
          { dim: "Data Security", score: 85, color: "bg-green-500" },
          { dim: "Business Continuity", score: 70, color: "bg-yellow-500" },
          { dim: "Regulatory Compliance", score: 90, color: "bg-green-500" },
          { dim: "Incident Management", score: 55, color: "bg-orange-500" },
          { dim: "Financial Risk", score: 78, color: "bg-yellow-500" },
        ].map((d, i) => (
          <div key={i}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600">{d.dim}</span>
              <span className="font-bold text-slate-800">{d.score}/100</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full">
              <div className={`h-full ${d.color} rounded-full`} style={{ width: `${d.score}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── MAIN COMPONENT ─────────────────────────────────────────────────────── */

const Presentation = () => {
  return (
    <div className="min-h-screen bg-white font-sans">
      <SEO
        title="TPRM & GRC Platform — Third-Party Risk Management"
        description="Riskora centralizes the assessment, scoring, and monitoring of your third-party suppliers. Automated security questionnaires, PDF reports, ISO 27001, DORA, NIS 2 compliance — built by DNA Trust."
        keywords="TPRM, GRC, third-party risk management, supplier security questionnaire, risk scoring, ISO 27001, DORA, NIS 2, NIST CSF, vendor due diligence, supply chain, cybersecurity, compliance, CISO, Riskora, DNA Trust"
        url="https://riskora.dna-trust.com/presentation"
      />
      <NavBar />

      {/* ── HERO ──────────────────────────────────────────────────────────── */}
      <section className="pt-32 pb-20 px-6 bg-gradient-to-b from-slate-50 to-white overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <div className="space-y-8">
            <Badge className="bg-teal-50 text-teal-700 border-teal-200 text-xs font-semibold px-3 py-1">
              TPRM Solution · Third-Party Risk Management
            </Badge>
            <h1 className="text-5xl xl:text-6xl font-extrabold text-slate-900 leading-[1.1] tracking-tight">
              Take control of<br />
              your <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#1a5276] to-[#48c9b0]">third-party</span><br />
              supplier risk.
            </h1>
            <p className="text-xl text-slate-500 leading-relaxed max-w-lg">
              Riskora centralizes the assessment, scoring, and reporting of your third parties in a platform built for cybersecurity consulting firms.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link to="/portal">
                <Button size="lg" className="bg-[#1a5276] hover:bg-[#154360] text-white text-base px-8 h-12 shadow-lg">
                  Request Access
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
              <Link to="/auth">
                <Button size="lg" variant="outline" className="text-base h-12 px-8">
                  Sign In
                </Button>
              </Link>
            </div>
            {/* trust row */}
            <div className="flex flex-wrap gap-6 pt-2">
              {[
                { icon: <Lock size={14} />, label: "Encrypted Data" },
                { icon: <Shield size={14} />, label: "ISO 27001 Compliant" },
                { icon: <Globe size={14} />, label: "Multi-Client" },
              ].map((t, i) => (
                <div key={i} className="flex items-center gap-1.5 text-sm text-slate-500">
                  <span className="text-[#48c9b0]">{t.icon}</span>
                  {t.label}
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <DashboardMockup />
          </div>
        </div>
      </section>

      {/* ── STATS ─────────────────────────────────────────────────────────── */}
      <section className="py-14 bg-[#1a5276]">
        <div className="max-w-5xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {[
            { value: "6", label: "Risk Dimensions", suffix: "" },
            { value: "100", label: "Criticality Score", suffix: "/100" },
            { value: "30", label: "Days per Questionnaire Link", suffix: "d" },
            { value: "360", label: "Supplier View", suffix: "°" },
          ].map((s, i) => (
            <div key={i}>
              <p className="text-4xl font-extrabold text-white">{s.value}<span className="text-[#48c9b0]">{s.suffix}</span></p>
              <p className="text-blue-200 text-sm mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── FEATURES ──────────────────────────────────────────────────────── */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-7xl mx-auto space-y-24">
          <div className="text-center space-y-4">
            <h2 className="text-4xl font-extrabold text-slate-900">One platform, every answer</h2>
            <p className="text-slate-500 text-lg max-w-2xl mx-auto">
              From intelligent data collection to final validation, Riskora covers every step of the TPRM cycle.
            </p>
          </div>

          {/* Feature 1 — Dashboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 text-sm font-semibold px-3 py-1.5 rounded-full">
                <BarChart3 size={14} /> Real-Time Dashboard
              </div>
              <h3 className="text-3xl font-bold text-slate-900">See your risks at a glance</h3>
              <p className="text-slate-500 text-lg leading-relaxed">
                A centralized dashboard that aggregates your clients, suppliers, assessments, and alerts. Spot danger zones immediately without digging through spreadsheets.
              </p>
              <ul className="space-y-3">
                {[
                  "Criticality scores per supplier (0–100)",
                  "Real-time assessment status tracking",
                  "Automatic sanctions and reputational alerts",
                  "Complete history and activity log",
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-slate-700 text-sm">
                    <CheckCircle size={16} className="text-[#48c9b0] shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:pl-8">
              <DashboardMockup />
            </div>
          </div>

          {/* Feature 2 — Questionnaire */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="lg:order-2 space-y-6">
              <div className="inline-flex items-center gap-2 bg-teal-50 text-teal-700 text-sm font-semibold px-3 py-1.5 rounded-full">
                <ClipboardCheck size={14} /> Adaptive Questionnaires
              </div>
              <h3 className="text-3xl font-bold text-slate-900">Questionnaires that adapt to each supplier</h3>
              <p className="text-slate-500 text-lg leading-relaxed">
                The question library configures itself automatically based on industry, service type, and risk scenario. The supplier receives a secure link by email and responds at their own pace.
              </p>
              <ul className="space-y-3">
                {[
                  "Sent by email with a secure tokenized link (30 days)",
                  "Conditional logic — only relevant questions shown",
                  "Summary PDF generated automatically",
                  "Built-in reminders and completion tracking",
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-slate-700 text-sm">
                    <CheckCircle size={16} className="text-[#48c9b0] shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:order-1">
              <QuestionnaireMockup />
            </div>
          </div>

          {/* Feature 3 — Report */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 bg-purple-50 text-purple-700 text-sm font-semibold px-3 py-1.5 rounded-full">
                <FileText size={14} /> Professional PDF Reports
              </div>
              <h3 className="text-3xl font-bold text-slate-900">Reports ready to deliver to the client</h3>
              <p className="text-slate-500 text-lg leading-relaxed">
                Generate a detailed assessment report in one click, with scoring across 6 dimensions, recommendations, and risk mapping. Ready to present to the executive committee.
              </p>
              <ul className="space-y-3">
                {[
                  "Scoring across 6 weighted risk dimensions",
                  "Actionable recommendations per dimension",
                  "Overall criticality level (Low / Medium / High / Critical)",
                  "Branded PDF export with confidential watermark",
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-slate-700 text-sm">
                    <CheckCircle size={16} className="text-[#48c9b0] shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:pl-8">
              <ReportMockup />
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ──────────────────────────────────────────────────── */}
      <section id="how" className="py-24 px-6 bg-slate-50">
        <div className="max-w-5xl mx-auto text-center space-y-4 mb-16">
          <h2 className="text-4xl font-extrabold text-slate-900">How does it work?</h2>
          <p className="text-slate-500 text-lg">4 steps, from onboarding to report delivery.</p>
        </div>
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-6 relative">
          {/* connector line */}
          <div className="hidden md:block absolute top-10 left-[12.5%] right-[12.5%] h-0.5 bg-gradient-to-r from-[#1a5276] to-[#48c9b0]" />
          {[
            { num: "01", icon: <Building2 size={22} />, title: "Client Onboarding", desc: "The client submits their request. The team sets up their workspace and creates secure access." },
            { num: "02", icon: <Search size={22} />, title: "Supplier Intelligence", desc: "Riskora automatically collects public data: reputation, certifications, news." },
            { num: "03", icon: <ClipboardCheck size={22} />, title: "Questionnaire Sent", desc: "An adaptive questionnaire is sent to the supplier by email with a secure link." },
            { num: "04", icon: <FileText size={22} />, title: "Report & Decision", desc: "Scoring is calculated across 6 dimensions. A PDF report is generated and a decision is made." },
          ].map((step, i) => (
            <div key={i} className="relative flex flex-col items-center text-center gap-3">
              <div className="h-20 w-20 rounded-2xl bg-white border-2 border-[#1a5276] flex items-center justify-center text-[#1a5276] shadow-lg z-10">
                {step.icon}
              </div>
              <span className="text-[10px] font-black text-slate-300 tracking-widest">{step.num}</span>
              <h4 className="font-bold text-slate-800 text-base">{step.title}</h4>
              <p className="text-sm text-slate-500 leading-snug">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── FEATURE GRID ──────────────────────────────────────────────────── */}
      <section className="py-24 px-6 bg-white">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-extrabold text-slate-900">Everything you need</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { icon: <Layers size={20} />, color: "bg-blue-50 text-blue-600", title: "Multi-Client & Roles", desc: "Admin, consultant, client — each role sees only what concerns them." },
              { icon: <Zap size={20} />, color: "bg-yellow-50 text-yellow-600", title: "Automated Intelligence", desc: "Real-time data collection via web and LinkedIn analysis agents." },
              { icon: <Lock size={20} />, color: "bg-red-50 text-red-600", title: "Enhanced Security", desc: "Supabase RLS, MFA, expiring tokens, complete audit trail of all actions." },
              { icon: <Mail size={20} />, color: "bg-teal-50 text-teal-600", title: "Email Notifications", desc: "Questionnaires, approvals, rejections — every event triggers an automatic email." },
              { icon: <Eye size={20} />, color: "bg-purple-50 text-purple-600", title: "Dedicated Client Portal", desc: "Your clients track their suppliers, view their scores, and manage their profile." },
              { icon: <AlertTriangle size={20} />, color: "bg-orange-50 text-orange-600", title: "Sanctions Screening", desc: "Automatic verification of suppliers against international sanctions lists." },
            ].map((f, i) => (
              <div key={i} className="p-6 rounded-2xl border border-slate-100 hover:border-slate-300 hover:shadow-md transition-all duration-200 group">
                <div className={`inline-flex h-11 w-11 rounded-xl items-center justify-center mb-4 ${f.color}`}>
                  {f.icon}
                </div>
                <h4 className="font-bold text-slate-800 mb-1.5">{f.title}</h4>
                <p className="text-sm text-slate-500 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ───────────────────────────────────────────────────────── */}
      <section id="pricing" className="py-24 px-6 bg-slate-50">
        <div className="max-w-5xl mx-auto text-center space-y-4 mb-14">
          <h2 className="text-4xl font-extrabold text-slate-900">Plans tailored to your volume</h2>
          <p className="text-slate-500 text-lg">Choose the plan that matches your business.</p>
        </div>
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              tier: "Starter", price: "On request", desc: "To test the platform with 1 complete assessment.",
              features: ["1 supplier assessment", "Adaptive questionnaire", "PDF report", "Email support"],
              highlight: false,
            },
            {
              tier: "Pro", price: "On request", desc: "For firms managing up to 50 active suppliers.",
              features: ["50 assessments / year", "Automated intelligence", "Dedicated client portal", "Multi-format export", "Priority support"],
              highlight: true,
            },
            {
              tier: "Enterprise", price: "On request", desc: "Unlimited volume for large accounts and firms.",
              features: ["Unlimited assessments", "Unlimited multi-client", "Sanctions screening", "API & integrations", "Dedicated account manager"],
              highlight: false,
            },
          ].map((plan, i) => (
            <div key={i} className={`rounded-2xl border p-8 flex flex-col gap-6 transition-all
              ${plan.highlight
                ? 'bg-[#1a5276] border-[#1a5276] shadow-2xl scale-105'
                : 'bg-white border-slate-200 hover:shadow-lg'}`}>
              <div>
                {plan.highlight && <Badge className="bg-[#48c9b0] text-slate-900 text-xs mb-3">Recommended</Badge>}
                <h3 className={`text-xl font-extrabold ${plan.highlight ? 'text-white' : 'text-slate-800'}`}>{plan.tier}</h3>
                <p className={`text-2xl font-bold mt-1 ${plan.highlight ? 'text-[#48c9b0]' : 'text-slate-900'}`}>{plan.price}</p>
                <p className={`text-sm mt-2 ${plan.highlight ? 'text-blue-200' : 'text-slate-500'}`}>{plan.desc}</p>
              </div>
              <ul className="space-y-2.5 flex-1">
                {plan.features.map((f, j) => (
                  <li key={j} className={`flex items-center gap-2 text-sm ${plan.highlight ? 'text-blue-100' : 'text-slate-600'}`}>
                    <CheckCircle size={14} className={plan.highlight ? 'text-[#48c9b0]' : 'text-[#48c9b0]'} />
                    {f}
                  </li>
                ))}
              </ul>
              <Link to="/portal">
                <Button className={`w-full ${plan.highlight
                  ? 'bg-[#48c9b0] hover:bg-[#3ab49b] text-slate-900 font-bold'
                  : 'border-slate-300'}`}
                  variant={plan.highlight ? 'default' : 'outline'}>
                  Request Access
                </Button>
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* ── CTA FINAL ─────────────────────────────────────────────────────── */}
      <section className="py-24 px-6 bg-gradient-to-br from-[#1a5276] to-[#2e86c1] relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="absolute rounded-full border border-white/30"
              style={{ width: `${(i + 2) * 120}px`, height: `${(i + 2) * 120}px`, top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }} />
          ))}
        </div>
        <div className="relative max-w-3xl mx-auto text-center space-y-6">
          <h2 className="text-4xl font-extrabold text-white">Ready to secure your value chain?</h2>
          <p className="text-blue-200 text-xl">Submit your access request and our team will respond within 24 hours.</p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link to="/portal">
              <Button size="lg" className="bg-[#48c9b0] hover:bg-[#3ab49b] text-slate-900 font-bold text-base px-10 h-12 shadow-xl">
                Request Access
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <Link to="/auth">
              <Button size="lg" variant="outline" className="border-white text-white hover:bg-white/10 text-base h-12 px-8">
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── ARTICLES / RESSOURCES ─────────────────────────────────────────── */}
      <section className="py-24 px-6 bg-slate-50" id="ressources">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center space-y-3">
            <Badge className="bg-teal-50 text-teal-700 border-teal-200 text-xs font-semibold px-3 py-1">Resources & Expertise</Badge>
            <h2 className="text-3xl font-extrabold text-slate-900">Everything you need to know about supplier risk management</h2>
            <p className="text-slate-500 max-w-2xl mx-auto">
              Explore our reference articles on TPRM, ISO 27001 compliance, and third-party cybersecurity.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">

            {/* Article 1 */}
            <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow group">
              <div className="h-2 bg-gradient-to-r from-[#1a5276] to-[#2e86c1]" />
              <div className="p-6 space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">TPRM</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Compliance</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-[#1a5276] transition-colors">
                  What is TPRM (Third Party Risk Management)?
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  <strong>Third Party Risk Management (TPRM)</strong> refers to the set of processes used to identify,
                  assess, and control risks associated with suppliers, service providers, and external partners.
                  In a cybersecurity context, a breach at a third party can compromise your entire value chain.
                  A structured TPRM program includes: a third-party inventory, criticality-based classification, assessment
                  of security controls, and continuous monitoring of residual risk.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['supplier risk', 'due diligence', 'critical third party', 'IT security'].map(tag => (
                    <span key={tag} className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">#{tag}</span>
                  ))}
                </div>
              </div>
            </article>

            {/* Article 2 */}
            <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow group">
              <div className="h-2 bg-gradient-to-r from-[#48c9b0] to-[#1abc9c]" />
              <div className="p-6 space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-100">ISO 27001</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">GRC</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-[#1a5276] transition-colors">
                  ISO 27001 and Supplier Risk: The Key Requirements
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  The <strong>ISO 27001</strong> standard requires organizations to assess risks related to their suppliers
                  (control A.15). This includes rigorous vendor selection, signing service level agreements (SLAs),
                  and regularly auditing their security practices. A TPRM platform automates these controls:
                  security questionnaires, response scoring, and generating audit reports compliant with
                  ISO/IEC 27001:2022 certification requirements.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['ISO 27001', 'supplier audit', 'security SLA', 'certification'].map(tag => (
                    <span key={tag} className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">#{tag}</span>
                  ))}
                </div>
              </div>
            </article>

            {/* Article 3 */}
            <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow group">
              <div className="h-2 bg-gradient-to-r from-purple-500 to-indigo-500" />
              <div className="p-6 space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-100">Cybersecurity</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Supply Chain</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-[#1a5276] transition-colors">
                  Supply Chain Attacks: How to Assess Your Exposure
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  <strong>Supply chain attacks</strong> target your suppliers
                  to reach your information system. SolarWinds, Kaseya, 3CX — these incidents show that a single
                  weak link is enough. Assessing exposure involves: inventorying third-party access to your IT systems,
                  analyzing software dependencies, and a cybersecurity maturity score based on
                  standardized questionnaires (NIST CSF, CIS Controls).
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['supply chain', 'NIST CSF', 'security scoring', 'third-party vulnerability'].map(tag => (
                    <span key={tag} className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">#{tag}</span>
                  ))}
                </div>
              </div>
            </article>

            {/* Article 4 */}
            <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow group">
              <div className="h-2 bg-gradient-to-r from-orange-400 to-amber-400" />
              <div className="p-6 space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-100">DORA</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Finance</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-[#1a5276] transition-colors">
                  DORA: The New Digital Resilience Framework for the Financial Sector
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  The European <strong>DORA (Digital Operational Resilience Act)</strong> regulation, which took effect in January 2025,
                  requires financial institutions to rigorously manage risks related to their ICT service providers.
                  Obligations include: a third-party register, formal risk assessments, resilience testing, and incident
                  notification. A TPRM tool like Riskora facilitates DORA compliance by automating the collection and tracking
                  of supplier data.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['DORA', 'digital resilience', 'ICT risk', 'EU compliance'].map(tag => (
                    <span key={tag} className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">#{tag}</span>
                  ))}
                </div>
              </div>
            </article>

            {/* Article 5 */}
            <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow group">
              <div className="h-2 bg-gradient-to-r from-green-500 to-emerald-500" />
              <div className="p-6 space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-100">Questionnaire</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Assessment</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-[#1a5276] transition-colors">
                  How to Structure an Effective Supplier Security Questionnaire
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  A <strong>supplier security questionnaire</strong> should cover several dimensions: security
                  governance, access management, data encryption, business continuity planning (BCP/DRP),
                  incident management, and regulatory compliance. Frameworks such as CAIQ (CSA), SIG (Shared Assessments),
                  or custom questionnaires allow the assessment to be tailored to the third party's criticality level.
                  Riskora automates the sending, collection, and scoring of these questionnaires.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['security questionnaire', 'CAIQ', 'BCP DRP', 'access management'].map(tag => (
                    <span key={tag} className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">#{tag}</span>
                  ))}
                </div>
              </div>
            </article>

            {/* Article 6 */}
            <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow group">
              <div className="h-2 bg-gradient-to-r from-red-400 to-rose-500" />
              <div className="p-6 space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-100">Scoring</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Residual Risk</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-[#1a5276] transition-colors">
                  Supplier Risk Score: Methods and Key Indicators
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  The <strong>supplier risk score</strong> aggregates several indicators: cybersecurity maturity,
                  financial soundness, reputation, geographic location, and criticality of the data processed.
                  Scoring methods include domain-based weighting (e.g., 40% technical security,
                  30% governance, 20% compliance, 10% continuity). A composite score helps prioritize
                  corrective actions and justify approval or rejection decisions for a supplier.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['risk score', 'KRI indicators', 'weighting', 'residual risk'].map(tag => (
                    <span key={tag} className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">#{tag}</span>
                  ))}
                </div>
              </div>
            </article>

          </div>

          {/* Bottom keyword-rich paragraph for SEO */}
          <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-600 leading-relaxed space-y-3">
            <h3 className="text-base font-bold text-slate-900">Riskora — The TPRM Platform Built for GRC Experts</h3>
            <p>
              <strong>Riskora</strong> is a SaaS <strong>third-party risk management (TPRM)</strong> solution developed by
              <strong> DNA Trust</strong>, a firm specialized in cybersecurity and GRC. It enables organizations to automate
              the entire supplier assessment cycle: from client onboarding to generating <strong>PDF compliance reports</strong>,
              including sending <strong>security questionnaires</strong> and <strong>multi-criteria scoring</strong> of third parties.
            </p>
            <p>
              Designed to meet the requirements of <strong>ISO 27001</strong>, <strong>DORA</strong>, <strong>NIS 2</strong>, and
              <strong> NIST CSF</strong> frameworks, Riskora is built for <strong>CISOs</strong>, GRC teams, and cybersecurity
              consulting firms looking to professionalize their approach to <strong>supplier due diligence</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* ── FOOTER ────────────────────────────────────────────────────────── */}
      <footer className="bg-slate-900 text-slate-400 py-12 px-6">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="flex flex-col md:flex-row items-start justify-between gap-8">
            {/* Brand */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <img src="/logo.png" alt="Riskora" className="h-8 w-8 object-contain opacity-80" />
                <span className="text-lg font-bold text-white">
                  <span className="text-[#5dade2]">Risk</span>
                  <span className="text-[#48c9b0]">ora</span>
                </span>
              </div>
              <p className="text-sm max-w-xs leading-relaxed">
                The leading TPRM platform for supplier risk assessment and management.
              </p>
              <p className="text-xs text-slate-500">
                Built by{' '}
                <a
                  href="https://dna-trust.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#48c9b0] hover:text-white font-medium transition-colors"
                >
                  DNA Trust
                </a>
              </p>
            </div>

            {/* Nav links */}
            <div className="grid grid-cols-2 gap-x-16 gap-y-2 text-sm">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Platform</p>
                <Link to="/portal" className="block hover:text-white transition-colors">Client Portal</Link>
                <Link to="/tracking" className="block hover:text-white transition-colors">Request Tracking</Link>
                <Link to="/methode" className="block hover:text-white transition-colors">Assessment Methodology</Link>
                <Link to="/documentation" className="block hover:text-white transition-colors">Documentation</Link>
                <Link to="/auth" className="block hover:text-white transition-colors">Sign In</Link>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Company</p>
                <a
                  href="https://dna-trust.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block hover:text-white transition-colors"
                >
                  DNA Trust
                </a>
                <a
                  href="https://dna-trust.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block hover:text-white transition-colors"
                >
                  About
                </a>
                <a
                  href="https://dna-trust.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block hover:text-white transition-colors"
                >
                  Contact
                </a>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>© 2026 Riskora. All rights reserved.</p>
            <p>
              A{' '}
              <a
                href="https://dna-trust.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#48c9b0] hover:text-white font-medium transition-colors"
              >
                DNA Trust
              </a>
              {' '}solution — Cybersecurity & GRC
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Presentation;
