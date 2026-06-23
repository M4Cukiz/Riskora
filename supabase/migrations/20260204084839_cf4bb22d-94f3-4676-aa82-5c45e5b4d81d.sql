-- Create enum for user roles
CREATE TYPE public.app_role AS ENUM ('admin', 'consultant');

-- Create user_roles table for proper role management
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create security definer function for role checking
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- RLS policies for user_roles
CREATE POLICY "Users can view their own roles"
ON public.user_roles
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all roles"
ON public.user_roles
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Create clients table (companies that consultants manage)
CREATE TABLE public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultant_id UUID NOT NULL,
    name TEXT NOT NULL,
    industry TEXT,
    size TEXT CHECK (size IN ('startup', 'pme', 'eti', 'grande_entreprise')),
    country TEXT DEFAULT 'France',
    logo_url TEXT,
    contact_name TEXT,
    contact_email TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on clients
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- RLS policies for clients
CREATE POLICY "Consultants can view their own clients"
ON public.clients
FOR SELECT
USING (auth.uid() = consultant_id);

CREATE POLICY "Consultants can create their own clients"
ON public.clients
FOR INSERT
WITH CHECK (auth.uid() = consultant_id);

CREATE POLICY "Consultants can update their own clients"
ON public.clients
FOR UPDATE
USING (auth.uid() = consultant_id);

CREATE POLICY "Consultants can delete their own clients"
ON public.clients
FOR DELETE
USING (auth.uid() = consultant_id);

-- Create suppliers table
CREATE TABLE public.suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    website TEXT,
    linkedin_url TEXT,
    industry TEXT,
    country TEXT DEFAULT 'France',
    size TEXT CHECK (size IN ('startup', 'pme', 'eti', 'grande_entreprise')),
    supplier_type supplier_type NOT NULL DEFAULT 'new',
    status TEXT CHECK (status IN ('pending', 'approved', 'rejected', 'under_review')) DEFAULT 'pending',
    is_it_supplier BOOLEAN,
    non_it_category TEXT CHECK (non_it_category IN ('logistics', 'equipment', 'services', 'other')),
    contact_name TEXT,
    contact_email TEXT,
    last_questionnaire_date TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on suppliers
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

-- Function to check if user owns client
CREATE OR REPLACE FUNCTION public.user_owns_client(_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clients
    WHERE id = _client_id
      AND consultant_id = auth.uid()
  )
$$;

-- RLS policies for suppliers
CREATE POLICY "Consultants can view suppliers of their clients"
ON public.suppliers
FOR SELECT
USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can create suppliers for their clients"
ON public.suppliers
FOR INSERT
WITH CHECK (public.user_owns_client(client_id));

CREATE POLICY "Consultants can update suppliers of their clients"
ON public.suppliers
FOR UPDATE
USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can delete suppliers of their clients"
ON public.suppliers
FOR DELETE
USING (public.user_owns_client(client_id));

-- Create supplier_intelligence table for crawled/collected data
CREATE TABLE public.supplier_intelligence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID REFERENCES public.suppliers(id) ON DELETE CASCADE NOT NULL,
    source TEXT NOT NULL, -- 'linkedin', 'website', 'news', 'questionnaire', 'manual'
    data_type TEXT NOT NULL, -- 'company_info', 'security', 'certifications', 'news', 'threat_intel'
    title TEXT,
    content TEXT,
    confidence_score DECIMAL(3,2) CHECK (confidence_score >= 0 AND confidence_score <= 1),
    collected_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    expires_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB
);

-- Enable RLS on supplier_intelligence
ALTER TABLE public.supplier_intelligence ENABLE ROW LEVEL SECURITY;

-- Function to check if user owns supplier
CREATE OR REPLACE FUNCTION public.user_owns_supplier(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.suppliers s
    JOIN public.clients c ON s.client_id = c.id
    WHERE s.id = _supplier_id
      AND c.consultant_id = auth.uid()
  )
$$;

