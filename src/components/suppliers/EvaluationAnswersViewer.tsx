/**
 * EvaluationAnswersViewer
 *
 * Displays the TPRM evaluation questionnaire answers, criticality
 * assessment, and — crucially — every file the supplier uploaded
 * via the public questionnaire, with direct download buttons.
 *
 * Data sources:
 *   • tprm_evaluations          → consultant-entered Q&A + criticality scores
 *   • questionnaire_responses   → supplier-submitted answers + evidence files
 *     (linked via tprm_evaluation_id)
 *
 * Used in the "TPRM Evaluation" tab of SupplierDetail (read-only for clients).
 */

import React, { useEffect, useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { questionnaireBank, CATEGORY_LABELS, getQuestionsForSupplier } from '@/data/questionnaire-bank';
import {
  EvaluationData,
  QuestionnaireResponse,
  CriticalityScore,
  SupplierSector,
} from '@/types/evaluation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import {
  CheckCircle2, AlertCircle, ChevronDown, ChevronRight, Shield,
  BarChart3, ClipboardList, Loader2, Eye,
  Paperclip, Download, FileText, FileImage, FileSpreadsheet, File,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FileMeta {
  name: string;
  path: string;
  size: number;
  type: string;
}

/** One questionnaire_responses row (from supplier public form) */
interface SupplierQuestionnaireRecord {
  id: string;
  questionnaire_type: string | null;
  supplier_sector: string | null;
  supplier_scenario: string | null;
  service_type: string | null;
  responses: Record<string, unknown>;
  status: string;
  submitted_at: string | null;
}

interface EvaluationRecord {
  id: string;
  status: string;
  overall_score: number | null;
  criticality_level: string | null;
  evaluation_data: EvaluationData;
  updated_at: string;
}

interface Props {
  supplierId: string;
  evaluationId?: string | null;
}

// ─── Static maps ─────────────────────────────────────────────────────────────

const CONFIDENCE_CFG: Record<string, { label: string; cls: string }> = {
  high:   { label: 'High',   cls: 'bg-green-100 text-green-700 border-green-200' },
  medium: { label: 'Medium', cls: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  low:    { label: 'Low',    cls: 'bg-red-100 text-red-700 border-red-200' },
};

const CRIT_CFG: Record<string, { label: string; bar: string; badge: string }> = {
  critical:  { label: 'Critical',  bar: 'bg-red-500',    badge: 'bg-red-500 text-white' },
  high:      { label: 'High',      bar: 'bg-orange-500', badge: 'bg-orange-500 text-white' },
  medium:    { label: 'Medium',    bar: 'bg-yellow-500', badge: 'bg-yellow-500 text-white' },
  low:       { label: 'Low',       bar: 'bg-green-500',  badge: 'bg-green-500 text-white' },
  very_high: { label: 'Very high', bar: 'bg-red-600',    badge: 'bg-red-600 text-white' },
};

const DIM_LABELS: Record<string, string> = {
  businessImpact:        'Business impact',
  dataAccess:            'Data access',
  systemAccess:          'System access',
  operationalDependency: 'Operational dependency',
  regulatoryCompliance:  'Regulatory compliance',
};

const QUESTION_MAP = Object.fromEntries(questionnaireBank.map(q => [q.id, q]));

const fmt = (b: number) =>
  b < 1024 ? `${b} B` : b < 1_048_576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1_048_576).toFixed(1)} MB`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatAnswer(answer: QuestionnaireResponse['answer']): React.ReactNode {
  if (answer === null || answer === undefined || answer === '')
    return <span className="text-muted-foreground italic">Not provided</span>;
  if (typeof answer === 'boolean')
    return (
      <Badge className={cn('font-medium', answer ? 'bg-green-600 text-white' : 'bg-red-500 text-white')}>
        {answer ? '✓ Yes' : '✗ No'}
      </Badge>
    );
  if (Array.isArray(answer))
    return (
      <div className="flex flex-wrap gap-1">
        {answer.map((v, i) => <Badge key={i} variant="secondary">{v}</Badge>)}
      </div>
    );
  return <span className="font-medium">{String(answer)}</span>;
}

function fileIcon(type: string) {
  if (type.includes('pdf'))   return <FileText className="h-4 w-4 text-red-500 shrink-0" />;
  if (type.includes('sheet') || type.includes('excel'))
                              return <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />;
  if (type.includes('image')) return <FileImage className="h-4 w-4 text-blue-500 shrink-0" />;
  return                             <File className="h-4 w-4 text-muted-foreground shrink-0" />;
}

// ─── EvidenceFileRow ──────────────────────────────────────────────────────────

function EvidenceFileRow({ file }: { file: FileMeta }) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.storage
        .from('supplier-evidence')
        .download(file.path);

      if (error || !data) {
        toast.error(`Unable to download "${file.name}"`);
        return;
      }
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`"${file.name}" downloaded`);
    } catch {
      toast.error(`Error downloading "${file.name}"`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 border text-sm">
      {fileIcon(file.type)}
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{file.name}</p>
        <p className="text-xs text-muted-foreground">{fmt(file.size)}</p>
      </div>
      <Button variant="outline" size="sm" disabled={busy} onClick={download} className="shrink-0 gap-1.5">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        Download
      </Button>
    </div>
  );
}

// ─── SupplierDocumentsCard ────────────────────────────────────────────────────
// Shows every evidence file the supplier uploaded across all linked questionnaires

function SupplierDocumentsCard({ records }: { records: SupplierQuestionnaireRecord[] }) {
  // Collect every file from every questionnaire record
  const allFiles: Array<FileMeta & { questionId: string; questionLabel: string; recordId: string }> = [];

  for (const rec of records) {
    const filesMeta = (rec.responses?._files ?? {}) as Record<string, FileMeta[]>;
    for (const [questionId, files] of Object.entries(filesMeta)) {
      const bankQ = QUESTION_MAP[questionId];
      const questionLabel = bankQ?.questionFr ?? questionId;
      for (const f of files) {
        allFiles.push({ ...f, questionId, questionLabel, recordId: rec.id });
      }
    }
  }

  const submittedRecords = records.filter(r => r.status === 'completed' || r.submitted_at);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Paperclip className="h-5 w-5 text-primary" />
            Documents attached by the supplier
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={allFiles.length > 0 ? 'default' : 'secondary'}>
              {allFiles.length} file{allFiles.length !== 1 ? 's' : ''}
            </Badge>
            {submittedRecords.length > 0 && (
              <span className="text-xs text-muted-foreground">
                Submitted on {new Date(submittedRecords[0].submitted_at!).toLocaleDateString('en-US')}
              </span>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {allFiles.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground space-y-1">
            <Paperclip className="h-8 w-8 mx-auto opacity-30" />
            <p className="text-sm">No documents attached by the supplier.</p>
            <p className="text-xs">
              {records.length === 0
                ? 'No questionnaire submitted by the supplier for this evaluation.'
                : 'The supplier did not attach any supporting documents when submitting the questionnaire.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Group files by the question they belong to */}
            {Object.entries(
              allFiles.reduce<Record<string, typeof allFiles>>((acc, f) => {
                (acc[f.questionId] = acc[f.questionId] || []).push(f);
                return acc;
              }, {})
            ).map(([questionId, files]) => (
              <div key={questionId} className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                  <ClipboardList className="h-3.5 w-3.5" />
                  {files[0].questionLabel}
                </p>
                <div className="space-y-2 pl-5">
                  {files.map((f, i) => <EvidenceFileRow key={i} file={f} />)}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── ConsultantQuestionsCategory ─────────────────────────────────────────────

function ConsultantQACategory({
  category,
  responses,
}: {
  category: string;
  responses: QuestionnaireResponse[];
}) {
  const [open, setOpen] = useState(true);

  return (
    <div className="border rounded-xl overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/40 hover:bg-muted/60 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          {open
            ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
            : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
          <span className="font-semibold text-sm">{CATEGORY_LABELS[category] || category}</span>
          <Badge variant="secondary" className="text-xs">{responses.length}</Badge>
        </div>
        <CheckCircle2 className="h-4 w-4 text-green-500" />
      </button>

      {open && (
        <div className="divide-y">
          {responses.map((r, idx) => {
            const bankQ = QUESTION_MAP[r.questionId];
            const label = bankQ?.questionFr ?? r.questionId;
            const conf = r.confidence ? CONFIDENCE_CFG[r.confidence] : null;

            return (
              <div key={r.questionId} className="px-4 py-3 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="text-xs font-mono text-muted-foreground mt-0.5 shrink-0">{idx + 1}.</span>
                  <div className="flex-1 space-y-1.5">
                    <p className="text-sm font-medium leading-snug">{label}</p>
                    <div className="text-sm">{formatAnswer(r.answer)}</div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {conf && (
                        <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', conf.cls)}>
                          Confidence: {conf.label}
                        </span>
                      )}
                      {r.answeredBy && r.answeredBy !== 'supplier' && (
                        <span className="text-xs text-muted-foreground">Provided by the consultant</span>
                      )}
                    </div>
                    {r.notes && (
                      <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                        <span className="font-semibold text-slate-500">Note: </span>
                        {r.notes}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── ConsultantQASheet ────────────────────────────────────────────────────────

function ConsultantQASheet({
  open,
  onOpenChange,
  responses,
  sector,
  evaluatedAt,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  responses: QuestionnaireResponse[];
  sector: SupplierSector | null;
  evaluatedAt: string;
}) {
  const grouped = responses.reduce<Record<string, QuestionnaireResponse[]>>((acc, r) => {
    const cat = QUESTION_MAP[r.questionId]?.category ?? 'other';
    (acc[cat] = acc[cat] || []).push(r);
    return acc;
  }, {});

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl flex flex-col p-0" side="right">
        <SheetHeader className="px-6 py-4 border-b space-y-1">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="h-5 w-5 text-primary" />
            TPRM questionnaire answers
          </SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary">{sector === 'it' ? 'IT' : 'Non-IT'}</Badge>
            <Badge variant="outline">{responses.length} question{responses.length > 1 ? 's' : ''} answered</Badge>
            <span>Evaluation of {new Date(evaluatedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="flex-1 px-6 py-4">
          <div className="space-y-3">
            {Object.keys(grouped).length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No answers recorded.</p>
              </div>
            ) : (
              Object.entries(grouped).map(([cat, items]) => (
                <ConsultantQACategory key={cat} category={cat} responses={items} />
              ))
            )}
          </div>
          <Separator className="my-4" />
          <p className="text-xs text-center text-muted-foreground pb-4">TPRM Questionnaire · Riskora</p>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

// ─── SupplierQACategorySection ────────────────────────────────────────────────
// Extracted so useState is called at the component level, not inside .map()

function SupplierQACategorySection({
  category,
  questions,
  responses,
  filesMeta,
}: {
  category: string;
  questions: ReturnType<typeof getQuestionsForSupplier>;
  responses: Record<string, unknown>;
  filesMeta: Record<string, FileMeta[]>;
}) {
  const [open, setOpen] = useState(true);

  const answeredCount = questions.filter(q => {
    const v = responses[q.id];
    return v !== undefined && v !== '' && v !== null;
  }).length;

  return (
    <div className="border rounded-xl overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/40 hover:bg-muted/60 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
          <span className="font-semibold text-sm">{CATEGORY_LABELS[category] || category}</span>
          <Badge variant="secondary" className="text-xs">{answeredCount}/{questions.length}</Badge>
        </div>
        {answeredCount === questions.length
          ? <CheckCircle2 className="h-4 w-4 text-green-500" />
          : <AlertCircle className="h-4 w-4 text-amber-400" />}
      </button>

      {open && (
        <div className="divide-y">
          {questions.map((q, idx) => {
            const answer  = responses[q.id];
            const qFiles  = filesMeta[q.id] || [];
            const isAnswered = answer !== undefined && answer !== '' && answer !== null;

            let displayAnswer: React.ReactNode;
            if (!isAnswered) {
              displayAnswer = <span className="text-muted-foreground italic">Not answered</span>;
            } else if (typeof answer === 'boolean') {
              displayAnswer = (
                <Badge className={cn('font-medium', answer ? 'bg-green-600 text-white' : 'bg-red-500 text-white')}>
                  {answer ? '✓ Yes' : '✗ No'}
                </Badge>
              );
            } else if (Array.isArray(answer)) {
              const labels = (answer as string[]).map(v => {
                const opt = q.options?.find(o => o.value === v);
                return opt?.labelFr || opt?.label || v;
              });
              displayAnswer = <div className="flex flex-wrap gap-1">{labels.map((l, i) => <Badge key={i} variant="secondary">{l}</Badge>)}</div>;
            } else if (typeof answer === 'string') {
              const opt = q.options?.find(o => o.value === answer);
              displayAnswer = <span className="font-medium">{opt?.labelFr || opt?.label || answer}</span>;
            } else {
              displayAnswer = <span>{String(answer)}</span>;
            }

            return (
              <div key={q.id} className={cn('px-4 py-3 space-y-2', !isAnswered && 'bg-amber-50/30')}>
                <div className="flex items-start gap-2">
                  <span className="text-xs font-mono text-muted-foreground mt-0.5 shrink-0">{idx + 1}.</span>
                  <div className="flex-1 space-y-1.5">
                    <p className="text-sm font-medium leading-snug">
                      {q.questionFr}
                      {q.required && <Badge variant="destructive" className="ml-2 text-[10px] h-4 px-1.5">Required</Badge>}
                    </p>
                    <div className="text-sm">{displayAnswer}</div>
                    {qFiles.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                          <Paperclip className="h-3 w-3" />
                          Supporting documents ({qFiles.length})
                        </div>
                        {qFiles.map((f, fi) => <EvidenceFileRow key={fi} file={f} />)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── SupplierQASheet ──────────────────────────────────────────────────────────

function SupplierQASheet({
  open,
  onOpenChange,
  record,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  record: SupplierQuestionnaireRecord;
}) {
  const sector   = (record.supplier_sector   ?? 'non-it') as SupplierSector;
  const scenario = (record.supplier_scenario ?? 'new')    as import('@/types/evaluation').SupplierScenario;
  const svcType  = (record.service_type      ?? null)     as import('@/types/evaluation').ServiceType | null;

  const questions = getQuestionsForSupplier(scenario, sector, svcType);
  const responses = record.responses ?? {};
  const filesMeta = (responses._files ?? {}) as Record<string, FileMeta[]>;

  const byCategory = questions.reduce<Record<string, typeof questions>>((acc, q) => {
    (acc[q.category] = acc[q.category] || []).push(q);
    return acc;
  }, {});

  const answered   = questions.filter(q => { const v = responses[q.id]; return v !== undefined && v !== '' && v !== null; }).length;
  const totalFiles = Object.values(filesMeta).reduce((s, a) => s + a.length, 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl flex flex-col p-0" side="right">
        <SheetHeader className="px-6 py-4 border-b space-y-1">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="h-5 w-5 text-primary" />
            Supplier answers
          </SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary">{sector === 'it' ? 'IT' : 'Non-IT'}</Badge>
            <Badge variant="outline">{answered} / {questions.length} questions answered</Badge>
            {totalFiles > 0 && (
              <Badge className="bg-blue-600 text-white">
                <Paperclip className="h-3 w-3 mr-1" />
                {totalFiles} file{totalFiles > 1 ? 's' : ''} attached
              </Badge>
            )}
            {record.submitted_at && (
              <span>Submitted on {new Date(record.submitted_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            )}
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="flex-1 px-6 py-4">
          <div className="space-y-3">
            {Object.entries(byCategory).map(([cat, qs]) => (
              <SupplierQACategorySection
                key={cat}
                category={cat}
                questions={qs}
                responses={responses}
                filesMeta={filesMeta}
              />
            ))}
          </div>
          <Separator className="my-4" />
          <p className="text-xs text-center text-muted-foreground pb-4">TPRM Questionnaire · Riskora</p>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

// ─── CriticalityDimensionsCard ────────────────────────────────────────────────

function CriticalityDimensionsCard({ score }: { score: CriticalityScore }) {
  const cfg = CRIT_CFG[score.criticalityLevel] ?? CRIT_CFG['medium'];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            TPRM criticality score
          </div>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold">{score.overallScore}</span>
            <span className="text-sm text-muted-foreground">/ 100</span>
            <Badge className={cfg.badge}>{cfg.label}</Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {Object.entries(score.dimensionScores).map(([dim, val]) => {
            const dimCfg = val >= 75 ? CRIT_CFG['critical'] : val >= 50 ? CRIT_CFG['high'] : val >= 25 ? CRIT_CFG['medium'] : CRIT_CFG['low'];
            return (
              <div key={dim} className="space-y-1">
                <div className="flex justify-between items-center text-sm">
                  <span className="font-medium text-slate-700">{DIM_LABELS[dim] ?? dim}</span>
                  <span className="font-bold tabular-nums">{val} / 100</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className={cn('h-full rounded-full transition-all', dimCfg.bar)} style={{ width: `${val}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {score.riskFactors.length > 0 && (
          <div className="pt-2 space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Risk factors</p>
            <ul className="space-y-1">
              {score.riskFactors.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <AlertCircle className="h-3.5 w-3.5 text-orange-400 mt-0.5 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {score.mitigatingFactors.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Mitigating factors</p>
            <ul className="space-y-1">
              {score.mitigatingFactors.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-500 mt-0.5 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {score.recommendations.length > 0 && (
          <div className="space-y-1 border-t pt-3">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Recommendations</p>
            <ul className="space-y-1">
              {score.recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <Shield className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function EvaluationAnswersViewer({ supplierId, evaluationId }: Props) {
  const [loading, setLoading]     = useState(true);
  const [record, setRecord]       = useState<EvaluationRecord | null>(null);
  const [supplierQRs, setSupplierQRs] = useState<SupplierQuestionnaireRecord[]>([]);
  const [qaSheetOpen, setQaSheetOpen] = useState(false);
  const [selectedQR, setSelectedQR]   = useState<SupplierQuestionnaireRecord | null>(null);

  useEffect(() => {
    if (!supplierId) return;

    let cancelled = false;
    setLoading(true);

    (async () => {
      // 1. Load the evaluation record
      let query = supabase
        .from('tprm_evaluations')
        .select('id, status, overall_score, criticality_level, evaluation_data, updated_at')
        .eq('supplier_id', supplierId);

      if (evaluationId) {
        query = query.eq('id', evaluationId);
      } else {
        query = query
          .in('status', ['approved', 'completed', 'rejected'])
          .order('updated_at', { ascending: false })
          .limit(1);
      }

      const { data: evalData, error: evalErr } = await query.maybeSingle();

      if (evalErr) console.error('[EvaluationAnswersViewer] eval load error:', evalErr.message);

      const ev = evalData ? (evalData as unknown as EvaluationRecord) : null;
      if (!cancelled) setRecord(ev);

      // 2. Load linked questionnaire_responses (supplier-submitted)
      if (ev?.id) {
        const { data: qrData, error: qrErr } = await supabase
          .from('questionnaire_responses')
          .select('id, questionnaire_type, supplier_sector, supplier_scenario, service_type, responses, status, submitted_at')
          .eq('tprm_evaluation_id', ev.id)
          .order('created_at', { ascending: false });

        if (qrErr) console.error('[EvaluationAnswersViewer] qr load error:', qrErr.message);
        if (!cancelled) setSupplierQRs((qrData ?? []) as SupplierQuestionnaireRecord[]);
      } else {
        // Fallback: query by supplier_id when no evaluation is matched (only if no specific evaluationId was requested)
        if (!evaluationId) {
          const { data: qrData } = await supabase
            .from('questionnaire_responses')
            .select('id, questionnaire_type, supplier_sector, supplier_scenario, service_type, responses, status, submitted_at')
            .eq('supplier_id', supplierId)
            .order('created_at', { ascending: false });

          if (!cancelled) setSupplierQRs((qrData ?? []) as SupplierQuestionnaireRecord[]);
        } else {
          if (!cancelled) setSupplierQRs([]);
        }
      }

      if (!cancelled) setLoading(false);
    })();

    return () => { cancelled = true; };
  }, [supplierId, evaluationId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin mr-2" />
        Loading evaluation…
      </div>
    );
  }

  if (!record) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Shield className="h-12 w-12 mx-auto mb-4 opacity-30" />
        <p className="font-medium text-slate-700">No finalized TPRM evaluation</p>
        <p className="text-sm mt-1">The evaluation will appear here once approved or completed by the consultant.</p>
      </div>
    );
  }

  const ev = record.evaluation_data;
  const consultantResponses: QuestionnaireResponse[] = ev?.questionnaireResponses ?? [];
  const score      = ev?.criticalityScore ?? null;
  const sector     = ev?.supplierSector ?? null;

  const statusCfg = record.status === 'approved'
    ? { label: 'Approved', cls: 'bg-green-500 text-white' }
    : record.status === 'rejected'
    ? { label: 'Rejected', cls: 'bg-red-500 text-white' }
    : { label: 'Completed', cls: 'bg-blue-500 text-white' };

  // Completed supplier questionnaires (with answers)
  const completedQRs = supplierQRs.filter(r => r.status === 'completed' || r.submitted_at);

  return (
    <div className="space-y-6">
      {/* ── Status bar ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        <Badge className={statusCfg.cls}>{statusCfg.label}</Badge>
        {record.criticality_level && (
          <Badge className={CRIT_CFG[record.criticality_level]?.badge ?? ''}>
            Criticality: {CRIT_CFG[record.criticality_level]?.label ?? record.criticality_level}
          </Badge>
        )}
        {record.overall_score !== null && (
          <span className="text-sm text-muted-foreground">
            Overall score: <strong>{record.overall_score} / 100</strong>
          </span>
        )}
        <span className="text-sm text-muted-foreground ml-auto">
          Updated on {new Date(record.updated_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
        </span>
      </div>

      {/* ── Supplier documents ────────────────────────────────────────── */}
      <SupplierDocumentsCard records={supplierQRs} />

      {/* ── Supplier questionnaire answers (for each completed QR) ─────────── */}
      {completedQRs.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-5 w-5 text-primary" />
              Supplier self-assessment questionnaire
              <Badge variant="secondary">{completedQRs.length} submission{completedQRs.length > 1 ? 's' : ''}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {completedQRs.map(qr => {
              const filesMeta = (qr.responses?._files ?? {}) as Record<string, FileMeta[]>;
              const totalFiles = Object.values(filesMeta).reduce((s, a) => s + a.length, 0);
              return (
                <div key={qr.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium capitalize">
                      {qr.questionnaire_type?.replace(/_/g, ' ') ?? 'Questionnaire'}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {qr.submitted_at && (
                        <span>Submitted on {new Date(qr.submitted_at).toLocaleDateString('en-US')}</span>
                      )}
                      {totalFiles > 0 && (
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <Paperclip className="h-2.5 w-2.5" />
                          {totalFiles} file{totalFiles > 1 ? 's' : ''}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setSelectedQR(qr); setQaSheetOpen(true); }}
                  >
                    <Eye className="h-3.5 w-3.5 mr-1.5" />
                    View answers
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* ── Consultant Q&A ──────────────────────────────────────────────────── */}
      {consultantResponses.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="h-5 w-5 text-primary" />
                Questions answered by the consultant
                <Badge variant="secondary">{consultantResponses.length}</Badge>
              </CardTitle>
              <Button variant="outline" size="sm" onClick={() => { setSelectedQR(null); setQaSheetOpen(true); }}>
                <Eye className="h-4 w-4 mr-1.5" />
                View details
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {consultantResponses.slice(0, 5).map((r, idx) => {
                const label = QUESTION_MAP[r.questionId]?.questionFr ?? r.questionId;
                return (
                  <div key={r.questionId} className="flex items-start gap-3 py-2 border-b last:border-0">
                    <span className="text-xs font-mono text-muted-foreground mt-1 shrink-0 w-5">{idx + 1}.</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 truncate" title={label}>{label}</p>
                      {r.notes && <p className="text-xs text-slate-500 mt-0.5 truncate">{r.notes}</p>}
                    </div>
                    <div className="shrink-0">{formatAnswer(r.answer)}</div>
                  </div>
                );
              })}
              {consultantResponses.length > 5 && (
                <p className="text-xs text-center text-muted-foreground pt-1">
                  + {consultantResponses.length - 5} more —{' '}
                  <button
                    className="text-primary underline-offset-2 hover:underline"
                    onClick={() => { setSelectedQR(null); setQaSheetOpen(true); }}
                  >
                    view all
                  </button>
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Criticality score ───────────────────────────────────────────────── */}
      {score && <CriticalityDimensionsCard score={score} />}

      {/* ── Validation notes ────────────────────────────────────────────────── */}
      {(ev?.reviewNotes || ev?.approvalNotes) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Consultant validation notes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {ev.reviewNotes && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 whitespace-pre-wrap">
                <p className="text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Evaluator comments</p>
                {ev.reviewNotes}
              </div>
            )}
            {ev.approvalNotes && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-slate-700 whitespace-pre-wrap">
                <p className="text-xs font-semibold text-blue-600 mb-1 uppercase tracking-wide">Approval conditions</p>
                {ev.approvalNotes}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Sheets ──────────────────────────────────────────────────────────── */}
      {/* Consultant Q&A sheet */}
      <ConsultantQASheet
        open={qaSheetOpen && selectedQR === null}
        onOpenChange={v => { if (!v) setQaSheetOpen(false); }}
        responses={consultantResponses}
        sector={sector}
        evaluatedAt={record.updated_at}
      />

      {/* Supplier questionnaire sheet */}
      {selectedQR && (
        <SupplierQASheet
          open={qaSheetOpen && selectedQR !== null}
          onOpenChange={v => { if (!v) { setQaSheetOpen(false); setSelectedQR(null); } }}
          record={selectedQR}
        />
      )}
    </div>
  );
}
