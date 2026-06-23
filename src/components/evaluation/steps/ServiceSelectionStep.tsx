import React, { useState } from 'react';
import { useEvaluation } from '@/contexts/EvaluationContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowRight, Server, Building2, Calendar, MapPin, Users, Database,
  Cloud, Code2, Shield, Cpu, Network, Settings, HardDrive, Wifi,
  Truck, Warehouse, Sparkles, Lock, Wrench, Scale, BarChart3, Factory,
  Megaphone, UserCheck, BookOpen, Banknote, Package, UtensilsCrossed,
  Search, Star, Info, CheckCircle2,
} from 'lucide-react';
import { ITServiceType, NonITServiceType } from '@/types/evaluation';
import { cn } from '@/lib/utils';

// ============================================
// SERVICE DEFINITIONS WITH ICONS + RISK HINTS
// ============================================

interface ServiceOption {
  value: ITServiceType | NonITServiceType;
  label: string;
  description: string;
  icon: React.ReactNode;
  riskHint?: string;
  color: string;
}

const IT_SERVICES: ServiceOption[] = [
  { value: 'cloud_saas', label: 'SaaS', description: 'Applications hébergées dans le cloud', icon: <Cloud className="h-5 w-5" />, riskHint: 'Accès données étendu', color: 'blue' },
  { value: 'cloud_iaas', label: 'IaaS', description: 'Infrastructure cloud (serveurs, stockage)', icon: <Server className="h-5 w-5" />, riskHint: 'Infra critique', color: 'violet' },
  { value: 'cloud_paas', label: 'PaaS', description: 'Plateforme de développement cloud', icon: <Cpu className="h-5 w-5" />, riskHint: 'Dépendance plateforme', color: 'indigo' },
  { value: 'software_development', label: 'Développement', description: 'Création de solutions sur mesure', icon: <Code2 className="h-5 w-5" />, riskHint: 'Risque code source', color: 'emerald' },
  { value: 'software_maintenance', label: 'Maintenance', description: 'Support et maintenance applicative', icon: <Settings className="h-5 w-5" />, riskHint: 'Accès production', color: 'teal' },
  { value: 'managed_services', label: 'Services managés', description: 'Infogérance et gestion IT', icon: <Wifi className="h-5 w-5" />, riskHint: 'Accès réseau étendu', color: 'cyan' },
  { value: 'cybersecurity', label: 'Cybersécurité', description: 'Services de sécurité informatique', icon: <Shield className="h-5 w-5" />, riskHint: 'Accès sécurité critique', color: 'red' },
  { value: 'data_processing', label: 'Traitement données', description: 'Analytics, BI, traitement de données', icon: <Database className="h-5 w-5" />, riskHint: 'Données sensibles', color: 'orange' },
  { value: 'network_telecom', label: 'Réseau & Télécom', description: 'Connectivité et télécommunications', icon: <Network className="h-5 w-5" />, riskHint: 'Infra réseau', color: 'amber' },
  { value: 'it_consulting', label: 'Conseil IT', description: 'Consulting informatique', icon: <BarChart3 className="h-5 w-5" />, riskHint: 'Accès limité', color: 'lime' },
  { value: 'hardware_support', label: 'Support matériel', description: 'Maintenance équipements', icon: <HardDrive className="h-5 w-5" />, riskHint: 'Accès physique', color: 'stone' },
  { value: 'hosting', label: 'Hébergement', description: 'Hébergement web et applicatif', icon: <Server className="h-5 w-5" />, riskHint: 'Disponibilité critique', color: 'sky' },
  { value: 'backup_recovery', label: 'Backup & Recovery', description: 'Sauvegarde et reprise après sinistre', icon: <HardDrive className="h-5 w-5" />, riskHint: 'Données backup', color: 'green' },
  { value: 'other_it', label: 'Autre IT', description: 'Autre service informatique', icon: <Settings className="h-5 w-5" />, riskHint: '', color: 'slate' },
];

