import { useState, useCallback } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  ArrowLeft, ArrowRight, Upload, FileText, Trash2, CheckCircle2,
  AlertCircle, File, FileSpreadsheet, FileImage, Shield, Info, Star,
} from 'lucide-react';
import { CollectedDocument, NonITServiceType } from '@/types/evaluation';
import { cn } from '@/lib/utils';

// ============================================
// HELPERS
// ============================================

const getFileIcon = (fileType?: string) => {
  if (!fileType) return <File className="h-5 w-5 text-muted-foreground" />;
  if (fileType.includes('pdf')) return <FileText className="h-5 w-5 text-red-500" />;
  if (fileType.includes('sheet') || fileType.includes('excel')) return <FileSpreadsheet className="h-5 w-5 text-green-500" />;
  if (fileType.includes('image')) return <FileImage className="h-5 w-5 text-blue-500" />;
  return <File className="h-5 w-5 text-muted-foreground" />;
};

const formatFileSize = (bytes?: number) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// ============================================
// DOCUMENT CATALOG — service-type aware
// ============================================

interface DocDef {
  id: string;
  name: string;
  description: string;
  mandatory: boolean;
  category: string;
}

// Base documents always required for Non-IT
const BASE_NON_IT_DOCS: DocDef[] = [
  { id: 'contract', name: 'Contrat de service', description: 'Contrat signé précisant les obligations', mandatory: true, category: 'Contrat' },
  { id: 'insurance', name: 'Attestation d\'assurance RC Pro', description: 'Responsabilité civile professionnelle', mandatory: true, category: 'Assurance' },
  { id: 'kbis', name: 'Extrait Kbis', description: 'Extrait de moins de 3 mois', mandatory: false, category: 'Juridique' },
  { id: 'financial', name: 'États financiers', description: 'Bilans et comptes de résultat N-1/N-2', mandatory: false, category: 'Financier' },
];

// Additional docs per service type
const SERVICE_SPECIFIC_DOCS: Partial<Record<NonITServiceType | string, DocDef[]>> = {
  logistics_transport: [
    { id: 'license_transport', name: 'Licence de transport', description: 'Autorisation d\'exercice', mandatory: true, category: 'Réglementaire' },
    { id: 'fleet_insurance', name: 'Assurance flotte', description: 'Couverture parc véhicules', mandatory: true, category: 'Assurance' },
  ],
  manufacturing: [
    { id: 'iso9001', name: 'Certification ISO 9001', description: 'Certification qualité', mandatory: false, category: 'Certification' },
    { id: 'ce_mark', name: 'Marquage CE', description: 'Conformité européenne', mandatory: false, category: 'Réglementaire' },
    { id: 'env_cert', name: 'Certification HQE/ISO 14001', description: 'Gestion environnementale', mandatory: false, category: 'Certification' },
  ],
  legal_services: [
    { id: 'barreau', name: 'Attestation d\'inscription au Barreau', description: 'Pour les avocats', mandatory: false, category: 'Juridique' },
    { id: 'confidentiality', name: 'Accord de confidentialité', description: 'NDA signé', mandatory: true, category: 'Juridique' },
  ],
  accounting_audit: [
    { id: 'ordre_experts', name: 'Inscription Ordre des Experts-Comptables', description: 'Habilitation professionnelle', mandatory: false, category: 'Juridique' },
    { id: 'dpa', name: 'DPA (Accord traitement de données)', description: 'RGPD compliance', mandatory: true, category: 'Conformité' },
  ],
  facilities_security: [
    { id: 'agrement_securite', name: 'Agrément sécurité', description: 'Autorisation exercice sécurité privée', mandatory: true, category: 'Réglementaire' },
    { id: 'habilitation', name: 'Habilitation du personnel', description: 'Casier judiciaire vierge', mandatory: false, category: 'RH' },
  ],
  financial_banking: [
    { id: 'acpr_agreement', name: 'Agrément ACPR', description: 'Autorité de régulation bancaire', mandatory: true, category: 'Réglementaire' },
    { id: 'dpa', name: 'DPA RGPD', description: 'Accord traitement données', mandatory: true, category: 'Conformité' },
  ],
};

const COMMON_NON_IT_OPTIONAL: DocDef[] = [
  { id: 'references', name: 'Références clients', description: 'Au moins 3 références vérifiables', mandatory: false, category: 'Commercial' },
  { id: 'quality_cert', name: 'Certification qualité', description: 'ISO 9001 ou équivalent', mandatory: false, category: 'Certification' },
  { id: 'compliance', name: 'Document de conformité réglementaire', description: 'Attestation conformité sectorielle', mandatory: false, category: 'Conformité' },
];

// ============================================
// DOCUMENT ITEM COMPONENT
// ============================================

interface DocItemProps {
  doc: DocDef;
  uploadedDoc?: CollectedDocument;
  onUpload: (docId: string, file: File) => void;
  onRemove: (docId: string) => void;
}