-- RLS policies for supplier_intelligence
CREATE POLICY "Consultants can view intelligence of their suppliers"
ON public.supplier_intelligence
FOR SELECT
USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create intelligence for their suppliers"
ON public.supplier_intelligence
FOR INSERT
WITH CHECK (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can update intelligence of their suppliers"
ON public.supplier_intelligence
FOR UPDATE
USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can delete intelligence of their suppliers"
ON public.supplier_intelligence
FOR DELETE
USING (public.user_owns_supplier(supplier_id));

-- Create supplier_assessments table for risk evaluations
CREATE TABLE public.supplier_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID REFERENCES public.suppliers(id) ON DELETE CASCADE NOT NULL,
    assessment_type TEXT NOT NULL CHECK (assessment_type IN ('initial', 'renewal', 'scope_change')),
    
    -- IT-specific fields
    has_sensitive_data_access BOOLEAN,
    has_critical_system_access BOOLEAN,
    has_iso27001 BOOLEAN,
    has_soc2 BOOLEAN,
    vulnerability_management_score INTEGER CHECK (vulnerability_management_score >= 0 AND vulnerability_management_score <= 100),
    security_policy_score INTEGER CHECK (security_policy_score >= 0 AND security_policy_score <= 100),
    access_management_score INTEGER CHECK (access_management_score >= 0 AND access_management_score <= 100),
    encryption_score INTEGER CHECK (encryption_score >= 0 AND encryption_score <= 100),
    
    -- Common fields
    business_criticality TEXT CHECK (business_criticality IN ('very_high', 'high', 'medium', 'low')),
    dependency_level TEXT CHECK (dependency_level IN ('mono_supplier', 'strong', 'medium', 'low')),
    subcontractor_visibility TEXT CHECK (subcontractor_visibility IN ('known', 'partial', 'unknown')),
    
    -- Non-IT specific fields
    continuity_score INTEGER CHECK (continuity_score >= 0 AND continuity_score <= 100),
    insurance_score INTEGER CHECK (insurance_score >= 0 AND insurance_score <= 100),
    quality_score INTEGER CHECK (quality_score >= 0 AND quality_score <= 100),
    delivery_score INTEGER CHECK (delivery_score >= 0 AND delivery_score <= 100),
    compliance_score INTEGER CHECK (compliance_score >= 0 AND compliance_score <= 100),
    reference_score INTEGER CHECK (reference_score >= 0 AND reference_score <= 100),
    expertise_score INTEGER CHECK (expertise_score >= 0 AND expertise_score <= 100),
    confidentiality_score INTEGER CHECK (confidentiality_score >= 0 AND confidentiality_score <= 100),
    
    -- Attack surface & threat intel
    attack_surface_score INTEGER CHECK (attack_surface_score >= 0 AND attack_surface_score <= 100),
    threat_intel_score INTEGER CHECK (threat_intel_score >= 0 AND threat_intel_score <= 100),
    
    -- Results
    overall_score INTEGER CHECK (overall_score >= 0 AND overall_score <= 100),
    criticality_level criticality_level,
    recommendations TEXT[],
    
    -- Workflow
    status evaluation_status DEFAULT 'in_progress',
    assessed_by UUID,
    assessed_at TIMESTAMP WITH TIME ZONE,
    approved_by UUID,
    approved_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on supplier_assessments
ALTER TABLE public.supplier_assessments ENABLE ROW LEVEL SECURITY;

-- RLS policies for supplier_assessments
CREATE POLICY "Consultants can view assessments of their suppliers"
ON public.supplier_assessments
FOR SELECT
USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create assessments for their suppliers"
ON public.supplier_assessments
FOR INSERT
WITH CHECK (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can update assessments of their suppliers"
ON public.supplier_assessments
FOR UPDATE
USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can delete assessments of their suppliers"
ON public.supplier_assessments
FOR DELETE
USING (public.user_owns_supplier(supplier_id));

-- Create questionnaire_responses table
CREATE TABLE public.questionnaire_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID REFERENCES public.suppliers(id) ON DELETE CASCADE NOT NULL,
    assessment_id UUID REFERENCES public.supplier_assessments(id) ON DELETE CASCADE,
    questionnaire_type TEXT NOT NULL CHECK (questionnaire_type IN ('onboarding', 'complementary', 'it_security', 'non_it_operational')),
    responses JSONB NOT NULL,
    submitted_by TEXT, -- email of supplier contact
    submitted_at TIMESTAMP WITH TIME ZONE,
    status TEXT CHECK (status IN ('pending', 'in_progress', 'completed', 'expired')) DEFAULT 'pending',
    token TEXT UNIQUE, -- for external access
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on questionnaire_responses
ALTER TABLE public.questionnaire_responses ENABLE ROW LEVEL SECURITY;

-- RLS policies for questionnaire_responses
CREATE POLICY "Consultants can view questionnaire responses of their suppliers"
ON public.questionnaire_responses
FOR SELECT
USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create questionnaire responses for their suppliers"
ON public.questionnaire_responses
FOR INSERT
WITH CHECK (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can update questionnaire responses of their suppliers"
ON public.questionnaire_responses
FOR UPDATE
USING (public.user_owns_supplier(supplier_id));

-- Create rejected_suppliers table
CREATE TABLE public.rejected_suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
    supplier_name TEXT NOT NULL,
    rejection_reason TEXT,
    criticality_level criticality_level,
    assessment_summary JSONB,
    rejected_by UUID,
    rejected_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on rejected_suppliers
ALTER TABLE public.rejected_suppliers ENABLE ROW LEVEL SECURITY;

-- RLS policies for rejected_suppliers
CREATE POLICY "Consultants can view rejected suppliers of their clients"
ON public.rejected_suppliers
FOR SELECT
USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can create rejected suppliers for their clients"
ON public.rejected_suppliers
FOR INSERT
WITH CHECK (public.user_owns_client(client_id));

-- Create triggers for updated_at
CREATE TRIGGER update_clients_updated_at
BEFORE UPDATE ON public.clients
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_suppliers_updated_at
BEFORE UPDATE ON public.suppliers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_supplier_assessments_updated_at
BEFORE UPDATE ON public.supplier_assessments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_questionnaire_responses_updated_at
BEFORE UPDATE ON public.questionnaire_responses
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-assign consultant role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'consultant');
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_role
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user_role();