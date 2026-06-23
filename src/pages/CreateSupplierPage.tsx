import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { SupplierFormData, ClientSize, NonITCategory, CrawlResult } from '@/types/database';
import { useSuppliers } from '@/hooks/useSuppliers';
import {
  gatherCompanyIntelligence,
  isResearchApiConfigured,
  getInstantSuggestions,
  getAutocompleteSuggestions,
  getCachedCompanySuggestions
} from '@/services/researchApiService';
import {
  Building2, Globe, Linkedin, Loader2, Search, ArrowRight, ArrowLeft,
  Check, AlertCircle, Users, MapPin, Calendar, Shield,
  FileText, Briefcase, CheckCircle2, Pencil, Eye,
  ExternalLink, Newspaper, BarChart3, CircleDot, Save,
  AlertTriangle, ShieldCheck, ShieldAlert, Zap, ClipboardList,
  ChevronRight, Star, Info, Lock, Unlock, Activity
} from 'lucide-react';
import { toast } from 'sonner';

// ============================================
// TYPES
// ============================================

type WizardStep = 'identification' | 'profile' | 'triage' | 'review';

type RiskTier = 'critical' | 'high' | 'medium' | 'low';

type DDScope = 'full' | 'standard' | 'simplified' | 'monitoring_only';

interface SearchResult {
  website?: string;
  linkedinUrl?: string;
  description?: string;
  founded?: string;
  headquarters?: string;
  employees?: string;
  industry?: string;
  country?: string;
  isItSupplier?: boolean;
  crawlResults: CrawlResult[];
  fromCache?: boolean;
}

interface TriageData {
  dataAccessLevel: 'critical' | 'sensitive' | 'internal' | 'public' | '';
  systemIntegration: 'deep' | 'api' | 'limited' | 'none' | '';
  businessCriticality: 'essential' | 'important' | 'useful' | 'marginal' | '';
  regulatoryExposure: boolean;
  geoRisk: boolean;
  incidentHistory: boolean;
}

// ============================================
// CONSTANTS
// ============================================

const STEPS: { key: WizardStep; label: string; icon: React.ReactNode }[] = [
  { key: 'identification', label: 'Identification', icon: <Search className="h-4 w-4" /> },
  { key: 'profile', label: 'Profile', icon: <Eye className="h-4 w-4" /> },
  { key: 'triage', label: 'Risk Triage', icon: <Shield className="h-4 w-4" /> },
  { key: 'review', label: 'Registration', icon: <Save className="h-4 w-4" /> },
];

const sizeOptions: { value: ClientSize; label: string; description: string }[] = [
  { value: 'startup', label: 'Startup', description: '< 50 employees' },
  { value: 'pme', label: 'SME', description: '50-250 employees' },
  { value: 'eti', label: 'Mid-size company', description: '250-5000 employees' },
  { value: 'grande_entreprise', label: 'Large enterprise', description: '> 5000 employees' },
];

function computeRiskTier(triage: TriageData): RiskTier {
  let score = 0;
  if (triage.dataAccessLevel === 'critical') score += 4;
  else if (triage.dataAccessLevel === 'sensitive') score += 3;
  else if (triage.dataAccessLevel === 'internal') score += 2;
  else if (triage.dataAccessLevel === 'public') score += 1;

  if (triage.systemIntegration === 'deep') score += 4;
  else if (triage.systemIntegration === 'api') score += 3;
  else if (triage.systemIntegration === 'limited') score += 2;
  else if (triage.systemIntegration === 'none') score += 1;

  if (triage.businessCriticality === 'essential') score += 4;
  else if (triage.businessCriticality === 'important') score += 3;
  else if (triage.businessCriticality === 'useful') score += 2;
  else if (triage.businessCriticality === 'marginal') score += 1;

  if (triage.regulatoryExposure) score += 2;
  if (triage.geoRisk) score += 1;
  if (triage.incidentHistory) score += 2;

  if (score >= 14) return 'critical';
  if (score >= 10) return 'high';
  if (score >= 6) return 'medium';
  return 'low';
}

