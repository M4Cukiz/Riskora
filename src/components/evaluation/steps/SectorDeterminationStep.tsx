import React from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SupplierSector } from '@/types/evaluation';
import { cn } from '@/lib/utils';
import { 
  Laptop, 
  Building,
  CheckCircle2,
  Server,
  Cloud,
  Shield,
  Database,
  Truck,
  Wrench,
  Users,
  FileText
} from 'lucide-react';

// ============================================
// SECTOR CONFIGURATION
// ============================================

interface SectorConfig {
  id: SupplierSector;
  title: string;
  description: string;
  icon: React.ReactNode;
  examples: { icon: React.ReactNode; text: string }[];
  color: string;
}

const SECTORS: SectorConfig[] = [
  {
    id: 'it',
    title: 'Secteur IT',
    description: 'Technologies de l\'information et services numériques',
    icon: <Laptop className="h-10 w-10" />,
    examples: [
      { icon: <Server className="h-4 w-4" />, text: 'Hébergement & Infrastructure' },
      { icon: <Cloud className="h-4 w-4" />, text: 'Services Cloud (SaaS, PaaS, IaaS)' },
      { icon: <Shield className="h-4 w-4" />, text: 'Cybersécurité' },
      { icon: <Database className="h-4 w-4" />, text: 'Développement logiciel' },
    ],
    color: 'blue',
  },
  {
    id: 'non-it',
    title: 'Secteur Non-IT',
    description: 'Services et fournitures non technologiques',
    icon: <Building className="h-10 w-10" />,
    examples: [
      { icon: <Truck className="h-4 w-4" />, text: 'Logistique & Transport' },
      { icon: <Wrench className="h-4 w-4" />, text: 'Maintenance & Facilities' },
      { icon: <Users className="h-4 w-4" />, text: 'Ressources humaines' },
      { icon: <FileText className="h-4 w-4" />, text: 'Services juridiques & comptables' },
    ],
    color: 'amber',
  },
];

// ============================================
// IMPACT INDICATORS
// ============================================

interface ImpactIndicator {
  sector: SupplierSector;
  title: string;
  impacts: string[];
}

const IMPACT_INDICATORS: ImpactIndicator[] = [
  {
    sector: 'it',
    title: 'Points d\'attention spécifiques IT',
    impacts: [
      'Accès aux systèmes d\'information',
      'Gestion des données sensibles',
      'Conformité RGPD et cybersécurité',
      'Continuité des services numériques',
      'Intégration API et interconnexions',
    ],
  },
  {
    sector: 'non-it',
    title: 'Points d\'attention spécifiques Non-IT',
    impacts: [
      'Dépendance opérationnelle',
      'Qualité des services/produits',
      'Conformité réglementaire métier',
      'Stabilité financière du fournisseur',
      'Couverture géographique',
    ],
  },
];

// ============================================
// MAIN COMPONENT
// ============================================

export function SectorDeterminationStep() {
  const { state, setSupplierSector } = useEvaluation();
  const selectedSector = state.evaluationData.supplierSector;
  const supplierScenario = state.evaluationData.supplierScenario;

  const getColorClasses = (color: string, isSelected: boolean) => {
    if (isSelected) {
      switch (color) {
        case 'blue':
          return 'border-blue-500 bg-blue-50 ring-2 ring-blue-500';
        case 'amber':
          return 'border-amber-500 bg-amber-50 ring-2 ring-amber-500';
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
        case 'amber':
          return 'text-amber-600';
        default:
          return 'text-primary';
      }
    }
    return 'text-muted-foreground';
  };

  const selectedImpact = IMPACT_INDICATORS.find(i => i.sector === selectedSector);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold">Détermination du secteur</h2>
        <p className="text-muted-foreground mt-2">
          Identifiez si le fournisseur relève du secteur IT ou Non-IT
        </p>
        {supplierScenario && (
          <Badge variant="outline" className="mt-2">
            Fournisseur {supplierScenario === 'new' ? 'nouveau' : supplierScenario === 'referenced' ? 'référencé' : 'existant'}
          </Badge>
        )}
      </div>

      {/* Sector Cards */}
      <div className="grid md:grid-cols-2 gap-6">
        {SECTORS.map((sector) => {
          const isSelected = selectedSector === sector.id;

          return (
            <Card
              key={sector.id}
              className={cn(
                'cursor-pointer transition-all duration-200',
                getColorClasses(sector.color, isSelected)
              )}
              onClick={() => setSupplierSector(sector.id)}
            >
              <CardHeader className="text-center">
                <div className={cn(
                  'mx-auto mb-3 p-4 rounded-full inline-flex',
                  isSelected ? 'bg-white shadow-sm' : 'bg-muted'
                )}>
                  <span className={getIconColorClasses(sector.color, isSelected)}>
                    {sector.icon}
                  </span>
                </div>
                <CardTitle className="flex items-center justify-center gap-2 text-xl">
                  {sector.title}
                  {isSelected && (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  )}
                </CardTitle>
                <CardDescription className="text-base">
                  {sector.description}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-medium mb-3 text-muted-foreground">
                  Exemples de fournisseurs :
                </p>
                <ul className="space-y-2">
                  {sector.examples.map((example, index) => (
                    <li 
                      key={index} 
                      className="flex items-center gap-3 text-sm bg-muted/50 rounded-md p-2"
                    >
                      <span className={cn(
                        isSelected ? getIconColorClasses(sector.color, true) : 'text-muted-foreground'
                      )}>
                        {example.icon}
                      </span>
                      <span>{example.text}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Impact Indicators */}
      {selectedSector && selectedImpact && (
        <Card className="bg-muted/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              {selectedImpact.title}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
              {selectedImpact.impacts.map((impact, index) => (
                <div 
                  key={index}
                  className="flex items-center gap-2 bg-background rounded-md p-2 text-sm"
                >
                  <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0" />
                  <span>{impact}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Selection Summary */}
      {selectedSector && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            <span className="font-medium">
              Secteur sélectionné :{' '}
              <Badge className={cn(
                selectedSector === 'it' ? 'bg-blue-500' : 'bg-amber-500'
              )}>
                {SECTORS.find(s => s.id === selectedSector)?.title}
              </Badge>
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            Le questionnaire et les documents requis seront adaptés au secteur {selectedSector === 'it' ? 'IT' : 'Non-IT'}.
          </p>
        </div>
      )}
    </div>
  );
}
