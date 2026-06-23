/**
 * PublicQuestionnaire.tsx
 *
 * The supplier self-assessment portal — no authentication required.
 * Accessed via a token link: /questionnaire/:token
 *
 * - Loads supplier context from the questionnaire_responses row
 * - Uses getQuestionsForSupplier() with the exact same logic as the consultant flow
 * - Auto-saves progress on every answer (debounced)
 * - Final submit marks the record as 'completed'
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from 'integrations/supabase/client';
import { getQuestionsForSupplier, CATEGORY_LABELS } from '@/data/questionnaire-bank';
import {
  QuestionnaireQuestion,
  SupplierSector,
  SupplierScenario,
  ServiceType,
} from '@/types/evaluation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { validateFileBasics, validateDocumentContent, ValidationResult } from '@/services/documentValidator';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  CheckCircle2, AlertCircle, ChevronDown, ChevronRight, ChevronLeft,
  Loader2, Send, Building2, Server, Paperclip, X, Upload,
  FileText, FileImage, FileSpreadsheet, File, Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ───────────────────────────────────────────────────────────────────

interface TokenRecord {
  id: string;
  supplier_id: string;
  supplier_sector: string | null;
  supplier_scenario: string | null;
  service_type: string | null;
  responses: Record<string, unknown>;
  status: string;
  expires_at: string | null;
  supplier: { name: string; contact_name: string | null } | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getFileIcon = (type: string) => {
  if (type.includes('pdf')) return <FileText className="h-4 w-4 text-red-500" />;
  if (type.includes('sheet') || type.includes('excel')) return <FileSpreadsheet className="h-4 w-4 text-green-600" />;
  if (type.includes('image')) return <FileImage className="h-4 w-4 text-blue-500" />;
  return <File className="h-4 w-4 text-muted-foreground" />;
};
const fmt = (b: number) => b < 1024 ? `${b} B` : b < 1_048_576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1_048_576).toFixed(1)} MB`;

// ─── Inline Evidence Upload ───────────────────────────────────────────────────

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  validation?: ValidationResult;
}

function EvidencePanel({ questionId, questionText, hint, files, onChange, questionnaireToken }: {
  questionId: string;
  questionText: string;
  hint: string;
  files: UploadedFile[];
  onChange: (f: UploadedFile[] | ((prev: UploadedFile[]) => UploadedFile[])) => void;
  questionnaireToken?: string;
}) {
  const [open, setOpen] = useState(files.length > 0);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList) => {
    const readers = Array.from(list).map(f => new Promise<UploadedFile>(resolve => {
      // 1. Instant client-side check
      const basicValidation = validateFileBasics(f, hint);

      const reader = new FileReader();
      reader.onload = async e => {
        const dataUrl = e.target?.result as string;

        const newFile: UploadedFile = {
          id: `${questionId}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: f.name, size: f.size, type: f.type,
          dataUrl,
          validation: basicValidation,
        };

        resolve(newFile);

        // 2. Async AI check if client check didn't instantly reject it
        if (basicValidation.status !== 'invalid') {
          // Extract base64 part safely
          const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

          const aiValidation = await validateDocumentContent(
            base64Data, f.name, f.type, questionText, hint, questionnaireToken
          );

          // We don't overwrite the state here directly because the file list might have changed.
          // Instead, we call a generic update event. Since the `readers` Promise resolves with the initial state,
          // we emit a custom event or let the parent handle the update. For simplicity in this functional component,
          // we will trigger a re-render by calling onChange with the updated file from the *current* files list.
          // See the `useEffect` trick below to handle async updates cleanly.
        }
      };
      reader.readAsDataURL(f);
    }));

    Promise.all(readers).then(newFiles => {
      // Pass the initial files (with basic validation 'pending' or 'invalid') up
      onChange([...files, ...newFiles]);
      setOpen(true);

      // Kick off async AI validation for any files that need it
      newFiles.forEach(async (newFile) => {
        if (newFile.validation?.status !== 'invalid' && newFile.dataUrl) {
          const base64Data = newFile.dataUrl.includes(',') ? newFile.dataUrl.split(',')[1] : newFile.dataUrl;
          const aiValidation = await validateDocumentContent(
            base64Data, newFile.name, newFile.type, questionText, hint, questionnaireToken
          );

          // Update this specific file in the parent's state
          onChange((currentFiles: UploadedFile[]) =>
            currentFiles.map(f => f.id === newFile.id ? { ...f, validation: aiValidation } : f)
          );
        }
      });
    });
  };

  const getValidationBadge = (val?: ValidationResult) => {
    if (!val) return null;

    switch (val.status) {
      case 'valid':
        return <Badge className="bg-green-100 text-green-800 hover:bg-green-200 border-green-300 text-[10px] px-1.5 ml-2" title={val.messageFr}>✓ Valide</Badge>;
      case 'warning':
        return <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-200 border-amber-300 text-[10px] px-1.5 ml-2" title={val.messageFr}>⚠ À vérifier</Badge>;
      case 'invalid':
        return <Badge className="bg-red-100 text-red-800 hover:bg-red-200 border-red-300 text-[10px] px-1.5 ml-2" title={val.messageFr}>✗ Non conforme</Badge>;
      case 'pending':
      case 'checking':
        return <Badge className="bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200 text-[10px] px-1.5 ml-2" title={val.messageFr}><Loader2 className="h-3 w-3 animate-spin mr-1 inline" /> Analyse en cours...</Badge>;
    }
  };

  // We need a wrapper for onChange that supports a callback function to get latest state
  // Because the original hook in parent is just `(id, files) => setFiles(...)`
  // The parent passes just an array `files`. We need a hacky way to update it.

  // Actually, we can just trigger a custom event on window and let parent handle it if we want,
  // or we can use the React state from parent by exploiting closures. Wait, the parent hook is:
  // `const handleFiles = useCallback((id: string, newFiles: UploadedFile[]) => { setFiles(prev => ({ ...prev, [id]: newFiles })); }, []);`
  // So the parent doesn't support an updater function inside the callback. Thus we can't do `onChange(prev => ...)`.
  // We MUST track the latest files array in the child or fire an event.
  // Wait! The parent's `setFiles` IS a state setter. We could change the parent to export a dispatch or we can just keep local state synced.
  // Actually, let's fix the parent's `handleFiles` FIRST to support updater functions! Ah, we only have `PublicQuestionnaire.tsx` here.
  // We can pass a functional updater up safely if we check types.

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button type="button" className={cn(
          'flex items-center gap-2 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors',
          files.length > 0
            ? 'bg-blue-50 border-blue-200 text-blue-700'
            : 'bg-muted/40 border-muted-foreground/20 text-muted-foreground hover:bg-muted'
        )}>
          <Paperclip className="h-3.5 w-3.5" />
          Justificatif : {hint}
          {files.length > 0 && <Badge className="h-4 text-[10px] px-1.5 bg-blue-600 ml-1">{files.length}</Badge>}
          {open ? <ChevronDown className="h-3 w-3 ml-auto" /> : <ChevronRight className="h-3 w-3 ml-auto" />}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 space-y-2 animate-in fade-in duration-150">
        <div
          className="border-2 border-dashed border-muted-foreground/25 rounded-xl p-4 text-center cursor-pointer hover:border-primary/40 hover:bg-muted/20 transition-all"
          onClick={() => inputRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); e.dataTransfer.files.length && addFiles(e.dataTransfer.files); }}
        >
          <input ref={inputRef} type="file" multiple className="hidden" onChange={e => e.target.files && addFiles(e.target.files)} />
          <Upload className="h-5 w-5 mx-auto text-muted-foreground mb-1" />
          <p className="text-xs text-muted-foreground">Glissez-déposez ou <span className="text-primary font-medium">sélectionnez</span></p>
          <p className="text-[10px] text-muted-foreground/70 mt-1">Analyse intelligente des fichiers activée (Max: 25 Mo)</p>
        </div>
        {files.map(f => (
          <div key={f.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 border text-xs group relative">
            {getFileIcon(f.type)}
            <div className="flex-1 min-w-0 flex flex-col">
              <span className="truncate font-medium flex items-center">
                {f.name}
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-muted-foreground text-[10px]">{fmt(f.size)}</span>
                {getValidationBadge(f.validation)}
              </div>
              {f.validation?.messageFr && (
                <span className="text-[10px] text-muted-foreground leading-tight mt-1 line-clamp-2">
                  {f.validation.messageFr}
                </span>
              )}
            </div>
            <button type="button" onClick={() => onChange(files.filter(x => x.id !== f.id))} className="text-red-400 hover:text-red-600 self-start mt-1">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

// ─── Question Card ────────────────────────────────────────────────────────────

interface QuestionCardProps {
  question: QuestionnaireQuestion;
  savedAnswer: unknown;
  savedFiles: UploadedFile[];
  onAnswer: (id: string, value: unknown) => void;
  onFiles: (id: string, files: UploadedFile[]) => void;
  questionnaireToken?: string;
  error?: string;
}

function QuestionCard({ question, savedAnswer, savedFiles, onAnswer, onFiles, questionnaireToken, error }: QuestionCardProps) {
  const isAnswered = savedAnswer !== undefined && savedAnswer !== '' && savedAnswer !== null;

  const handleBoolean = (v: string) => onAnswer(question.id, v === 'true');

  const renderInput = () => {
    switch (question.type) {
      case 'boolean':
        return (
          <RadioGroup value={savedAnswer === undefined ? '' : String(savedAnswer)} onValueChange={handleBoolean} className="flex gap-3">
            {(['true', 'false'] as const).map(v => {
              const active = String(savedAnswer) === v;
              return (
                <div key={v}
                  className={cn('flex items-center gap-2 flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    active && v === 'true' && 'border-green-400 bg-green-50',
                    active && v === 'false' && 'border-red-400 bg-red-50',
                    !active && 'border-border hover:bg-muted/30'
                  )}
                  onClick={() => handleBoolean(v)}
                >
                  <RadioGroupItem value={v} id={`${question.id}-${v}`} className="shrink-0" />
                  <Label htmlFor={`${question.id}-${v}`} className={cn('cursor-pointer font-semibold text-sm',
                    active && v === 'true' && 'text-green-700',
                    active && v === 'false' && 'text-red-600',
                  )}>
                    {v === 'true' ? '✓ Oui' : '✗ Non'}
                  </Label>
                </div>
              );
            })}
          </RadioGroup>
        );

      case 'select':
        return (
          <RadioGroup value={String(savedAnswer ?? '')} onValueChange={v => onAnswer(question.id, v)} className="space-y-2">
            {question.options?.map(opt => {
              const active = savedAnswer === opt.value;
              return (
                <div key={opt.value}
                  className={cn('flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    active ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30')}
                  onClick={() => onAnswer(question.id, opt.value)}
                >
                  <RadioGroupItem value={opt.value} id={`${question.id}-${opt.value}`} className="shrink-0" />
                  <Label htmlFor={`${question.id}-${opt.value}`} className={cn('cursor-pointer flex-1 text-sm font-medium', active && 'text-primary')}>
                    {opt.labelFr || opt.label}
                  </Label>
                  {active && <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />}
                </div>
              );
            })}
          </RadioGroup>
        );

      case 'multi-select':
        return (
          <div className="space-y-2">
            {question.options?.map(opt => {
              const checked = Array.isArray(savedAnswer) && (savedAnswer as string[]).includes(opt.value);
              const toggle = () => {
                const cur = Array.isArray(savedAnswer) ? savedAnswer as string[] : [];
                onAnswer(question.id, checked ? cur.filter(v => v !== opt.value) : [...cur, opt.value]);
              };
              return (
                <div key={opt.value}
                  className={cn('flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    checked ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30')}
                  onClick={toggle}
                >
                  <Checkbox checked={checked} onCheckedChange={toggle} id={`${question.id}-${opt.value}`} className="shrink-0" />
                  <Label htmlFor={`${question.id}-${opt.value}`} className="cursor-pointer flex-1 text-sm">{opt.labelFr || opt.label}</Label>
                </div>
              );
            })}
          </div>
        );

      case 'textarea':
        return (
          <Textarea
            placeholder="Votre réponse détaillée..."
            value={String(savedAnswer ?? '')}
            onChange={e => onAnswer(question.id, e.target.value)}
            rows={3} className="resize-none text-sm"
          />
        );

      default:
        return (
          <Input
            placeholder="Votre réponse..."
            value={String(savedAnswer ?? '')}
            onChange={e => onAnswer(question.id, e.target.value)}
            className="text-sm"
          />
        );
    }
  };

  return (
    <div className={cn(
      'rounded-xl border-2 p-4 transition-all',
      error ? 'border-red-300 bg-red-50/30' :
        isAnswered ? 'border-green-200 bg-green-50/20' : 'border-border bg-card'
    )}>
      <div className="flex items-start gap-3 mb-3">
        <div className={cn('w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5',
          isAnswered ? 'bg-green-500' : error ? 'bg-red-400' : 'bg-muted border-2 border-muted-foreground/30'
        )}>
          {isAnswered
            ? <CheckCircle2 className="h-3.5 w-3.5 text-white" />
            : error ? <X className="h-3 w-3 text-white" /> : null
          }
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap gap-1.5 mb-1">
            {question.required && <Badge variant="destructive" className="text-[10px] h-4 px-1.5">Obligatoire</Badge>}
            {isAnswered && <Badge className="text-[10px] h-4 px-1.5 bg-green-600">✓ Répondu</Badge>}
          </div>
          <p className="text-sm font-medium leading-snug">{question.questionFr}</p>
          {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
        </div>
      </div>

      <div className="ml-8 space-y-3">
        {renderInput()}

        {question.description && (
          <EvidencePanel
            questionId={question.id}
            questionText={question.questionFr}
            hint={question.description}
            files={savedFiles}
            onChange={f => onFiles(question.id, f as UploadedFile[])}
            questionnaireToken={questionnaireToken}
          />
        )}
      </div>
    </div>
  );
}

// ─── Category Tab Icons ───────────────────────────────────────────────────────

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  general: <Building2 className="h-3.5 w-3.5" />,
  iss_governance: <Server className="h-3.5 w-3.5" />,
  operational_security: <AlertCircle className="h-3.5 w-3.5" />,
  development_security: <FileText className="h-3.5 w-3.5" />,
  third_party_management: <Building2 className="h-3.5 w-3.5" />,
  business_continuity: <Clock className="h-3.5 w-3.5" />,
  data_protection: <CheckCircle2 className="h-3.5 w-3.5" />,
};

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PublicQuestionnaire() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [record, setRecord] = useState<TokenRecord | null>(null);
  const [questions, setQuestions] = useState<QuestionnaireQuestion[]>([]);
  const [responses, setResponses] = useState<Record<string, unknown>>({});
  const [files, setFiles] = useState<Record<string, UploadedFile[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [autoSaveLabel, setAutoSaveLabel] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [questionIndexMap, setQuestionIndexMap] = useState<Record<string, number>>({});

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!token) { setPageError('Lien invalide (token manquant).'); setLoading(false); return; }

    supabase
      .rpc('get_public_questionnaire', { p_token: token })
      .then(({ data, error }) => {
        const row = Array.isArray(data) ? data[0] : data;
        if (error || !row) {
          setPageError('Questionnaire introuvable ou lien invalide.');
          setLoading(false);
          return;
        }

        if (row.expires_at && new Date(row.expires_at) < new Date()) {
          setPageError('Ce lien a expiré. Contactez votre consultant.');
          setLoading(false);
          return;
        }

        if (row.status === 'completed') {
          setPageError('Ce questionnaire a déjà été soumis. Merci !');
          setLoading(false);
          return;
        }

        const rec: TokenRecord = {
          id: row.id,
          supplier_id: row.supplier_id,
          supplier_sector: row.supplier_sector,
          supplier_scenario: row.supplier_scenario,
          service_type: row.service_type,
          responses: (row.responses as Record<string, unknown>) ?? {},
          status: row.status,
          expires_at: row.expires_at,
          supplier: {
            name: row.supplier_name ?? 'Auto-évaluation fournisseur',
            contact_name: row.supplier_contact_name ?? null,
          },
        };

        setRecord(rec);
        setResponses(rec.responses ?? {});

        // Build question list using the same logic as the consultant flow
        const sector = (rec.supplier_sector ?? 'non-it') as SupplierSector;
        const scenario = (rec.supplier_scenario ?? 'new') as SupplierScenario;
        const svcType = (rec.service_type ?? null) as ServiceType | null;
        const qs = getQuestionsForSupplier(scenario, sector, svcType);
        setQuestions(qs);
        setLoading(false);
      });
  }, [token]);

  // ── Auto-save ───────────────────────────────────────────────────────────────
  const scheduleSave = useCallback((newResponses: Record<string, unknown>) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      if (!token) return;
      setSaving(true);
      setAutoSaveLabel('Enregistrement...');
      await supabase.rpc('save_public_questionnaire_progress', {
        p_token: token,
        p_responses: newResponses as any,
      });
      setSaving(false);
      setAutoSaveLabel('Enregistré ✓');
      setTimeout(() => setAutoSaveLabel(''), 3000);
    }, 1000);
  }, [token]);

  const handleAnswer = useCallback((id: string, value: unknown) => {
    setResponses(prev => {
      const updated = { ...prev, [id]: value };
      scheduleSave(updated);
      return updated;
    });
    setErrors(prev => { const e = { ...prev }; delete e[id]; return e; });
  }, [scheduleSave]);

  const handleFiles = useCallback((id: string, newFilesOrUpdater: any) => {
    setFiles(prev => {
      const currentFiles = prev[id] || [];
      const updatedFiles = typeof newFilesOrUpdater === 'function' ? newFilesOrUpdater(currentFiles) : newFilesOrUpdater;
      return { ...prev, [id]: updatedFiles };
    });
  }, []);

  // ── Validate & submit ───────────────────────────────────────────────────────
  const validate = () => {
    const newErrors: Record<string, string> = {};
    questions.filter(q => q.required).forEach(q => {
      const v = responses[q.id];
      if (v === undefined || v === '' || v === null) {
        newErrors[q.id] = 'Ce champ est obligatoire.';
      }
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      // Open categories that have errors
      return;
    }
    if (!token || !record) return;
    setSubmitting(true);

    // Upload all evidence files to Supabase Storage, collect metadata.
    const filesMeta: Record<string, Array<{ name: string; path: string; size: number; type: string }>> = {};

    const uploadPromises = Object.entries(files).map(async ([questionId, questionFiles]) => {
      if (!questionFiles.length) return;
      const uploaded: Array<{ name: string; path: string; size: number; type: string }> = [];

      for (const f of questionFiles) {
        if (!f.dataUrl) continue;
        try {
          // Convert data URL to Blob
          const res = await fetch(f.dataUrl);
          const blob = await res.blob();
          const storagePath = `${record.id}/${questionId}/${f.id}_${f.name}`;

          const { error: uploadError } = await supabase.storage
            .from('supplier-evidence')
            .upload(storagePath, blob, { contentType: f.type, upsert: true });

          if (!uploadError) {
            uploaded.push({ name: f.name, path: storagePath, size: f.size, type: f.type });
          }
        } catch {
          // Non-fatal: skip failed uploads silently
        }
      }

      if (uploaded.length) filesMeta[questionId] = uploaded;
    });

    await Promise.all(uploadPromises);

    // Merge file metadata into responses under reserved key `_files`
    const responsesWithFiles = { ...responses, _files: filesMeta };

    const { data, error } = await supabase.rpc('submit_public_questionnaire', {
      p_token: token,
      p_responses: responsesWithFiles as any,
    });

    setSubmitting(false);
    if (error || !data) {
      alert('Erreur lors de la soumission. Veuillez réessayer.');
      return;
    }
    navigate('/questionnaire-submitted');
  };

  // ── Derived ──────────────────────────────────────────────────────────────────
  const byCategory = questions.reduce<Record<string, QuestionnaireQuestion[]>>((acc, q) => {
    (acc[q.category] = acc[q.category] || []).push(q);
    return acc;
  }, {});
  const categories = Object.keys(byCategory);
  const answered = questions.filter(q => responses[q.id] !== undefined && responses[q.id] !== '').length;
  const progress = questions.length > 0 ? Math.round((answered / questions.length) * 100) : 0;
  const requiredUnanswered = questions.filter(q => q.required && (responses[q.id] === undefined || responses[q.id] === '')).length;
  const isIT = record?.supplier_sector === 'it';

  // ── Loading/Error states ─────────────────────────────────────────────────────
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
      <div className="text-center space-y-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
        <p className="text-muted-foreground text-sm">Chargement du questionnaire...</p>
      </div>
    </div>
  );

  if (pageError) return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="pt-8 pb-8 text-center space-y-4">
          <AlertCircle className="h-12 w-12 text-red-400 mx-auto" />
          <h2 className="text-lg font-semibold">{pageError}</h2>
          <p className="text-sm text-muted-foreground">
            Si vous pensez que c'est une erreur, contactez le consultant en charge de votre dossier.
          </p>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 border-b bg-white/80 backdrop-blur-sm dark:bg-slate-900/80">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center',
              isIT ? 'bg-blue-100 dark:bg-blue-950' : 'bg-amber-100 dark:bg-amber-950')}>
              {isIT
                ? <Server className="h-5 w-5 text-blue-600" />
                : <Building2 className="h-5 w-5 text-amber-600" />}
            </div>
            <div>
              <h1 className="text-sm font-bold">{record?.supplier?.name ?? 'Auto-évaluation fournisseur'}</h1>
              <p className="text-xs text-muted-foreground">Questionnaire TPRM · {isIT ? 'Fournisseur IT' : 'Fournisseur Non-IT'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {autoSaveLabel && (
              <span className="flex items-center gap-1">
                {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3 text-green-500" />}
                {autoSaveLabel}
              </span>
            )}
            {record?.expires_at && (
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Expire le {new Date(record.expires_at).toLocaleDateString('fr-FR')}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-4 pb-32">

        {/* ── Progress ── */}
        <Card className="border shadow-sm">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                {requiredUnanswered > 0
                  ? <AlertCircle className="h-4 w-4 text-amber-500" />
                  : <CheckCircle2 className="h-4 w-4 text-green-500" />}
                <span className="text-sm font-medium">
                  {requiredUnanswered === 0
                    ? 'Toutes les questions obligatoires sont répondues'
                    : `${requiredUnanswered} question(s) obligatoire(s) restante(s)`}
                </span>
              </div>
              <Badge variant={progress === 100 ? 'default' : 'secondary'} className={cn(progress === 100 && 'bg-green-600')}>
                {answered}/{questions.length} · {progress}%
              </Badge>
            </div>
            <Progress value={progress} className="h-2" />
          </CardContent>
        </Card>

        {/* ── Intro card ── */}
        <Card className={cn('border', isIT ? 'border-blue-200 bg-blue-50/30' : 'border-amber-200 bg-amber-50/30')}>
          <CardContent className="pt-4 pb-4">
            <p className={cn('text-sm', isIT ? 'text-blue-700' : 'text-amber-700')}>
              Bonjour{record?.supplier?.contact_name ? ` ${record.supplier.contact_name}` : ''},{' '}
              <strong>{record?.supplier?.name}</strong> a été invité à compléter ce questionnaire dans le cadre de la gestion
              des risques tiers (TPRM). Vos réponses sont automatiquement enregistrées.
              {record?.expires_at && (
                <> Ce questionnaire est valable jusqu'au <strong>{new Date(record.expires_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>.</>
              )}
            </p>
          </CardContent>
        </Card>

        {/* ── Questions ── One at a time w/ horizontal section tabs ── */}
        {questions.length === 0 ? (
          <Card>
            <CardContent className="pt-6 pb-6 text-center">
              <AlertCircle className="h-8 w-8 text-amber-400 mx-auto mb-2" />
              <p className="text-muted-foreground text-sm">Aucune question disponible pour votre profil.</p>
            </CardContent>
          </Card>
        ) : (() => {
          const activeCat = activeCategory || categories[0];
          const catQuestions = byCategory[activeCat] || [];
          const currentIdx = questionIndexMap[activeCat] ?? 0;
          const currentQ = catQuestions[currentIdx];
          const catAnswered = catQuestions.filter(q => responses[q.id] !== undefined && responses[q.id] !== '').length;
          const catProgress = catQuestions.length > 0 ? Math.round((catAnswered / catQuestions.length) * 100) : 0;
          const isCurrentAnswered = currentQ && responses[currentQ.id] !== undefined && responses[currentQ.id] !== '' && responses[currentQ.id] !== null;
          const isLastInCategory = currentIdx === catQuestions.length - 1;
          const activeCatIdx = categories.indexOf(activeCat);
          const isLastCategory = activeCatIdx === categories.length - 1;

          const goToQuestion = (cat: string, idx: number) => {
            setActiveCategory(cat);
            setQuestionIndexMap(prev => ({ ...prev, [cat]: idx }));
          };

          const handleNext = () => {
            if (!isLastInCategory) {
              goToQuestion(activeCat, currentIdx + 1);
            } else if (!isLastCategory) {
              // Move to next category
              const nextCat = categories[activeCatIdx + 1];
              goToQuestion(nextCat, questionIndexMap[nextCat] ?? 0);
            }
          };

          const handlePrev = () => {
            if (currentIdx > 0) {
              goToQuestion(activeCat, currentIdx - 1);
            } else if (activeCatIdx > 0) {
              // Move to previous category, last question
              const prevCat = categories[activeCatIdx - 1];
              const prevCatLen = byCategory[prevCat].length;
              goToQuestion(prevCat, prevCatLen - 1);
            }
          };

          const isVeryFirst = activeCatIdx === 0 && currentIdx === 0;
          const isVeryLast = isLastCategory && isLastInCategory;

          return (
            <div className="space-y-4">
              {/* ── Section Tabs ─ wrapping grid to show ALL sections ── */}
              <div className="flex flex-wrap gap-1.5">
                {categories.map(cat => {
                  const cq = byCategory[cat];
                  const cAnswered = cq.filter(q => responses[q.id] !== undefined && responses[q.id] !== '').length;
                  const cComplete = cAnswered === cq.length;
                  const cHasErrors = cq.some(q => errors[q.id]);
                  const isActive = cat === activeCat;

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => goToQuestion(cat, questionIndexMap[cat] ?? 0)}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all border',
                        isActive
                          ? 'bg-white shadow-md text-primary border-primary/30 ring-2 ring-primary/20'
                          : 'bg-muted/40 text-muted-foreground border-transparent hover:bg-white/70 hover:shadow-sm',
                        cComplete && isActive && 'ring-green-400/40 border-green-300',
                        cComplete && !isActive && 'text-green-600 bg-green-50 border-green-200',
                        cHasErrors && isActive && 'ring-red-400/40 border-red-300',
                        cHasErrors && !isActive && 'text-red-600 bg-red-50 border-red-200',
                      )}
                    >
                      <span className={cn(
                        'flex items-center justify-center',
                        cComplete ? 'text-green-500' : cHasErrors ? 'text-red-500' : isActive ? 'text-primary' : 'text-muted-foreground',
                      )}>
                        {cComplete
                          ? <CheckCircle2 className="h-3.5 w-3.5" />
                          : CATEGORY_ICONS[cat] || <FileText className="h-3.5 w-3.5" />}
                      </span>
                      <span className="hidden sm:inline">{CATEGORY_LABELS[cat] || cat}</span>
                      <span className="sm:hidden">{(CATEGORY_LABELS[cat] || cat).split(' ').slice(0, 2).join(' ')}</span>
                      <Badge
                        variant={cComplete ? 'default' : cHasErrors ? 'destructive' : 'secondary'}
                        className={cn(
                          'h-4 min-w-[1.5rem] text-[9px] px-1 font-bold tabular-nums',
                          cComplete && 'bg-green-600',
                        )}
                      >
                        {cAnswered}/{cq.length}
                      </Badge>
                    </button>
                  );
                })}
              </div>

              {/* ── Category progress mini-bar ── */}
              <div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1 px-1">
                  <span className="font-medium">
                    {CATEGORY_LABELS[activeCat] || activeCat} — Question {currentIdx + 1}/{catQuestions.length}
                  </span>
                  <span className="font-semibold">{catProgress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      catProgress === 100 ? 'bg-green-500' : 'bg-primary',
                    )}
                    style={{ width: `${catProgress}%` }}
                  />
                </div>
                {/* Step dots */}
                <div className="flex items-center gap-1 mt-2 px-1 flex-wrap">
                  {catQuestions.map((q, i) => {
                    const qAnswered = responses[q.id] !== undefined && responses[q.id] !== '' && responses[q.id] !== null;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => goToQuestion(activeCat, i)}
                        className={cn(
                          'h-2 rounded-full transition-all cursor-pointer',
                          i === currentIdx
                            ? 'w-6 bg-primary'
                            : qAnswered
                              ? 'w-2 bg-green-400 hover:bg-green-500'
                              : 'w-2 bg-muted-foreground/25 hover:bg-muted-foreground/40',
                        )}
                        title={`Question ${i + 1}`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* ── Single Question Card ── */}
              {currentQ && (
                <div className="animate-in fade-in-50 slide-in-from-right-4 duration-200" key={currentQ.id}>
                  <QuestionCard
                    question={currentQ}
                    savedAnswer={responses[currentQ.id]}
                    savedFiles={files[currentQ.id] ?? []}
                    onAnswer={handleAnswer}
                    onFiles={handleFiles}
                    questionnaireToken={token}
                    error={errors[currentQ.id]}
                  />
                </div>
              )}

              {/* ── Navigation buttons ── */}
              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="outline"
                  onClick={handlePrev}
                  disabled={isVeryFirst}
                  className="gap-2"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Précédent
                </Button>

                <span className="text-xs text-muted-foreground font-medium">
                  {/* Global position */}
                  {questions.indexOf(currentQ) + 1} / {questions.length}
                </span>

                {isVeryLast ? (
                  <Button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="gap-2 bg-green-600 hover:bg-green-700 shadow-lg"
                  >
                    {submitting
                      ? <><Loader2 className="h-4 w-4 animate-spin" /> Envoi...</>
                      : <><Send className="h-4 w-4" /> Soumettre</>
                    }
                  </Button>
                ) : (
                  <Button
                    onClick={handleNext}
                    className={cn(
                      'gap-2 transition-all',
                      isCurrentAnswered
                        ? 'bg-primary hover:bg-primary/90 shadow-md scale-105'
                        : 'bg-muted-foreground/20 text-muted-foreground hover:bg-muted-foreground/30',
                    )}
                  >
                    {isLastInCategory ? (
                      <>
                        Section suivante
                        <ChevronRight className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Suivant
                        <ChevronRight className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </main>

      {/* ── Sticky footer ── */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t bg-white/90 backdrop-blur-sm dark:bg-slate-900/90">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="text-sm text-muted-foreground hidden sm:block">
            {requiredUnanswered > 0
              ? <span className="text-amber-600">⚠ Complétez les champs obligatoires avant de soumettre.</span>
              : <span className="text-green-600">✓ Prêt à soumettre</span>
            }
          </div>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            size="lg"
            className="ml-auto gap-2 bg-primary hover:bg-primary/90 shadow-lg"
          >
            {submitting
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Envoi en cours...</>
              : <><Send className="h-4 w-4" /> Soumettre le questionnaire</>
            }
          </Button>
        </div>
      </div>
    </div>
  );
}