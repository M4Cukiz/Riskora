import React from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  AlertTriangle,
  TrendingUp,
  Database,
  Server,
  Link,
  Shield,
  CheckCircle2,
  Info,
  ArrowRight
} from 'lucide-react';

// ============================================
// MAIN COMPONENT
// ============================================

export function CriticalityAssessmentStep() {
  const { 
    state, 
    updateBusinessImpact,
    updateDataAccess,
    updateSystemAccess,
    updateOperationalDependency,
    updateRegulatoryCompliance,
    goToNextStep
  } = useEvaluation();
  
  const { 
    businessImpact, 
    dataAccess, 
    systemAccess, 
    operationalDependency,
    regulatoryCompliance 
  } = state.evaluationData;

  // Tab completion status
  const isTabComplete = (tab: string): boolean => {
    switch (tab) {
      case 'business':
        return businessImpact.essentialToContinuity !== null;
      case 'data':
        return dataAccess.accessToCustomerData !== null;
      case 'system':
        return systemAccess.hasNetworkAccess !== null;
      case 'operational':
        return operationalDependency.isSingleSourceSupplier !== null;
      case 'regulatory':
        return true; // Optional, always considered complete
      default:
        return false;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <h2 className="text-2xl font-bold">Évaluation de la criticité</h2>
        <p className="text-muted-foreground mt-2">
          Évaluez l'impact potentiel de ce fournisseur sur votre organisation
        </p>
      </div>

      {/* Info Card */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="pt-4">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-blue-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-blue-700">Évaluation en 5 dimensions</p>
              <p className="text-sm text-blue-600 mt-1">
                L'évaluation de la criticité se base sur 5 critères clés : impact métier, 
                accès aux données, accès aux systèmes, dépendance opérationnelle et conformité réglementaire.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Assessment Tabs */}
      <Tabs defaultValue="business" className="w-full">
        <TabsList className="grid grid-cols-5 h-auto p-1 bg-muted/50">
          <TabsTrigger value="business" className="flex flex-col items-center gap-1 py-2 text-xs">
            <TrendingUp className="h-4 w-4" />
            <span>Impact métier</span>
            {isTabComplete('business') && <CheckCircle2 className="h-3 w-3 text-green-500" />}
          </TabsTrigger>
          <TabsTrigger value="data" className="flex flex-col items-center gap-1 py-2 text-xs">
            <Database className="h-4 w-4" />
            <span>Données</span>
            {isTabComplete('data') && <CheckCircle2 className="h-3 w-3 text-green-500" />}
          </TabsTrigger>
          <TabsTrigger value="system" className="flex flex-col items-center gap-1 py-2 text-xs">
            <Server className="h-4 w-4" />
            <span>Systèmes</span>
            {isTabComplete('system') && <CheckCircle2 className="h-3 w-3 text-green-500" />}
          </TabsTrigger>
          <TabsTrigger value="operational" className="flex flex-col items-center gap-1 py-2 text-xs">
            <Link className="h-4 w-4" />
            <span>Dépendance</span>
            {isTabComplete('operational') && <CheckCircle2 className="h-3 w-3 text-green-500" />}
          </TabsTrigger>
          <TabsTrigger value="regulatory" className="flex flex-col items-center gap-1 py-2 text-xs">
            <Shield className="h-4 w-4" />
            <span>Conformité</span>
            {isTabComplete('regulatory') && <CheckCircle2 className="h-3 w-3 text-green-500" />}
          </TabsTrigger>
        </TabsList>

        {/* Business Impact Tab */}
        <TabsContent value="business" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Impact métier
              </CardTitle>
              <CardDescription>
                Évaluez l'importance de ce fournisseur pour la continuité de vos activités
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Essential to continuity */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Ce fournisseur est-il essentiel à la continuité de votre activité ?
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={businessImpact.essentialToContinuity || false}
                    onCheckedChange={(checked) => 
                      updateBusinessImpact({ essentialToContinuity: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {businessImpact.essentialToContinuity ? 'Oui, essentiel' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Impact level */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Quel serait l'impact d'une interruption de service ?
                </Label>
                <RadioGroup
                  value={businessImpact.interruptionImpactLevel || ''}
                  onValueChange={(value) => 
                    updateBusinessImpact({ interruptionImpactLevel: value as any })
                  }
                >
                  <div className="grid gap-2">
                    {[
                      { value: 'critical', label: 'Critique - Arrêt complet des opérations', color: 'text-red-600' },
                      { value: 'high', label: 'Élevé - Perturbation majeure', color: 'text-orange-600' },
                      { value: 'medium', label: 'Moyen - Impact significatif mais gérable', color: 'text-amber-600' },
                      { value: 'low', label: 'Faible - Impact limité', color: 'text-green-600' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`impact-${option.value}`} />
                        <Label htmlFor={`impact-${option.value}`} className={`flex-1 cursor-pointer ${option.color}`}>
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>

              {/* Financial impact */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Impact financier estimé (€/jour)
                </Label>
                <Input
                  type="number"
                  placeholder="Ex: 10000"
                  value={businessImpact.financialImpactPerDay || ''}
                  onChange={(e) => 
                    updateBusinessImpact({ financialImpactPerDay: Number(e.target.value) })
                  }
                />
              </div>

              {/* Affected processes */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Processus métier affectés
                </Label>
                <div className="grid sm:grid-cols-2 gap-2">
                  {[
                    'Production',
                    'Ventes',
                    'Service client',
                    'Finances',
                    'RH',
                    'IT/Systèmes',
                    'Logistique',
                    'Conformité',
                  ].map((process) => (
                    <div key={process} className="flex items-center space-x-2 p-2 rounded border">
                      <Checkbox
                        id={`process-${process}`}
                        checked={businessImpact.affectedProcesses?.includes(process) || false}
                        onCheckedChange={(checked) => {
                          const current = businessImpact.affectedProcesses || [];
                          const updated = checked 
                            ? [...current, process]
                            : current.filter(p => p !== process);
                          updateBusinessImpact({ affectedProcesses: updated });
                        }}
                      />
                      <Label htmlFor={`process-${process}`} className="text-sm cursor-pointer">
                        {process}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Data Access Tab */}
        <TabsContent value="data" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-primary" />
                Accès aux données
              </CardTitle>
              <CardDescription>
                Évaluez le niveau d'accès du fournisseur aux données sensibles
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Customer data */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Accès aux données clients
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={dataAccess.accessToCustomerData || false}
                    onCheckedChange={(checked) => 
                      updateDataAccess({ accessToCustomerData: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {dataAccess.accessToCustomerData ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Financial data */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Accès aux données financières
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={dataAccess.accessToFinancialData || false}
                    onCheckedChange={(checked) => 
                      updateDataAccess({ accessToFinancialData: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {dataAccess.accessToFinancialData ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Confidential data */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Accès aux données confidentielles/propriétaires
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={dataAccess.accessToConfidentialData || false}
                    onCheckedChange={(checked) => 
                      updateDataAccess({ accessToConfidentialData: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {dataAccess.accessToConfidentialData ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Data sensitivity */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Niveau de sensibilité des données accessibles
                </Label>
                <RadioGroup
                  value={dataAccess.dataSensitivityLevel || ''}
                  onValueChange={(value) => 
                    updateDataAccess({ dataSensitivityLevel: value as any })
                  }
                >
                  <div className="grid gap-2">
                    {[
                      { value: 'public', label: 'Public - Données non sensibles' },
                      { value: 'internal', label: 'Interne - Usage interne uniquement' },
                      { value: 'confidential', label: 'Confidentiel - Accès restreint' },
                      { value: 'highly_confidential', label: 'Très confidentiel - Strictement limité' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`sensitivity-${option.value}`} />
                        <Label htmlFor={`sensitivity-${option.value}`} className="flex-1 cursor-pointer">
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>

              {/* Data volume */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Volume de données accessibles
                </Label>
                <RadioGroup
                  value={dataAccess.dataVolumeAccessed || ''}
                  onValueChange={(value) => 
                    updateDataAccess({ dataVolumeAccessed: value as any })
                  }
                >
                  <div className="grid sm:grid-cols-2 gap-2">
                    {[
                      { value: 'minimal', label: 'Minimal' },
                      { value: 'limited', label: 'Limité' },
                      { value: 'significant', label: 'Significatif' },
                      { value: 'extensive', label: 'Étendu' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`volume-${option.value}`} />
                        <Label htmlFor={`volume-${option.value}`} className="flex-1 cursor-pointer">
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* System Access Tab */}
        <TabsContent value="system" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5 text-primary" />
                Accès aux systèmes
              </CardTitle>
              <CardDescription>
                Évaluez le niveau d'accès du fournisseur à vos systèmes d'information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Network access */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Accès au réseau interne
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={systemAccess.hasNetworkAccess || false}
                    onCheckedChange={(checked) => 
                      updateSystemAccess({ hasNetworkAccess: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {systemAccess.hasNetworkAccess ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* VPN access */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Accès VPN dédié
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={systemAccess.hasVpnAccess || false}
                    onCheckedChange={(checked) => 
                      updateSystemAccess({ hasVpnAccess: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {systemAccess.hasVpnAccess ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* API/ERP integration */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Intégration API ou ERP
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={systemAccess.hasApiIntegration || false}
                    onCheckedChange={(checked) => 
                      updateSystemAccess({ hasApiIntegration: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {systemAccess.hasApiIntegration ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Admin access */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Accès administrateur à des systèmes
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={systemAccess.hasAdminAccess || false}
                    onCheckedChange={(checked) => 
                      updateSystemAccess({ hasAdminAccess: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {systemAccess.hasAdminAccess ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Access level */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Niveau d'accès global aux systèmes
                </Label>
                <RadioGroup
                  value={systemAccess.accessLevel || ''}
                  onValueChange={(value) => 
                    updateSystemAccess({ accessLevel: value as any })
                  }
                >
                  <div className="grid gap-2">
                    {[
                      { value: 'none', label: 'Aucun accès direct' },
                      { value: 'read_only', label: 'Lecture seule' },
                      { value: 'limited_write', label: 'Écriture limitée' },
                      { value: 'full_access', label: 'Accès complet' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`access-${option.value}`} />
                        <Label htmlFor={`access-${option.value}`} className="flex-1 cursor-pointer">
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Operational Dependency Tab */}
        <TabsContent value="operational" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Link className="h-5 w-5 text-primary" />
                Dépendance opérationnelle
              </CardTitle>
              <CardDescription>
                Évaluez le niveau de dépendance de votre organisation envers ce fournisseur
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Single source */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Ce fournisseur est-il votre unique source pour ce service/produit ?
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={operationalDependency.isSingleSourceSupplier || false}
                    onCheckedChange={(checked) => 
                      updateOperationalDependency({ isSingleSourceSupplier: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {operationalDependency.isSingleSourceSupplier ? 'Oui, source unique' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Alternatives */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Existe-t-il des alternatives identifiées ?
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={operationalDependency.hasAlternatives || false}
                    onCheckedChange={(checked) => 
                      updateOperationalDependency({ hasAlternatives: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {operationalDependency.hasAlternatives ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Replacement time */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Temps estimé pour remplacer ce fournisseur
                </Label>
                <RadioGroup
                  value={operationalDependency.replacementTimeframe || ''}
                  onValueChange={(value) => 
                    updateOperationalDependency({ replacementTimeframe: value as any })
                  }
                >
                  <div className="grid sm:grid-cols-2 gap-2">
                    {[
                      { value: 'immediate', label: 'Immédiat (< 1 semaine)' },
                      { value: 'short', label: 'Court terme (1-4 semaines)' },
                      { value: 'medium', label: 'Moyen terme (1-3 mois)' },
                      { value: 'long', label: 'Long terme (> 3 mois)' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`time-${option.value}`} />
                        <Label htmlFor={`time-${option.value}`} className="flex-1 cursor-pointer">
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>

              {/* Contractual commitment */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Engagement contractuel avec ce fournisseur
                </Label>
                <RadioGroup
                  value={operationalDependency.contractualCommitment || ''}
                  onValueChange={(value) => 
                    updateOperationalDependency({ contractualCommitment: value as any })
                  }
                >
                  <div className="grid gap-2">
                    {[
                      { value: 'none', label: 'Aucun engagement' },
                      { value: 'short_term', label: 'Court terme (< 1 an)' },
                      { value: 'medium_term', label: 'Moyen terme (1-3 ans)' },
                      { value: 'long_term', label: 'Long terme (> 3 ans)' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`contract-${option.value}`} />
                        <Label htmlFor={`contract-${option.value}`} className="flex-1 cursor-pointer">
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Regulatory Compliance Tab */}
        <TabsContent value="regulatory" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                Conformité réglementaire
              </CardTitle>
              <CardDescription>
                Identifiez les réglementations applicables à cette relation fournisseur
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Applicable regulations */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Réglementations applicables
                </Label>
                <div className="grid sm:grid-cols-2 gap-2">
                  {[
                    { id: 'gdpr', label: 'RGPD / Protection des données' },
                    { id: 'pci_dss', label: 'PCI-DSS (Paiements)' },
                    { id: 'iso_27001', label: 'ISO 27001' },
                    { id: 'soc2', label: 'SOC 2' },
                    { id: 'hipaa', label: 'HIPAA (Santé)' },
                    { id: 'financial', label: 'Réglementations financières' },
                    { id: 'industry_specific', label: 'Réglementations sectorielles' },
                    { id: 'other', label: 'Autres' },
                  ].map((reg) => (
                    <div key={reg.id} className="flex items-center space-x-2 p-2 rounded border">
                      <Checkbox
                        id={`reg-${reg.id}`}
                        checked={regulatoryCompliance.applicableRegulations?.includes(reg.id) || false}
                        onCheckedChange={(checked) => {
                          const current = regulatoryCompliance.applicableRegulations || [];
                          const updated = checked 
                            ? [...current, reg.id]
                            : current.filter(r => r !== reg.id);
                          updateRegulatoryCompliance({ applicableRegulations: updated });
                        }}
                      />
                      <Label htmlFor={`reg-${reg.id}`} className="text-sm cursor-pointer">
                        {reg.label}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Compliance required */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Conformité obligatoire pour ce fournisseur ?
                </Label>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={regulatoryCompliance.complianceRequired || false}
                    onCheckedChange={(checked) => 
                      updateRegulatoryCompliance({ complianceRequired: checked })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    {regulatoryCompliance.complianceRequired ? 'Oui' : 'Non'}
                  </span>
                </div>
              </div>

              {/* Legal impact */}
              <div className="space-y-3">
                <Label className="text-base font-medium">
                  Impact juridique potentiel en cas de non-conformité
                </Label>
                <RadioGroup
                  value={regulatoryCompliance.legalImpactLevel || ''}
                  onValueChange={(value) => 
                    updateRegulatoryCompliance({ legalImpactLevel: value as any })
                  }
                >
                  <div className="grid gap-2">
                    {[
                      { value: 'none', label: 'Aucun impact juridique' },
                      { value: 'low', label: 'Faible - Risques mineurs' },
                      { value: 'medium', label: 'Moyen - Amendes possibles' },
                      { value: 'high', label: 'Élevé - Sanctions significatives' },
                      { value: 'critical', label: 'Critique - Risque légal majeur' },
                    ].map((option) => (
                      <div key={option.value} className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-muted/50">
                        <RadioGroupItem value={option.value} id={`legal-${option.value}`} />
                        <Label htmlFor={`legal-${option.value}`} className="flex-1 cursor-pointer">
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Navigation button */}
      <div className="flex justify-end pt-4">
        <Button onClick={() => goToNextStep()} size="lg">
          Calculer le Score
          <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