function getDDScope(tier: RiskTier): DDScope {
  switch (tier) {
    case 'critical': return 'full';
    case 'high': return 'standard';
    case 'medium': return 'simplified';
    case 'low': return 'monitoring_only';
  }
}

const tierConfig: Record<RiskTier, { label: string; color: string; bgColor: string; borderColor: string; icon: React.ReactNode; ddLabel: string }> = {
  critical: {
    label: 'Critical', color: 'text-red-700 dark:text-red-400',
    bgColor: 'bg-red-50 dark:bg-red-950/40', borderColor: 'border-red-300 dark:border-red-800',
    icon: <ShieldAlert className="h-6 w-6 text-red-600" />,
    ddLabel: 'Full Due Diligence',
  },
  high: {
    label: 'High', color: 'text-orange-700 dark:text-orange-400',
    bgColor: 'bg-orange-50 dark:bg-orange-950/40', borderColor: 'border-orange-300 dark:border-orange-800',
    icon: <AlertTriangle className="h-6 w-6 text-orange-600" />,
    ddLabel: 'Standard Due Diligence',
  },
  medium: {
    label: 'Moderate', color: 'text-yellow-700 dark:text-yellow-400',
    bgColor: 'bg-yellow-50 dark:bg-yellow-950/40', borderColor: 'border-yellow-300 dark:border-yellow-800',
    icon: <Shield className="h-6 w-6 text-yellow-600" />,
    ddLabel: 'Simplified Due Diligence',
  },
  low: {
    label: 'Low', color: 'text-green-700 dark:text-green-400',
    bgColor: 'bg-green-50 dark:bg-green-950/40', borderColor: 'border-green-300 dark:border-green-800',
    icon: <ShieldCheck className="h-6 w-6 text-green-600" />,
    ddLabel: 'Continuous Monitoring',
  },
};

// ============================================
// MAIN COMPONENT
// ============================================

