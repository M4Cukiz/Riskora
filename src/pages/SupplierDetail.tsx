import React, { useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSupplier, useSuppliers } from '@/hooks/useSuppliers';
import { useAssessments } from '@/hooks/useAssessments';
import { useAuth } from '@/contexts/AuthContext';
import { SupplierAssessment, SupplierFormData } from '@/types/database';
import { CreateSupplierDialog } from '@/components/suppliers/CreateSupplierDialog';
import { SupplierResponseViewer, QuestionnaireResponseRecord } from '@/components/suppliers/SupplierResponseViewer';
import { EvaluationSummarySheet } from '@/components/suppliers/EvaluationSummarySheet';
import { SubcontractorsTab } from '@/components/suppliers/SubcontractorsTab';
import { ContractsTab } from '@/components/suppliers/ContractsTab';
import { ExternalRatingCard } from '@/components/suppliers/ExternalRatingCard';
import { IntelOwlCard } from '@/components/suppliers/IntelOwlCard';
import { PeerBenchmarkCard } from '@/components/suppliers/PeerBenchmarkCard';
import { IncidentPanel } from '@/components/suppliers/IncidentPanel';
import { OverviewTab } from '@/components/suppliers/tabs/OverviewTab';
import { EvaluationTab } from '@/components/suppliers/tabs/EvaluationTab';
import { IntelligenceTab } from '@/components/suppliers/tabs/IntelligenceTab';
import { HistoryTab } from '@/components/suppliers/tabs/HistoryTab';
import { RemediationPanel } from '@/components/suppliers/RemediationPanel';
import { sendQuestionnaireEmail } from '@/services/emailService';
import { useUserSettings } from '@/hooks/useUserSettings';
import { supabase } from 'integrations/supabase/client';
import { generateExecutiveReport, generateEvaluationDetailedPdf } from '@/utils/pdfGenerator';
import {
  ArrowLeft,
  Building2,
  Globe,
  Users,
  Shield,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileCheck,
  Wifi,
  BarChart3,
  Loader2,
  Play,
  Pencil,
  Download,
  ClipboardCheck,
} from 'lucide-react';
import { toast } from 'sonner';

const statusConfig = {
  pending: { label: 'Pending', color: 'bg-yellow-500', icon: Clock },
  approved: { label: 'Approved', color: 'bg-green-500', icon: CheckCircle2 },
  rejected: { label: 'Rejected', color: 'bg-red-500', icon: AlertTriangle },
  under_review: { label: 'In Progress', color: 'bg-blue-500', icon: Shield },
};


