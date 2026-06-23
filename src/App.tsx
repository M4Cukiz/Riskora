import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OfflineBanner } from "@/components/OfflineBanner";
import React, { Suspense, lazy } from "react";

// Route-level code splitting — each page is a separate chunk loaded on demand
const Auth = lazy(() => import("./pages/Auth"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const Clients = lazy(() => import("./pages/Clients"));
const ClientDetail = lazy(() => import("./pages/ClientDetail"));
const CreateSupplierPage = lazy(() => import("./pages/CreateSupplierPage"));
const SupplierDetail = lazy(() => import("./pages/SupplierDetail"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Evaluate = lazy(() => import("./pages/Evaluate"));
const SupplierEvaluation = lazy(() => import("./pages/SupplierEvaluation"));
const History = lazy(() => import("./pages/History"));
const Profile = lazy(() => import("./pages/Profile"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Presentation = lazy(() => import("./pages/Presentation"));
const PublicQuestionnaire = lazy(() => import("./pages/PublicQuestionnaire"));
const QuestionnaireSubmitted = lazy(() => import("./pages/QuestionnaireSubmitted"));
const Support = lazy(() => import("./pages/Support"));
const Documentation = lazy(() => import("./pages/Documentation"));
// AlgorithmePage merged into Documentation (tab="methode")
const ClientPortal = lazy(() => import("./pages/ClientPortal"));
const RequestTracking = lazy(() => import("./pages/RequestTracking"));
const MonitoringPage  = lazy(() => import("./pages/MonitoringPage"));
const ConsultantLogs  = lazy(() => import("./pages/ConsultantLogs"));
const ReportsPage     = lazy(() => import("./pages/ReportsPage"));
const RiskRegisterPage = lazy(() => import("./pages/RiskRegisterPage"));
const ClientReportsPage = lazy(() => import("./pages/ClientReportsPage"));
const RemediationPlanPage = lazy(() => import("./pages/RemediationPlanPage"));

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!role) {
    return <Navigate to="/auth" replace />;
  }

  if (role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function ConsultantRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!role) {
    return <Navigate to="/auth" replace />;
  }

  // Allow admin, consultant, and client to access shared views like suppliers
  if (role !== "consultant" && role !== "admin" && role !== "client") {
    return <Navigate to="/auth" replace />;
  }

  return <>{children}</>;
}

function SharedRoleRoute({ children }: { children: React.ReactNode }) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user || !role) {
    return <Navigate to="/auth" replace />;
  }

  return <>{children}</>;
}

function DefaultRoute() {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/presentation" replace />;
  }

  if (role === "admin") return <Navigate to="/admin" replace />;
  return <Navigate to="/dashboard" replace />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/presentation" element={<Presentation />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/questionnaire/:token" element={<PublicQuestionnaire />} />
      <Route path="/questionnaire-submitted" element={<QuestionnaireSubmitted />} />
      <Route path="/support" element={<Support />} />
      <Route path="/portal" element={<ClientPortal />} />
      <Route path="/tracking" element={<RequestTracking />} />
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminDashboard />
          </AdminRoute>
        }
      />
      <Route
        path="/admin/:section"
        element={
          <AdminRoute>
            <AdminDashboard />
          </AdminRoute>
        }
      />
      <Route
        path="/dashboard"
        element={
          <SharedRoleRoute>
            <Dashboard />
          </SharedRoleRoute>
        }
      />
      <Route
        path="/clients"
        element={
          <ConsultantRoute>
            <Clients />
          </ConsultantRoute>
        }
      />
      <Route
        path="/clients/:clientId"
        element={
          <ConsultantRoute>
            <ClientDetail />
          </ConsultantRoute>
        }
      />
      <Route
        path="/clients/:clientId/create-supplier"
        element={
          <ConsultantRoute>
            <CreateSupplierPage />
          </ConsultantRoute>
        }
      />
      <Route
        path="/suppliers"
        element={
          <ConsultantRoute>
            <Suppliers />
          </ConsultantRoute>
        }
      />
      <Route
        path="/suppliers/:supplierId"
        element={
          <ConsultantRoute>
            <SupplierDetail />
          </ConsultantRoute>
        }
      />
      <Route
        path="/evaluate"
        element={
          <ConsultantRoute>
            <Evaluate />
          </ConsultantRoute>
        }
      />
      <Route
        path="/evaluate/:supplierId"
        element={
          <ConsultantRoute>
            <SupplierEvaluation />
          </ConsultantRoute>
        }
      />
      <Route
        path="/history"
        element={
          <ConsultantRoute>
            <History />
          </ConsultantRoute>
        }
      />
      <Route
        path="/monitoring"
        element={
          <ConsultantRoute>
            <MonitoringPage />
          </ConsultantRoute>
        }
      />
      <Route
        path="/logs"
        element={
          <ConsultantRoute>
            <ConsultantLogs />
          </ConsultantRoute>
        }
      />
      <Route
        path="/reports"
        element={
          <ConsultantRoute>
            <ReportsPage />
          </ConsultantRoute>
        }
      />
      <Route
        path="/risk-register"
        element={
          <ConsultantRoute>
            <RiskRegisterPage />
          </ConsultantRoute>
        }
      />
      <Route
        path="/remediations"
        element={
          <ConsultantRoute>
            <RemediationPlanPage />
          </ConsultantRoute>
        }
      />
      <Route
        path="/my-reports"
        element={
          <SharedRoleRoute>
            <ClientReportsPage />
          </SharedRoleRoute>
        }
      />
      <Route path="/documentation" element={<Documentation />} />
      <Route path="/methode" element={<Documentation />} />
      <Route
        path="/profile"
        element={
          <SharedRoleRoute>
            <Profile />
          </SharedRoleRoute>
        }
      />
      <Route path="/" element={<DefaultRoute />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
        <TooltipProvider>
          <OfflineBanner />
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AuthProvider>
              <ErrorBoundary>
                <AppRoutes />
              </ErrorBoundary>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
