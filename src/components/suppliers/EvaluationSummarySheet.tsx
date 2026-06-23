/**
 * EvaluationSummarySheet
 *
 * A full-height slide-over that shows a comprehensive summary of the latest
 * finalised TPRM evaluation for a given supplier.
 *
 * Opened when the user clicks "View evaluation", "View details", or
 * "View" in SupplierDetail — replaces the previous navigate-to-wizard behaviour.
 *
 * Sections:
 *   1. Hero header   – score gauge, criticality badge, status, dates
 *   2. Service info  – service type, contract details
 *   3. Documents     – supplier-uploaded files with download buttons
 *   4. Criticality   – 5 dimension progress bars + risk/mitigating factors
 *   5. Q&A           – consultant-entered questionnaire answers
 *   6. Recommendations
 *   7. Validation notes
 */

import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { questionnaireBank, getQuestionsForSupplier } from '@/data/questionnaire-bank';
import { EvaluationData, QuestionnaireResponse, CriticalityScore } from '@/types/evaluation';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Loader2, Shield, BarChart3, ClipboardList, Paperclip, Download,
  CheckCircle2, AlertCircle, FileText, FileImage, FileSpreadsheet,
  File, Calendar, DollarSign, Globe, Users, Layers, ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { generateEvaluationDetailedPdf } from '@/utils/pdfGenerator';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FileMeta { name: string; path: string; size: number; type: string }

interface SupplierQR {
  id: string;
  questionnaire_type: string | null;
  supplier_sector: string | null;
  supplier_scenario: string | null;
  service_type: string | null;
  responses: Record<string, unknown>;
  status: string;
  submitted_at: string | null;
}

interface EvalRecord {
  id: string;
  status: string;
  overall_score: number | null;
  criticality_level: string | null;
  evaluation_data: EvaluationData;
  created_at: string;
  updated_at: string;
}

export interface EvaluationSummarySheetProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  supplierId: string;
  supplierName?: string;
}

// ─── Static config ────────────────────────────────────────────────────────────

const CRIT: Record<string, { label: string; bar: string; badge: string; ring: string }> = {
  critical:  { label: 'Critical',  bar: 'bg-red-500',    badge: 'bg-red-500 text-white',    ring: 'ring-red-400' },
  high:      { label: 'High',      bar: 'bg-orange-500', badge: 'bg-orange-500 text-white', ring: 'ring-orange-400' },
  medium:    { label: 'Medium',    bar: 'bg-yellow-500', badge: 'bg-yellow-500 text-white', ring: 'ring-yellow-400' },
  low:       { label: 'Low',       bar: 'bg-green-500',  badge: 'bg-green-500 text-white',  ring: 'ring-green-400' },
  very_high: { label: 'Very high', bar: 'bg-red-600',    badge: 'bg-red-600 text-white',    ring: 'ring-red-500' },
};

const DIM_LABELS: Record<string, string> = {
  businessImpact:        'Business impact',
  dataAccess:            'Data access',
  systemAccess:          'System access',
  operationalDependency: 'Operational dependency',
  regulatoryCompliance:  'Regulatory compliance',
};

const SERVICE_LABELS: Record<string, string> = {
  cloud_saas:           'SaaS – Software as a Service',
  cloud_iaas:           'IaaS – Infrastructure as a Service',
  cloud_paas:           'PaaS – Platform as a Service',
  software_development: 'Custom software development',
  software_maintenance: 'Software maintenance & support',
  managed_services:     'Managed IT services',
  cybersecurity:        'Cybersecurity services',
  data_processing:      'Data processing & analytics',
  network_telecom:      'Network & telecommunications',
  it_consulting:        'IT consulting',
  hardware_support:     'Hardware maintenance',
  hosting:              'Web/application hosting',
  backup_recovery:      'Backup & disaster recovery',
  other_it:             'Other IT service',
  logistics_transport:  'Logistics & transport',
  warehousing:          'Warehousing & storage',
  facilities_cleaning:  'Cleaning services',
  facilities_security:  'Physical security',
  facilities_maintenance:'Building maintenance',
  legal_services:       'Legal services',
  accounting_audit:     'Accounting & audit',
  consulting_general:   'General consulting',
  manufacturing:        'Manufacturing & production',
  marketing_pr:         'Marketing & public relations',
  hr_recruitment:       'HR & recruitment',
  training:             'Training',
  financial_banking:    'Banking services',
  insurance:            'Insurance',
  raw_materials:        'Raw materials',
  equipment_rental:     'Equipment rental',
  catering:             'Catering',
  other_non_it:         'Other non-IT service',
};

