import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Supplier, SupplierFormData, ClientSize, NonITCategory, CrawlResult } from '@/types/database';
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
  FileText, Briefcase, CheckCircle2, Pencil, 
  ExternalLink, Newspaper, BarChart3, CircleDot, Save, Upload, Database,
  XCircle, AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';
import { useScreenEntity } from '@/hooks/useSanctionsScreening';
import type { ScreeningResponse } from '@/types/sanctions';

interface CreateSupplierDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: SupplierFormData & { client_id?: string }) => void;
  isLoading?: boolean;
  clientName?: string;
  clientId?: string;
  // optional editing support
  initialData?: Supplier | null;
  editing?: boolean;
  onUpdate?: (id: string, data: SupplierFormData) => void;
}

type WizardStep = 'identity' | 'searching' | 'details' | 'summary';

const sizeOptions: { value: ClientSize; label: string; description: string }[] = [
  { value: 'startup', label: 'Startup', description: '< 50 employees' },
  { value: 'pme', label: 'SME', description: '50-250 employees' },
  { value: 'eti', label: 'Mid-size company', description: '250-5000 employees' },
  { value: 'grande_entreprise', label: 'Large enterprise', description: '> 5000 employees' },
];

const nonItCategories: { value: NonITCategory; label: string; icon: string }[] = [
  { value: 'logistics', label: 'Logistics / Transport', icon: '🚚' },
  { value: 'equipment', label: 'Equipment / Hardware', icon: '🔧' },
  { value: 'services', label: 'Services / Consulting', icon: '💼' },
  { value: 'other', label: 'Other', icon: '📦' },
];

interface SearchResult {
  website?: string;
  linkedinUrl?: string;
  description?: string;
  founded?: string;
  headquarters?: string;
  employees?: string;
  industry?: string;
  country?: string;
  companySize?: 'Micro' | 'Small' | 'Medium' | 'Large' | 'Enterprise';
  isItSupplier?: boolean;
  crawlResults: CrawlResult[];
  fromCache?: boolean;
}