function DocItem({ doc, uploadedDoc, onUpload, onRemove }: DocItemProps) {
  const uploaded = !!uploadedDoc;
  return (
    <div className={cn(
      'flex items-center justify-between p-3.5 rounded-xl border transition-all duration-200',
      uploaded
        ? 'bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800'
        : doc.mandatory
          ? 'bg-amber-50/50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800'
          : 'bg-card border-border hover:bg-muted/30'
    )}>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className={cn(
          'p-2 rounded-lg shrink-0',
          uploaded ? 'bg-green-100 dark:bg-green-900/50' : 'bg-muted'
        )}>
          {uploaded ? (
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          ) : doc.mandatory ? (
            <AlertCircle className="h-4 w-4 text-amber-500" />
          ) : (
            <File className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-medium text-sm">
              {doc.name}
              {doc.mandatory && <span className="text-red-500 ml-1">*</span>}
            </p>
            <Badge variant="outline" className="text-[10px] h-4 px-1.5">{doc.category}</Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{doc.description}</p>
          {uploadedDoc && (
            <p className="text-xs text-green-600 mt-0.5 flex items-center gap-1">
              <FileText className="h-3 w-3" />
              {uploadedDoc.fileName} {uploadedDoc.fileSize ? `(${formatFileSize(uploadedDoc.fileSize)})` : ''}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 ml-3">
        {uploaded ? (
          <>
            <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-900/50 dark:text-green-300 text-xs">
              Uploadé
            </Badge>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onRemove(doc.id)}>
              <Trash2 className="h-3.5 w-3.5 text-red-500" />
            </Button>
          </>
        ) : (
          <div className="relative">
            <Input
              type="file"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={e => {
                if (e.target.files?.[0]) onUpload(doc.id, e.target.files[0]);
              }}
            />
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Upload className="h-3.5 w-3.5" />
              Uploader
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function DocumentUploadStep() {
  const { state, addCollectedDocument, removeCollectedDocument, goToNextStep, goToPreviousStep } = useEvaluation();
  const { collectedDocuments, supplierSector, serviceSelection } = state.evaluationData;
  const [dragActive, setDragActive] = useState(false);

  // Build the contextual document list
  const serviceType = serviceSelection.serviceType as NonITServiceType | null;
  const baseDocs: DocDef[] = supplierSector === 'it'
    ? [
      { id: 'contract', name: 'Contrat de service', description: 'Contrat signé précisant les obligations', mandatory: true, category: 'Contrat' },
      { id: 'dpa', name: 'DPA (Accord traitement de données)', description: 'Requis RGPD si accès à des données', mandatory: true, category: 'Conformité' },
      { id: 'sla', name: 'SLA (Accord de niveau de service)', description: 'Garanties de disponibilité et performances', mandatory: false, category: 'Contrat' },
      { id: 'cert_iso27001', name: 'Certification ISO 27001', description: 'Certification sécurité de l\'information', mandatory: false, category: 'Certification' },
      { id: 'cert_soc2', name: 'Rapport SOC 2', description: 'Audit sécurité pour fournisseurs cloud', mandatory: false, category: 'Certification' },
      { id: 'policy_security', name: 'Politique de sécurité', description: 'PSSI du fournisseur', mandatory: true, category: 'Sécurité' },
      { id: 'policy_pca', name: 'Plan de continuité d\'activité', description: 'PCA/PRA documenté', mandatory: false, category: 'Continuité' },
      { id: 'pentest', name: 'Rapport de pentest récent', description: 'Test d\'intrusion < 1 an', mandatory: false, category: 'Sécurité' },
      { id: 'insurance', name: 'Attestation d\'assurance RC Pro', description: 'Couverture risques professionnels', mandatory: false, category: 'Assurance' },
    ]
    : [
      ...BASE_NON_IT_DOCS,
      ...(serviceType && SERVICE_SPECIFIC_DOCS[serviceType] ? SERVICE_SPECIFIC_DOCS[serviceType]! : []),
      ...COMMON_NON_IT_OPTIONAL,
    ];

  const mandatoryDocs = baseDocs.filter(d => d.mandatory);
  const uploadedCount = collectedDocuments.length;
  const mandatoryUploaded = mandatoryDocs.filter(d => collectedDocuments.some(c => c.documentId === d.id));
  const mandatoryComplete = mandatoryUploaded.length === mandatoryDocs.length;
  const completionPercent = mandatoryDocs.length > 0
    ? Math.round((mandatoryUploaded.length / mandatoryDocs.length) * 100)
    : 100;

  const getUploadedDoc = (docId: string) => collectedDocuments.find(d => d.documentId === docId);

  const handleUpload = (docId: string, file: File) => {
    const doc: CollectedDocument = {
      documentId: docId,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      uploadedAt: new Date().toISOString(),
      uploadedBy: state.evaluationData.evaluatorId,
      verified: false,
    };
    addCollectedDocument(doc);
  };

  const handleDropFiles = (files: FileList) => {
    Array.from(files).forEach(file => {
      const doc: CollectedDocument = {
        documentId: `custom_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        uploadedAt: new Date().toISOString(),
        uploadedBy: state.evaluationData.evaluatorId,
        verified: false,
      };
      addCollectedDocument(doc);
    });
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.length) handleDropFiles(e.dataTransfer.files);
  }, []);

  // Group docs by category
  const docsByCategory = baseDocs.reduce<Record<string, DocDef[]>>((acc, doc) => {
    (acc[doc.category] = acc[doc.category] || []).push(doc);
    return acc;
  }, {});

  return (
    <div className="space-y-5">

      {/* Progress card */}
      <Card className="border shadow-sm">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <span className="font-semibold text-sm">Documents obligatoires</span>
            </div>
            <Badge variant={mandatoryComplete ? 'default' : 'secondary'} className={cn(mandatoryComplete && 'bg-green-600')}>
              {mandatoryUploaded.length} / {mandatoryDocs.length} complétés
            </Badge>
          </div>
          <Progress value={completionPercent} className="h-2.5" />
          {!mandatoryComplete && (
            <p className="text-xs text-amber-600 mt-2 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" />
              {mandatoryDocs.length - mandatoryUploaded.length} document(s) obligatoire(s) manquant(s)
            </p>
          )}
          {mandatoryComplete && (
            <p className="text-xs text-green-600 mt-2 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Tous les documents obligatoires ont été uploadés
            </p>
          )}
        </CardContent>
      </Card>

      {/* Context info */}
      {serviceSelection.serviceType && (
        <div className="flex items-center gap-2.5 p-3 rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800">
          <Info className="h-4 w-4 text-blue-600 shrink-0" />
          <p className="text-sm text-blue-700 dark:text-blue-300">
            Liste personnalisée pour <strong>{serviceSelection.serviceType.replace(/_/g, ' ')}</strong>
            {SERVICE_SPECIFIC_DOCS[serviceSelection.serviceType as NonITServiceType]
              ? ` — ${SERVICE_SPECIFIC_DOCS[serviceSelection.serviceType as NonITServiceType]!.length} document(s) spécifique(s) ajouté(s)`
              : ''}
          </p>
        </div>
      )}

      {/* Documents by category */}
      {Object.entries(docsByCategory).map(([category, docs]) => (
        <Card key={category} className="border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Star className="h-4 w-4 text-primary" />
              {category}
              <Badge variant="outline" className="ml-1 text-xs">
                {docs.filter(d => collectedDocuments.some(c => c.documentId === d.id)).length}/{docs.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {docs.map(doc => (
              <DocItem
                key={doc.id}
                doc={doc}
                uploadedDoc={getUploadedDoc(doc.id)}
                onUpload={handleUpload}
                onRemove={removeCollectedDocument}
              />
            ))}
          </CardContent>
        </Card>
      ))}

      {/* Free-form drop zone */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Documents supplémentaires</CardTitle>
          <CardDescription className="text-xs">Tout autre document jugé pertinent pour cette évaluation</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            className={cn(
              'border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200',
              dragActive ? 'border-primary bg-primary/5 scale-[1.01]' : 'border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/20'
            )}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <Upload className={cn('h-8 w-8 mx-auto mb-3 transition-colors', dragActive ? 'text-primary' : 'text-muted-foreground')} />
            <p className="font-medium text-sm mb-1">Glissez-déposez vos fichiers ici</p>
            <p className="text-xs text-muted-foreground mb-4">PDF, Word, Excel, images — taille max 20 MB</p>
            <div className="relative inline-block">
              <Input type="file" multiple className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={e => e.target.files && handleDropFiles(e.target.files)} />
              <Button variant="outline" size="sm">Parcourir les fichiers</Button>
            </div>
          </div>

          {/* Custom uploaded files */}
          {collectedDocuments.filter(d => d.documentId.startsWith('custom_')).length > 0 && (
            <div className="mt-4 space-y-2">
              <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Fichiers ajoutés librement</Label>
              {collectedDocuments
                .filter(d => d.documentId.startsWith('custom_'))
                .map(doc => (
                  <div key={doc.documentId} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border">
                    <div className="flex items-center gap-3">
                      {getFileIcon(doc.fileType)}
                      <div>
                        <p className="text-sm font-medium">{doc.fileName}</p>
                        <p className="text-xs text-muted-foreground">{formatFileSize(doc.fileSize)}</p>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeCollectedDocument(doc.documentId)}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Summary */}
      <div className="flex items-center justify-between p-4 rounded-xl bg-muted/50 border">
        <div className="flex items-center gap-2 text-sm">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{uploadedCount} document(s) uploadé(s) au total</span>
        </div>
        {mandatoryComplete
          ? <Badge className="bg-green-600 text-white gap-1"><CheckCircle2 className="h-3 w-3" />Complet</Badge>
          : <Badge variant="secondary" className="gap-1"><AlertCircle className="h-3 w-3" />Incomplet</Badge>
        }
      </div>

      {/* Navigation */}
      <div className="flex justify-between pt-1">
        <Button variant="outline" onClick={goToPreviousStep} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Retour
        </Button>
        <Button onClick={goToNextStep} className="gap-2">
          Continuer
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
