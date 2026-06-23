import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { RiskScore, generateAlternatives } from '@/services/riskCalculator';
import { generateRiskReport, downloadReport } from '@/services/pdfGenerator';
import { Supplier, Client, SupplierAssessment } from '@/types/database';
import { 
  AlertTriangle, 
  CheckCircle2, 
  Download, 
  ThumbsUp, 
  ThumbsDown,
  ArrowRight,
  FileText,
  Users,
  Shield
} from 'lucide-react';
import { toast } from 'sonner';

interface AssessmentResultProps {
  supplier: Supplier;
  client: Client;
  assessment: SupplierAssessment;
  riskScore: RiskScore;
  onApprove: () => void;
  onReject: () => void;
  onEscalate?: () => void;
}

const criticalityConfig = {
  very_high: {
    label: 'Très élevé',
    color: 'bg-risk-very-high',
    textColor: 'text-risk-very-high',
    borderColor: 'border-risk-very-high',
    icon: AlertTriangle,
    description: 'Risque critique - Due diligence approfondie requise',
  },
  high: {
    label: 'Élevé',
    color: 'bg-risk-high',
    textColor: 'text-risk-high',
    borderColor: 'border-risk-high',
    icon: AlertTriangle,
    description: 'Risque significatif - Évaluation complète nécessaire',
  },
  medium: {
    label: 'Moyen',
    color: 'bg-risk-medium',
    textColor: 'text-risk-medium',
    borderColor: 'border-risk-medium',
    icon: Shield,
    description: 'Risque modéré - Mesures standards suffisantes',
  },
  low: {
    label: 'Faible',
    color: 'bg-risk-low',
    textColor: 'text-risk-low',
    borderColor: 'border-risk-low',
    icon: CheckCircle2,
    description: 'Risque faible - Approbation simplifiée possible',
  },
};

export function AssessmentResult({ 
  supplier, 
  client, 
  assessment, 
  riskScore, 
  onApprove, 
  onReject,
  onEscalate 
}: AssessmentResultProps) {
  const config = criticalityConfig[riskScore.criticalityLevel];
  const Icon = config.icon;
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
  const [showAlternatives, setShowAlternatives] = React.useState(false);

  const handleDownloadReport = async () => {
    setIsGeneratingPdf(true);
    try {
      const blob = await generateRiskReport({
        supplier,
        client,
        assessment,
        riskScore,
        generatedAt: new Date(),
      });
      
      const filename = `rapport-risque-${supplier.name.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.pdf`;
      downloadReport(blob, filename);
      toast.success('Rapport téléchargé avec succès');
    } catch (error) {
      toast.error('Erreur lors de la génération du rapport');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const alternatives = showAlternatives ? generateAlternatives(supplier) : [];

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Main result card */}
      <Card className={`border-2 ${config.borderColor}`}>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-2xl mb-2">{supplier.name}</CardTitle>
              <CardDescription>
                Client: {client.name} • {supplier.is_it_supplier ? 'Fournisseur IT' : 'Fournisseur Non-IT'}
              </CardDescription>
            </div>
            <Badge className={`${config.color} text-white text-lg px-4 py-2`}>
              <Icon className="h-5 w-5 mr-2" />
              {config.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Score overview */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-muted/50">
              <p className="text-sm text-muted-foreground mb-1">Score global</p>
              <p className="text-3xl font-bold">{riskScore.overallScore}/100</p>
            </div>
            <div className="p-4 rounded-lg bg-muted/50">
              <p className="text-sm text-muted-foreground mb-1">Niveau de criticité</p>
              <p className={`text-lg font-semibold ${config.textColor}`}>{config.description}</p>
            </div>
          </div>

          {/* Score breakdown */}
          <div className="space-y-4">
            <h4 className="font-medium">Détail du score</h4>
            {riskScore.breakdown.map((item) => (
              <div key={item.category} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span>{item.category}</span>
                  <span className="font-medium">{Math.round(item.score)}/100</span>
                </div>
                <Progress 
                  value={item.score} 
                  className="h-2"
                />
              </div>
            ))}
          </div>

          {/* Recommendations */}
          <div className="space-y-3">
            <h4 className="font-medium">Recommandations</h4>
            <ul className="space-y-2">
              {riskScore.recommendations.map((rec, index) => (
                <li 
                  key={index}
                  className="flex items-start gap-3 p-3 rounded-lg bg-muted/50"
                >
                  <ArrowRight className={`h-4 w-4 mt-0.5 flex-shrink-0 ${config.textColor}`} />
                  <span className="text-sm">{rec}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-3 pt-4 border-t">
            <Button 
              variant="outline" 
              onClick={handleDownloadReport}
              disabled={isGeneratingPdf}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              {isGeneratingPdf ? 'Génération...' : 'Télécharger le rapport'}
            </Button>

            <Button 
              variant="default"
              onClick={onApprove}
              className="gap-2 bg-green-600 hover:bg-green-700"
            >
              <ThumbsUp className="h-4 w-4" />
              Approuver le fournisseur
            </Button>

            <Button 
              variant="destructive"
              onClick={() => {
                setShowAlternatives(true);
                onReject();
              }}
              className="gap-2"
            >
              <ThumbsDown className="h-4 w-4" />
              Refuser
            </Button>

            {onEscalate && (
              <Button 
                variant="outline"
                onClick={onEscalate}
                className="gap-2"
              >
                <Users className="h-4 w-4" />
                Escalader
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Alternative suppliers */}
      {showAlternatives && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Fournisseurs alternatifs suggérés
            </CardTitle>
            <CardDescription>
              Voici des alternatives potentielles basées sur le profil recherché
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {alternatives.map((alt, index) => (
                <div 
                  key={index}
                  className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <Shield className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium">{alt.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {alt.strengths.join(' • ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <Badge variant="secondary">
                      Match: {alt.matchScore}%
                    </Badge>
                    <Button variant="outline" size="sm">
                      Évaluer
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