export default function CreateSupplierPage() {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const { createSupplier } = useSuppliers(clientId);
  const [currentStep, setCurrentStep] = useState<WizardStep>('identification');
  const [isSearching, setIsSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState(0);
  const [searchStatus, setSearchStatus] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult | null>(null);
  const [crawlResults, setCrawlResults] = useState<CrawlResult[]>([]);
  const [dataFromCache, setDataFromCache] = useState(false);

  // Autocomplete state
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<NodeJS.Timeout>();

  // Triage state
  const [triageData, setTriageData] = useState<TriageData>({
    dataAccessLevel: '',
    systemIntegration: '',
    businessCriticality: '',
    regulatoryExposure: false,
    geoRisk: false,
    incidentHistory: false,
  });

  const [isSaving, setIsSaving] = useState(false);

  const { register, handleSubmit, watch, setValue, getValues, formState: { errors } } = useForm<SupplierFormData>({
    defaultValues: { 
      name: '',
      website: '',
      linkedin_url: '',
      industry: '',
      country: 'France',
      size: undefined,
      supplier_type: 'new',
      is_it_supplier: undefined,
      non_it_category: undefined,
      contact_name: '',
      contact_email: '',
      notes: ''
    },
  });

  const supplierName = watch('name');
  const supplierType = watch('supplier_type');

  // ============================================
  // AUTOCOMPLETE HANDLERS
  // ============================================

  const fetchSuggestions = useCallback(async (query: string) => {
    if (!query || query.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    const instantResults = getInstantSuggestions(query);
    const cached = await getCachedCompanySuggestions(query);
    const combined = [...new Set([...cached, ...instantResults])].slice(0, 6);
    if (combined.length > 0) {
      setSuggestions(combined);
      setShowSuggestions(true);
    }
    if (isResearchApiConfigured()) {
      setIsLoadingSuggestions(true);
      try {
        const apiResults = await getAutocompleteSuggestions(query);
        if (apiResults.length > 0) {
          const merged = [...new Set([...cached, ...apiResults, ...instantResults])].slice(0, 8);
          setSuggestions(merged);
        }
      } catch (error) { console.error('Suggestions error:', error); }
      finally { setIsLoadingSuggestions(false); }
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValue('name', value);
    setSelectedSuggestionIndex(-1);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(value), 300);
  };

  const selectSuggestion = (suggestion: string) => {
    setValue('name', suggestion);
    setShowSuggestions(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); setSelectedSuggestionIndex(prev => prev < suggestions.length - 1 ? prev + 1 : prev); break;
      case 'ArrowUp': e.preventDefault(); setSelectedSuggestionIndex(prev => prev > -1 ? prev - 1 : -1); break;
      case 'Enter': e.preventDefault(); if (selectedSuggestionIndex >= 0) selectSuggestion(suggestions[selectedSuggestionIndex]); break;
      case 'Escape': setShowSuggestions(false); setSelectedSuggestionIndex(-1); break;
    }
  };

  // ============================================
  // OSINT SEARCH
  // ============================================

  const runOSINTSearch = async () => {
    if (!supplierName || supplierName.trim().length < 2) return;
    setIsSearching(true);
    setSearchProgress(0);
    setSearchStatus('Initializing OSINT search...');

    try {
      const intelligence = await gatherCompanyIntelligence(
        supplierName.trim(),
        undefined, undefined,
        (stage, progress) => { setSearchStatus(stage); setSearchProgress(progress); }
      );

      const result: SearchResult = {
        website: intelligence.companyInfo.website,
        linkedinUrl: intelligence.companyInfo.linkedinUrl,
        description: intelligence.companyInfo.description,
        founded: intelligence.companyInfo.founded,
        headquarters: intelligence.companyInfo.headquarters,
        employees: intelligence.companyInfo.employees,
        industry: intelligence.companyInfo.industry,
        country: intelligence.companyInfo.country,
        isItSupplier: intelligence.companyInfo.isItSupplier,
        crawlResults: intelligence.crawlResults,
        fromCache: intelligence.fromCache,
      };

      setSearchResults(result);
      setCrawlResults(intelligence.crawlResults);
      setDataFromCache(!!intelligence.fromCache);

      // Auto-fill form
      if (result.website) setValue('website', result.website);
      if (result.linkedinUrl) setValue('linkedin_url', result.linkedinUrl);
      if (result.industry) setValue('industry', result.industry);
      if (result.country) setValue('country', result.country);
      if (result.isItSupplier !== undefined) setValue('is_it_supplier', result.isItSupplier);

      // Auto-detect incidents for triage
      const hasIncidents = intelligence.crawlResults.some(r => r.dataType === 'threat_intel');
      if (hasIncidents) setTriageData(prev => ({ ...prev, incidentHistory: true }));

      toast.success('OSINT search completed!');
      setCurrentStep('profile');
    } catch (error) {
      console.error('OSINT search error:', error);
      toast.error('Error during the search. You can fill in the details manually.');
      setCurrentStep('profile');
    } finally {
      setIsSearching(false);
    }
  };

  // ============================================
  // SAVE HANDLER
  // ============================================

  const handleSave = async () => {
    if (!clientId) return;
    setIsSaving(true);
    try {
      const data = getValues();
      await createSupplier.mutateAsync({
        clientId,
        data: { ...data, country: data.country || 'France' },
        crawlResults,
      });
      toast.success('Supplier saved successfully!');
      navigate(`/clients/${clientId}`);
    } catch (error) {
      console.error('Save error:', error);
      toast.error('Error while saving');
    } finally {
      setIsSaving(false);
    }
  };

  // ============================================
  // STEP NAVIGATION
  // ============================================

  const stepIndex = STEPS.findIndex(s => s.key === currentStep);

  const canGoNext = (): boolean => {
    switch (currentStep) {
      case 'identification': return !!supplierName && supplierName.trim().length >= 2;
      case 'profile': return true;
      case 'triage': return !!triageData.dataAccessLevel && !!triageData.systemIntegration && !!triageData.businessCriticality;
      case 'review': return true;
      default: return false;
    }
  };

  const goNext = () => {
    if (currentStep === 'identification') {
      runOSINTSearch();
      return;
    }
    const nextIdx = stepIndex + 1;
    if (nextIdx < STEPS.length) setCurrentStep(STEPS[nextIdx].key);
  };

  const goBack = () => {
    const prevIdx = stepIndex - 1;
    if (prevIdx >= 0) setCurrentStep(STEPS[prevIdx].key);
  };

  // ============================================
  // COMPUTED
  // ============================================

  const riskTier = computeRiskTier(triageData);
  const ddScope = getDDScope(riskTier);
  const tierInfo = tierConfig[riskTier];
  const triageComplete = !!triageData.dataAccessLevel && !!triageData.systemIntegration && !!triageData.businessCriticality;

  // ============================================
  // RENDER — STEP 1: IDENTIFICATION
  // ============================================

  const renderIdentificationStep = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      <Card className="border-0 shadow-lg bg-gradient-to-br from-card to-card/80">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10"><Search className="h-6 w-6 text-primary" /></div>
            <div>
              <CardTitle className="text-xl">Supplier identification</CardTitle>
              <CardDescription>Enter the name — we automatically launch an OSINT search</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Name input with autocomplete */}
          <div className="space-y-2 relative">
            <Label htmlFor="name" className="text-sm font-semibold">Supplier name</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                ref={inputRef} id="name"
                value={supplierName || ''} onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onFocus={() => supplierName && supplierName.length >= 2 && suggestions.length > 0 && setShowSuggestions(true)}
                placeholder="E.g.: Cloudflare, Capgemini, Salesforce..."
                className="text-lg h-14 pl-11 pr-10" autoFocus autoComplete="off"
                {...register('name', { required: 'Name is required' })}
              />
              {isLoadingSuggestions && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground animate-spin" />}
            </div>
            {showSuggestions && suggestions.length > 0 && (
              <div ref={suggestionsRef} className="absolute z-50 w-full mt-1 bg-popover border rounded-lg shadow-lg overflow-hidden">
                {suggestions.map((s, i) => (
                  <button key={s} type="button"
                    className={`w-full px-4 py-3 text-left hover:bg-muted transition-colors ${i === selectedSuggestionIndex ? 'bg-muted' : ''}`}
                    onClick={() => selectSuggestion(s)}
                  ><span className="font-medium">{s}</span></button>
                ))}
              </div>
            )}
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>

          {/* Supplier type */}
          <div className="space-y-3">
            <Label className="text-sm font-semibold">Relationship type</Label>
            <RadioGroup defaultValue="new" onValueChange={(v) => setValue('supplier_type', v as any)} className="grid grid-cols-3 gap-3">
              {(['new', 'existing', 'referenced'] as const).map(type => {
                const labels = { new: 'New', existing: 'Existing', referenced: 'Referenced' };
                const descs = { new: 'Never evaluated', existing: 'Already in relationship', referenced: 'Recommended' };
                const icons = { new: <Zap className="h-4 w-4" />, existing: <Users className="h-4 w-4" />, referenced: <Star className="h-4 w-4" /> };
                return (
                  <Card key={type} className={`cursor-pointer transition-all ${supplierType === type ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'}`}>
                    <CardContent className="p-3">
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value={type} id={type} />
                        <div>
                          <Label htmlFor={type} className="cursor-pointer font-medium text-sm flex items-center gap-1.5">{icons[type]}{labels[type]}</Label>
                          <p className="text-xs text-muted-foreground">{descs[type]}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </RadioGroup>
          </div>

          {isResearchApiConfigured() && supplierName && supplierName.length >= 2 && (
            <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800">
              <Search className="h-5 w-5 text-blue-600" />
              <p className="text-sm text-blue-700 dark:text-blue-300">
                Automatic OSINT search on <strong>{supplierName}</strong>
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Searching overlay */}
      {isSearching && (
        <Card className="border-0 shadow-lg">
          <CardContent className="py-12">
            <div className="flex flex-col items-center text-center space-y-6">
              <div className="relative">
                <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                  <Search className="h-10 w-10 text-primary" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                  <Loader2 className="h-5 w-5 text-white animate-spin" />
                </div>
              </div>
              <div className="w-full max-w-md space-y-3">
                <Progress value={searchProgress} className="w-full" />
                <p className="text-sm text-muted-foreground">{searchStatus}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );

  // ============================================
  // RENDER — STEP 2: PROFILE VERIFICATION
  // ============================================

  const renderProfileStep = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      {dataFromCache && (
        <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800">
          <Info className="h-5 w-5 text-amber-600" />
          <p className="text-sm text-amber-700 dark:text-amber-300">Data from cache — please verify it is up to date</p>
        </div>
      )}

      <Card className="border-0 shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10"><Eye className="h-6 w-6 text-primary" /></div>
            <div>
              <CardTitle className="text-xl">Profile verification</CardTitle>
              <CardDescription>Review and correct the automatically collected data</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="website" className="text-sm font-medium flex items-center gap-1.5"><Globe className="h-4 w-4" />Website</Label>
              <Input id="website" placeholder="https://..." {...register('website')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="linkedin" className="text-sm font-medium flex items-center gap-1.5"><Linkedin className="h-4 w-4" />LinkedIn</Label>
              <Input id="linkedin" placeholder="https://linkedin.com/company/..." {...register('linkedin_url')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="industry" className="text-sm font-medium flex items-center gap-1.5"><Briefcase className="h-4 w-4" />Industry</Label>
              <Input id="industry" placeholder="E.g.: IT, Finance, Logistics..." {...register('industry')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="country" className="text-sm font-medium flex items-center gap-1.5"><MapPin className="h-4 w-4" />Country</Label>
              <Input id="country" placeholder="E.g.: France" {...register('country')} />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium flex items-center gap-1.5"><Users className="h-4 w-4" />Size</Label>
              <Select onValueChange={(v) => setValue('size', v as ClientSize)} defaultValue={getValues('size')}>
                <SelectTrigger><SelectValue placeholder="Select size" /></SelectTrigger>
                <SelectContent>
                  {sizeOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label} — {o.description}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium flex items-center gap-1.5"><Building2 className="h-4 w-4" />IT supplier?</Label>
              <div className="flex items-center gap-3 pt-2">
                <Switch checked={watch('is_it_supplier') || false} onCheckedChange={(c) => setValue('is_it_supplier', c)} />
                <span className="text-sm">{watch('is_it_supplier') ? 'Yes — IT Supplier' : 'No — Non-IT Supplier'}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes" className="text-sm font-medium">Additional notes</Label>
            <Textarea id="notes" placeholder="Additional information..." {...register('notes')} rows={3} />
          </div>

          {/* OSINT Results Preview */}
          {crawlResults.length > 0 && (
            <>
              <Separator />
              <div className="space-y-3">
                <h3 className="text-sm font-semibold flex items-center gap-2"><BarChart3 className="h-4 w-4" />OSINT data collected ({crawlResults.length})</h3>
                <div className="grid gap-2 max-h-64 overflow-y-auto pr-1">
                  {crawlResults.slice(0, 8).map((r, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border border-border/50">
                      <div className={`p-1 rounded ${r.dataType === 'threat_intel' ? 'bg-red-100 dark:bg-red-900/30' : r.dataType === 'certifications' ? 'bg-green-100 dark:bg-green-900/30' : 'bg-blue-100 dark:bg-blue-900/30'}`}>
                        {r.dataType === 'threat_intel' ? <AlertTriangle className="h-3.5 w-3.5 text-red-600" /> : r.dataType === 'certifications' ? <ShieldCheck className="h-3.5 w-3.5 text-green-600" /> : <Info className="h-3.5 w-3.5 text-blue-600" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.title}</p>
                        <p className="text-xs text-muted-foreground line-clamp-2">{r.content}</p>
                      </div>
                      <Badge variant="outline" className="text-xs shrink-0">{Math.round(r.confidenceScore * 100)}%</Badge>
                    </div>
                  ))}
                  {crawlResults.length > 8 && (
                    <p className="text-xs text-muted-foreground text-center py-1">+{crawlResults.length - 8} more results</p>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // ============================================
  // RENDER — STEP 3: INHERENT RISK TRIAGE
  // ============================================

  const renderTriageStep = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      <Card className="border-0 shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10"><Shield className="h-6 w-6 text-primary" /></div>
            <div>
              <CardTitle className="text-xl">Inherent risk triage</CardTitle>
              <CardDescription>Quick assessment to determine the criticality level and Due Diligence scope</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Data Access */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold flex items-center gap-1.5"><Lock className="h-4 w-4" />Data access</Label>
            <p className="text-xs text-muted-foreground">What level of data could this supplier access?</p>
            <RadioGroup value={triageData.dataAccessLevel} onValueChange={(v) => setTriageData(prev => ({ ...prev, dataAccessLevel: v as any }))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {([
                  { v: 'critical', l: 'Critical', d: 'Banking, health data' },
                  { v: 'sensitive', l: 'Sensitive', d: 'Personal data' },
                  { v: 'internal', l: 'Internal', d: 'Internal data' },
                  { v: 'public', l: 'Public', d: 'No sensitive data' },
                ] as const).map(o => (
                  <label key={o.v} className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition-all ${triageData.dataAccessLevel === o.v ? 'ring-2 ring-primary bg-primary/5 border-primary' : 'hover:bg-muted/50'}`}>
                    <RadioGroupItem value={o.v} />
                    <div><p className="text-sm font-medium">{o.l}</p><p className="text-xs text-muted-foreground">{o.d}</p></div>
                  </label>
                ))}
              </div>
            </RadioGroup>
          </div>

          {/* System Integration */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold flex items-center gap-1.5"><Activity className="h-4 w-4" />System integration</Label>
            <RadioGroup value={triageData.systemIntegration} onValueChange={(v) => setTriageData(prev => ({ ...prev, systemIntegration: v as any }))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {([
                  { v: 'deep', l: 'Deep', d: 'Network / infra access' },
                  { v: 'api', l: 'API', d: 'API integration' },
                  { v: 'limited', l: 'Limited', d: 'Restricted access' },
                  { v: 'none', l: 'None', d: 'No integration' },
                ] as const).map(o => (
                  <label key={o.v} className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition-all ${triageData.systemIntegration === o.v ? 'ring-2 ring-primary bg-primary/5 border-primary' : 'hover:bg-muted/50'}`}>
                    <RadioGroupItem value={o.v} />
                    <div><p className="text-sm font-medium">{o.l}</p><p className="text-xs text-muted-foreground">{o.d}</p></div>
                  </label>
                ))}
              </div>
            </RadioGroup>
          </div>

          {/* Business Criticality */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold flex items-center gap-1.5"><Briefcase className="h-4 w-4" />Business criticality</Label>
            <RadioGroup value={triageData.businessCriticality} onValueChange={(v) => setTriageData(prev => ({ ...prev, businessCriticality: v as any }))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {([
                  { v: 'essential', l: 'Essential', d: 'Outage = blocker' },
                  { v: 'important', l: 'Important', d: 'High impact' },
                  { v: 'useful', l: 'Useful', d: 'Moderate impact' },
                  { v: 'marginal', l: 'Marginal', d: 'Low impact' },
                ] as const).map(o => (
                  <label key={o.v} className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition-all ${triageData.businessCriticality === o.v ? 'ring-2 ring-primary bg-primary/5 border-primary' : 'hover:bg-muted/50'}`}>
                    <RadioGroupItem value={o.v} />
                    <div><p className="text-sm font-medium">{o.l}</p><p className="text-xs text-muted-foreground">{o.d}</p></div>
                  </label>
                ))}
              </div>
            </RadioGroup>
          </div>

          {/* Toggle flags */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div><p className="text-sm font-medium">Regulatory exposure</p><p className="text-xs text-muted-foreground">GDPR, NIS2, DORA…</p></div>
              <Switch checked={triageData.regulatoryExposure} onCheckedChange={(c) => setTriageData(prev => ({ ...prev, regulatoryExposure: c }))} />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div><p className="text-sm font-medium">Geopolitical risk</p><p className="text-xs text-muted-foreground">High-risk country</p></div>
              <Switch checked={triageData.geoRisk} onCheckedChange={(c) => setTriageData(prev => ({ ...prev, geoRisk: c }))} />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div><p className="text-sm font-medium">Incident history</p><p className="text-xs text-muted-foreground">Breaches, CVEs…</p></div>
              <Switch checked={triageData.incidentHistory} onCheckedChange={(c) => setTriageData(prev => ({ ...prev, incidentHistory: c }))} />
            </div>
          </div>

          {/* RESULT CARD */}
          {triageComplete && (
            <div className={`p-5 rounded-xl border-2 ${tierInfo.borderColor} ${tierInfo.bgColor} transition-all animate-in fade-in duration-500`}>
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-white/80 dark:bg-black/20 shadow-sm">{tierInfo.icon}</div>
                <div className="flex-1">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Triage Result</p>
                  <p className={`text-2xl font-bold ${tierInfo.color}`}>Tier {tierInfo.label}</p>
                  <p className="text-sm text-muted-foreground mt-0.5">{tierInfo.ddLabel}</p>
                </div>
                <Badge className={`${tierInfo.bgColor} ${tierInfo.color} border ${tierInfo.borderColor} text-sm px-3 py-1`}>
                  {riskTier.toUpperCase()}
                </Badge>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // ============================================
  // RENDER — STEP 4: REVIEW & REGISTER
  // ============================================

  const renderReviewStep = () => {
    const formData = getValues();
    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10"><ClipboardList className="h-6 w-6 text-primary" /></div>
              <div>
                <CardTitle className="text-xl">Summary & Registration</CardTitle>
                <CardDescription>Review the information before saving the supplier</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Summary grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3 p-4 rounded-lg bg-muted/30 border">
                <h4 className="font-semibold text-sm flex items-center gap-2"><Building2 className="h-4 w-4" />Identity</h4>
                <div className="space-y-1.5 text-sm">
                  <p><span className="text-muted-foreground">Name:</span> <strong>{formData.name}</strong></p>
                  <p><span className="text-muted-foreground">Type:</span> {formData.supplier_type === 'new' ? 'New' : formData.supplier_type === 'existing' ? 'Existing' : 'Referenced'}</p>
                  {formData.website && <p className="flex items-center gap-1"><Globe className="h-3.5 w-3.5 text-muted-foreground" /><a href={formData.website} target="_blank" rel="noopener" className="text-primary hover:underline truncate">{formData.website}</a></p>}
                  {formData.linkedin_url && <p className="flex items-center gap-1"><Linkedin className="h-3.5 w-3.5 text-muted-foreground" /><a href={formData.linkedin_url} target="_blank" rel="noopener" className="text-primary hover:underline truncate">LinkedIn</a></p>}
                </div>
              </div>
              <div className="space-y-3 p-4 rounded-lg bg-muted/30 border">
                <h4 className="font-semibold text-sm flex items-center gap-2"><MapPin className="h-4 w-4" />Profile</h4>
                <div className="space-y-1.5 text-sm">
                  <p><span className="text-muted-foreground">Country:</span> {formData.country || 'France'}</p>
                  <p><span className="text-muted-foreground">Industry:</span> {formData.industry || '—'}</p>
                  <p><span className="text-muted-foreground">IT:</span> {formData.is_it_supplier ? 'Yes' : 'No'}</p>
                  <p><span className="text-muted-foreground">Size:</span> {sizeOptions.find(s => s.value === formData.size)?.label || '—'}</p>
                </div>
              </div>
            </div>

            {/* Risk Triage Result */}
            {triageComplete && (
              <div className={`p-4 rounded-xl border ${tierInfo.borderColor} ${tierInfo.bgColor}`}>
                <div className="flex items-center gap-3">
                  {tierInfo.icon}
                  <div>
                    <p className={`font-bold ${tierInfo.color}`}>Inherent Risk: {tierInfo.label}</p>
                    <p className="text-sm text-muted-foreground">DD Scope: {tierInfo.ddLabel}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Intelligence summary */}
            {crawlResults.length > 0 && (
              <div className="p-4 rounded-lg bg-muted/30 border space-y-2">
                <h4 className="font-semibold text-sm flex items-center gap-2"><BarChart3 className="h-4 w-4" />Intelligence collected</h4>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{crawlResults.filter(r => r.dataType === 'company_info').length} company info</Badge>
                  <Badge variant="outline">{crawlResults.filter(r => r.dataType === 'certifications').length} certifications</Badge>
                  <Badge variant="outline">{crawlResults.filter(r => r.dataType === 'threat_intel').length} security alerts</Badge>
                  <Badge variant="outline">{crawlResults.filter(r => r.dataType === 'security').length} security data</Badge>
                </div>
              </div>
            )}

            {formData.notes && (
              <div className="p-4 rounded-lg bg-muted/30 border space-y-2">
                <h4 className="font-semibold text-sm">Notes</h4>
                <p className="text-sm text-muted-foreground">{formData.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  };

  // ============================================
  // MAIN RENDER
  // ============================================

  return (
    <MainLayout>
      <div className="p-6 space-y-6 max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => navigate(`/clients/${clientId}`)}>
            <ArrowLeft className="h-4 w-4 mr-2" />Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold">New Supplier</h1>
            <p className="text-sm text-muted-foreground">Identification → Profile → Risk Triage → Registration</p>
          </div>
        </div>

        {/* Stepper */}
        <div className="flex items-center justify-between bg-card rounded-xl p-4 border shadow-sm">
          {STEPS.map((step, i) => {
            const isActive = step.key === currentStep;
            const isPast = i < stepIndex;
            return (
              <React.Fragment key={step.key}>
                <button
                  onClick={() => isPast && setCurrentStep(step.key)}
                  disabled={!isPast && !isActive}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-all ${isActive ? 'bg-primary text-primary-foreground shadow-md' : isPast ? 'text-primary hover:bg-primary/10 cursor-pointer' : 'text-muted-foreground cursor-not-allowed'}`}
                >
                  <div className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold ${isActive ? 'bg-white/20' : isPast ? 'bg-primary/10' : 'bg-muted'}`}>
                    {isPast ? <Check className="h-4 w-4" /> : i + 1}
                  </div>
                  <span className="text-sm font-medium hidden sm:inline">{step.label}</span>
                </button>
                {i < STEPS.length - 1 && <ChevronRight className={`h-4 w-4 shrink-0 ${i < stepIndex ? 'text-primary' : 'text-muted-foreground/40'}`} />}
              </React.Fragment>
            );
          })}
        </div>

        {/* Step content */}
        {currentStep === 'identification' && renderIdentificationStep()}
        {currentStep === 'profile' && renderProfileStep()}
        {currentStep === 'triage' && renderTriageStep()}
        {currentStep === 'review' && renderReviewStep()}

        {/* Navigation */}
        <div className="flex items-center justify-between pt-2">
          <Button variant="outline" onClick={goBack} disabled={stepIndex === 0 || isSearching}>
            <ArrowLeft className="h-4 w-4 mr-2" />Previous
          </Button>
          {currentStep === 'review' ? (
            <Button onClick={handleSave} disabled={isSaving} className="min-w-[200px]">
              {isSaving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</> : <><Save className="h-4 w-4 mr-2" />Save supplier</>}
            </Button>
          ) : (
            <Button onClick={goNext} disabled={!canGoNext() || isSearching} className="min-w-[160px]">
              {isSearching ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Searching...</> : currentStep === 'identification' ? <><Search className="h-4 w-4 mr-2" />Search</> : <>Next<ArrowRight className="h-4 w-4 ml-2" /></>}
            </Button>
          )}
        </div>
      </div>
    </MainLayout>
  );
}