export function CreateSupplierDialog({ open, onOpenChange, onSubmit, isLoading, clientName, clientId, initialData, editing, onUpdate }: CreateSupplierDialogProps) {
  const [currentStep, setCurrentStep] = useState<WizardStep>('identity');
  const [searchProgress, setSearchProgress] = useState(0);
  const [searchStatus, setSearchStatus] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult | null>(null);
  const [crawlResults, setCrawlResults] = useState<CrawlResult[]>([]);
  const [dataFromCache, setDataFromCache] = useState(false);
  
  // Autocomplete state
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [cachedSuggestions, setCachedSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // File upload state for referenced suppliers
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);

  // Sanctions screening state
  const screenMutation = useScreenEntity();
  const [sanctionsResult, setSanctionsResult] = useState<ScreeningResponse | null>(null);
  const [sanctionsBlocked, setSanctionsBlocked] = useState(false);

  // Handle file upload
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setUploadedFiles(prev => [...prev, ...files]);
  };
  const debounceRef = useRef<NodeJS.Timeout>();
  const sanctionsDebounceRef = useRef<NodeJS.Timeout>();
  
  const { register, handleSubmit, reset, setValue, watch, getValues, formState: { errors } } = useForm<SupplierFormData>({
    defaultValues: {
      name: '',
      website: '',
      linkedin_url: '',
      industry: '',
      country: '', // No default country - let API data decide
      supplier_type: 'new',
      contact_name: '',
      contact_email: '',
      notes: '',
    },
  });

  const supplierName = watch('name');
  const supplierType = watch('supplier_type');
  const isItSupplier = watch('is_it_supplier');

  // Reset when dialog closes
  useEffect(() => {
    if (!open) {
      setCurrentStep('identity');
      setSearchProgress(0);
      setSearchStatus('');
      setSearchResults(null);
      setCrawlResults([]);
      setSuggestions([]);
      setCachedSuggestions([]);
      setShowSuggestions(false);
      setDataFromCache(false);
      setSanctionsResult(null);
      setSanctionsBlocked(false);
      reset();
    }
  }, [open, reset]);

  // If editing with initialData, populate the form when dialog opens
  useEffect(() => {
    if (open && initialData && initialData.name) {
      const vals: Partial<SupplierFormData> = {
        name: initialData.name,
        website: initialData.website || undefined,
        linkedin_url: initialData.linkedin_url || undefined,
        industry: initialData.industry || undefined,
        country: initialData.country || '', // No default country
        size: initialData.size as ClientSize | undefined,
        supplier_type: initialData.supplier_type || 'new',
        is_it_supplier: initialData.is_it_supplier,
        non_it_category: initialData.non_it_category,
        contact_name: initialData.contact_name || undefined,
        contact_email: initialData.contact_email || undefined,
        notes: initialData.notes || undefined,
      };
      reset(vals as SupplierFormData);
      // Move directly to summary for quick viewing
      setCurrentStep('summary');
    }
  }, [open, initialData, reset]);

  // Fetch suggestions as user types
  const fetchSuggestions = useCallback(async (query: string) => {
    if (!query || query.length < 2) {
      setSuggestions([]);
      setCachedSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    // First, show instant local suggestions
    const instantResults = getInstantSuggestions(query);
    
    // Also fetch from cache (previously searched companies)
    const cached = await getCachedCompanySuggestions(query);
    setCachedSuggestions(cached);
    
    // Combine: cached first (they have data), then instant
    const combined = [...new Set([...cached, ...instantResults])];
    if (combined.length > 0) {
      setSuggestions(combined.slice(0, 6));
      setShowSuggestions(true);
    }

    // Then fetch from API if configured
    if (isResearchApiConfigured()) {
      setIsLoadingSuggestions(true);
      try {
        const apiResults = await getAutocompleteSuggestions(query);
        if (apiResults.length > 0) {
          // Merge all: cached first, then API results
          const merged = [...new Set([...cached, ...apiResults, ...instantResults])].slice(0, 8);
          setSuggestions(merged);
        }
      } catch (error) {
        console.error('Error fetching suggestions:', error);
      } finally {
        setIsLoadingSuggestions(false);
      }
    }
  }, []);

  // Debounced input handler
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValue('name', value);
    setSelectedSuggestionIndex(-1);

    // Clear previous timeout
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // Debounce API calls
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(value);
    }, 300);
  };

  // Handle suggestion selection
  const selectSuggestion = (suggestion: string) => {
    // When selecting a cached suggestion, immediately fetch cached intelligence
    setValue('name', suggestion);
    setShowSuggestions(false);
    setSuggestions([]);
    inputRef.current?.focus();

    // Trigger search and populate fields from cache or API
    (async () => {
      try {
        setCurrentStep('searching');
        await performWebSearch(suggestion);
      } catch (err) {
        console.error('Error fetching suggestion data:', err);
        setCurrentStep('details');
      }
    })();
  };

  // Keyboard navigation for suggestions
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedSuggestionIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : 0
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedSuggestionIndex(prev => 
          prev > 0 ? prev - 1 : suggestions.length - 1
        );
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedSuggestionIndex >= 0) {
          selectSuggestion(suggestions[selectedSuggestionIndex]);
        }
        break;
      case 'Escape':
        setShowSuggestions(false);
        break;
    }
  };

  // Click outside to close suggestions
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        suggestionsRef.current && 
        !suggestionsRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Check if we have enough data to skip manual entry
  const hasCompleteData = (data: SearchResult): boolean => {
    const hasBasicInfo = !!(data.website || data.linkedinUrl);
    const hasIndustry = !!data.industry;
    const hasDescription = !!data.description;
    
    // We need at least website/linkedin AND industry to auto-detect IT status
    return hasBasicInfo && hasIndustry && hasDescription;
  };

  // Detect size from employees string
  const detectSize = (employees: string): ClientSize | undefined => {
    const num = parseInt(employees.replace(/[^0-9]/g, ''));
    if (isNaN(num)) return undefined;
    if (num < 50) return 'startup';
    if (num < 250) return 'pme';
    if (num < 5000) return 'eti';
    return 'grande_entreprise';
  };

  // Map intelligent CompanySize from API to ClientSize form field
  const mapCompanySizeToClientSize = (companySize?: string): ClientSize | undefined => {
    if (!companySize) return undefined;
    const sizeMap: Record<string, ClientSize> = {
      'Micro': 'startup',
      'Small': 'startup',
      'Medium': 'pme',
      'Large': 'eti',
      'Enterprise': 'grande_entreprise',
    };
    return sizeMap[companySize] as ClientSize | undefined;
  };

  // Auto-screen when supplier name changes
  // Use useRef to track if we've already shown a toast for this result
  const toastShownRef = useRef<string | null>(null);

  useEffect(() => {
    if (!supplierName || supplierName.length < 3) {
      setSanctionsResult(null);
      setSanctionsBlocked(false);
      toastShownRef.current = null;
      return;
    }

    // Clear previous timeout
    if (sanctionsDebounceRef.current) {
      clearTimeout(sanctionsDebounceRef.current);
    }

    // Debounce the screening request
    sanctionsDebounceRef.current = setTimeout(async () => {
      try {
        const country = watch('country');
        const result = await screenMutation.mutateAsync({
          request: {
            entityId: 'pre-check-' + Date.now(),
            entityType: 'supplier',
            entityName: supplierName,
            country,
          },
        });

        setSanctionsResult(result);

        // Create a unique key for this result to avoid duplicate toasts
        const resultKey = `${supplierName}-${result.riskLevel}`;
        
        // Only show toast if this is a different result than before
        if (toastShownRef.current !== resultKey) {
          toastShownRef.current = resultKey;

          // Block if critical or high risk
          if (result.riskLevel === 'critical' || result.riskLevel === 'high') {
            setSanctionsBlocked(true);
            toast.error(
              result.riskLevel === 'critical' ? '\u26d4 Sanctions Match - Cannot Proceed' : '\u26a0\ufe0f High Risk Sanctions Match',
              {
                description: `${result.totalMatches} match(es) found for "${supplierName}". Review required.`,
                duration: 8000,
              }
            );
          } else if (result.matchFound && result.riskLevel === 'medium') {
            toast.warning('\u26a1 Potential Sanctions Match', {
              description: 'Medium risk match found. Additional verification recommended.',
              duration: 6000,
            });
          }
        }
      } catch (error) {
        console.error('Sanctions screening error:', error);
      }
    }, 1000); // 1 second debounce

    // Cleanup on unmount
    return () => {
      if (sanctionsDebounceRef.current) {
        clearTimeout(sanctionsDebounceRef.current);
      }
    };
  }, [supplierName]);

  // Step 1: Identity - Name and Type
  const handleIdentitySubmit = async () => {
    if (!supplierName || supplierName.trim().length < 2) {
      toast.error('Please enter the supplier name');
      return;
    }

    // Block if sanctions check failed
    if (sanctionsBlocked) {
      toast.error('\u26d4 Cannot proceed with sanctioned entity', {
        description: 'This supplier cannot be onboarded due to sanctions match.',
      });
      return;
    }

    setShowSuggestions(false);

    if (isResearchApiConfigured()) {
      setCurrentStep('searching');
      await performWebSearch();
    } else {
      setCurrentStep('details');
    }
  };

  // Step 2: Perform web search
  const performWebSearch = async (companyNameParam?: string) => {
    setSearchProgress(0);
    setSearchStatus('Initializing search...');
    const companyNameToSearch = companyNameParam || supplierName;
    if (!companyNameToSearch) {
      toast.error('Supplier name missing');
      return;
    }
    try {
      const progressInterval = setInterval(() => {
        setSearchProgress(prev => {
          if (prev >= 90) return prev;
          return prev + Math.random() * 15;
        });
      }, 500);

      const statusUpdates = [
        'Searching Google...',
        'Analyzing LinkedIn profile...',
        'Collecting news...',
        'Extracting information...',
        'Analyzing certifications...',
      ];
      
      let statusIndex = 0;
      const statusInterval = setInterval(() => {
        setSearchStatus(statusUpdates[statusIndex % statusUpdates.length]);
        statusIndex++;
      }, 1500);

      // Perform actual search (will check cache first)
      const result = await gatherCompanyIntelligence(
        companyNameToSearch,
        undefined,
        undefined,
        (step, progress) => {
          setSearchStatus(step);
          setSearchProgress(progress);
        }
      );

      clearInterval(progressInterval);
      clearInterval(statusInterval);

      // Check if data came from cache
      const isFromCache = result.fromCache === true;
      setDataFromCache(isFromCache);

      setSearchProgress(100);
      setSearchStatus(isFromCache ? 'Data found in cache!' : 'Search completed!');

      if (isFromCache) {
        toast.success('Supplier already in our database!', {
          description: 'Using existing data',
          icon: <Database className="h-4 w-4" />,
        });
      }

      // Store results
      const searchData: SearchResult = {
        website: result.companyInfo.website,
        linkedinUrl: result.companyInfo.linkedinUrl,
        description: result.companyInfo.description,
        founded: result.companyInfo.founded,
        headquarters: result.companyInfo.headquarters,
        employees: result.companyInfo.employees,
        industry: result.companyInfo.industry,
        country: result.companyInfo.country,
        companySize: result.companyInfo.companySize,
        isItSupplier: result.companyInfo.isItSupplier,
        crawlResults: result.crawlResults,
        fromCache: isFromCache,
      };

      setSearchResults(searchData);
      setCrawlResults(result.crawlResults);
      
      // Auto-fill form fields
      if (searchData.website) {
        setValue('website', searchData.website);
      }
      if (searchData.linkedinUrl) {
        setValue('linkedin_url', searchData.linkedinUrl);
      }
      if (searchData.industry) {
        setValue('industry', searchData.industry);
      }
      // Set country from API data, or clear if API returned null/empty
      if (searchData.country) {
        setValue('country', searchData.country);
      } else {
        setValue('country', '');
      }
      
      // Use isItSupplier directly from API intelligence
      if (searchData.isItSupplier !== undefined) {
        setValue('is_it_supplier', searchData.isItSupplier);
      }

      // Auto-detect size using intelligent company size classification
      if (searchData.companySize) {
        const size = mapCompanySizeToClientSize(searchData.companySize);
        if (size) {
          setValue('size', size);
        }
      } else if (searchData.employees) {
        // Fallback to employee count if companySize not available
        const size = detectSize(searchData.employees);
        if (size) setValue('size', size);
      }

      // Determine next step based on data completeness
      setTimeout(() => {
        if (hasCompleteData(searchData)) {
          // Skip to summary if we have all needed data
          toast.success('All information found!', {
            description: 'Going directly to the supplier record'
          });
          setCurrentStep('summary');
        } else {
          // Go to details for manual completion
          setCurrentStep('details');
        }
      }, 1000);

    } catch (error) {
      console.error('Search error:', error);
      toast.error('Error during the search');
      setCurrentStep('details');
    }
  };

  // Final submit
  const handleFormSubmit = async (data: SupplierFormData) => {
    // Final sanctions check before submission
    if (!editing && sanctionsBlocked) {
      toast.error('⛔ Cannot create supplier', {
        description: 'Sanctions screening failed. This entity is blocked.',
      });
      return;
    }

    // Re-check sanctions one more time before submit (lists may have updated)
    if (!editing && data.name) {
      try {
        const finalCheck = await screenMutation.mutateAsync({
          request: {
            entityId: 'final-check-' + Date.now(),
            entityType: 'supplier',
            entityName: data.name,
            country: data.country,
          },
        });

        if (finalCheck.riskLevel === 'critical' || finalCheck.riskLevel === 'high') {
          toast.error('⛔ Final sanctions check failed', {
            description: 'This supplier has been flagged and cannot be created.',
          });
          setSanctionsBlocked(true);
          setSanctionsResult(finalCheck);
          return;
        }
      } catch (error) {
        console.error('Final sanctions check error:', error);
        // Allow to proceed if screening service is down, but log the issue
        toast.warning('⚠️ Sanctions check unavailable', {
          description: 'Proceeding without final sanctions verification.',
        });
      }
    }

    if (editing && initialData && onUpdate) {
      // Preserve client association when updating (use initialData or passed clientId)
      const payload = { ...data, client_id: initialData.client_id || clientId };
      onUpdate(initialData.id, payload as SupplierFormData & { client_id?: string });
      return;
    }
    // Attach client association when creating (if dialog opened from client context)
    // Also pass crawlResults for storage in supplier_intelligence table
    const payload = { 
      ...data, 
      client_id: clientId,
      _crawlResults: crawlResults  // Pass intelligence data for storage
    };
    onSubmit(payload);
  };

  const handleClose = () => {
    reset();
    setCurrentStep('identity');
    setSearchResults(null);
    setCrawlResults([]);
    setSuggestions([]);
    onOpenChange(false);
  };

  const goToSummary = () => {
    const values = getValues();
    if (!values.name) {
      toast.error('Supplier name is required');
      return;
    }
    if (values.is_it_supplier === undefined) {
      toast.error('Please indicate the service type (IT or Non-IT)');
      return;
    }
    setCurrentStep('summary');
  };

  // Render step indicator
  const renderStepIndicator = () => {
    const steps = [
      { key: 'identity', label: 'Search', icon: Search },
      { key: 'searching', label: 'Analysis', icon: Loader2 },
      { key: 'details', label: 'Details', icon: FileText },
      { key: 'summary', label: 'Record', icon: CheckCircle2 },
    ];

    const currentIndex = steps.findIndex(s => s.key === currentStep);

    return (
      <div className="flex items-center justify-between mb-6 px-2">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isActive = step.key === currentStep;
          const isCompleted = index < currentIndex;
          const isSearching = step.key === 'searching' && !isResearchApiConfigured();

          if (isSearching) return null;

          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center gap-1">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isActive ? 'bg-primary text-primary-foreground' :
                  isCompleted ? 'bg-green-500 text-white' :
                  'bg-muted text-muted-foreground'
                }`}>
                  {isCompleted ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                </div>
                <span className={`text-xs font-medium ${isActive ? 'text-primary' : 'text-muted-foreground'}`}>
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div className={`flex-1 h-0.5 mx-2 ${
                  index < currentIndex ? 'bg-green-500' : 'bg-muted'
                }`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  // Step 1: Identity with Autocomplete
  const renderIdentityStep = () => (
    <div className="space-y-6">
      <div className="space-y-3 relative">
        <Label htmlFor="name" className="text-base font-medium">
          Search for a supplier
        </Label>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            ref={inputRef}
            id="name"
            value={supplierName || ''}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => supplierName && supplierName.length >= 2 && suggestions.length > 0 && setShowSuggestions(true)}
            placeholder="Type the supplier name..."
            className="text-lg h-14 pl-11 pr-10"
            autoFocus
            autoComplete="off"
          />
          {isLoadingSuggestions && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground animate-spin" />
          )}
        </div>
        
        {/* Autocomplete dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div 
            ref={suggestionsRef}
            className="absolute z-50 w-full mt-1 bg-popover border rounded-lg shadow-lg overflow-hidden"
          >
            {suggestions.map((suggestion, index) => (
              <button
                key={suggestion}
                type="button"
                className={`w-full px-4 py-3 text-left hover:bg-muted transition-colors ${
                  index === selectedSuggestionIndex ? 'bg-muted' : ''
                }`}
                onClick={() => selectSuggestion(suggestion)}
              >
                <span className="font-medium">{suggestion}</span>
              </button>
            ))}
          </div>
        )}
        
        {errors.name && (
          <p className="text-sm text-destructive">{errors.name.message}</p>
        )}
      </div>

      <div className="space-y-3">
        <Label className="text-base font-medium">Relationship type</Label>
        <RadioGroup
          defaultValue="new"
          onValueChange={(value) => setValue('supplier_type', value as 'new' | 'existing' | 'referenced')}
          className="grid grid-cols-1 gap-4"
        >
          <Card className={`cursor-pointer transition-all ${
            supplierType === 'existing' ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="existing" id="existing" className="mt-1" />
                <div>
                  <Label htmlFor="existing" className="cursor-pointer font-medium">
                    Existing supplier
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    A supplier the client is already working with. We integrate it into the risk assessment process.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className={`cursor-pointer transition-all ${
            supplierType === 'new' ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="new" id="new" className="mt-1" />
                <div>
                  <Label htmlFor="new" className="cursor-pointer font-medium">
                    New supplier
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    A potential supplier the client wants to contact. We collect information to evaluate them before engagement.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className={`cursor-pointer transition-all ${
            supplierType === 'referenced' ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="referenced" id="referenced" className="mt-1" />
                <div>
                  <Label htmlFor="referenced" className="cursor-pointer font-medium">
                    Referenced supplier
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    Suppliers that already have evaluations or data in the system (e.g. previous evaluations), which can influence the flow.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </RadioGroup>
      </div>

      {/* File upload for referenced suppliers */}
      {supplierType === 'referenced' && (
        <div className="space-y-3">
          <Label className="text-base font-medium">Supplier documents</Label>
          <p className="text-sm text-muted-foreground">
            Upload documents related to this referenced supplier to help with data collection (previous evaluations, reports, etc.).
          </p>
          <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6">
            <Input
              id="file-upload"
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.xlsx,.csv,.txt"
              onChange={handleFileUpload}
              className="mb-4"
            />
            <div className="text-center">
              <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                Click to select or drag and drop your files
              </p>
            </div>
          </div>
          {uploadedFiles.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Selected files:</p>
              <div className="space-y-1">
                {uploadedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-2 text-sm bg-muted p-2 rounded">
                    <FileText className="h-4 w-4" />
                    <span className="flex-1">{file.name}</span>
                    <span className="text-muted-foreground">({(file.size / 1024).toFixed(1)} KB)</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sanctions Screening Results */}
      {screenMutation.isPending && supplierName && supplierName.length >= 3 && (
        <div className="flex items-center gap-2 p-3 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
          <Loader2 className="h-5 w-5 text-gray-600 animate-spin" />
          <p className="text-sm text-gray-700 dark:text-gray-300">
            Checking sanctions...
          </p>
        </div>
      )}

      {sanctionsResult && sanctionsResult.matchFound && (
        <div className={`p-4 rounded-lg border ${
          sanctionsResult.riskLevel === 'critical' 
            ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800'
            : sanctionsResult.riskLevel === 'high'
            ? 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800'
            : 'bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800'
        }`}>
          <div className="flex items-start gap-3">
            {sanctionsResult.riskLevel === 'critical' ? (
              <XCircle className="h-5 w-5 text-red-600 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-orange-600 mt-0.5" />
            )}
            <div className="flex-1">
              <p className={`font-semibold ${
                sanctionsResult.riskLevel === 'critical' 
                  ? 'text-red-700 dark:text-red-300'
                  : sanctionsResult.riskLevel === 'high'
                  ? 'text-orange-700 dark:text-orange-300'
                  : 'text-yellow-700 dark:text-yellow-300'
              }`}>
                {sanctionsResult.riskLevel === 'critical' && '⛔ CRITICAL: Sanctions Match Found'}
                {sanctionsResult.riskLevel === 'high' && '⚠️ HIGH RISK: Potential Sanctions Match'}
                {sanctionsResult.riskLevel === 'medium' && '⚡ MEDIUM RISK: Possible Match'}
              </p>
              <p className="text-sm mt-1 text-gray-700 dark:text-gray-300">
                {sanctionsResult.totalMatches} match(es) found in sanctions lists
              </p>
              {sanctionsResult.matches && sanctionsResult.matches.length > 0 && (
                <div className="mt-2 space-y-1">
                  {sanctionsResult.matches.slice(0, 3).map((match, idx) => (
                    <div key={idx} className="text-xs bg-white/50 dark:bg-black/20 p-2 rounded">
                      <span className="font-medium">{match.name}</span>
                      {match.program && <span className="text-muted-foreground ml-2">({match.program})</span>}
                      <span className="ml-2 text-muted-foreground">Similarity: {Math.round(match.similarity_score * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
              {sanctionsBlocked && (
                <p className="text-sm mt-2 font-semibold">
                  ⛔ This supplier cannot be added to the system.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {sanctionsResult && !sanctionsResult.matchFound && (
        <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/30 rounded-lg border border-green-200 dark:border-green-800">
          <CheckCircle2 className="h-5 w-5 text-green-600" />
          <p className="text-sm text-green-700 dark:text-green-300">
            ✓ No matches found in sanctions lists
          </p>
        </div>
      )}

      {isResearchApiConfigured() && supplierName && supplierName.length >= 2 && (
        <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800">
          <Search className="h-5 w-5 text-blue-600" />
          <p className="text-sm text-blue-700 dark:text-blue-300">
            Automatic search for information on <strong>{supplierName}</strong>
          </p>
        </div>
      )}

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={handleClose}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={handleIdentitySubmit}
          disabled={!supplierName || supplierName.trim().length < 2 || sanctionsBlocked || screenMutation.isPending}
        >
          {screenMutation.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Search className="mr-2 h-4 w-4" />
          )}
          {sanctionsBlocked ? 'Blocked - Sanctions' : 'Search'}
        </Button>
      </DialogFooter>
    </div>
  );

  // Step 2: Searching
  const renderSearchingStep = () => (
    <div className="space-y-6 py-8">
      <div className="flex flex-col items-center text-center">
        <div className="relative mb-6">
          <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
            <Search className="h-10 w-10 text-primary" />
          </div>
          <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
            <Loader2 className="h-5 w-5 text-white animate-spin" />
          </div>
        </div>
        
        <h3 className="text-xl font-semibold mb-2">Analysis in progress...</h3>
        <p className="text-muted-foreground mb-6">
          Collecting information for <strong>{supplierName}</strong>
        </p>
        
        <div className="w-full max-w-md space-y-2">
          <Progress value={searchProgress} className="h-2" />
          <p className="text-sm text-muted-foreground">
            {searchStatus}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 pt-4">
        {[
          { icon: Globe, label: 'Website', status: searchProgress > 25 },
          { icon: Linkedin, label: 'LinkedIn', status: searchProgress > 45 },
          { icon: Newspaper, label: 'News', status: searchProgress > 65 },
          { icon: Shield, label: 'Security', status: searchProgress > 85 },
        ].map((item, index) => (
          <div key={index} className="flex flex-col items-center gap-2 p-3 rounded-lg bg-muted/50">
            <item.icon className={`h-5 w-5 ${item.status ? 'text-green-600' : 'text-muted-foreground'}`} />
            <span className="text-xs text-muted-foreground text-center">{item.label}</span>
            {item.status && <Check className="h-3 w-3 text-green-600" />}
          </div>
        ))}
      </div>
    </div>
  );

  // Step 3: Details (manual completion)
  const renderDetailsStep = () => (
    <div className="space-y-5">
      {searchResults && (searchResults.description || searchResults.employees || searchResults.founded) && (
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <CircleDot className="h-5 w-5 text-blue-600 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-blue-900 dark:text-blue-100 mb-2">
                  Information found
                </p>
                {searchResults.description && (
                  <p className="text-sm text-blue-800/80 dark:text-blue-200/80 mb-2">
                    {searchResults.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {searchResults.founded && (
                    <Badge variant="secondary" className="text-xs">
                      <Calendar className="h-3 w-3 mr-1" />
                      {searchResults.founded}
                    </Badge>
                  )}
                  {searchResults.employees && (
                    <Badge variant="secondary" className="text-xs">
                      <Users className="h-3 w-3 mr-1" />
                      {searchResults.employees}
                    </Badge>
                  )}
                  {searchResults.companySize && (
                    <Badge variant="secondary" className="text-xs bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 border-green-200 dark:border-green-800">
                      <Briefcase className="h-3 w-3 mr-1" />
                      {searchResults.companySize}
                    </Badge>
                  )}
                  {searchResults.headquarters && (
                    <Badge variant="secondary" className="text-xs">
                      <MapPin className="h-3 w-3 mr-1" />
                      {searchResults.headquarters}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg flex items-start gap-2">
        <AlertCircle className="h-5 w-5 text-amber-500 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
            Incomplete information
          </p>
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Please complete the missing fields below
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="website" className="flex items-center gap-1">
            <Globe className="h-3.5 w-3.5" />
            Website
          </Label>
          <Input
            id="website"
            {...register('website')}
            placeholder="https://example.com"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="linkedin_url" className="flex items-center gap-1">
            <Linkedin className="h-3.5 w-3.5" />
            LinkedIn
          </Label>
          <Input
            id="linkedin_url"
            {...register('linkedin_url')}
            placeholder="LinkedIn URL"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="industry">Industry *</Label>
          <Input
            id="industry"
            {...register('industry')}
            placeholder="E.g.: Cloud Computing"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="country">Country</Label>
          <Input
            id="country"
            {...register('country')}
            placeholder="E.g.: United States, Canada, Germany..."
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Company size</Label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {sizeOptions.map((size) => (
            <Card 
              key={size.value}
              className={`cursor-pointer transition-all p-3 ${
                watch('size') === size.value ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
              }`}
              onClick={() => setValue('size', size.value)}
            >
              <p className="font-medium text-sm">{size.label}</p>
              <p className="text-xs text-muted-foreground">{size.description}</p>
            </Card>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Label className="text-base font-medium">Service type *</Label>
        <RadioGroup
          value={isItSupplier === true ? 'true' : isItSupplier === false ? 'false' : undefined}
          onValueChange={(value) => setValue('is_it_supplier', value === 'true')}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <Card className={`cursor-pointer transition-all ${
            isItSupplier === true ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="true" id="it" className="mt-1" />
                <div>
                  <Label htmlFor="it" className="cursor-pointer font-medium flex items-center gap-2">
                    <Shield className="h-4 w-4 text-blue-500" />
                    IT / Digital
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    SaaS, Cloud, Software, IT Services
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className={`cursor-pointer transition-all ${
            isItSupplier === false ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <RadioGroupItem value="false" id="non-it" className="mt-1" />
                <div>
                  <Label htmlFor="non-it" className="cursor-pointer font-medium flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-orange-500" />
                    Non-IT / Operational
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Logistics, Equipment, Consulting
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </RadioGroup>
      </div>

      {isItSupplier === false && (
        <div className="space-y-2">
          <Label>Category</Label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {nonItCategories.map((cat) => (
              <Card 
                key={cat.value}
                className={`cursor-pointer transition-all p-3 text-center ${
                  watch('non_it_category') === cat.value ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-muted/50'
                }`}
                onClick={() => setValue('non_it_category', cat.value)}
              >
                <p className="text-xl mb-1">{cat.icon}</p>
                <p className="text-xs">{cat.label}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="contact_name">Contact</Label>
          <Input
            id="contact_name"
            {...register('contact_name')}
            placeholder="Contact name"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="contact_email">Email</Label>
          <Input
            id="contact_email"
            type="email"
            {...register('contact_email')}
            placeholder="email@example.com"
          />
        </div>
      </div>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={() => setCurrentStep('identity')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <Button type="button" onClick={goToSummary}>
          Continue
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </DialogFooter>
    </div>
  );

  // Step 4: Summary - Detailed Supplier Page
  const renderSummaryStep = () => {
    const values = getValues();
    
    // Group crawl results by type
    const securityInfo = crawlResults.filter(r => r.dataType === 'security' || r.dataType === 'certifications');
    const newsInfo = crawlResults.filter(r => r.dataType === 'news');
    const companyInfo = crawlResults.filter(r => r.dataType === 'company_info');
    const threatIntelInfo = crawlResults.filter(r => r.dataType === 'threat_intel');
    
    return (
      <div className="space-y-4">
        {/* Cache indicator */}
        {dataFromCache && (
          <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/30 rounded-lg border border-green-200 dark:border-green-800">
            <Database className="h-5 w-5 text-green-600" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-800 dark:text-green-200">
                Data loaded from our database
              </p>
              <p className="text-xs text-green-700 dark:text-green-300">
                This supplier has already been researched by a consultant
              </p>
            </div>
            <Badge className="bg-green-600 text-white">
              Instant
            </Badge>
          </div>
        )}

        {/* Header Card */}
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 border-b">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center shadow-sm">
                  <Building2 className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold">{values.name}</h2>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <Badge variant={values.supplier_type === 'new' ? 'default' : 'secondary'}>
                      {values.supplier_type === 'new' ? 'New' : 'Referenced'}
                    </Badge>
                    <Badge variant={values.is_it_supplier ? 'default' : 'outline'}
                           className={values.is_it_supplier ? 'bg-blue-600' : ''}>
                      {values.is_it_supplier ? 'IT' : 'Non-IT'}
                    </Badge>
                    {values.size && (
                      <Badge variant="outline">
                        {sizeOptions.find(s => s.value === values.size)?.label}
                      </Badge>
                    )}
                    {dataFromCache && (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                        <Database className="h-3 w-3 mr-1" />
                        In database
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentStep('details')}
                className="text-muted-foreground hover:text-foreground"
              >
                <Pencil className="h-4 w-4 mr-1" />
                Edit
              </Button>
            </div>
          </div>
          
          <CardContent className="p-5">
            {/* Description */}
            {searchResults?.description && (
              <p className="text-muted-foreground mb-4 leading-relaxed">
                {searchResults.description}
              </p>
            )}

            {/* Key Info Grid */}
            <div className="grid grid-cols-2 gap-4 mb-4">
              {values.website && (
                <a href={values.website} target="_blank" rel="noopener noreferrer"
                   className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors group">
                  <Globe className="h-5 w-5 text-blue-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground">Website</p>
                    <p className="text-sm font-medium truncate group-hover:text-primary">
                      {values.website.replace(/^https?:\/\//, '')}
                    </p>
                  </div>
                  <ExternalLink className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
                </a>
              )}

              {values.linkedin_url && (
                <a href={values.linkedin_url} target="_blank" rel="noopener noreferrer"
                   className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors group">
                  <Linkedin className="h-5 w-5 text-blue-600" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground">LinkedIn</p>
                    <p className="text-sm font-medium group-hover:text-primary">View profile</p>
                  </div>
                  <ExternalLink className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
                </a>
              )}

              {values.industry && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <Briefcase className="h-5 w-5 text-orange-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">Industry</p>
                    <p className="text-sm font-medium">{values.industry}</p>
                  </div>
                </div>
              )}

              {values.country && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <MapPin className="h-5 w-5 text-green-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">Location</p>
                    <p className="text-sm font-medium">{values.country}</p>
                  </div>
                </div>
              )}

              {searchResults?.founded && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <Calendar className="h-5 w-5 text-purple-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">Founded</p>
                    <p className="text-sm font-medium">{searchResults.founded}</p>
                  </div>
                </div>
              )}

              {searchResults?.employees && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <Users className="h-5 w-5 text-indigo-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">Employees</p>
                    <p className="text-sm font-medium">{searchResults.employees}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Contact info */}
            {(values.contact_name || values.contact_email) && (
              <div className="p-3 rounded-lg bg-muted/50 mb-4">
                <p className="text-xs text-muted-foreground mb-1">Contact</p>
                <p className="text-sm font-medium">
                  {values.contact_name && values.contact_name}
                  {values.contact_name && values.contact_email && ' • '}
                  {values.contact_email && (
                    <a href={`mailto:${values.contact_email}`} className="text-primary hover:underline">
                      {values.contact_email}
                    </a>
                  )}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Intelligence Section */}
        {crawlResults.length > 0 && (
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-4">
                <BarChart3 className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">Intelligence collected</h3>
                <Badge variant="outline" className="ml-auto">{crawlResults.length} items</Badge>
              </div>

              <ScrollArea className="h-[180px]">
                <div className="space-y-3">
                  {/* Security & Certifications */}
                  {securityInfo.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Shield className="h-4 w-4 text-green-500" />
                        <span className="text-sm font-medium">Security & Certifications</span>
                      </div>
                      {securityInfo.map((item, i) => (
                        <div key={i} className="ml-6 mb-2 p-2 bg-green-50 dark:bg-green-950/30 rounded text-sm">
                          <p className="font-medium text-green-800 dark:text-green-200">{item.title}</p>
                          <p className="text-xs text-green-700 dark:text-green-300 line-clamp-2">{item.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* News */}
                  {newsInfo.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Newspaper className="h-4 w-4 text-blue-500" />
                        <span className="text-sm font-medium">News</span>
                      </div>
                      {newsInfo.slice(0, 2).map((item, i) => (
                        <div key={i} className="ml-6 mb-2 p-2 bg-blue-50 dark:bg-blue-950/30 rounded text-sm">
                          <p className="font-medium text-blue-800 dark:text-blue-200">{item.title}</p>
                          <p className="text-xs text-blue-700 dark:text-blue-300 line-clamp-2">{item.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Threat Intelligence - Breaches, CVEs, Risks */}
                  {threatIntelInfo.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <AlertTriangle className="h-4 w-4 text-red-500" />
                        <span className="text-sm font-medium">Threat Intelligence</span>
                        <Badge variant="destructive" className="text-xs ml-auto">
                          {threatIntelInfo.length} alert{threatIntelInfo.length > 1 ? 's' : ''}
                        </Badge>
                      </div>
                      {threatIntelInfo.slice(0, 5).map((item, i) => (
                        <div key={i} className="ml-6 mb-2 p-2 bg-red-50 dark:bg-red-950/30 rounded text-sm border border-red-200 dark:border-red-800">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-red-800 dark:text-red-200 flex-1">{item.title}</p>
                            {item.confidenceScore >= 0.85 && (
                              <Badge variant="outline" className="text-xs bg-red-100 text-red-800 border-red-300">
                                High Priority
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-red-700 dark:text-red-300 line-clamp-3 mt-1">{item.content}</p>
                          {item.url && (
                            <a 
                              href={item.url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-xs text-red-600 hover:underline mt-1 inline-flex items-center gap-1"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Source
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Company Info */}
                  {companyInfo.length > 0 && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Building2 className="h-4 w-4 text-gray-500" />
                        <span className="text-sm font-medium">Information</span>
                      </div>
                      {companyInfo.slice(0, 2).map((item, i) => (
                        <div key={i} className="ml-6 mb-2 p-2 bg-muted/50 rounded text-sm">
                          <p className="font-medium">{item.title}</p>
                          <p className="text-xs text-muted-foreground line-clamp-2">{item.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        {/* Action Card */}
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-medium">
                  Supplier record ready
                </p>
                <p className="text-sm text-muted-foreground">
                  Save now or launch the {values.is_it_supplier ? 'IT Security' : 'Non-IT'} evaluation
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={() => setCurrentStep('details')}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleSubmit((data) => {
              // Save without evaluation
              onSubmit({ ...data, _skipEvaluation: true } as SupplierFormData & { _skipEvaluation: boolean });
            })}
            disabled={isLoading || values.is_it_supplier === undefined}
          >
            {isLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save
          </Button>
          <Button
            type="button"
            onClick={handleSubmit(handleFormSubmit)}
            disabled={isLoading || values.is_it_supplier === undefined}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <BarChart3 className="mr-2 h-4 w-4" />
                Evaluate
              </>
            )}
          </Button>
        </DialogFooter>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {editing ? <><Pencil className="h-5 w-5 text-primary" />Edit supplier</> :
             currentStep === 'identity' && <><Search className="h-5 w-5 text-primary" />Search for a supplier</>}
            {currentStep === 'searching' && <><Loader2 className="h-5 w-5 text-primary animate-spin" />Automatic analysis</>}
            {currentStep === 'details' && <><FileText className="h-5 w-5 text-primary" />Complete the information</>}
            {currentStep === 'summary' && <><Building2 className="h-5 w-5 text-primary" />Supplier record</>}
          </DialogTitle>
          <DialogDescription>
            {clientName ? `For client: ${clientName}` : 'Add a new supplier to evaluate'}
          </DialogDescription>
        </DialogHeader>

        {renderStepIndicator()}

        <form onSubmit={(e) => e.preventDefault()}>
          {currentStep === 'identity' && renderIdentityStep()}
          {currentStep === 'searching' && renderSearchingStep()}
          {currentStep === 'details' && renderDetailsStep()}
          {currentStep === 'summary' && renderSummaryStep()}
        </form>
      </DialogContent>
    </Dialog>
  );
}
