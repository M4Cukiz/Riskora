/**
 * SupplierResponseViewer
 *
 * Opens as a Sheet (slide-over) from SupplierDetail.
 * Displays all Q&A from a completed questionnaire_responses row,
 * grouped by category, and lets the client download evidence files
 * stored in Supabase Storage.
 */

import React, { useState } from 'react';
import { supabase } from 'integrations/supabase/client';
import { getQuestionsForSupplier, CATEGORY_LABELS } from '@/data/questionnaire-bank';
import { QuestionnaireQuestion, SupplierSector, SupplierScenario, ServiceType } from '@/types/evaluation';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  CheckCircle2, AlertCircle, FileText, FileImage, FileSpreadsheet,
  File, Download, Loader2, ChevronDown, ChevronRight, Paperclip,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// ─── Types ───────────────────────────────────────────────────────────────────

interface FileMeta {
  name: string;
  path: string;
  size: number;
  type: string;
}

export interface QuestionnaireResponseRecord {
  id: string;
  supplier_sector: string | null;
  supplier_scenario: string | null;
  service_type: string | null;
  responses: Record<string, unknown>;
  submitted_at: string | null;
  questionnaire_type: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: QuestionnaireResponseRecord | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (b: number) =>
  b < 1024 ? `${b} B` : b < 1_048_576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1_048_576).toFixed(1)} MB`;

const getFileIcon = (type: string) => {
  if (type.includes('pdf')) return <FileText className="h-4 w-4 text-red-500 shrink-0" />;
  if (type.includes('sheet') || type.includes('excel')) return <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />;
  if (type.includes('image')) return <FileImage className="h-4 w-4 text-blue-500 shrink-0" />;
  return <File className="h-4 w-4 text-muted-foreground shrink-0" />;
};

function formatAnswer(question: QuestionnaireQuestion, value: unknown): React.ReactNode {
  if (value === undefined || value === null || value === '') {
    return <span className="text-muted-foreground italic">Not answered</span>;
  }

  if (typeof value === 'boolean') {
    return (
      <Badge variant={value ? 'default' : 'secondary'} className={cn(value ? 'bg-green-600' : 'bg-red-500 text-white')}>
        {value ? '✓ Yes' : '✗ No'}
      </Badge>
    );
  }

  if (Array.isArray(value)) {
    const labels = (value as string[]).map(v => {
      const opt = question.options?.find(o => o.value === v);
      return opt?.labelFr || opt?.label || v;
    });
    return (
      <div className="flex flex-wrap gap-1">
        {labels.map((l, i) => <Badge key={i} variant="secondary">{l}</Badge>)}
      </div>
    );
  }

  if (typeof value === 'string') {
    // Single select: try to resolve option label
    const opt = question.options?.find(o => o.value === value);
    if (opt) {
      return <span className="font-medium">{opt.labelFr || opt.label}</span>;
    }
    return <span className="whitespace-pre-wrap">{value}</span>;
  }

  return <span>{String(value)}</span>;
}

// ─── Evidence File Row ────────────────────────────────────────────────────────

function EvidenceFileRow({ file }: { file: FileMeta }) {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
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
    } catch {
      toast.error(`Error downloading "${file.name}"`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 border text-xs">
      {getFileIcon(file.type)}
      <div className="flex-1 min-w-0">
        <span className="truncate font-medium block">{file.name}</span>
        <span className="text-muted-foreground">{fmt(file.size)}</span>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="h-7 px-2 gap-1 text-xs"
        disabled={downloading}
        onClick={handleDownload}
      >
        {downloading
          ? <Loader2 className="h-3 w-3 animate-spin" />
          : <Download className="h-3 w-3" />}
        Download
      </Button>
    </div>
  );
}

// ─── Category Section ─────────────────────────────────────────────────────────

function CategorySection({
  category,
  questions,
  responses,
  filesMeta,
}: {
  category: string;
  questions: QuestionnaireQuestion[];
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
            const answer = responses[q.id];
            const qFiles = filesMeta[q.id] || [];
            const isAnswered = answer !== undefined && answer !== '' && answer !== null;

            return (
              <div key={q.id} className={cn('px-4 py-3 space-y-2', !isAnswered && 'bg-amber-50/30')}>
                <div className="flex items-start gap-2">
                  <span className="text-xs font-mono text-muted-foreground mt-0.5 shrink-0">
                    {idx + 1}.
                  </span>
                  <div className="flex-1 space-y-1.5">
                    <p className="text-sm font-medium leading-snug">
                      {q.questionFr}
                      {q.required && (
                        <Badge variant="destructive" className="ml-2 text-[10px] h-4 px-1.5">Required</Badge>
                      )}
                    </p>
                    <div className="text-sm text-slate-700">
                      {formatAnswer(q, answer)}
                    </div>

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

// ─── Main Component ───────────────────────────────────────────────────────────

export function SupplierResponseViewer({ open, onOpenChange, record }: Props) {
  if (!record) return null;

  const sector = (record.supplier_sector ?? 'non-it') as SupplierSector;
  const scenario = (record.supplier_scenario ?? 'new') as SupplierScenario;
  const svcType = (record.service_type ?? null) as ServiceType | null;

  const questions = getQuestionsForSupplier(scenario, sector, svcType);
  const responses = record.responses ?? {};

  // Extract file metadata stored under reserved key `_files`
  const filesMeta = (responses._files ?? {}) as Record<string, FileMeta[]>;

  // Group questions by category
  const byCategory = questions.reduce<Record<string, QuestionnaireQuestion[]>>((acc, q) => {
    (acc[q.category] = acc[q.category] || []).push(q);
    return acc;
  }, {});

  const answered = questions.filter(q => {
    const v = responses[q.id];
    return v !== undefined && v !== '' && v !== null;
  }).length;

  const totalFiles = Object.values(filesMeta).reduce((sum, arr) => sum + arr.length, 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl flex flex-col p-0" side="right">
        <SheetHeader className="px-6 py-4 border-b space-y-1">
          <SheetTitle className="text-lg">Supplier answers</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary" className="capitalize">
              {sector === 'it' ? 'IT' : 'Non-IT'}
            </Badge>
            {record.submitted_at && (
              <span>Submitted on {new Date(record.submitted_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            )}
            <Badge variant="outline">{answered}/{questions.length} questions answered</Badge>
            {totalFiles > 0 && (
              <Badge className="bg-blue-600 text-white">
                <Paperclip className="h-3 w-3 mr-1" />
                {totalFiles} document{totalFiles > 1 ? 's' : ''} attached
              </Badge>
            )}
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 px-6 py-4">
          <div className="space-y-3">
            {Object.keys(byCategory).map(cat => (
              <CategorySection
                key={cat}
                category={cat}
                questions={byCategory[cat]}
                responses={responses}
                filesMeta={filesMeta}
              />
            ))}

            {questions.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No questions available for this supplier profile.</p>
              </div>
            )}
          </div>
          <Separator className="my-4" />
          <p className="text-xs text-center text-muted-foreground pb-4">
            TPRM Questionnaire · Riskora
          </p>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