const NON_IT_SERVICES: ServiceOption[] = [
  { value: 'logistics_transport', label: 'Logistique & Transport', description: 'Transport de marchandises', icon: <Truck className="h-5 w-5" />, riskHint: 'Continuité opérationnelle', color: 'orange' },
  { value: 'warehousing', label: 'Entreposage', description: 'Stockage et gestion d\'entrepôt', icon: <Warehouse className="h-5 w-5" />, riskHint: 'Stock critique', color: 'amber' },
  { value: 'facilities_cleaning', label: 'Nettoyage', description: 'Services de propreté', icon: <Sparkles className="h-5 w-5" />, riskHint: 'Accès physique locaux', color: 'teal' },
  { value: 'facilities_security', label: 'Sécurité physique', description: 'Gardiennage et surveillance', icon: <Lock className="h-5 w-5" />, riskHint: 'Accès sécurisé', color: 'red' },
  { value: 'facilities_maintenance', label: 'Maintenance bâtiment', description: 'Entretien des locaux', icon: <Wrench className="h-5 w-5" />, riskHint: 'Accès infra physique', color: 'stone' },
  { value: 'legal_services', label: 'Services juridiques', description: 'Conseil et services juridiques', icon: <Scale className="h-5 w-5" />, riskHint: 'Données confidentielles', color: 'violet' },
  { value: 'accounting_audit', label: 'Comptabilité & Audit', description: 'Services comptables et audit', icon: <BarChart3 className="h-5 w-5" />, riskHint: 'Données financières', color: 'blue' },
  { value: 'consulting_general', label: 'Conseil général', description: 'Consulting non-IT', icon: <UserCheck className="h-5 w-5" />, riskHint: 'Données stratégiques', color: 'indigo' },
  { value: 'manufacturing', label: 'Fabrication', description: 'Production et assemblage', icon: <Factory className="h-5 w-5" />, riskHint: 'Source unique possible', color: 'emerald' },
  { value: 'marketing_pr', label: 'Marketing & Com.', description: 'Marketing et relations publiques', icon: <Megaphone className="h-5 w-5" />, riskHint: 'Données marque', color: 'pink' },
  { value: 'hr_recruitment', label: 'RH & Recrutement', description: 'Services de ressources humaines', icon: <Users className="h-5 w-5" />, riskHint: 'Données RH sensibles', color: 'purple' },
  { value: 'training', label: 'Formation', description: 'Services de formation', icon: <BookOpen className="h-5 w-5" />, riskHint: 'Impact faible', color: 'lime' },
  { value: 'financial_banking', label: 'Services bancaires', description: 'Services financiers bancaires', icon: <Banknote className="h-5 w-5" />, riskHint: 'Exposition réglementaire', color: 'yellow' },
  { value: 'insurance', label: 'Assurance', description: 'Services d\'assurance', icon: <Shield className="h-5 w-5" />, riskHint: 'Données personnelles', color: 'cyan' },
  { value: 'raw_materials', label: 'Matières premières', description: 'Fourniture de matières premières', icon: <Package className="h-5 w-5" />, riskHint: 'Risque supply chain', color: 'green' },
  { value: 'equipment_rental', label: 'Location équipements', description: 'Leasing et location', icon: <Settings className="h-5 w-5" />, riskHint: 'Dépendance actifs', color: 'slate' },
  { value: 'catering', label: 'Restauration', description: 'Services de restauration', icon: <UtensilsCrossed className="h-5 w-5" />, riskHint: 'Risque faible', color: 'orange' },
  { value: 'other_non_it', label: 'Autre service', description: 'Autre service non-IT', icon: <Building2 className="h-5 w-5" />, riskHint: '', color: 'slate' },
];

const GEOGRAPHIC_SCOPES = [
  { value: 'local', label: 'Local', description: 'Périmètre local/régional' },
  { value: 'national', label: 'National', description: 'Périmètre national' },
  { value: 'european', label: 'Européen', description: 'Périmètre européen' },
  { value: 'international', label: 'International', description: 'Périmètre international' },
];

const DATA_VOLUMES = [
  { value: 'minimal', label: 'Minimal', description: 'Très peu de données' },
  { value: 'low', label: 'Faible', description: 'Quelques Go' },
  { value: 'medium', label: 'Moyen', description: 'Plusieurs dizaines de Go' },
  { value: 'high', label: 'Élevé', description: 'Plusieurs centaines de Go' },
  { value: 'very_high', label: 'Très élevé', description: 'Plusieurs To ou plus' },
];

