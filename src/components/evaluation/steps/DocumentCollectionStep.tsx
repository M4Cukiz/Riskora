import React, { useState } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { 
  FileText, 
  Upload,
  CheckCircle2, 
  AlertCircle,
  Download,
  Eye,
  Trash2,
  Calendar,
  Shield,
  File,
  FileCheck,
  Clock
} from 'lucide-react';
import { CollectedDocument, RequiredDocument } from '@/types/evaluation';

// ============================================
// DOCUMENT CATEGORY ICONS
// ============================================

const getCategoryIcon = (category: string) => {
  switch (category) {
    case 'legal':
      return <FileText className="h-5 w-5" />;
    case 'security':
      return <Shield className="h-5 w-5" />;
    case 'financial':
      return <File className="h-5 w-5" />;
    case 'operational':
      return <FileCheck className="h-5 w-5" />;
    default:
      return <File className="h-5 w-5" />;
  }
};

const CATEGORY_LABELS: Record<string, string> = {
  legal: 'Documents légaux',
  security: 'Sécurité',
  financial: 'Documents financiers',
  operational: 'Documents opérationnels',
};

// ============================================
// MAIN COMPONENT
// ============================================

export function DocumentCollectionStep() {
  const { 
    getRequiredDocuments, 
    addCollectedDocument, 
    getMissingDocuments,
    state 
  } = useEvaluation();
  
  const requiredDocuments = getRequiredDocuments();
  const collectedDocuments = state.evaluationData.collectedDocuments;
  const missingDocumentIds = getMissingDocuments();
  
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);

  // Group documents by category
  const documentsByCategory = requiredDocuments.reduce((acc, doc) => {
    if (!acc[doc.category]) {
      acc[doc.category] = [];
    }
    acc[doc.category].push(doc);
    return acc;
  }, {} as Record<string, RequiredDocument[]>);

  const categories = Object.keys(documentsByCategory);

  // Progress calculation
  const mandatoryDocs = requiredDocuments.filter(d => d.mandatory);
  const collectedMandatory = mandatoryDocs.filter(d => 
    collectedDocuments.some(c => c.documentId === d.id)
  ).length;
  const progressPercentage = mandatoryDocs.length > 0 
    ? Math.round((collectedMandatory / mandatoryDocs.length) * 100) 
    : 100;

  // Check if document is collected
  const isDocumentCollected = (docId: string) => {
    return collectedDocuments.some(d => d.documentId === docId);
  };

  // Get collected document info
  const getCollectedDocument = (docId: string): CollectedDocument | undefined => {
    return collectedDocuments.find(d => d.documentId === docId);
  };

  // Handle file upload simulation
  const handleFileUpload = (doc: RequiredDocument, file: File) => {
    setUploadingDocId(doc.id);
    
    // Simulate upload delay
    setTimeout(() => {
      const collectedDoc: CollectedDocument = {
        documentId: doc.id,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        uploadedAt: new Date().toISOString(),
        uploadedBy: state.evaluationData.evaluatorId,
        status: 'pending_review',
      };
      addCollectedDocument(collectedDoc);
      setUploadingDocId(null);
    }, 1000);
  };

  // Handle file input change
  const handleFileChange = (doc: RequiredDocument, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileUpload(doc, file);
    }
  };

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Render document card
  const renderDocumentCard = (doc: RequiredDocument) => {
    const isCollected = isDocumentCollected(doc.id);
    const collectedDoc = getCollectedDocument(doc.id);
    const isUploading = uploadingDocId === doc.id;

    return (
      <Card 
        key={doc.id}
        className={`transition-colors ${
          isCollected ? 'border-green-200 bg-green-50/30' : 
          doc.mandatory ? 'border-amber-200' : ''
        }`}
      >
        <CardContent className="pt-4">
          <div className="flex items-start gap-4">
            {/* Icon */}
            <div className={`
              p-2 rounded-lg flex-shrink-0
              ${isCollected ? 'bg-green-100 text-green-600' : 
                doc.mandatory ? 'bg-amber-100 text-amber-600' : 'bg-muted text-muted-foreground'}
            `}>
              {getCategoryIcon(doc.category)}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-medium">{doc.name}</h4>
                {doc.mandatory && (
                  <Badge variant="destructive" className="text-xs">Obligatoire</Badge>
                )}
                {isCollected && (
                  <Badge variant="default" className="text-xs bg-green-500">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Collecté
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-1">{doc.description}</p>

              {/* Collected file info */}
              {collectedDoc && (
                <div className="mt-3 p-3 bg-green-100 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <File className="h-4 w-4 text-green-600" />
                      <span className="text-sm font-medium text-green-700 truncate">
                        {collectedDoc.fileName}
                      </span>
                      <span className="text-xs text-green-600">
                        ({formatFileSize(collectedDoc.fileSize)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-500 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-2 text-xs text-green-600">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {new Date(collectedDoc.uploadedAt).toLocaleDateString('fr-FR')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      En attente de revue
                    </span>
                  </div>
                </div>
              )}

              {/* Upload area */}
              {!isCollected && (
                <div className="mt-3">
                  <Label 
                    htmlFor={`upload-${doc.id}`}
                    className={`
                      flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-lg cursor-pointer
                      transition-colors hover:border-primary hover:bg-primary/5
                      ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}
                    `}
                  >
                    {isUploading ? (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <div className="h-5 w-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm">Chargement en cours...</span>
                      </div>
                    ) : (
                      <>
                        <Upload className="h-6 w-6 text-muted-foreground mb-2" />
                        <span className="text-sm text-muted-foreground">
                          Cliquez pour télécharger ou glissez-déposez
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                          PDF, DOC, DOCX, XLS, XLSX (max. 10MB)
                        </span>
                      </>
                    )}
                  </Label>
                  <Input
                    id={`upload-${doc.id}`}
                    type="file"
                    className="hidden"
                    accept=".pdf,.doc,.docx,.xls,.xlsx"
                    disabled={isUploading}
                    onChange={(e) => handleFileChange(doc, e)}
                  />
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold">Collecte des documents</h2>
        <p className="text-muted-foreground mt-2">
          Rassemblez les documents requis pour l'évaluation du fournisseur
        </p>
      </div>

      {/* Progress Overview */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Documents obligatoires collectés</span>
            <span className="text-sm text-muted-foreground">
              {collectedMandatory} / {mandatoryDocs.length}
            </span>
          </div>
          <Progress value={progressPercentage} className="h-2" />
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-center gap-2 text-sm">
              {missingDocumentIds.length > 0 ? (
                <>
                  <AlertCircle className="h-4 w-4 text-amber-500" />
                  <span className="text-amber-600">
                    {missingDocumentIds.length} documents obligatoires manquants
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  <span className="text-green-600">
                    Tous les documents obligatoires sont collectés
                  </span>
                </>
              )}
            </div>
            <Badge variant={progressPercentage === 100 ? 'default' : 'secondary'}>
              {progressPercentage}%
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Documents by Category */}
      {categories.map((category) => (
        <div key={category} className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-muted">
              {getCategoryIcon(category)}
            </div>
            <h3 className="font-semibold text-lg">
              {CATEGORY_LABELS[category] || category}
            </h3>
            <Badge variant="outline">
              {documentsByCategory[category].filter(d => isDocumentCollected(d.id)).length} / {documentsByCategory[category].length}
            </Badge>
          </div>
          
          <div className="grid gap-4">
            {documentsByCategory[category].map(doc => renderDocumentCard(doc))}
          </div>
        </div>
      ))}

      {/* Request Missing Documents */}
      {missingDocumentIds.length > 0 && (
        <Card className="bg-amber-50 border-amber-200">
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-amber-700">
                    Documents manquants
                  </p>
                  <p className="text-sm text-amber-600">
                    {missingDocumentIds.length} documents obligatoires ne sont pas encore fournis.
                    Vous pouvez générer une demande à envoyer au fournisseur.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="gap-2">
                  <Download className="h-4 w-4" />
                  Générer la demande
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Completion Notice */}
      {missingDocumentIds.length === 0 && collectedDocuments.length > 0 && (
        <Card className="bg-green-50 border-green-200">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-green-500" />
              <div>
                <p className="font-medium text-green-700">
                  Tous les documents obligatoires sont collectés !
                </p>
                <p className="text-sm text-green-600">
                  Vous pouvez continuer vers l'évaluation de la criticité.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
