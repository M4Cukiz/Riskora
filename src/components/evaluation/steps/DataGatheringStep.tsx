import React from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { 
  Search, 
  FileText, 
  Building2,
  Globe,
  History,
  Users,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw
} from 'lucide-react';

// ============================================
// DATA SOURCES CONFIGURATION
// ============================================

interface DataSource {
  id: 'hasExistingContract' | 'hasHistoricalData' | 'hasPartnerRecommendation' | 'hasPublicInformation' | 'hasCertifications' | 'hasFinancialData';
  title: string;
  description: string;
  icon: React.ReactNode;
  applicableFor: ('new' | 'referenced' | 'existing')[];
}

const DATA_SOURCES: DataSource[] = [
  {
    id: 'hasExistingContract',
    title: 'Contrat existant',
    description: 'Un contrat actif ou passé existe avec ce fournisseur',
    icon: <FileText className="h-5 w-5" />,
    applicableFor: ['existing'],
  },
  {
    id: 'hasHistoricalData',
    title: 'Données historiques',
    description: 'Historique de performance et incidents disponible',
    icon: <History className="h-5 w-5" />,
    applicableFor: ['existing'],
  },
  {
    id: 'hasPartnerRecommendation',
    title: 'Recommandation partenaire',
    description: 'Recommandation formelle d\'un partenaire de confiance',
    icon: <Users className="h-5 w-5" />,
    applicableFor: ['referenced'],
  },
  {
    id: 'hasPublicInformation',
    title: 'Informations publiques',
    description: 'Site web, rapports annuels, communiqués disponibles',
    icon: <Globe className="h-5 w-5" />,
    applicableFor: ['new', 'referenced', 'existing'],
  },
  {
    id: 'hasCertifications',
    title: 'Certifications connues',
    description: 'ISO 27001, SOC 2, PCI-DSS ou autres certifications',
    icon: <CheckCircle2 className="h-5 w-5" />,
    applicableFor: ['new', 'referenced', 'existing'],
  },
  {
    id: 'hasFinancialData',
    title: 'Données financières',
    description: 'Bilans, solvabilité, notation crédit disponibles',
    icon: <Building2 className="h-5 w-5" />,
    applicableFor: ['new', 'referenced', 'existing'],
  },
];

// ============================================
// MAIN COMPONENT
// ============================================

export function DataGatheringStep() {
  const { state, updateAvailableInformation, goToNextStep } = useEvaluation();
  const { supplierScenario, availableInformation } = state.evaluationData;
  const [isCollecting, setIsCollecting] = React.useState(false);
  const [notes, setNotes] = React.useState(availableInformation.notes || '');

  // Filter data sources based on supplier scenario
  const applicableSources = DATA_SOURCES.filter(
    source => !supplierScenario || source.applicableFor.includes(supplierScenario)
  );

  const handleCheckboxChange = (
    id: keyof typeof availableInformation,
    checked: boolean
  ) => {
    updateAvailableInformation({ [id]: checked });
  };

  const handleNotesChange = (value: string) => {
    setNotes(value);
    updateAvailableInformation({ notes: value });
  };

  const handleCollectIntelligence = async () => {
    setIsCollecting(true);
    // Simulate intelligence collection
    await new Promise(resolve => setTimeout(resolve, 2000));
    updateAvailableInformation({ 
      intelligenceDataCollected: true,
      hasPublicInformation: true 
    });
    setIsCollecting(false);
  };

  const checkedCount = applicableSources.filter(
    source => availableInformation[source.id as keyof typeof availableInformation]
  ).length;

  const completionPercentage = Math.round((checkedCount / applicableSources.length) * 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold">Collecte d'informations</h2>
        <p className="text-muted-foreground mt-2">
          Identifiez les informations disponibles sur ce fournisseur
        </p>
        <div className="flex items-center justify-center gap-2 mt-3">
          <Badge variant="outline">
            {checkedCount} / {applicableSources.length} sources identifiées
          </Badge>
          <Badge 
            variant={completionPercentage >= 50 ? 'default' : 'secondary'}
            className={completionPercentage >= 50 ? 'bg-green-500' : ''}
          >
            {completionPercentage}%
          </Badge>
        </div>
      </div>

      {/* Intelligence Agent Button */}
      <Card className="bg-gradient-to-r from-blue-50 to-purple-50 border-blue-200">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="flex-1">
              <h3 className="font-semibold flex items-center gap-2">
                <Search className="h-5 w-5 text-blue-600" />
                Agent d'Intelligence Automatique
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                Lancez une recherche automatique pour collecter des informations publiques sur le fournisseur.
              </p>
            </div>
            <Button 
              onClick={handleCollectIntelligence}
              disabled={isCollecting || availableInformation.intelligenceDataCollected}
              className="gap-2"
            >
              {isCollecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Collecte en cours...
                </>
              ) : availableInformation.intelligenceDataCollected ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Données collectées
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Lancer la recherche
                </>
              )}
            </Button>
          </div>
          {availableInformation.intelligenceDataCollected && (
            <div className="mt-4 p-3 bg-green-100 rounded-lg text-sm text-green-700 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              Les données d'intelligence ont été collectées avec succès.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Data Sources Checklist */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Sources d'information disponibles</CardTitle>
          <CardDescription>
            Cochez les sources d'information dont vous disposez pour ce fournisseur
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 gap-4">
            {applicableSources.map((source) => {
              const isChecked = !!availableInformation[source.id as keyof typeof availableInformation];
              
              return (
                <div
                  key={source.id}
                  className={`
                    flex items-start gap-3 p-4 rounded-lg border transition-colors cursor-pointer
                    ${isChecked ? 'bg-green-50 border-green-200' : 'bg-muted/30 hover:bg-muted/50'}
                  `}
                  onClick={() => handleCheckboxChange(
                    source.id as keyof typeof availableInformation,
                    !isChecked
                  )}
                >
                  <Checkbox
                    id={source.id}
                    checked={isChecked}
                    onCheckedChange={(checked) => 
                      handleCheckboxChange(
                        source.id as keyof typeof availableInformation,
                        checked as boolean
                      )
                    }
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <Label 
                      htmlFor={source.id} 
                      className="flex items-center gap-2 cursor-pointer font-medium"
                    >
                      <span className={isChecked ? 'text-green-600' : 'text-muted-foreground'}>
                        {source.icon}
                      </span>
                      {source.title}
                    </Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {source.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Additional Notes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Notes supplémentaires</CardTitle>
          <CardDescription>
            Ajoutez des informations complémentaires sur les sources disponibles
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Ex: Contact principal chez le fournisseur, source des recommandations, détails sur les certifications connues..."
            value={notes}
            onChange={(e) => handleNotesChange(e.target.value)}
            rows={4}
          />
        </CardContent>
      </Card>

      {/* Validation Message */}
      {!availableInformation.intelligenceDataCollected && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-700">Action requise</p>
            <p className="text-sm text-amber-600 mt-1">
              Veuillez lancer la collecte d'intelligence automatique pour continuer. 
              Cette étape permet de rassembler les informations publiques disponibles sur le fournisseur.
            </p>
          </div>
        </div>
      )}

      {availableInformation.intelligenceDataCollected && checkedCount === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-blue-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-blue-700">Conseil</p>
            <p className="text-sm text-blue-600 mt-1">
              Il est recommandé d'identifier au moins quelques sources d'information avant de continuer. 
              Cela permettra d'adapter le questionnaire aux données disponibles.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
