import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { EvaluationProvider, useEvaluation } from '@/contexts/EvaluationContext';
import { EvaluationFlow } from '@/components/evaluation';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from 'integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  Building2,
  AlertCircle,
  User,
  Link as LinkIcon,
  Copy,
  Check,
  Loader2,
  Save,
} from 'lucide-react';

// ============================================
// SUPPLIER HEADER COMPONENT
// ============================================

interface SupplierHeaderProps {
  supplier: any;
  client: any;
}

function SupplierHeader({ supplier, client }: SupplierHeaderProps) {
  return (
    <Card className="mb-6">
      <CardContent className="pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Building2 className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{supplier?.name || 'Supplier'}</h1>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <User className="h-4 w-4" />
                <span>Client: {client?.name || 'Not assigned'}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {supplier?.industry && (
              <Badge variant="outline">{supplier.industry}</Badge>
            )}
            {supplier?.risk_level && (
              <Badge
                variant={
                  supplier.risk_level === 'critical' ? 'destructive' :
                    supplier.risk_level === 'high' ? 'destructive' :
                      supplier.risk_level === 'medium' ? 'default' : 'secondary'
                }
              >
                {supplier.risk_level}
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================
// EVALUATION WRAPPER (with context initialization)
// ============================================

interface EvaluationWrapperProps {
  supplierId: string;
  clientId: string;
  userId: string;
  supplier: any;
  client: any;
  consultantName: string;
}

function EvaluationWrapper({ supplierId, clientId, userId, supplier, client, consultantName }: EvaluationWrapperProps) {
  const { initializeEvaluation, loadExistingEvaluation, generateToken, isSaving, currentStep } = useEvaluation();
  const { toast } = useToast();
  const [initialized, setInitialized] = useState(false);
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [tokenUrl, setTokenUrl] = useState('');
  const [generatingToken, setGeneratingToken] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialized) return;
    const supplierSector = supplier?.is_it_supplier ? 'it' : 'non-it';
    let supplierScenario: 'new' | 'referenced' | 'existing' = 'new';
    if (supplier?.supplier_type === 'referenced') supplierScenario = 'referenced';
    else if (supplier?.supplier_type === 'existing') supplierScenario = 'existing';

    const queryParams = new URLSearchParams(window.location.search);
    const forceNew = queryParams.get('new') === 'true';

    // Try to resume; if no saved evaluation or forceNew, start fresh
    if (forceNew) {
      initializeEvaluation(
        supplierId, clientId, userId, supplierSector, supplierScenario,
        supplier?.name, client?.name, consultantName
      );
      setInitialized(true);
    } else {
      loadExistingEvaluation(supplierId).then(resumed => {
        if (!resumed) {
          initializeEvaluation(
            supplierId, clientId, userId, supplierSector, supplierScenario,
            supplier?.name, client?.name, consultantName
          );
        }
        setInitialized(true);
      });
    }
  }, [supplierId]); // eslint-disable-line

  const handleGenerateToken = async () => {
    setGeneratingToken(true);
    const result = await generateToken();
    setGeneratingToken(false);
    if (!result) {
      toast({ title: 'Error', description: 'Unable to generate the link.', variant: 'destructive' });
      return;
    }
    setTokenUrl(result.url);
    setShowTokenDialog(true);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(tokenUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!initialized) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading evaluation...</span>
      </div>
    );
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Card className="flex-1">
            <CardContent className="py-3 px-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h1 className="text-base font-bold">{supplier?.name}</h1>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <User className="h-3 w-3" /> {client?.name}
                  {supplier?.industry && <> · {supplier.industry}</>}
                </p>
              </div>
              {supplier?.is_it_supplier !== undefined && (
                <Badge variant={supplier.is_it_supplier ? 'default' : 'secondary'} className="ml-2">
                  {supplier.is_it_supplier ? 'IT' : 'Non-IT'}
                </Badge>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSaving && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Save className="h-3.5 w-3.5 animate-pulse" /> Saving...
            </div>
          )}
          {currentStep === 'questionnaire' && (
            <Button variant="outline" size="sm" onClick={handleGenerateToken} disabled={generatingToken} className="gap-2">
              {generatingToken ? <Loader2 className="h-4 w-4 animate-spin" /> : <LinkIcon className="h-4 w-4" />}
              Send to supplier
            </Button>
          )}
        </div>
      </div>

      <EvaluationFlow />

      {/* Token share dialog */}
      <Dialog open={showTokenDialog} onOpenChange={setShowTokenDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LinkIcon className="h-5 w-5 text-primary" />
              Supplier self-assessment link
            </DialogTitle>
            <DialogDescription>
              Send this link to your supplier. It lets them respond to the questionnaire directly
              without an account. The link is valid for <strong>14 days</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex gap-2">
              <Input value={tokenUrl} readOnly className="font-mono text-xs" />
              <Button variant="outline" size="icon" onClick={handleCopy}>
                {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 dark:bg-amber-950/20 dark:border-amber-800 dark:text-amber-300">
              ⚠️ This link gives access to the questionnaire without authentication. Only share it with the supplier contact.
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTokenDialog(false)}>Close</Button>
            <Button onClick={() => { window.open(tokenUrl, '_blank'); }} className="gap-2">
              <LinkIcon className="h-4 w-4" /> Open portal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============================================
// MAIN PAGE COMPONENT
// ============================================

export default function SupplierEvaluation() {
  const { supplierId } = useParams<{ supplierId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [supplier, setSupplier] = useState<any>(null);
  const [client, setClient] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch supplier and client data
  useEffect(() => {
    async function fetchData() {
      if (!supplierId) {
        setError('Missing supplier ID');
        setIsLoading(false);
        return;
      }

      try {
        // Fetch supplier
        const { data: supplierData, error: supplierError } = await supabase
          .from('suppliers')
          .select('*')
          .eq('id', supplierId)
          .single();

        if (supplierError) throw supplierError;
        if (!supplierData) {
          setError('Supplier not found');
          setIsLoading(false);
          return;
        }

        setSupplier(supplierData);

        // Fetch client if supplier has client_id
        if (supplierData.client_id) {
          const { data: clientData, error: clientError } = await supabase
            .from('clients')
            .select('*')
            .eq('id', supplierData.client_id)
            .single();

          if (!clientError && clientData) {
            setClient(clientData);
          }
        }

        setIsLoading(false);
      } catch (err) {
        console.error('Error fetching data:', err);
        setError('Error loading data');
        setIsLoading(false);
      }
    }

    fetchData();
  }, [supplierId]);

  // Loading state
  if (isLoading) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
          <Skeleton className="h-[400px] w-full" />
        </div>
      </MainLayout>
    );
  }

  // Error state
  if (error) {
    return (
      <MainLayout>
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center gap-4 py-8">
              <AlertCircle className="h-12 w-12 text-destructive" />
              <h2 className="text-xl font-semibold text-destructive">{error}</h2>
              <p className="text-muted-foreground">
                Unable to load the supplier information.
              </p>
              <Button onClick={() => navigate(-1)} variant="outline">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </div>
          </CardContent>
        </Card>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      {/* Back Button */}
      <div className="mb-4">
        <Button
          variant="ghost"
          onClick={() => navigate(-1)}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      </div>

      {/* Evaluation with Provider */}
      <EvaluationProvider>
        <EvaluationWrapper
          supplierId={supplierId!}
          clientId={client?.id || ''}
          userId={user?.id || ''}
          supplier={supplier}
          client={client}
          consultantName={user?.email || 'Consultant'}
        />
      </EvaluationProvider>
    </MainLayout>
  );
}