export default function SupplierDetail() {
  const { supplierId } = useParams<{ supplierId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') ?? 'overview';
  const { user, role } = useAuth();
  const { data: supplier, isLoading: supplierLoading } = useSupplier(supplierId);
  const { assessments, isLoading: assessmentsLoading } = useAssessments();
  const { updateSupplier } = useSuppliers();
  const { settings: userSettings } = useUserSettings();
  const [questionnaires, setQuestionnaires] = useState<any[]>([]);
  const [sendingQuestionnaire, setSendingQuestionnaire] = useState(false);
  const [supplierEmail, setSupplierEmail] = useState('');
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [viewerRecord, setViewerRecord] = useState<QuestionnaireResponseRecord | null>(null);
  const [summarySheetOpen, setSummarySheetOpen] = useState(false);
  const [tprmEvaluations, setTprmEvaluations] = useState<any[]>([]);
  const [latestTprmEval, setLatestTprmEval] = useState<any>(null);
  const [selectedEvaluationId, setSelectedEvaluationId] = useState<string | null>(null);

  const handleUpdateSupplier = (id: string, data: SupplierFormData) => {
    updateSupplier.mutate({ id, data }, {
      onSuccess: () => {
        setIsEditDialogOpen(false);
      }
    });
  };

  // Find the supplier's latest evaluation
  const supplierAssessments = assessments?.filter(
    (assessment: SupplierAssessment) => assessment.supplier_id === supplierId
  ) || [];

  const latestAssessment = supplierAssessments.length > 0
    ? supplierAssessments.sort((a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )[0]
    : null;

  const handleDownloadReport = () => {
    if (!supplier) return;
    try {
      generateExecutiveReport(supplier as any, latestAssessment as any);
      toast.success('Report generated successfully');
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Error generating the report');
    }
  };

  // Load questionnaires and latest TPRM evaluation
  React.useEffect(() => {
    if (supplierId) {
      loadQuestionnaires();
      loadTprmEvaluations();
    }
  }, [supplierId]);

  const loadTprmEvaluations = async () => {
    if (!supplierId) return;
    const { data } = await supabase
      .from('tprm_evaluations')
      .select('*')
      .eq('supplier_id', supplierId)
      .order('updated_at', { ascending: false });
    
    if (data) {
      setTprmEvaluations(data);
      if (data.length > 0) {
        setLatestTprmEval(data[0]);
        // Default selection to the latest finalized evaluation if not yet set
        const latestFinalized = data.find(e => ['approved', 'completed', 'rejected'].includes(e.status));
        if (latestFinalized) setSelectedEvaluationId(latestFinalized.id);
        else setSelectedEvaluationId(data[0].id);
      }
    }
  };

  const loadQuestionnaires = async () => {
    try {
      const { data, error } = await supabase
        .from('questionnaire_responses')
        .select('*')
        .eq('supplier_id', supplierId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setQuestionnaires(data || []);
    } catch (error) {
      console.error('Error loading questionnaires:', error);
    }
  };

  const handleSendQuestionnaire = async () => {
    if (!supplierEmail.trim()) {
      toast.error('Please enter the supplier\'s email address');
      return;
    }

    if (!userSettings) {
      toast.error('SMTP settings not configured. Go to your profile to configure SMTP.');
      return;
    }

    setSendingQuestionnaire(true);
    try {
      const result = await sendQuestionnaireEmail({
        supplierId: supplierId!,
        to: supplierEmail,
        consultantName: user?.user_metadata?.full_name || user?.email,
        consultantEmail: user?.email,
        smtpSettings: {
          smtp_host: userSettings.smtp_host,
          smtp_port: userSettings.smtp_port,
          smtp_username: userSettings.smtp_username,
          smtp_password: userSettings.smtp_password,
          smtp_from_email: userSettings.smtp_from_email,
          smtp_secure: userSettings.smtp_secure,
        }
      });

      if (!result.success) {
        toast.warning('Email not sent', {
          description: `Link to share manually: ${result.questionnaireUrl}`,
          duration: 10000,
        });
      } else {
        toast.success('Questionnaire sent successfully');
      }

      loadQuestionnaires(); // Reload questionnaires
      setSupplierEmail(''); // Clear the email input
    } catch (error) {
      console.error('Error sending questionnaire:', error);
      toast.error(`Error sending the questionnaire: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setSendingQuestionnaire(false);
    }
  };

  if (supplierLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </MainLayout>
    );
  }

  if (!supplier) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold text-gray-900">Supplier not found</h2>
          <p className="text-gray-600 mt-2">The requested supplier does not exist or has been deleted.</p>
          <Button onClick={() => navigate(-1)} className="mt-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
      </MainLayout>
    );
  }

  const supplierScenario = (supplier as any)?.client?.service_scenario ?? 'assisted';
  const isClientRole = role === 'client';
  const isClientAssisted = isClientRole && supplierScenario === 'assisted';
  const isClientFullManaged = isClientRole && supplierScenario === 'full_managed';
  const canEditSupplier = !isClientRole || isClientFullManaged || isClientAssisted;
  const canManageEvaluation = !isClientRole || isClientFullManaged;

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-xl border shadow-sm">
          <div className="flex items-center space-x-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="rounded-full hover:bg-slate-100">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Building2 className="h-6 w-6 text-primary shrink-0" />
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 truncate">{supplier.name}</h1>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <Badge variant="secondary" className={`${(statusConfig[supplier.status] || statusConfig.pending).color.replace('bg-', 'text-').replace('-500', '-700')} bg-white border-current/10 gap-1.5 text-[10px] font-bold py-0.5 px-2.5 shadow-sm`}>
                  {React.createElement((statusConfig[supplier.status] || statusConfig.pending).icon, { className: "h-3 w-3" })}
                  {(statusConfig[supplier.status] || statusConfig.pending).label.toUpperCase()}
                </Badge>
                {supplier.is_it_supplier ? (
                  <Badge variant="outline" className="text-[10px] uppercase font-bold text-blue-600 border-blue-200 bg-blue-50 py-0 px-1.5 h-4">IT</Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] uppercase font-bold text-slate-600 border-slate-200 bg-slate-50 py-0 px-1.5 h-4">
                    {supplier.non_it_category === 'logistics' && 'Logistics'}
                    {supplier.non_it_category === 'equipment' && 'Equipment'}
                    {supplier.non_it_category === 'services' && 'Services'}
                    {supplier.non_it_category === 'other' && 'Other'}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 w-full md:w-auto">
            {canEditSupplier && (
              <Button variant="outline" onClick={() => setIsEditDialogOpen(true)} className="gap-2 flex-1 md:flex-initial">
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            )}
            {canManageEvaluation && (
              <Button onClick={() => navigate(`/evaluate/${supplierId}?new=true`)} className="gap-2 flex-1 md:flex-initial bg-primary hover:bg-primary/90 shadow-md">
                <Play className="h-4 w-4" />
                TPRM Audit
              </Button>
            )}
            {latestAssessment && (
              <Button variant="secondary" onClick={handleDownloadReport} className="gap-2 flex-1 md:flex-initial">
                <Download className="h-4 w-4" />
                Executive PDF
              </Button>
            )}
            {latestTprmEval && (
              <Button 
                variant="outline" 
                onClick={() => generateEvaluationDetailedPdf(latestTprmEval.evaluation_data)}
                className="gap-2 flex-1 md:flex-initial border-primary/20 text-primary hover:bg-primary/5 shadow-sm"
              >
                <Download className="h-4 w-4" />
                Detail PDF (TPRM)
              </Button>
            )}
          </div>
        </div>

        <Tabs defaultValue={initialTab} className="w-full">
          <TabsList className="bg-slate-100/50 p-1 mb-6 border w-full sm:w-auto overflow-x-auto justify-start h-auto">
            <TabsTrigger value="overview" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
                <BarChart3 className="h-4 w-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="evaluation" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Shield className="h-4 w-4" />
              Audit & Evaluation
            </TabsTrigger>
            <TabsTrigger value="intelligence" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Globe className="h-4 w-4" />
              Risks & Intelligence
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Clock className="h-4 w-4" />
              Tracking & Administration
            </TabsTrigger>
            <TabsTrigger value="subcontractors" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Users className="h-4 w-4" />
              Subcontractors
            </TabsTrigger>
            <TabsTrigger value="incidents" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <AlertTriangle className="h-4 w-4" />
              Incidents
            </TabsTrigger>
            <TabsTrigger value="contracts" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <FileCheck className="h-4 w-4" />
              Contracts
            </TabsTrigger>
            <TabsTrigger value="remediation" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <ClipboardCheck className="h-4 w-4" />
              Remediation
            </TabsTrigger>
            <TabsTrigger value="exposure" className="gap-2 py-2.5 px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Wifi className="h-4 w-4" />
              Exposure &amp; Benchmark
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6 animate-in fade-in-50 duration-500">
            <OverviewTab
              supplier={supplier}
              latestAssessment={latestAssessment}
              canManageEvaluation={canManageEvaluation}
              supplierId={supplierId!}
            />
          </TabsContent>

          <TabsContent value="evaluation" className="animate-in slide-in-from-bottom-4 duration-500">
            <EvaluationTab
              supplierId={supplierId!}
              tprmEvaluations={tprmEvaluations}
              selectedEvaluationId={selectedEvaluationId}
              onSelectEvaluation={setSelectedEvaluationId}
              onOpenSummary={() => setSummarySheetOpen(true)}
            />
          </TabsContent>

          <TabsContent value="intelligence" className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <IntelligenceTab supplierId={supplierId!} supplierName={supplier.name} />
          </TabsContent>

          <TabsContent value="history" className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <HistoryTab
              supplierId={supplierId!}
              canManageEvaluation={canManageEvaluation}
              questionnaires={questionnaires}
              supplierEmail={supplierEmail}
              onEmailChange={setSupplierEmail}
              sendingQuestionnaire={sendingQuestionnaire}
              onSendQuestionnaire={handleSendQuestionnaire}
              userSettings={userSettings}
              onViewRecord={setViewerRecord}
            />
          </TabsContent>

          <TabsContent value="subcontractors" className="animate-in slide-in-from-bottom-4 duration-500">
            <SubcontractorsTab supplierId={supplierId!} clientId={supplier.client_id} />
          </TabsContent>

          <TabsContent value="incidents" className="animate-in slide-in-from-bottom-4 duration-500">
            <IncidentPanel supplierId={supplierId!} />
          </TabsContent>

          <TabsContent value="contracts" className="animate-in slide-in-from-bottom-4 duration-500">
            <ContractsTab supplierId={supplierId!} />
          </TabsContent>

          <TabsContent value="remediation" className="animate-in slide-in-from-bottom-4 duration-500">
            <RemediationPanel supplierId={supplierId!} />
          </TabsContent>

          <TabsContent value="exposure" className="animate-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ExternalRatingCard supplierId={supplierId!} />
              <PeerBenchmarkCard supplierId={supplierId!} />
              <IntelOwlCard
                supplierId={supplierId!}
                supplierName={supplier.name}
                supplierWebsite={supplier.website ?? null}
              />
            </div>
          </TabsContent>
        </Tabs>

        {/* Dialogs & Sheets */}
        <CreateSupplierDialog
          open={isEditDialogOpen}
          onOpenChange={(open) => setIsEditDialogOpen(open)}
          onUpdate={(data) => handleUpdateSupplier(supplierId!, data)}
          onSubmit={() => {}}
          clientId={supplier.client_id}
          initialData={supplier}
          editing={true}
        />

        <EvaluationSummarySheet
          open={summarySheetOpen}
          onOpenChange={setSummarySheetOpen}
          supplierId={supplierId!}
        />

        <SupplierResponseViewer
          open={viewerRecord !== null}
          onOpenChange={(open) => { if (!open) setViewerRecord(null); }}
          record={viewerRecord}
        />
      </div>
    </MainLayout>
  );
}