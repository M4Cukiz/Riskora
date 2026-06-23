import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Upload,
  File,
  X,
  CheckCircle,
  AlertCircle,
  Download,
  Eye
} from 'lucide-react';
import { EvidenceFile } from '@/types/evaluation';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

interface EvidenceUploadProps {
  questionId: string;
  existingFiles?: EvidenceFile[];
  onFilesChange: (files: EvidenceFile[]) => void;
  maxFiles?: number;
  maxFileSize?: number; // in MB
  acceptedTypes?: string[];
  disabled?: boolean;
}

export function EvidenceUpload({
  questionId,
  existingFiles = [],
  onFilesChange,
  maxFiles = 5,
  maxFileSize = 10, // 10MB default
  acceptedTypes = ['image/*', 'application/pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt'],
  disabled = false
}: EvidenceUploadProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFiles, setUploadingFiles] = useState<Set<string>>(new Set());

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);

    if (files.length === 0) return;

    // Check total file count
    if (existingFiles.length + files.length > maxFiles) {
      toast({
        title: "Trop de fichiers",
        description: `Vous ne pouvez télécharger que ${maxFiles} fichiers maximum.`,
        variant: "destructive"
      });
      return;
    }

    // Validate each file
    const validFiles: File[] = [];
    const errors: string[] = [];

    files.forEach(file => {
      // Check file size
      if (file.size > maxFileSize * 1024 * 1024) {
        errors.push(`${file.name}: Fichier trop volumineux (max ${maxFileSize}MB)`);
        return;
      }

      // Check file type
      const isAccepted = acceptedTypes.some(type => {
        if (type.startsWith('.')) {
          return file.name.toLowerCase().endsWith(type.toLowerCase());
        }
        return file.type.match(type.replace('*', '.*'));
      });

      if (!isAccepted) {
        errors.push(`${file.name}: Type de fichier non accepté`);
        return;
      }

      validFiles.push(file);
    });

    if (errors.length > 0) {
      toast({
        title: "Erreurs de validation",
        description: errors.join('\n'),
        variant: "destructive"
      });
    }

    if (validFiles.length === 0) return;

    // Create evidence file objects
    const newEvidenceFiles: EvidenceFile[] = validFiles.map(file => ({
      id: `${questionId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      uploadedAt: new Date().toISOString(),
      uploadedBy: user?.id ?? 'anonymous',
      file: file
    }));

    // Simulate upload progress
    newEvidenceFiles.forEach(evidenceFile => {
      setUploadingFiles(prev => new Set(prev).add(evidenceFile.id));
    });

    // Simulate upload delay
    setTimeout(() => {
      setUploadingFiles(prev => {
        const newSet = new Set(prev);
        newEvidenceFiles.forEach(f => newSet.delete(f.id));
        return newSet;
      });

      onFilesChange([...existingFiles, ...newEvidenceFiles]);
      toast({
        title: "Fichiers téléchargés",
        description: `${newEvidenceFiles.length} fichier(s) ajouté(s) avec succès.`
      });
    }, 1000);

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (fileId: string) => {
    const updatedFiles = existingFiles.filter(f => f.id !== fileId);
    onFilesChange(updatedFiles);
    toast({
      title: "Fichier supprimé",
      description: "Le fichier a été retiré de la liste."
    });
  };

  const handleDownloadFile = (file: EvidenceFile) => {
    if (file.url) {
      window.open(file.url, '_blank');
    } else if (file.file) {
      const url = URL.createObjectURL(file.file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return '🖼️';
    if (fileType === 'application/pdf') return '📄';
    if (fileType.includes('word') || fileType.includes('document')) return '📝';
    if (fileType.includes('sheet') || fileType.includes('excel')) return '📊';
    return '📎';
  };

  return (
    <div className="space-y-4">
      {/* Upload Button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || existingFiles.length >= maxFiles}
            className="gap-2"
          >
            <Upload className="h-4 w-4" />
            Ajouter une preuve
          </Button>
          <span className="text-sm text-muted-foreground">
            {existingFiles.length}/{maxFiles} fichiers
          </span>
        </div>
        <div className="text-xs text-muted-foreground">
          Max {maxFileSize}MB par fichier
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={acceptedTypes.join(',')}
        onChange={handleFileSelect}
        className="hidden"
        disabled={disabled}
        aria-label="Sélectionner des fichiers de preuve"
      />

      {/* File List */}
      {existingFiles.length > 0 && (
        <div className="space-y-2">
          {existingFiles.map((file) => (
            <Card key={file.id} className="p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="text-lg">{getFileIcon(file.fileType)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{file.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(file.fileSize)} •
                      Uploadé le {new Date(file.uploadedAt).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  {uploadingFiles.has(file.id) && (
                    <div className="flex items-center gap-2">
                      <Progress value={undefined} className="w-16 h-2" />
                      <span className="text-xs text-muted-foreground">Upload...</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDownloadFile(file)}
                    className="h-8 w-8 p-0"
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  {!disabled && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveFile(file.id)}
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Accepted Types Info */}
      <div className="text-xs text-muted-foreground">
        Types acceptés: {acceptedTypes.join(', ')}
      </div>
    </div>
  );
}