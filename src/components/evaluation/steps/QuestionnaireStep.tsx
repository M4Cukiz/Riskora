import React, { useState, useMemo, useRef } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { CATEGORY_LABELS } from '@/data/questionnaire-bank';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  CheckCircle2, AlertCircle, ChevronDown, ChevronRight, ArrowRight,
  Upload, FileText, Trash2, FileImage, FileSpreadsheet, File,
  Info, Server, Building2, Download, Send, Clock, Settings2,
  Paperclip, X,
} from 'lucide-react';
import { QuestionnaireQuestion, QuestionnaireResponse, EvidenceFile } from '@/types/evaluation';
import { QuestionManager } from '@/components/questionnaire/QuestionManager';
import { generateQuestionnairePdf, downloadReport } from '@/services/pdfGenerator';
import { supabase } from 'integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

// ============================================
// HELPERS
// ============================================

const getFileIcon = (fileType: string) => {
  if (fileType.includes('pdf')) return <FileText className="h-4 w-4 text-red-500" />;
  if (fileType.includes('sheet') || fileType.includes('excel')) return <FileSpreadsheet className="h-4 w-4 text-green-600" />;
  if (fileType.includes('image')) return <FileImage className="h-4 w-4 text-blue-500" />;
  return <File className="h-4 w-4 text-muted-foreground" />;
};

const formatBytes = (b: number) =>
  b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;

const answerLabel = (answer: string | boolean | string[]): string => {
  if (typeof answer === 'boolean') return answer ? 'Oui ✓' : 'Non ✗';
  if (Array.isArray(answer)) return answer.join(', ');
  return String(answer);
};

// ============================================
// INLINE EVIDENCE UPLOAD
// ============================================

interface EvidenceUploadProps {
  questionId: string;
  hint: string;
  existingFiles: EvidenceFile[];
  evaluatorId: string;
  onChange: (files: EvidenceFile[]) => void;
}

