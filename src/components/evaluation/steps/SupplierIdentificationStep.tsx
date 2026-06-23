import React from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SupplierScenario } from '@/types/evaluation';
import { cn } from '@/lib/utils';
import { 
  UserPlus, 
  Users, 
  History,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';

// ============================================
// SCENARIO CONFIGURATION
// ============================================

interface ScenarioConfig {
  id: SupplierScenario;
  title: string;
  description: string;
  icon: React.ReactNode;
  details: string[];
  color: string;
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'new',
    title: 'Nouveau fournisseur',
    description: 'Fournisseur jamais évalué auparavant',
    icon: <UserPlus className="h-8 w-8" />,
    details: [
      'Aucun historique de collaboration',
      'Collecte complète d\'informations requise',
      'Due diligence approfondie nécessaire',
      'Vérification de toutes les références',
    ],
    color: 'blue',
  },
  {
    id: 'referenced',
    title: 'Fournisseur référencé',
    description: 'Recommandé par un partenaire de confiance',
    icon: <Users className="h-8 w-8" />,
    details: [
      'Recommandé par un partenaire fiable',
      'Pré-validation partielle disponible',
      'Vérification formelle requise',
      'Validation des informations du partenaire',
    ],
    color: 'purple',
  },
  {
    id: 'existing',
    title: 'Fournisseur existant',
    description: 'Déjà en collaboration avec l\'organisation',
    icon: <History className="h-8 w-8" />,
    details: [
      'Historique de collaboration disponible',
      'Données internes existantes',
      'Mise à jour des informations',
      'Réévaluation périodique',
    ],
    color: 'green',
  },
];

// ============================================
// MAIN COMPONENT
// ============================================

export function SupplierIdentificationStep() {
  const { state, setSupplierScenario } = useEvaluation();
  const selectedScenario = state.evaluationData.supplierScenario;

  const getColorClasses = (color: string, isSelected: boolean) => {
    if (isSelected) {
      switch (color) {
        case 'blue':
          return 'border-blue-500 bg-blue-50 ring-2 ring-blue-500';
        case 'purple':
          return 'border-purple-500 bg-purple-50 ring-2 ring-purple-500';
        case 'green':
          return 'border-green-500 bg-green-50 ring-2 ring-green-500';
        default:
          return 'border-primary bg-primary/5 ring-2 ring-primary';
      }
    }
    return 'hover:border-muted-foreground/50 hover:bg-muted/50';
  };

  const getIconColorClasses = (color: string, isSelected: boolean) => {
    if (isSelected) {
      switch (color) {
        case 'blue':
          return 'text-blue-600';
        case 'purple':
          return 'text-purple-600';
        case 'green':
          return 'text-green-600';
        default:
          return 'text-primary';
      }
    }
    return 'text-muted-foreground';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold">Identification du fournisseur</h2>
        <p className="text-muted-foreground mt-2">
          Sélectionnez le type de fournisseur pour adapter l'évaluation
        </p>
      </div>

      {/* Scenario Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        {SCENARIOS.map((scenario) => {
          const isSelected = selectedScenario === scenario.id;

          return (
            <Card
              key={scenario.id}
              className={cn(
                'cursor-pointer transition-all duration-200',
                getColorClasses(scenario.color, isSelected)
              )}
              onClick={() => setSupplierScenario(scenario.id)}
            >
              <CardHeader className="text-center pb-2">
                <div className={cn(
                  'mx-auto mb-2 p-3 rounded-full inline-flex',
                  isSelected ? 'bg-white shadow-sm' : 'bg-muted'
                )}>
                  <span className={getIconColorClasses(scenario.color, isSelected)}>
                    {scenario.icon}
                  </span>
                </div>
                <CardTitle className="flex items-center justify-center gap-2">
                  {scenario.title}
                  {isSelected && (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  )}
                </CardTitle>
                <CardDescription>{scenario.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {scenario.details.map((detail, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm">
                      <ArrowRight className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Selection Summary */}
      {selectedScenario && (
        <div className="bg-muted/50 rounded-lg p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            <span className="font-medium">
              Type sélectionné :{' '}
              <Badge variant="secondary">
                {SCENARIOS.find(s => s.id === selectedScenario)?.title}
              </Badge>
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            L'évaluation sera adaptée en fonction de ce type de fournisseur.
            Cliquez sur "Suivant" pour continuer.
          </p>
        </div>
      )}
    </div>
  );
}