const GEO_LABELS: Record<string, string> = {
  local: 'Local', national: 'National', european: 'European', international: 'International',
};

const QBANK_MAP = Object.fromEntries(questionnaireBank.map(q => [q.id, q]));

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (b: number) =>
  b < 1024 ? `${b} B` : b < 1_048_576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1_048_576).toFixed(1)} MB`;

function fileIcon(type: string) {
  if (type.includes('pdf'))   return <FileText className="h-4 w-4 text-red-500 shrink-0" />;
  if (type.includes('sheet') || type.includes('excel'))
                              return <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />;
  if (type.includes('image')) return <FileImage className="h-4 w-4 text-blue-500 shrink-0" />;
  return                             <File className="h-4 w-4 text-muted-foreground shrink-0" />;
}

function formatSimpleAnswer(answer: unknown): React.ReactNode {
  if (answer === null || answer === undefined || answer === '')
    return <span className="italic text-muted-foreground">—</span>;
  if (typeof answer === 'boolean')
    return <Badge className={answer ? 'bg-green-600 text-white' : 'bg-red-500 text-white'}>{answer ? '✓ Yes' : '✗ No'}</Badge>;
  if (Array.isArray(answer))
    return <div className="flex flex-wrap gap-1">{(answer as string[]).map((v, i) => <Badge key={i} variant="secondary">{v}</Badge>)}</div>;
  return <span>{String(answer)}</span>;
}

// ─── ScoreGauge ───────────────────────────────────────────────────────────────

function ScoreGauge({ score, level }: { score: number; level: string }) {
  const cfg = CRIT[level] ?? CRIT.medium;
  // Circumference of a circle r=40: 2π×40 ≈ 251
  const circ   = 251;
  const offset = circ - (score / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className={cn('relative w-24 h-24 ring-4 rounded-full', cfg.ring)}>
        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" fill="none" stroke="#e2e8f0" strokeWidth="10" />
          <circle
            cx="50" cy="50" r="40" fill="none"
            strokeWidth="10"
            stroke="currentColor"
            className={cn('transition-[stroke-dashoffset] duration-700 ease-in-out', cfg.bar.replace('bg-', 'text-'))}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold leading-none">{score}</span>
          <span className="text-[10px] text-muted-foreground">/100</span>
        </div>
      </div>
      <Badge className={cn('text-xs', cfg.badge)}>{cfg.label}</Badge>
    </div>
  );
}

// ─── FileRow ──────────────────────────────────────────────────────────────────

function FileRow({ file }: { file: FileMeta }) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.storage.from('supplier-evidence').download(file.path);
      if (error || !data) { toast.error(`Unable to download "${file.name}"`); return; }
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url; a.download = file.name; a.click();
      URL.revokeObjectURL(url);
      toast.success(`"${file.name}" downloaded`);
    } catch { toast.error('Download error'); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex items-center gap-3 p-2.5 rounded-lg bg-muted/40 border text-sm">
      {fileIcon(file.type)}
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{file.name}</p>
        <p className="text-xs text-muted-foreground">{fmt(file.size)}</p>
      </div>
      <Button variant="outline" size="sm" disabled={busy} onClick={download} className="shrink-0 gap-1.5 h-7 px-2 text-xs">
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
        Download
      </Button>
    </div>
  );
}

// ─── CollapsibleSection ───────────────────────────────────────────────────────

function Section({ title, icon, children, defaultOpen = true }: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left gap-2"
      >
        <div className="flex items-center gap-2 font-semibold text-sm text-slate-800">
          {icon}
          {title}
        </div>
        {open ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
               : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
      </button>
      {open && <div className="px-4 pb-4 pt-3 space-y-3">{children}</div>}
    </div>
  );
}

// ─── DimensionBar ─────────────────────────────────────────────────────────────

function DimensionBar({ label, value }: { label: string; value: number }) {
  const cfg = value >= 75 ? CRIT.critical : value >= 50 ? CRIT.high : value >= 25 ? CRIT.medium : CRIT.low;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-slate-700 font-medium">{label}</span>
        <span className="font-bold tabular-nums text-slate-900">{value}<span className="text-muted-foreground font-normal text-xs">/100</span></span>
      </div>
      <Progress value={value} className="h-2.5 bg-slate-100" indicatorClassName={cfg.bar} />
    </div>
  );
}

// ─── Main Sheet ───────────────────────────────────────────────────────────────

export function EvaluationSummarySheet({ open, onOpenChange, supplierId, supplierName }: EvaluationSummarySheetProps) {
  const [loading, setLoading] = useState(true);
  const [record,  setRecord]  = useState<EvalRecord | null>(null);
  const [qrs,     setQRs]     = useState<SupplierQR[]>([]);

  useEffect(() => {
    if (!open || !supplierId) return;
    let cancelled = false;
    setLoading(true);

    (async () => {
      // Load latest finalised or in-progress evaluation
      const { data: ev } = await supabase
        .from('tprm_evaluations')
        .select('id, status, overall_score, criticality_level, evaluation_data, created_at, updated_at')
        .eq('supplier_id', supplierId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!cancelled) setRecord(ev ? (ev as unknown as EvalRecord) : null);

      if (ev?.id) {
        const { data: qrData } = await supabase
          .from('questionnaire_responses')
          .select('id, questionnaire_type, supplier_sector, supplier_scenario, service_type, responses, status, submitted_at')
          .eq('tprm_evaluation_id', ev.id)
          .order('created_at', { ascending: false });
        if (!cancelled) setQRs((qrData ?? []) as SupplierQR[]);
      }

      if (!cancelled) setLoading(false);
    })();

    return () => { cancelled = true; };
  }, [open, supplierId]);

  const ev   = record?.evaluation_data;
  const score = record?.overall_score ?? ev?.criticalityScore?.overallScore ?? null;
  const level = record?.criticality_level ?? ev?.criticalityScore?.criticalityLevel ?? null;
  const critScore: CriticalityScore | null = ev?.criticalityScore ?? null;

  // Collect all supplier-uploaded files
  const allFiles: Array<FileMeta & { questionLabel: string }> = [];
  for (const qr of qrs) {
    const fm = (qr.responses?._files ?? {}) as Record<string, FileMeta[]>;
    for (const [qId, files] of Object.entries(fm)) {
      const label = (QBANK_MAP as any)[qId]?.questionFr ?? qId;
      for (const f of files) allFiles.push({ ...f, questionLabel: label });
    }
  }

  // Consultant Q&A
  const consultantQA: QuestionnaireResponse[] = ev?.questionnaireResponses ?? [];

  const statusCfg = record?.status === 'approved'  ? { label: 'Approved', cls: 'bg-green-500 text-white' }
                  : record?.status === 'rejected'   ? { label: 'Rejected', cls: 'bg-red-500 text-white' }
                  : record?.status === 'in_progress'? { label: 'In progress', cls: 'bg-blue-500 text-white' }
                  :                                   { label: 'Completed', cls: 'bg-slate-500 text-white' };

  const svc = ev?.serviceSelection;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl flex flex-col p-0 gap-0" side="right">

        {/* ── Sheet header ──────────────────────────────────────────────────── */}
        <SheetHeader className="px-6 py-4 border-b bg-gradient-to-r from-slate-50 to-white">
          <SheetTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Shield className="h-5 w-5 text-primary" />
            TPRM evaluation summary
            {supplierName && <span className="text-muted-foreground font-normal">— {supplierName}</span>}
          </SheetTitle>
          {record && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-0.5">
              <Badge className={statusCfg.cls}>{statusCfg.label}</Badge>
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Updated on {new Date(record.updated_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
            </div>
          )}
          <div className="absolute right-12 top-4">
            {record && (
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => generateEvaluationDetailedPdf(record.evaluation_data)}
                className="gap-2"
              >
                <Download className="h-4 w-4" />
                PDF
              </Button>
            )}
          </div>
        </SheetHeader>

        {/* ── Body ──────────────────────────────────────────────────────────── */}
        <ScrollArea className="flex-1">
          <div className="px-6 py-5 space-y-4">

            {loading && (
              <div className="flex items-center justify-center py-20 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />
                Loading…
              </div>
            )}

            {!loading && !record && (
              <div className="text-center py-16 text-muted-foreground">
                <Shield className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p className="font-medium text-slate-700">No evaluation available</p>
                <p className="text-sm mt-1">The evaluation has not yet been started for this supplier.</p>
              </div>
            )}

            {!loading && record && (
              <>
                {/* ── 1. Score hero ──────────────────────────────────────── */}
                {score !== null && level && (
                  <div className="flex items-center justify-center gap-8 p-5 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 border">
                    <ScoreGauge score={score} level={level} />
                    {critScore && (
                      <div className="space-y-1 text-sm text-slate-700">
                        {critScore.riskFactors.slice(0, 3).map((f, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <AlertCircle className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                            <span className="text-xs">{f}</span>
                          </div>
                        ))}
                        {critScore.mitigatingFactors.slice(0, 2).map((f, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
                            <span className="text-xs">{f}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ── 2. Service info ────────────────────────────────────── */}
                {svc?.serviceType && (
                  <Section title="Service evaluated" icon={<Layers className="h-4 w-4 text-primary" />}>
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="secondary" className="text-xs">{SERVICE_LABELS[svc.serviceType] ?? svc.serviceType}</Badge>
                        {svc.geographicScope && (
                          <Badge variant="outline" className="text-xs gap-1">
                            <Globe className="h-3 w-3" />{GEO_LABELS[svc.geographicScope] ?? svc.geographicScope}
                          </Badge>
                        )}
                      </div>
                      {svc.serviceDescription && (
                        <p className="text-sm text-slate-700 leading-relaxed">{svc.serviceDescription}</p>
                      )}
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        {svc.contractValue && (
                          <div className="flex items-center gap-2 text-sm">
                            <DollarSign className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div>
                              <p className="text-xs text-muted-foreground">Contract value</p>
                              <p className="font-medium">{svc.contractValue.toLocaleString('en-US')} €</p>
                            </div>
                          </div>
                        )}
                        {svc.contractDuration && (
                          <div className="flex items-center gap-2 text-sm">
                            <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div>
                              <p className="text-xs text-muted-foreground">Duration</p>
                              <p className="font-medium">{svc.contractDuration} months</p>
                            </div>
                          </div>
                        )}
                        {svc.numberOfUsers && (
                          <div className="flex items-center gap-2 text-sm">
                            <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div>
                              <p className="text-xs text-muted-foreground">Users</p>
                              <p className="font-medium">{svc.numberOfUsers.toLocaleString('en-US')}</p>
                            </div>
                          </div>
                        )}
                        {svc.serviceStartDate && (
                          <div className="flex items-center gap-2 text-sm">
                            <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div>
                              <p className="text-xs text-muted-foreground">Start</p>
                              <p className="font-medium">{new Date(svc.serviceStartDate).toLocaleDateString('en-US')}</p>
                            </div>
                          </div>
                        )}
                      </div>
                      {svc.systemsConcerned && svc.systemsConcerned.length > 0 && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">Systems involved</p>
                          <div className="flex flex-wrap gap-1">
                            {svc.systemsConcerned.map((s, i) => <Badge key={i} variant="outline" className="text-xs">{s}</Badge>)}
                          </div>
                        </div>
                      )}
                    </div>
                  </Section>
                )}

                {/* ── 3. Supplier documents ──────────────────────────────── */}
                <Section
                  title={`Supplier documents${allFiles.length > 0 ? ` (${allFiles.length})` : ''}`}
                  icon={<Paperclip className="h-4 w-4 text-primary" />}
                >
                  {allFiles.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-3">
                      No documents attached by the supplier.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {allFiles.map((f, i) => (
                        <div key={i} className="space-y-1">
                          {i === 0 || allFiles[i - 1].questionLabel !== f.questionLabel ? (
                            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide pt-1 first:pt-0">
                              {f.questionLabel}
                            </p>
                          ) : null}
                          <FileRow file={f} />
                        </div>
                      ))}
                    </div>
                  )}
                </Section>

                {/* ── 4. Criticality dimensions ──────────────────────────── */}
                {critScore && (
                  <Section title="Criticality assessment" icon={<BarChart3 className="h-4 w-4 text-primary" />}>
                    <div className="space-y-3">
                      {Object.entries(critScore.dimensionScores).map(([dim, val]) => (
                        <DimensionBar key={dim} label={DIM_LABELS[dim] ?? dim} value={val} />
                      ))}
                    </div>
                  </Section>
                )}

                {/* ── 5. Questionnaire answers ───────────────────────────── */}
                {consultantQA.length > 0 && (
                  <Section title={`Consultant questionnaire (${consultantQA.length})`} icon={<ClipboardList className="h-4 w-4 text-primary" />} defaultOpen={false}>
                    <div className="divide-y">
                      {consultantQA.map((r, idx) => {
                        const label = (QBANK_MAP as any)[r.questionId]?.questionFr ?? r.questionId;
                        return (
                          <div key={r.questionId} className="py-2.5 flex items-start gap-3">
                            <span className="text-xs font-mono text-muted-foreground mt-0.5 shrink-0 w-5">{idx + 1}.</span>
                            <div className="flex-1 min-w-0 space-y-1">
                              <p className="text-sm font-medium text-slate-700 leading-snug">{label}</p>
                              {r.notes && <p className="text-xs text-slate-500 italic">{r.notes}</p>}
                            </div>
                            <div className="shrink-0 pt-0.5">{formatSimpleAnswer(r.answer)}</div>
                          </div>
                        );
                      })}
                    </div>
                  </Section>
                )}

                {/* ── 6. Supplier questionnaire answers ─────────────────── */}
                {qrs.filter(q => q.status === 'completed' || q.submitted_at).map(qr => {
                  const sector   = (qr.supplier_sector   ?? 'non-it') as any;
                  const scenario = (qr.supplier_scenario ?? 'new')    as any;
                  const svcType  = (qr.service_type ?? null)          as any;
                  const questions = getQuestionsForSupplier(scenario, sector, svcType);
                  const responses = qr.responses ?? {};
                  const answered  = questions.filter(q => { const v = responses[q.id]; return v !== undefined && v !== '' && v !== null; });

                  if (answered.length === 0) return null;

                  return (
                    <Section
                      key={qr.id}
                      title={`Supplier self-assessment (${answered.length}/${questions.length})`}
                      icon={<ClipboardList className="h-4 w-4 text-primary" />}
                      defaultOpen={false}
                    >
                      <div className="divide-y">
                        {answered.map((q, idx) => {
                          const answer = responses[q.id];
                          let disp: React.ReactNode;
                          if (typeof answer === 'boolean') {
                            disp = <Badge className={answer ? 'bg-green-600 text-white' : 'bg-red-500 text-white'}>{answer ? '✓ Yes' : '✗ No'}</Badge>;
                          } else if (Array.isArray(answer)) {
                            const labels = (answer as string[]).map(v => q.options?.find(o => o.value === v)?.labelFr || v);
                            disp = <div className="flex flex-wrap gap-1">{labels.map((l, i) => <Badge key={i} variant="secondary" className="text-xs">{l}</Badge>)}</div>;
                          } else if (typeof answer === 'string') {
                            const opt = q.options?.find(o => o.value === answer);
                            disp = <span className="font-medium text-sm">{opt?.labelFr || opt?.label || answer}</span>;
                          } else {
                            disp = <span className="text-sm">{String(answer)}</span>;
                          }

                          return (
                            <div key={q.id} className="py-2.5 flex items-start gap-3">
                              <span className="text-xs font-mono text-muted-foreground mt-0.5 shrink-0 w-5">{idx + 1}.</span>
                              <p className="flex-1 text-sm font-medium text-slate-700 leading-snug min-w-0">{q.questionFr}</p>
                              <div className="shrink-0 pt-0.5">{disp}</div>
                            </div>
                          );
                        })}
                      </div>
                    </Section>
                  );
                })}

                {/* ── 7. Recommendations ─────────────────────────────────── */}
                {critScore && critScore.recommendations.length > 0 && (
                  <Section title="Recommendations" icon={<Shield className="h-4 w-4 text-primary" />} defaultOpen={false}>
                    <ul className="space-y-2">
                      {critScore.recommendations.map((r, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                          <Shield className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                          {r}
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}

                {/* ── 8. Validation notes ────────────────────────────────── */}
                {(ev?.reviewNotes || ev?.approvalNotes) && (
                  <Section title="Validation notes" icon={<CheckCircle2 className="h-4 w-4 text-primary" />} defaultOpen={false}>
                    {ev?.reviewNotes && (
                      <div className="p-3 bg-slate-50 border rounded-lg text-sm text-slate-700 whitespace-pre-wrap">
                        <p className="text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Comments</p>
                        {ev.reviewNotes}
                      </div>
                    )}
                    {ev?.approvalNotes && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-slate-700 whitespace-pre-wrap">
                        <p className="text-xs font-semibold text-blue-600 mb-1 uppercase tracking-wide">Approval conditions</p>
                        {ev.approvalNotes}
                      </div>
                    )}
                  </Section>
                )}
              </>
            )}
          </div>
        </ScrollArea>

      </SheetContent>
    </Sheet>
  );
}