function InlineEvidenceUpload({ questionId, hint, existingFiles, evaluatorId, onChange }: EvidenceUploadProps) {
  const [isOpen, setIsOpen] = useState(existingFiles.length > 0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (fileList: FileList) => {
    const newFiles: EvidenceFile[] = Array.from(fileList).map(f => ({
      id: `ev_${questionId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: f.name,
      fileSize: f.size,
      fileType: f.type,
      uploadedAt: new Date().toISOString(),
      uploadedBy: evaluatorId,
      file: f,
    }));
    onChange([...existingFiles, ...newFiles]);
    setIsOpen(true);
  };

  const removeFile = (id: string) => onChange(existingFiles.filter(f => f.id !== id));

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors',
            existingFiles.length > 0
              ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/30 dark:border-blue-700 dark:text-blue-300'
              : 'bg-muted/50 border-muted-foreground/20 text-muted-foreground hover:bg-muted'
          )}
        >
          <Paperclip className="h-3.5 w-3.5" />
          Preuve requise : {hint}
          {existingFiles.length > 0 && (
            <Badge className="ml-1 h-4 text-[10px] px-1.5 bg-blue-600">{existingFiles.length}</Badge>
          )}
          {isOpen ? <ChevronDown className="h-3 w-3 ml-auto" /> : <ChevronRight className="h-3 w-3 ml-auto" />}
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-2 space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
        {/* Drop zone */}
        <div
          className="border-2 border-dashed border-muted-foreground/25 rounded-xl p-4 text-center hover:border-primary/40 hover:bg-muted/20 transition-all cursor-pointer"
          onClick={() => inputRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); }}
        >
          <input ref={inputRef} type="file" multiple className="hidden" onChange={e => e.target.files && handleFiles(e.target.files)} />
          <Upload className="h-6 w-6 mx-auto text-muted-foreground mb-1" />
          <p className="text-xs text-muted-foreground">Glissez-déposez ou <span className="text-primary font-medium">cliquez pour sélectionner</span></p>
          <p className="text-[10px] text-muted-foreground/70 mt-0.5">PDF, Word, Excel, Images</p>
        </div>

        {/* File list */}
        {existingFiles.length > 0 && (
          <div className="space-y-1.5">
            {existingFiles.map(f => (
              <div key={f.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 border text-xs">
                {getFileIcon(f.fileType)}
                <span className="flex-1 truncate font-medium">{f.fileName}</span>
                <span className="text-muted-foreground shrink-0">{formatBytes(f.fileSize)}</span>
                <button
                  type="button"
                  onClick={() => removeFile(f.id)}
                  className="text-red-400 hover:text-red-600 transition-colors shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

// ============================================
// QUESTION CARD
// ============================================

interface QuestionCardProps {
  question: QuestionnaireQuestion;
  existingResponse?: QuestionnaireResponse;
  evaluatorId: string;
  onResponse: (question: QuestionnaireQuestion, answer: string | boolean | string[], notes?: string, evidenceFiles?: EvidenceFile[]) => void;
}

function QuestionCard({ question, existingResponse, evaluatorId, onResponse }: QuestionCardProps) {
  const isAnswered = !!existingResponse;
  const [localAnswer, setLocalAnswer] = useState<string | boolean | string[]>(
    existingResponse?.answer ?? ''
  );
  const [localNotes, setLocalNotes] = useState(existingResponse?.notes ?? '');
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFile[]>(existingResponse?.evidenceFiles ?? []);
  const [notesOpen, setNotesOpen] = useState(false);

  const submitAnswer = (answer: string | boolean | string[], notes?: string, files?: EvidenceFile[]) => {
    onResponse(question, answer, notes ?? localNotes, files ?? evidenceFiles);
  };

  const renderInput = () => {
    switch (question.type) {
      case 'boolean':
        return (
          <RadioGroup
            value={localAnswer === '' ? '' : String(localAnswer)}
            onValueChange={v => {
              const val = v === 'true';
              setLocalAnswer(val);
              submitAnswer(val);
            }}
            className="flex gap-3"
          >
            {(['true', 'false'] as const).map(v => {
              const active = String(localAnswer) === v;
              return (
                <div
                  key={v}
                  className={cn(
                    'flex items-center gap-2 flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    active && v === 'true' && 'border-green-400 bg-green-50 dark:bg-green-950/30',
                    active && v === 'false' && 'border-red-400 bg-red-50 dark:bg-red-950/30',
                    !active && 'border-border hover:bg-muted/40',
                  )}
                  onClick={() => {
                    const val = v === 'true';
                    setLocalAnswer(val);
                    submitAnswer(val);
                  }}
                >
                  <RadioGroupItem value={v} id={`${question.id}-${v}`} className="shrink-0" />
                  <Label htmlFor={`${question.id}-${v}`} className={cn(
                    'cursor-pointer font-semibold text-sm',
                    active && v === 'true' && 'text-green-700 dark:text-green-400',
                    active && v === 'false' && 'text-red-600 dark:text-red-400',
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
          <RadioGroup
            value={String(localAnswer)}
            onValueChange={v => { setLocalAnswer(v); submitAnswer(v); }}
            className="space-y-2"
          >
            {question.options?.map(opt => {
              const active = localAnswer === opt.value;
              return (
                <div
                  key={opt.value}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    active ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30'
                  )}
                  onClick={() => { setLocalAnswer(opt.value); submitAnswer(opt.value); }}
                >
                  <RadioGroupItem value={opt.value} id={`${question.id}-${opt.value}`} className="shrink-0" />
                  <Label htmlFor={`${question.id}-${opt.value}`} className="cursor-pointer flex-1">
                    <span className={cn('font-medium text-sm', active && 'text-primary')}>
                      {opt.labelFr || opt.label}
                    </span>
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
              const checked = Array.isArray(localAnswer) && localAnswer.includes(opt.value);
              const toggle = () => {
                const current = Array.isArray(localAnswer) ? localAnswer : [];
                const updated = checked ? current.filter(v => v !== opt.value) : [...current, opt.value];
                setLocalAnswer(updated);
                submitAnswer(updated);
              };
              return (
                <div
                  key={opt.value}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all',
                    checked ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30'
                  )}
                  onClick={toggle}
                >
                  <Checkbox checked={checked} onCheckedChange={toggle} id={`${question.id}-${opt.value}`} className="shrink-0" />
                  <Label htmlFor={`${question.id}-${opt.value}`} className="cursor-pointer flex-1 text-sm">
                    {opt.labelFr || opt.label}
                  </Label>
                </div>
              );
            })}
          </div>
        );

      case 'text':
        return (
          <Input
            placeholder="Votre réponse..."
            value={String(localAnswer)}
            onChange={e => setLocalAnswer(e.target.value)}
            onBlur={() => localAnswer !== '' && submitAnswer(localAnswer)}
          />
        );

      case 'textarea':
        return (
          <Textarea
            placeholder="Votre réponse détaillée..."
            value={String(localAnswer)}
            onChange={e => setLocalAnswer(e.target.value)}
            onBlur={() => localAnswer !== '' && submitAnswer(localAnswer)}
            rows={3}
            className="resize-none"
          />
        );

      case 'number':
        return (
          <Input
            type="number"
            placeholder="Valeur numérique..."
            value={String(localAnswer)}
            onChange={e => setLocalAnswer(e.target.value)}
            onBlur={() => localAnswer !== '' && submitAnswer(localAnswer)}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className={cn(
      'rounded-xl border-2 p-4 transition-all duration-200',
      isAnswered ? 'border-green-200 bg-green-50/30 dark:border-green-800 dark:bg-green-950/20' : 'border-border bg-card hover:border-muted-foreground/30'
    )}>
      {/* Question header */}
      <div className="flex items-start gap-3 mb-3">
        <div className={cn(
          'w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-all',
          isAnswered ? 'bg-green-500' : 'bg-muted border-2 border-muted-foreground/30'
        )}>
          {isAnswered
            ? <CheckCircle2 className="h-4 w-4 text-white" />
            : <span className="text-[10px] text-muted-foreground font-bold">?</span>
          }
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            {question.required && (
              <Badge variant="destructive" className="text-[10px] h-4 px-1.5">Obligatoire</Badge>
            )}
            {question.priority === 'essential' && !question.required && (
              <Badge variant="secondary" className="text-[10px] h-4 px-1.5">Clé</Badge>
            )}
            {isAnswered && (
              <Badge className="text-[10px] h-4 px-1.5 bg-green-600">✓ Répondu</Badge>
            )}
          </div>
          <p className="font-medium text-sm leading-snug">{question.questionFr}</p>

          {/* Answered summary */}
          {isAnswered && (
            <p className={cn(
              'text-xs font-semibold mt-1',
              typeof existingResponse?.answer === 'boolean' && existingResponse.answer === true && 'text-green-600',
              typeof existingResponse?.answer === 'boolean' && existingResponse.answer === false && 'text-red-500',
              typeof existingResponse?.answer === 'string' && 'text-primary',
            )}>
              Réponse : {answerLabel(existingResponse?.answer ?? '')}
            </p>
          )}
        </div>
      </div>

      {/* Answer input */}
      <div className="ml-9 space-y-3">
        {renderInput()}

        {/* Evidence upload — shown when question has description (evidence hint) */}
        {question.description && (
          <InlineEvidenceUpload
            questionId={question.id}
            hint={question.description}
            existingFiles={evidenceFiles}
            evaluatorId={evaluatorId}
            onChange={files => {
              setEvidenceFiles(files);
              if (isAnswered) submitAnswer(localAnswer, localNotes, files);
            }}
          />
        )}

        {/* Notes toggle */}
        <Collapsible open={notesOpen} onOpenChange={setNotesOpen}>
          <CollapsibleTrigger asChild>
            <button type="button" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
              {notesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Ajouter une note / commentaire
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <Textarea
              placeholder="Notes pour ce point (audit trail, contexte, exceptions...)"
              value={localNotes}
              onChange={e => setLocalNotes(e.target.value)}
              onBlur={() => isAnswered && submitAnswer(localAnswer, localNotes)}
              rows={2}
              className="resize-none text-xs"
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
    </div>
  );
}

// ============================================
// CATEGORY SECTION
// ============================================

interface CategorySectionProps {
  category: string;
  questions: QuestionnaireQuestion[];
  responses: QuestionnaireResponse[];
  evaluatorId: string;
  onResponse: (q: QuestionnaireQuestion, a: string | boolean | string[], notes?: string, files?: EvidenceFile[]) => void;
  defaultOpen?: boolean;
}

function CategorySection({ category, questions, responses, evaluatorId, onResponse, defaultOpen = false }: CategorySectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const answered = questions.filter(q => responses.some(r => r.questionId === q.id)).length;
  const isComplete = answered === questions.length;

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className={cn(
            'w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all hover:bg-muted/30',
            isComplete
              ? 'border-green-200 bg-green-50/20 dark:border-green-800 dark:bg-green-950/10'
              : isOpen
                ? 'border-primary/40 bg-primary/5'
                : 'border-border bg-card'
          )}
        >
          <div className="flex items-center gap-3 text-left">
            {isComplete
              ? <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
              : <span className={cn('h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 text-[10px] font-bold',
                isOpen ? 'border-primary text-primary' : 'border-muted-foreground text-muted-foreground'
              )}>
                {answered}
              </span>
            }
            <div>
              <p className={cn('font-semibold text-sm', isComplete && 'text-green-700 dark:text-green-400')}>
                {CATEGORY_LABELS[category] || category}
              </p>
              <p className="text-xs text-muted-foreground">
                {answered} / {questions.length} répondu(s)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isComplete && (
              <div className="w-24 h-1.5 rounded-full bg-muted overflow-hidden hidden sm:block">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${(answered / questions.length) * 100}%` }}
                />
              </div>
            )}
            {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
          </div>
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-2 space-y-2 animate-in fade-in duration-200">
        {questions.map(q => (
          <QuestionCard
            key={q.id}
            question={q}
            existingResponse={responses.find(r => r.questionId === q.id)}
            evaluatorId={evaluatorId}
            onResponse={onResponse}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function QuestionnaireStep() {
  const { getApplicableQuestions, addQuestionnaireResponse, getUnansweredQuestions, goToNextStep, state } = useEvaluation();
  const { toast } = useToast();
  const { user } = useAuth();

  const questions = getApplicableQuestions();
  const responses = state.evaluationData.questionnaireResponses;
  const unansweredIds = getUnansweredQuestions();
  const evaluatorId = state.evaluationData.evaluatorId;
  const isIT = state.evaluationData.supplierSector === 'it';
  const serviceType = state.evaluationData.serviceSelection.serviceType;
  const serviceLabel = serviceType?.replace(/_/g, ' ') || null;

  const [isExporting, setIsExporting] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('Questionnaire TPRM - Réponse requise');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [showQM, setShowQM] = useState(false);

  // Group by category
  const byCategory = useMemo(() =>
    questions.reduce<Record<string, QuestionnaireQuestion[]>>((acc, q) => {
      (acc[q.category] = acc[q.category] || []).push(q);
      return acc;
    }, {}), [questions]);

  const categories = Object.keys(byCategory);
  const answeredCount = responses.length;
  const totalQuestions = questions.length;
  const progress = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const handleResponse = (
    question: QuestionnaireQuestion,
    answer: string | boolean | string[],
    notes?: string,
    evidenceFiles?: EvidenceFile[]
  ) => {
    const existing = responses.find(r => r.questionId === question.id);
    addQuestionnaireResponse({
      questionId: question.id,
      answer,
      notes,
      evidenceFiles: evidenceFiles ?? existing?.evidenceFiles,
      answeredAt: new Date().toISOString(),
      answeredBy: evaluatorId,
    });
  };

  const handleExportPdf = async () => {
    try {
      setIsExporting(true);
      const unanswered = questions
        .filter(q => unansweredIds.includes(q.id))
        .map(q => ({ field: q.id, question: q.questionFr, category: q.category, type: q.type, options: q.options }));
      if (!unanswered.length) {
        toast({ title: 'Aucune question', description: 'Toutes les questions ont déjà été répondues.' });
        return;
      }
      const blob = await generateQuestionnairePdf(state.evaluationData.supplierName || 'Fournisseur', unanswered);
      downloadReport(blob, `questionnaire-${(state.evaluationData.supplierName || 'fournisseur').replace(/\s+/g, '_')}.pdf`);
      toast({ title: 'PDF exporté', description: `${unanswered.length} question(s) exportée(s).` });
    } catch {
      toast({ title: 'Erreur', description: "Impossible d'exporter le PDF.", variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmSend = async () => {
    try {
      setIsSendingEmail(true);
      const unanswered = questions
        .filter(q => unansweredIds.includes(q.id))
        .map(q => ({ field: q.id, question: q.questionFr, category: q.category, type: q.type, options: q.options }));
      const blob = await generateQuestionnairePdf(state.evaluationData.supplierName || 'Fournisseur', unanswered);
      const { sendQuestionnaireEmail } = await import('@/services/emailService');
      const result = await sendQuestionnaireEmail({
        supplierId: state.evaluationData.supplierId,
        to: recipientEmail,
        subject: emailSubject,
        pdfBlob: blob,
        filename: `questionnaire-${(state.evaluationData.supplierName || 'fournisseur').replace(/\s+/g, '_')}.pdf`,
        supplierSector: state.evaluationData.supplierSector,
        supplierScenario: state.evaluationData.supplierScenario,
        serviceType: state.evaluationData.serviceSelection?.serviceType || null,
        consultantName: user?.user_metadata?.full_name || user?.email,
        consultantEmail: user?.email,
      });
      if (!result.success) {
        toast({
          title: 'Email non envoyé',
          description: `Partagez ce lien manuellement : ${result.questionnaireUrl}`,
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Email envoyé', description: 'Le questionnaire a été envoyé au fournisseur.' });
      }
      setShowSendModal(false);
    } catch (err: any) {
      toast({ title: 'Erreur', description: err?.message || "Impossible d'envoyer l'email.", variant: 'destructive' });
    } finally {
      setIsSendingEmail(false);
    }
  };

  if (totalQuestions === 0) {
    return (
      <div className="space-y-4">
        <Card className="border-amber-200 bg-amber-50/30 dark:bg-amber-950/20 dark:border-amber-800">
          <CardContent className="pt-6 pb-6 text-center">
            <AlertCircle className="h-10 w-10 text-amber-500 mx-auto mb-3" />
            <h3 className="font-semibold text-amber-700 dark:text-amber-400 mb-1">
              Aucune question disponible pour ce profil
            </h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              {serviceType
                ? `Aucune question n'est définie pour le service "${serviceLabel}" dans le secteur ${isIT ? 'IT' : 'Non-IT'}.`
                : 'Vous devez sélectionner un type de service avant de continuer.'}
            </p>
          </CardContent>
        </Card>
        <div className="flex justify-end">
          <Button onClick={goToNextStep} className="gap-2">
            Continuer <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">

      {/* ── Édition personnalisée des questions ── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-primary" />
            Édition personnalisée du questionnaire
          </CardTitle>
          <CardDescription className="text-sm">
            Gérez les questions spécifiques à ce fournisseur{' '}
            <strong>{isIT ? 'IT' : 'Non-IT'}</strong>
            {serviceLabel && <> · service <strong className="capitalize">{serviceLabel}</strong></>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <QuestionManager
            supplierId={state.evaluationData.supplierId}
            supplierSector={state.evaluationData.supplierSector}
          />
        </CardContent>
      </Card>

      {/* ── Navigation ── */}
      <div className="flex justify-end pt-2 border-t">
        <Button onClick={goToNextStep} size="lg" className="gap-2">
          Étape suivante
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* ── Send email modal ── */}
      <Dialog open={showSendModal} onOpenChange={setShowSendModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Envoyer le questionnaire</DialogTitle>
            <DialogDescription>
              {unansweredIds.length > 0
                ? `${unansweredIds.length} question(s) non répondue(s) seront incluses dans le PDF.`
                : 'Toutes les questions ont été répondues. Vous pouvez quand même envoyer un récapitulatif.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="recipient">Destinataire</Label>
              <Input id="recipient" type="email" placeholder="email@fournisseur.com" value={recipientEmail} onChange={e => setRecipientEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="subject">Objet</Label>
              <Input id="subject" value={emailSubject} onChange={e => setEmailSubject(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSendModal(false)}>Annuler</Button>
            <Button onClick={handleConfirmSend} disabled={isSendingEmail || !recipientEmail} className="gap-2">
              {isSendingEmail ? <><Clock className="h-4 w-4 animate-spin" />Envoi...</> : <><Send className="h-4 w-4" />Envoyer</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