// color → tailwind classes map
const COLOR_MAP: Record<string, { bg: string; border: string; text: string; icon: string }> = {
  blue: { bg: 'bg-blue-50 dark:bg-blue-950/30', border: 'border-blue-300 dark:border-blue-700', text: 'text-blue-700 dark:text-blue-300', icon: 'bg-blue-100 text-blue-600' },
  violet: { bg: 'bg-violet-50 dark:bg-violet-950/30', border: 'border-violet-300 dark:border-violet-700', text: 'text-violet-700 dark:text-violet-300', icon: 'bg-violet-100 text-violet-600' },
  indigo: { bg: 'bg-indigo-50 dark:bg-indigo-950/30', border: 'border-indigo-300 dark:border-indigo-700', text: 'text-indigo-700 dark:text-indigo-300', icon: 'bg-indigo-100 text-indigo-600' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-950/30', border: 'border-emerald-300 dark:border-emerald-700', text: 'text-emerald-700 dark:text-emerald-300', icon: 'bg-emerald-100 text-emerald-600' },
  teal: { bg: 'bg-teal-50 dark:bg-teal-950/30', border: 'border-teal-300 dark:border-teal-700', text: 'text-teal-700 dark:text-teal-300', icon: 'bg-teal-100 text-teal-600' },
  cyan: { bg: 'bg-cyan-50 dark:bg-cyan-950/30', border: 'border-cyan-300 dark:border-cyan-700', text: 'text-cyan-700 dark:text-cyan-300', icon: 'bg-cyan-100 text-cyan-600' },
  red: { bg: 'bg-red-50 dark:bg-red-950/30', border: 'border-red-300 dark:border-red-700', text: 'text-red-700 dark:text-red-300', icon: 'bg-red-100 text-red-600' },
  orange: { bg: 'bg-orange-50 dark:bg-orange-950/30', border: 'border-orange-300 dark:border-orange-700', text: 'text-orange-700 dark:text-orange-300', icon: 'bg-orange-100 text-orange-600' },
  amber: { bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-300 dark:border-amber-700', text: 'text-amber-700 dark:text-amber-300', icon: 'bg-amber-100 text-amber-600' },
  lime: { bg: 'bg-lime-50 dark:bg-lime-950/30', border: 'border-lime-300 dark:border-lime-700', text: 'text-lime-700 dark:text-lime-300', icon: 'bg-lime-100 text-lime-600' },
  green: { bg: 'bg-green-50 dark:bg-green-950/30', border: 'border-green-300 dark:border-green-700', text: 'text-green-700 dark:text-green-300', icon: 'bg-green-100 text-green-600' },
  sky: { bg: 'bg-sky-50 dark:bg-sky-950/30', border: 'border-sky-300 dark:border-sky-700', text: 'text-sky-700 dark:text-sky-300', icon: 'bg-sky-100 text-sky-600' },
  stone: { bg: 'bg-stone-50 dark:bg-stone-900/30', border: 'border-stone-300 dark:border-stone-700', text: 'text-stone-700 dark:text-stone-300', icon: 'bg-stone-100 text-stone-600' },
  slate: { bg: 'bg-slate-50 dark:bg-slate-900/30', border: 'border-slate-300 dark:border-slate-700', text: 'text-slate-700 dark:text-slate-300', icon: 'bg-slate-100 text-slate-600' },
  pink: { bg: 'bg-pink-50 dark:bg-pink-950/30', border: 'border-pink-300 dark:border-pink-700', text: 'text-pink-700 dark:text-pink-300', icon: 'bg-pink-100 text-pink-600' },
  purple: { bg: 'bg-purple-50 dark:bg-purple-950/30', border: 'border-purple-300 dark:border-purple-700', text: 'text-purple-700 dark:text-purple-300', icon: 'bg-purple-100 text-purple-600' },
  yellow: { bg: 'bg-yellow-50 dark:bg-yellow-950/30', border: 'border-yellow-300 dark:border-yellow-700', text: 'text-yellow-700 dark:text-yellow-300', icon: 'bg-yellow-100 text-yellow-600' },
};

// ============================================
// SERVICE CARD
// ============================================

interface ServiceCardProps {
  service: ServiceOption;
  selected: boolean;
  onSelect: () => void;
}

function ServiceCard({ service, selected, onSelect }: ServiceCardProps) {
  const colors = COLOR_MAP[service.color] || COLOR_MAP['slate'];
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'relative w-full text-left p-4 rounded-xl border-2 transition-all duration-200 group',
        selected
          ? `${colors.bg} ${colors.border} shadow-md ring-2 ring-offset-1 ring-primary/30`
          : 'bg-card border-border hover:border-muted-foreground/40 hover:bg-muted/30'
      )}
    >
      {selected && (
        <CheckCircle2 className="absolute top-2 right-2 h-4 w-4 text-primary" />
      )}
      <div className="flex items-start gap-3">
        <div className={cn('p-2 rounded-lg shrink-0 transition-colors', selected ? colors.icon : 'bg-muted text-muted-foreground group-hover:bg-muted/80')}>
          {service.icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn('font-semibold text-sm leading-tight', selected && colors.text)}>{service.label}</p>
          <p className="text-xs text-muted-foreground leading-tight mt-0.5 line-clamp-2">{service.description}</p>
          {service.riskHint && (
            <Badge variant="outline" className={cn('mt-1.5 text-[10px] h-4 px-1.5', selected && `border-current ${colors.text}`)}>
              {service.riskHint}
            </Badge>
          )}
        </div>
      </div>
    </button>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================

export function ServiceSelectionStep() {
  const { state, updateServiceSelection, goToNextStep } = useEvaluation();
  const { serviceSelection, supplierSector, supplierScenario } = state.evaluationData;
  const isIT = supplierSector === 'it';
  const services = isIT ? IT_SERVICES : NON_IT_SERVICES;

  const [searchQuery, setSearchQuery] = useState('');

  const filteredServices = services.filter(s =>
    s.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedService = services.find(s => s.value === serviceSelection.serviceType);

  const canContinue =
    serviceSelection.serviceType !== null &&
    serviceSelection.serviceDescription.trim().length > 0;

  return (
    <div className="space-y-5">

      {/* Context banner */}
      {supplierScenario === 'existing' && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800">
          <Info className="h-5 w-5 text-blue-600 shrink-0" />
          <p className="text-sm text-blue-700 dark:text-blue-300">
            <strong>Fournisseur existant</strong> — vérifiez si le type de service a évolué depuis la dernière évaluation.
          </p>
        </div>
      )}

      {/* Service type selection */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            {isIT ? <Server className="h-5 w-5 text-primary" /> : <Building2 className="h-5 w-5 text-primary" />}
            Catégorie de service {isIT ? 'IT' : 'Non-IT'}
            <span className="text-red-500 ml-0.5">*</span>
          </CardTitle>
          <CardDescription>
            Sélectionnez le type de service fourni. Votre choix personnalisera le questionnaire et les documents requis.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Rechercher un type de service..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Cards grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredServices.map(service => (
              <ServiceCard
                key={service.value}
                service={service}
                selected={serviceSelection.serviceType === service.value}
                onSelect={() => updateServiceSelection({ serviceType: service.value as any })}
              />
            ))}
            {filteredServices.length === 0 && (
              <p className="col-span-full text-center text-sm text-muted-foreground py-6">
                Aucun service ne correspond à votre recherche.
              </p>
            )}
          </div>

          {/* Selected highlight */}
          {selectedService && (
            <div className={cn(
              'flex items-center gap-3 p-3 rounded-lg border',
              COLOR_MAP[selectedService.color]?.bg,
              COLOR_MAP[selectedService.color]?.border
            )}>
              <Star className={cn('h-4 w-4 shrink-0', COLOR_MAP[selectedService.color]?.text)} />
              <p className={cn('text-sm font-medium', COLOR_MAP[selectedService.color]?.text)}>
                Sélectionné : <strong>{selectedService.label}</strong> — {selectedService.description}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Service description */}
      {serviceSelection.serviceType && (
        <Card className="border shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Description du service <span className="text-red-500">*</span></CardTitle>
            <CardDescription>
              Décrivez précisément le périmètre du service, ses caractéristiques et son rôle dans votre organisation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              placeholder="Ex : Ce fournisseur assure l'hébergement de notre ERP SAP en mode SaaS, avec accès aux données clients et financières..."
              value={serviceSelection.serviceDescription}
              onChange={e => updateServiceSelection({ serviceDescription: e.target.value })}
              rows={4}
              className="resize-none"
            />
          </CardContent>
        </Card>
      )}

      {/* Contract details */}
      {serviceSelection.serviceType && (
        <Card className="border shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Informations contractuelles</CardTitle>
            <CardDescription>Données sur le contrat et le périmètre du service (optionnelles mais recommandées)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="contractValue" className="flex items-center gap-1.5 text-sm font-medium">
                  Valeur du contrat (€)
                </Label>
                <Input
                  id="contractValue"
                  type="number"
                  placeholder="Ex: 50 000"
                  value={serviceSelection.contractValue || ''}
                  onChange={e => updateServiceSelection({ contractValue: Number(e.target.value) || undefined })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contractDuration" className="flex items-center gap-1.5 text-sm font-medium">
                  <Calendar className="h-4 w-4" />
                  Durée du contrat (mois)
                </Label>
                <Input
                  id="contractDuration"
                  type="number"
                  placeholder="Ex: 12"
                  value={serviceSelection.contractDuration || ''}
                  onChange={e => updateServiceSelection({ contractDuration: Number(e.target.value) || undefined })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="geographicScope" className="flex items-center gap-1.5 text-sm font-medium">
                <MapPin className="h-4 w-4" />
                Périmètre géographique
              </Label>
              <Select
                value={serviceSelection.geographicScope || ''}
                onValueChange={value => updateServiceSelection({ geographicScope: value as any })}
              >
                <SelectTrigger id="geographicScope">
                  <SelectValue placeholder="Sélectionnez le périmètre géographique..." />
                </SelectTrigger>
                <SelectContent>
                  {GEOGRAPHIC_SCOPES.map(scope => (
                    <SelectItem key={scope.value} value={scope.value}>
                      <span className="font-medium">{scope.label}</span>
                      <span className="text-muted-foreground ml-2 text-xs">— {scope.description}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* IT-specific fields */}
            {isIT && (
              <div className="space-y-4 pt-2 border-t">
                <p className="text-sm font-semibold text-muted-foreground flex items-center gap-1.5">
                  <Server className="h-4 w-4" />
                  Détails spécifiques IT
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="numberOfUsers" className="flex items-center gap-1.5 text-sm font-medium">
                      <Users className="h-4 w-4" />
                      Nombre d'utilisateurs
                    </Label>
                    <Input
                      id="numberOfUsers"
                      type="number"
                      placeholder="Ex: 100"
                      value={serviceSelection.numberOfUsers || ''}
                      onChange={e => updateServiceSelection({ numberOfUsers: Number(e.target.value) || undefined })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dataVolume" className="flex items-center gap-1.5 text-sm font-medium">
                      <Database className="h-4 w-4" />
                      Volume de données traité
                    </Label>
                    <Select
                      value={serviceSelection.dataVolumeHandled || ''}
                      onValueChange={value => updateServiceSelection({ dataVolumeHandled: value as any })}
                    >
                      <SelectTrigger id="dataVolume">
                        <SelectValue placeholder="Sélectionnez le volume..." />
                      </SelectTrigger>
                      <SelectContent>
                        {DATA_VOLUMES.map(vol => (
                          <SelectItem key={vol.value} value={vol.value}>
                            {vol.label} <span className="text-muted-foreground text-xs ml-1">— {vol.description}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="systemsConcerned" className="text-sm font-medium">Systèmes concernés</Label>
                  <Textarea
                    id="systemsConcerned"
                    placeholder="Ex: ERP SAP, CRM Salesforce, base de données Oracle..."
                    value={serviceSelection.systemsConcerned?.join(', ') || ''}
                    onChange={e => updateServiceSelection({
                      systemsConcerned: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                    })}
                    rows={2}
                    className="resize-none"
                  />
                </div>
              </div>
            )}

            {/* Notes */}
            <div className="space-y-2 pt-2 border-t">
              <Label htmlFor="additionalNotes" className="text-sm font-medium">Notes additionnelles</Label>
              <Textarea
                id="additionalNotes"
                placeholder="Informations complémentaires, contexte, particularités du service..."
                value={serviceSelection.additionalNotes || ''}
                onChange={e => updateServiceSelection({ additionalNotes: e.target.value })}
                rows={2}
                className="resize-none"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex justify-end pt-2">
        <Button
          onClick={goToNextStep}
          disabled={!canContinue}
          size="lg"
          className="gap-2 min-w-36"
        >
          Continuer
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
