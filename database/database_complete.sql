-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 1: Extensions, Enums
-- ============================================================================
-- Target: Supabase (PostgreSQL 15+)
-- Run order: 01 â†’ 02 â†’ 03 â†’ 04 â†’ 05 â†’ 06 â†’ 07
-- ============================================================================

-- â”€â”€â”€ Extensions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE EXTENSION IF NOT EXISTS pg_trgm;  -- Fuzzy text matching for sanctions screening

-- â”€â”€â”€ Custom Enum Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TYPE public.criticality_level AS ENUM ('very_high', 'high', 'medium', 'low');
CREATE TYPE public.evaluation_status AS ENUM ('in_progress', 'completed', 'pending_questionnaire', 'approved', 'rejected', 'escalated');
CREATE TYPE public.supplier_type     AS ENUM ('new', 'existing');
CREATE TYPE public.app_role          AS ENUM ('admin', 'consultant', 'client');
-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 2: All Tables (dependency-ordered for clean execution)
-- ============================================================================

-- â”€â”€â”€ 1. profiles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.profiles (
    id         UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id    UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name  TEXT,
    email      TEXT,
    is_active  BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON COLUMN public.profiles.is_active IS
  'Soft-delete flag. false = account deactivated by admin; user data is preserved.';

-- â”€â”€â”€ 2. user_roles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.user_roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role        public.app_role NOT NULL,
    notes       TEXT,
    assigned_at TIMESTAMPTZ DEFAULT now(),
    assigned_by UUID REFERENCES auth.users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

-- Enforce single role per user
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_user_id_unique_idx
  ON public.user_roles(user_id);

-- â”€â”€â”€ 3. user_settings â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.user_settings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    smtp_host       TEXT DEFAULT 'smtp.gmail.com',
    smtp_port       INTEGER DEFAULT 587,
    smtp_username   TEXT,
    smtp_password   TEXT,
    smtp_from_email TEXT,
    smtp_secure     BOOLEAN DEFAULT false,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(user_id)
);

-- â”€â”€â”€ 4. notifications â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.notifications (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    message    TEXT NOT NULL,
    is_read    BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- â”€â”€â”€ 5. clients â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.clients (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultant_id           UUID NOT NULL,
    name                    TEXT NOT NULL,
    industry                TEXT,
    size                    TEXT CHECK (size IN ('startup', 'pme', 'eti', 'grande_entreprise')),
    country                 TEXT DEFAULT 'France',
    logo_url                TEXT,
    contact_name            TEXT,
    contact_email           TEXT,
    notes                   TEXT,
    service_scenario        TEXT DEFAULT 'assisted' CHECK (service_scenario IN ('full_managed', 'assisted')),
    assigned_consultant_id  UUID REFERENCES auth.users(id),
    auth_user_id            UUID REFERENCES auth.users(id),
    max_evaluations         INTEGER DEFAULT 10,
    onboarding_completed    BOOLEAN DEFAULT false,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 6. suppliers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.suppliers (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id               UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    name                    TEXT NOT NULL,
    website                 TEXT,
    linkedin_url            TEXT,
    industry                TEXT,
    country                 TEXT DEFAULT 'France',
    size                    TEXT CHECK (size IN ('startup', 'pme', 'eti', 'grande_entreprise')),
    supplier_type           public.supplier_type NOT NULL DEFAULT 'new',
    status                  TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'under_review')),
    is_it_supplier          BOOLEAN,
    non_it_category         TEXT CHECK (non_it_category IN ('logistics', 'equipment', 'services', 'other')),
    contact_name            TEXT,
    contact_email           TEXT,
    last_questionnaire_date TIMESTAMPTZ,
    notes                   TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 7. supplier_intelligence â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.supplier_intelligence (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id      UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    source           TEXT NOT NULL,
    data_type        TEXT NOT NULL,
    title            TEXT,
    content          TEXT,
    confidence_score NUMERIC(3,2) CHECK (confidence_score >= 0 AND confidence_score <= 1),
    collected_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at       TIMESTAMPTZ,
    metadata         JSONB
);

-- â”€â”€â”€ 8. supplier_assessments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.supplier_assessments (
    id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id                   UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    assessment_type               TEXT NOT NULL CHECK (assessment_type IN ('initial', 'renewal', 'scope_change')),
    -- IT-specific
    has_sensitive_data_access     BOOLEAN,
    has_critical_system_access    BOOLEAN,
    has_iso27001                  BOOLEAN,
    has_soc2                      BOOLEAN,
    vulnerability_management_score INTEGER CHECK (vulnerability_management_score >= 0 AND vulnerability_management_score <= 100),
    security_policy_score          INTEGER CHECK (security_policy_score >= 0 AND security_policy_score <= 100),
    access_management_score        INTEGER CHECK (access_management_score >= 0 AND access_management_score <= 100),
    encryption_score               INTEGER CHECK (encryption_score >= 0 AND encryption_score <= 100),
    -- Common
    business_criticality TEXT CHECK (business_criticality IN ('very_high', 'high', 'medium', 'low')),
    dependency_level     TEXT CHECK (dependency_level IN ('mono_supplier', 'strong', 'medium', 'low')),
    subcontractor_visibility TEXT CHECK (subcontractor_visibility IN ('known', 'partial', 'unknown')),
    -- Non-IT specific
    continuity_score      INTEGER CHECK (continuity_score >= 0 AND continuity_score <= 100),
    insurance_score       INTEGER CHECK (insurance_score >= 0 AND insurance_score <= 100),
    quality_score         INTEGER CHECK (quality_score >= 0 AND quality_score <= 100),
    delivery_score        INTEGER CHECK (delivery_score >= 0 AND delivery_score <= 100),
    compliance_score      INTEGER CHECK (compliance_score >= 0 AND compliance_score <= 100),
    reference_score       INTEGER CHECK (reference_score >= 0 AND reference_score <= 100),
    expertise_score       INTEGER CHECK (expertise_score >= 0 AND expertise_score <= 100),
    confidentiality_score INTEGER CHECK (confidentiality_score >= 0 AND confidentiality_score <= 100),
    -- Attack surface & threat intel
    attack_surface_score INTEGER CHECK (attack_surface_score >= 0 AND attack_surface_score <= 100),
    threat_intel_score   INTEGER CHECK (threat_intel_score >= 0 AND threat_intel_score <= 100),
    -- Results
    overall_score     INTEGER CHECK (overall_score >= 0 AND overall_score <= 100),
    criticality_level public.criticality_level,
    recommendations   TEXT[],
    -- Workflow
    status       public.evaluation_status DEFAULT 'in_progress',
    assessed_by  UUID,
    assessed_at  TIMESTAMPTZ,
    approved_by  UUID,
    approved_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 9. tprm_evaluations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.tprm_evaluations (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id       UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    client_id         UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    evaluator_id      UUID NOT NULL,
    current_step      TEXT NOT NULL DEFAULT 'service-selection',
    evaluation_data   JSONB NOT NULL DEFAULT '{}',
    status            TEXT NOT NULL DEFAULT 'in_progress'
                      CHECK (status IN ('in_progress', 'pending_questionnaire', 'completed', 'approved', 'rejected')),
    overall_score     NUMERIC(5,2),
    criticality_level TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Only one active evaluation per supplier
CREATE UNIQUE INDEX IF NOT EXISTS tprm_evaluations_supplier_active_idx
  ON public.tprm_evaluations(supplier_id)
  WHERE status NOT IN ('completed', 'approved', 'rejected');

-- â”€â”€â”€ 10. questionnaire_responses â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.questionnaire_responses (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id         UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    assessment_id       UUID REFERENCES public.supplier_assessments(id) ON DELETE CASCADE,
    questionnaire_type  TEXT NOT NULL CHECK (questionnaire_type IN ('onboarding', 'complementary', 'it_security', 'non_it_operational')),
    responses           JSONB NOT NULL,
    submitted_by        TEXT,
    submitted_at        TIMESTAMPTZ,
    status              TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'expired')),
    token               TEXT UNIQUE,
    expires_at          TIMESTAMPTZ,
    supplier_sector     TEXT,
    supplier_scenario   TEXT,
    service_type        TEXT,
    tprm_evaluation_id  UUID REFERENCES public.tprm_evaluations(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS questionnaire_responses_token_idx
  ON public.questionnaire_responses(token) WHERE token IS NOT NULL;

-- â”€â”€â”€ 11. rejected_suppliers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.rejected_suppliers (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id          UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    supplier_name      TEXT NOT NULL,
    rejection_reason   TEXT,
    criticality_level  public.criticality_level,
    assessment_summary JSONB,
    rejected_by        UUID,
    rejected_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 12. evaluations (legacy) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.evaluations (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                  UUID NOT NULL,
    supplier_name            TEXT NOT NULL,
    supplier_type            public.supplier_type NOT NULL,
    is_it_service            BOOLEAN,
    business_criticality     TEXT,
    data_access_level        TEXT,
    dependency_level         TEXT,
    subcontractor_visibility TEXT,
    criticality_level        public.criticality_level,
    status                   public.evaluation_status NOT NULL DEFAULT 'in_progress',
    recommendations          TEXT[],
    notes                    TEXT,
    has_recent_questionnaire BOOLEAN DEFAULT false,
    is_similar_service       BOOLEAN,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 13. sanctions_watchlist â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.sanctions_watchlist (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source          TEXT NOT NULL,
    list_type       TEXT NOT NULL,
    name            TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    country         TEXT,
    entity_type     TEXT,
    program         TEXT,
    raw_id          TEXT,
    metadata        JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 14. screening_results â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.screening_results (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_id       UUID NOT NULL,
    entity_type     TEXT NOT NULL,
    entity_name     TEXT NOT NULL,
    screened_by     UUID REFERENCES auth.users(id),
    screening_date  TIMESTAMPTZ NOT NULL DEFAULT now(),
    match_found     BOOLEAN NOT NULL DEFAULT false,
    risk_level      TEXT,
    matches         JSONB,
    false_positive  BOOLEAN DEFAULT false,
    reviewed        BOOLEAN DEFAULT false,
    reviewed_by     UUID REFERENCES auth.users(id),
    reviewed_at     TIMESTAMPTZ,
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 15. adverse_media â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.adverse_media (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_id    UUID NOT NULL,
    entity_type  TEXT NOT NULL,
    entity_name  TEXT NOT NULL,
    source_url   TEXT,
    headline     TEXT NOT NULL,
    content      TEXT,
    severity     TEXT,
    published_at TIMESTAMPTZ,
    detected_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved     BOOLEAN DEFAULT false,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 16. supplier_intelligence_cache â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.supplier_intelligence_cache (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name             TEXT NOT NULL,
    company_name_normalized  TEXT NOT NULL,
    website                  TEXT,
    linkedin_url             TEXT,
    description              TEXT,
    founded                  TEXT,
    headquarters             TEXT,
    employees                TEXT,
    industry                 TEXT,
    country                  TEXT,
    crawl_results            JSONB DEFAULT '[]'::jsonb,
    source                   TEXT DEFAULT 'serpapi',
    confidence_score         NUMERIC(3,2) DEFAULT 0.8,
    search_count             INTEGER DEFAULT 1,
    last_searched_at         TIMESTAMPTZ DEFAULT now(),
    last_searched_by         UUID REFERENCES auth.users(id),
    is_it_supplier           BOOLEAN,
    created_at               TIMESTAMPTZ DEFAULT now(),
    updated_at               TIMESTAMPTZ DEFAULT now(),
    expires_at               TIMESTAMPTZ DEFAULT (now() + INTERVAL '90 days'),
    CONSTRAINT unique_company_name UNIQUE (company_name_normalized)
);

COMMENT ON TABLE public.supplier_intelligence_cache IS
  'Cached intelligence about suppliers gathered from web searches. Shared across all consultants to build a knowledge base and reduce API calls.';
COMMENT ON COLUMN public.supplier_intelligence_cache.is_it_supplier IS
  'Automatically determined if supplier is an IT/Technology company (true), Non-IT company (false), or unknown (null)';

-- â”€â”€â”€ 17. activity_logs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.activity_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email  TEXT,
    action      TEXT NOT NULL,
    entity_type TEXT,
    entity_id   TEXT,
    entity_name TEXT,
    details     JSONB DEFAULT '{}',
    ip_address  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.activity_logs IS
  'Audit trail of all significant actions performed in the Riskora application.';

-- â”€â”€â”€ 18. admin_announcements â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.admin_announcements (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    admin_email TEXT,
    title       TEXT NOT NULL,
    message     TEXT NOT NULL,
    type        TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'warning', 'critical', 'success')),
    target_role TEXT DEFAULT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at  TIMESTAMPTZ DEFAULT NULL
);

COMMENT ON TABLE public.admin_announcements IS
  'Admin-to-user real-time broadcast announcements. Realtime-enabled.';

-- â”€â”€â”€ 19. client_requests â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.client_requests (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_name     TEXT NOT NULL,
    contact_name          TEXT NOT NULL,
    contact_email         TEXT NOT NULL,
    service_type          TEXT NOT NULL,
    estimated_suppliers   INTEGER,
    additional_notes      TEXT,
    status                TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'under_review', 'approved', 'rejected')),
    selected_tier         VARCHAR(50),
    requested_evaluations INTEGER,
    tracking_token        UUID DEFAULT gen_random_uuid(),
    rejection_reason      TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- â”€â”€â”€ 20. support_tickets â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE public.support_tickets (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID REFERENCES auth.users(id),
    user_email     TEXT,
    subject        TEXT NOT NULL,
    category       TEXT NOT NULL CHECK (category IN ('bug', 'feature', 'access', 'question', 'other')),
    priority       TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    description    TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    admin_response TEXT,
    created_at     TIMESTAMPTZ DEFAULT now(),
    updated_at     TIMESTAMPTZ DEFAULT now()
);
-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 3: Indexes
-- ============================================================================

-- â”€â”€â”€ sanctions_watchlist indexes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE INDEX idx_sanctions_name_normalized ON public.sanctions_watchlist USING gin(name_normalized gin_trgm_ops);
CREATE INDEX idx_sanctions_name            ON public.sanctions_watchlist(name);
CREATE INDEX idx_sanctions_source          ON public.sanctions_watchlist(source);
CREATE INDEX idx_sanctions_program         ON public.sanctions_watchlist(program);
CREATE INDEX idx_sanctions_country         ON public.sanctions_watchlist(country);
CREATE INDEX idx_sanctions_list_type       ON public.sanctions_watchlist(list_type);

-- â”€â”€â”€ screening_results indexes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE INDEX idx_screening_entity      ON public.screening_results(entity_id, entity_type);
CREATE INDEX idx_screening_date        ON public.screening_results(screening_date DESC);
CREATE INDEX idx_screening_match_found ON public.screening_results(match_found);
CREATE INDEX idx_screening_reviewed    ON public.screening_results(reviewed);

-- â”€â”€â”€ adverse_media indexes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE INDEX idx_adverse_media_entity   ON public.adverse_media(entity_id, entity_type);
CREATE INDEX idx_adverse_media_resolved ON public.adverse_media(resolved);

-- â”€â”€â”€ supplier_intelligence_cache indexes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE INDEX idx_supplier_cache_name_normalized ON public.supplier_intelligence_cache(company_name_normalized);
CREATE INDEX idx_supplier_cache_industry        ON public.supplier_intelligence_cache(industry);
CREATE INDEX idx_supplier_cache_country         ON public.supplier_intelligence_cache(country);

-- â”€â”€â”€ activity_logs indexes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE INDEX IF NOT EXISTS activity_logs_user_id_idx     ON public.activity_logs(user_id);
CREATE INDEX IF NOT EXISTS activity_logs_action_idx      ON public.activity_logs(action);
CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx  ON public.activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_entity_type_idx ON public.activity_logs(entity_type);

-- â”€â”€â”€ admin_announcements indexes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE INDEX IF NOT EXISTS admin_announcements_created_at_idx ON public.admin_announcements(created_at DESC);
-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 4: Functions (helpers, RPCs, trigger functions)
-- ============================================================================

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- A. UTILITY / HELPER FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€ updated_at trigger function â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- â”€â”€â”€ Alternative updated_at (used by tprm_evaluations) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- â”€â”€â”€ Auto-create profile on signup â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (user_id, email, full_name)
    VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- â”€â”€â”€ Auto-assign consultant role on signup â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- B. ROLE / OWNERSHIP CHECK FUNCTIONS (used by RLS policies)
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€ Check if user has a specific role â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- â”€â”€â”€ Check if user owns a client â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.user_owns_client(_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clients
    WHERE id = _client_id
      AND (
        consultant_id = auth.uid()
        OR assigned_consultant_id = auth.uid()
        OR auth_user_id = auth.uid()
      )
  )
$$;

-- â”€â”€â”€ Check if user owns a supplier â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.user_owns_supplier(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.suppliers s
    JOIN public.clients c ON s.client_id = c.id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR c.auth_user_id = auth.uid()
      )
  )
$$;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- C. SCENARIO-BASED PERMISSION FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE OR REPLACE FUNCTION public.can_manage_client_records(_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = _client_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') IN ('full_managed', 'assisted')
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_supplier_records(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.suppliers s
    JOIN public.clients c ON c.id = s.client_id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') IN ('full_managed', 'assisted')
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_assessment_records(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.suppliers s
    JOIN public.clients c ON c.id = s.client_id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') = 'full_managed'
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_delete_supplier_record(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.suppliers s
    JOIN public.clients c ON c.id = s.client_id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') = 'assisted'
          AND NOT EXISTS (
            SELECT 1 FROM public.supplier_assessments sa
            WHERE sa.supplier_id = s.id
              AND sa.status::text IN ('completed', 'approved', 'rejected', 'escalated')
          )
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_delete_assessment_record(_assessment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.supplier_assessments sa
    JOIN public.suppliers s ON s.id = sa.supplier_id
    JOIN public.clients c ON c.id = s.client_id
    WHERE sa.id = _assessment_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR (
          c.auth_user_id = auth.uid()
          AND COALESCE(c.service_scenario, 'assisted') = 'assisted'
          AND sa.status::text NOT IN ('completed', 'approved', 'rejected', 'escalated')
        )
      )
  )
$$;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- D. SANCTIONS / SCREENING FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€ Normalize names for matching â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.normalize_name(input_name TEXT)
RETURNS TEXT AS $$
BEGIN
    RETURN regexp_replace(
        regexp_replace(
            regexp_replace(
                lower(trim(input_name)),
                '[,.\-]', ' ', 'g'
            ),
            '\s+', ' ', 'g'
        ),
        '(inc|ltd|llc|corp|corporation|limited|gmbh|s\.?a\.?|co\.?)', '', 'gi'
    );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- â”€â”€â”€ Normalize company names (for intelligence cache) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.normalize_company_name(name TEXT)
RETURNS TEXT AS $$
BEGIN
  RETURN lower(trim(
    regexp_replace(
      regexp_replace(name, '\s+', ' ', 'g'),
      '[^a-zA-Z0-9Ã Ã¢Ã¤Ã©Ã¨ÃªÃ«Ã¯Ã®Ã´Ã¹Ã»Ã¼Ã¿Ã§Å“Ã¦\s]', '', 'g'
    )
  ));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- â”€â”€â”€ Fuzzy match against sanctions watchlist â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.fuzzy_match_sanctions(
    search_name TEXT,
    threshold REAL DEFAULT 0.3
)
RETURNS TABLE (
    id UUID, name TEXT, name_normalized TEXT, source TEXT,
    list_type TEXT, program TEXT, country TEXT, entity_type TEXT,
    similarity_score REAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT sw.id, sw.name, sw.name_normalized, sw.source,
           sw.list_type, sw.program, sw.country, sw.entity_type,
           similarity(sw.name_normalized, lower(search_name)) as sim_score
    FROM public.sanctions_watchlist sw
    WHERE similarity(sw.name_normalized, lower(search_name)) > threshold
    ORDER BY sim_score DESC
    LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- â”€â”€â”€ Log screening activity â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.log_screening(
    p_entity_id UUID, p_entity_type TEXT, p_entity_name TEXT,
    p_matches JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID AS $$
DECLARE
    v_screening_id UUID;
    v_match_found BOOLEAN;
    v_risk_level TEXT;
BEGIN
    v_match_found := jsonb_array_length(p_matches) > 0;
    IF v_match_found THEN
        IF p_matches::text ~* '(SDGT|NPWMD|Al-Qaida|DPRK|IRAN)' THEN
            v_risk_level := 'critical';
        ELSIF p_matches::text ~* '(RUSSIA-EO14024|GLOMAG|TCO)' THEN
            v_risk_level := 'high';
        ELSE
            v_risk_level := 'medium';
        END IF;
    ELSE
        v_risk_level := 'clear';
    END IF;

    INSERT INTO public.screening_results (
        entity_id, entity_type, entity_name, screened_by,
        match_found, risk_level, matches
    ) VALUES (
        p_entity_id, p_entity_type, p_entity_name, auth.uid(),
        v_match_found, v_risk_level, p_matches
    )
    RETURNING id INTO v_screening_id;
    RETURN v_screening_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- E. INTELLIGENCE CACHE RPC FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE OR REPLACE FUNCTION public.get_cached_intelligence(p_normalized_name TEXT)
RETURNS TABLE (
  id UUID, company_name TEXT, company_name_normalized TEXT,
  website TEXT, linkedin_url TEXT, description TEXT, founded TEXT,
  headquarters TEXT, employees TEXT, industry TEXT, country TEXT,
  crawl_results JSONB, source TEXT, search_count INTEGER,
  last_searched_at TIMESTAMPTZ, last_searched_by UUID,
  expires_at TIMESTAMPTZ, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT c.id, c.company_name, c.company_name_normalized, c.website,
         c.linkedin_url, c.description, c.founded, c.headquarters,
         c.employees, c.industry, c.country, c.crawl_results,
         c.source, c.search_count, c.last_searched_at,
         c.last_searched_by, c.expires_at, c.created_at, c.updated_at
  FROM supplier_intelligence_cache c
  WHERE c.company_name_normalized = p_normalized_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.increment_cache_search_count(p_cache_id UUID, p_user_id UUID DEFAULT NULL)
RETURNS VOID AS $$
BEGIN
  UPDATE supplier_intelligence_cache
  SET search_count = search_count + 1,
      last_searched_at = now(),
      last_searched_by = COALESCE(p_user_id, last_searched_by)
  WHERE id = p_cache_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.upsert_intelligence_cache(
  p_company_name TEXT, p_company_name_normalized TEXT,
  p_website TEXT DEFAULT NULL, p_linkedin_url TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL, p_founded TEXT DEFAULT NULL,
  p_headquarters TEXT DEFAULT NULL, p_employees TEXT DEFAULT NULL,
  p_industry TEXT DEFAULT NULL, p_country TEXT DEFAULT NULL,
  p_is_it_supplier BOOLEAN DEFAULT NULL,
  p_crawl_results JSONB DEFAULT '[]'::jsonb,
  p_source TEXT DEFAULT 'research',
  p_last_searched_by UUID DEFAULT NULL,
  p_expires_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '90 days')
) RETURNS void AS $$
BEGIN
  INSERT INTO supplier_intelligence_cache (
    company_name, company_name_normalized, website, linkedin_url,
    description, founded, headquarters, employees, industry, country,
    is_it_supplier, crawl_results, source, last_searched_by, expires_at
  ) VALUES (
    p_company_name, p_company_name_normalized, p_website, p_linkedin_url,
    p_description, p_founded, p_headquarters, p_employees, p_industry,
    p_country, p_is_it_supplier, p_crawl_results, p_source,
    p_last_searched_by, p_expires_at
  )
  ON CONFLICT (company_name_normalized) DO UPDATE SET
    website = COALESCE(EXCLUDED.website, supplier_intelligence_cache.website),
    linkedin_url = COALESCE(EXCLUDED.linkedin_url, supplier_intelligence_cache.linkedin_url),
    description = COALESCE(EXCLUDED.description, supplier_intelligence_cache.description),
    founded = COALESCE(EXCLUDED.founded, supplier_intelligence_cache.founded),
    headquarters = COALESCE(EXCLUDED.headquarters, supplier_intelligence_cache.headquarters),
    employees = COALESCE(EXCLUDED.employees, supplier_intelligence_cache.employees),
    industry = COALESCE(EXCLUDED.industry, supplier_intelligence_cache.industry),
    country = COALESCE(EXCLUDED.country, supplier_intelligence_cache.country),
    is_it_supplier = COALESCE(EXCLUDED.is_it_supplier, supplier_intelligence_cache.is_it_supplier),
    crawl_results = COALESCE(EXCLUDED.crawl_results, supplier_intelligence_cache.crawl_results),
    source = EXCLUDED.source,
    last_searched_by = COALESCE(EXCLUDED.last_searched_by, supplier_intelligence_cache.last_searched_by),
    expires_at = EXCLUDED.expires_at,
    search_count = supplier_intelligence_cache.search_count + 1,
    last_searched_at = now()
  WHERE supplier_intelligence_cache.expires_at > now();
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.search_cached_companies(p_query TEXT, p_limit INTEGER DEFAULT 5)
RETURNS TABLE (company_name TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT c.company_name FROM supplier_intelligence_cache c
  WHERE c.company_name_normalized ILIKE p_query
    AND c.expires_at > now()
  ORDER BY c.search_count DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- F. PUBLIC QUESTIONNAIRE RPC FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE OR REPLACE FUNCTION public.get_public_questionnaire(p_token TEXT)
RETURNS TABLE (
  id UUID, supplier_id UUID, supplier_sector TEXT, supplier_scenario TEXT,
  service_type TEXT, responses JSONB, status TEXT, expires_at TIMESTAMPTZ,
  supplier_name TEXT, supplier_contact_name TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN RETURN; END IF;
  RETURN QUERY
  SELECT qr.id, qr.supplier_id, qr.supplier_sector, qr.supplier_scenario,
         qr.service_type, qr.responses, qr.status, qr.expires_at,
         s.name AS supplier_name, s.contact_name AS supplier_contact_name
  FROM public.questionnaire_responses qr
  LEFT JOIN public.suppliers s ON s.id = qr.supplier_id
  WHERE qr.token = p_token
    AND (qr.expires_at IS NULL OR qr.expires_at > now())
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_public_questionnaire_progress(p_token TEXT, p_responses JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE updated_count INTEGER;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN RETURN FALSE; END IF;
  UPDATE public.questionnaire_responses qr
  SET responses = COALESCE(p_responses, '{}'::jsonb), updated_at = now()
  WHERE qr.token = p_token
    AND (qr.expires_at IS NULL OR qr.expires_at > now())
    AND qr.status <> 'completed';
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_public_questionnaire(p_token TEXT, p_responses JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE updated_count INTEGER;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN RETURN FALSE; END IF;
  UPDATE public.questionnaire_responses qr
  SET responses = COALESCE(p_responses, '{}'::jsonb),
      status = 'completed', submitted_at = now(), updated_at = now()
  WHERE qr.token = p_token
    AND (qr.expires_at IS NULL OR qr.expires_at > now())
    AND qr.status <> 'completed';
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- G. CLIENT REQUEST TRACKING RPC
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE OR REPLACE FUNCTION public.get_client_request_tracking(p_tracking_token text)
RETURNS TABLE (
  organization_name text, status text, selected_tier text,
  rejection_reason text, consultant_name text,
  created_at timestamptz, updated_at timestamptz
)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public
AS $$
  SELECT
    cr.organization_name, cr.status::text, cr.selected_tier, cr.rejection_reason,
    CASE
      WHEN cr.status = 'approved' THEN (
        SELECT p.full_name FROM public.clients c
        JOIN public.profiles p ON p.user_id = c.consultant_id
        WHERE lower(c.contact_email) = lower(cr.contact_email) LIMIT 1
      )
      ELSE null
    END as consultant_name,
    cr.created_at, cr.updated_at
  FROM public.client_requests cr
  WHERE cr.tracking_token = p_tracking_token::uuid
  LIMIT 1;
$$;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- H. ADMIN NOTIFICATION TRIGGER FUNCTION
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE OR REPLACE FUNCTION public.notify_admins_on_new_request()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    INSERT INTO public.notifications (user_id, title, message, is_read)
    SELECT ur.user_id,
           'Nouvelle demande client',
           'L''organisation ' || NEW.organization_name || ' a soumis une demande d''inscription.',
           false
    FROM public.user_roles ur WHERE ur.role = 'admin';
  END IF;
  RETURN NEW;
END;
$$;
-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 5: Triggers
-- ============================================================================

-- â”€â”€â”€ Auto-update timestamps â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_supplier_assessments_updated_at
  BEFORE UPDATE ON public.supplier_assessments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_questionnaire_responses_updated_at
  BEFORE UPDATE ON public.questionnaire_responses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_client_requests_updated_at
  BEFORE UPDATE ON public.client_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sanctions_watchlist_updated_at
  BEFORE UPDATE ON public.sanctions_watchlist
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trigger_update_supplier_cache_timestamp
  BEFORE UPDATE ON public.supplier_intelligence_cache
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER tprm_evaluations_updated_at
  BEFORE UPDATE ON public.tprm_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- â”€â”€â”€ Auth event triggers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- â”€â”€â”€ Admin notification trigger â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TRIGGER on_client_request_inserted
  AFTER INSERT ON public.client_requests
  FOR EACH ROW EXECUTE PROCEDURE public.notify_admins_on_new_request();
-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 6: Row Level Security (RLS) Policies
-- ============================================================================

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ENABLE RLS ON ALL TABLES
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

ALTER TABLE public.profiles                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_intelligence      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_assessments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tprm_evaluations           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_responses    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rejected_suppliers         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sanctions_watchlist         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screening_results          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adverse_media              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_intelligence_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_announcements        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_requests            ENABLE ROW LEVEL SECURITY;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- PROFILES
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete profiles"
  ON public.profiles FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can deactivate users"
  ON public.profiles FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- USER_ROLES
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all roles"
  ON public.user_roles FOR ALL USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all roles"
  ON public.user_roles FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert roles"
  ON public.user_roles FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update roles"
  ON public.user_roles FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete roles"
  ON public.user_roles FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- USER_SETTINGS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view their own settings"
  ON public.user_settings FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own settings"
  ON public.user_settings FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own settings"
  ON public.user_settings FOR UPDATE USING (auth.uid() = user_id);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- NOTIFICATIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view their own notifications"
  ON public.notifications FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON public.notifications FOR UPDATE USING (auth.uid() = user_id);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- CLIENTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants can view their own clients"
  ON public.clients FOR SELECT USING (auth.uid() = consultant_id);

CREATE POLICY "Consultants can create their own clients"
  ON public.clients FOR INSERT WITH CHECK (auth.uid() = consultant_id);

CREATE POLICY "Consultants can update their own clients"
  ON public.clients FOR UPDATE USING (auth.uid() = consultant_id);

CREATE POLICY "Consultants can delete their own clients"
  ON public.clients FOR DELETE USING (auth.uid() = consultant_id);

CREATE POLICY "Clients can view their own record"
  ON public.clients FOR SELECT USING (auth.uid() = auth_user_id);

CREATE POLICY "Clients can update their own record"
  ON public.clients FOR UPDATE USING (auth.uid() = auth_user_id);

CREATE POLICY "Admins can view all clients"
  ON public.clients FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert clients"
  ON public.clients FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all clients"
  ON public.clients FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all clients"
  ON public.clients FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- SUPPLIERS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants can view suppliers of their clients"
  ON public.suppliers FOR SELECT USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can create suppliers for their clients"
  ON public.suppliers FOR INSERT WITH CHECK (public.can_manage_client_records(client_id));

CREATE POLICY "Consultants can update suppliers of their clients"
  ON public.suppliers FOR UPDATE
  USING (public.can_manage_supplier_records(id))
  WITH CHECK (public.can_manage_client_records(client_id));

CREATE POLICY "Consultants can delete suppliers of their clients"
  ON public.suppliers FOR DELETE USING (public.can_delete_supplier_record(id));

CREATE POLICY "Admins can view all suppliers"
  ON public.suppliers FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert suppliers"
  ON public.suppliers FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all suppliers"
  ON public.suppliers FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all suppliers"
  ON public.suppliers FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- SUPPLIER_INTELLIGENCE
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants can view intelligence of their suppliers"
  ON public.supplier_intelligence FOR SELECT USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create intelligence for their suppliers"
  ON public.supplier_intelligence FOR INSERT WITH CHECK (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can update intelligence of their suppliers"
  ON public.supplier_intelligence FOR UPDATE USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can delete intelligence of their suppliers"
  ON public.supplier_intelligence FOR DELETE USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Admins can view all intelligence"
  ON public.supplier_intelligence FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert intelligence"
  ON public.supplier_intelligence FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all intelligence"
  ON public.supplier_intelligence FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all intelligence"
  ON public.supplier_intelligence FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- SUPPLIER_ASSESSMENTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants can view assessments of their suppliers"
  ON public.supplier_assessments FOR SELECT USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create assessments for their suppliers"
  ON public.supplier_assessments FOR INSERT WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can update assessments of their suppliers"
  ON public.supplier_assessments FOR UPDATE
  USING (public.can_manage_assessment_records(supplier_id))
  WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can delete assessments of their suppliers"
  ON public.supplier_assessments FOR DELETE USING (public.can_delete_assessment_record(id));

CREATE POLICY "Admins can view all assessments"
  ON public.supplier_assessments FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert assessments"
  ON public.supplier_assessments FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all assessments"
  ON public.supplier_assessments FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all assessments"
  ON public.supplier_assessments FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- TPRM_EVALUATIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants manage own evaluations"
  ON public.tprm_evaluations FOR ALL
  USING (evaluator_id = auth.uid())
  WITH CHECK (evaluator_id = auth.uid());

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- QUESTIONNAIRE_RESPONSES
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants can view questionnaire responses of their suppliers"
  ON public.questionnaire_responses FOR SELECT USING (public.user_owns_supplier(supplier_id));

CREATE POLICY "Consultants can create questionnaire responses for their suppliers"
  ON public.questionnaire_responses FOR INSERT WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Consultants can update questionnaire responses of their suppliers"
  ON public.questionnaire_responses FOR UPDATE
  USING (public.can_manage_assessment_records(supplier_id))
  WITH CHECK (public.can_manage_assessment_records(supplier_id));

CREATE POLICY "Admins can view all questionnaire responses"
  ON public.questionnaire_responses FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert questionnaire responses"
  ON public.questionnaire_responses FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update all questionnaire responses"
  ON public.questionnaire_responses FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete all questionnaire responses"
  ON public.questionnaire_responses FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- REJECTED_SUPPLIERS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Consultants can view rejected suppliers of their clients"
  ON public.rejected_suppliers FOR SELECT USING (public.user_owns_client(client_id));

CREATE POLICY "Consultants can create rejected suppliers for their clients"
  ON public.rejected_suppliers FOR INSERT WITH CHECK (public.user_owns_client(client_id));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- EVALUATIONS (legacy)
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view their own evaluations"
  ON public.evaluations FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own evaluations"
  ON public.evaluations FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own evaluations"
  ON public.evaluations FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own evaluations"
  ON public.evaluations FOR DELETE USING (auth.uid() = user_id);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- SANCTIONS_WATCHLIST
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Authenticated users can view sanctions watchlist"
  ON public.sanctions_watchlist FOR SELECT TO authenticated USING (true);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- SCREENING_RESULTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view screening results for their clients"
  ON public.screening_results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      INNER JOIN public.clients c ON s.client_id = c.id
      WHERE (screening_results.entity_id = s.id AND screening_results.entity_type = 'supplier')
         OR (screening_results.entity_id = c.id AND screening_results.entity_type = 'client')
    )
  );

CREATE POLICY "Users can insert screening results"
  ON public.screening_results FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = screened_by);

CREATE POLICY "Users can update their screening results"
  ON public.screening_results FOR UPDATE TO authenticated
  USING (auth.uid() = screened_by OR auth.uid() = reviewed_by);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ADVERSE_MEDIA
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Users can view adverse media for their entities"
  ON public.adverse_media FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      INNER JOIN public.clients c ON s.client_id = c.id
      WHERE (adverse_media.entity_id = s.id AND adverse_media.entity_type = 'supplier')
         OR (adverse_media.entity_id = c.id AND adverse_media.entity_type = 'client')
    )
  );

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- SUPPLIER_INTELLIGENCE_CACHE
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "All users can read supplier cache"
  ON public.supplier_intelligence_cache FOR SELECT TO authenticated USING (true);

CREATE POLICY "All users can insert supplier cache"
  ON public.supplier_intelligence_cache FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "All users can update supplier cache"
  ON public.supplier_intelligence_cache FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ACTIVITY_LOGS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Admins can read all activity logs"
  ON public.activity_logs FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

CREATE POLICY "Authenticated users can insert activity logs"
  ON public.activity_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- ADMIN_ANNOUNCEMENTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Admins can insert announcements"
  ON public.admin_announcements FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

CREATE POLICY "Authenticated users can read announcements"
  ON public.admin_announcements FOR SELECT
  USING (auth.uid() IS NOT NULL AND (expires_at IS NULL OR expires_at > now()));

CREATE POLICY "Admins can delete announcements"
  ON public.admin_announcements FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- CLIENT_REQUESTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE POLICY "Public can submit client requests"
  ON public.client_requests FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can view all client requests"
  ON public.client_requests FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update client requests"
  ON public.client_requests FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));
-- ============================================================================
-- Riskora â€” Complete Database Schema
-- Part 7: Realtime, Storage, Grants
-- ============================================================================

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- A. REPLICA IDENTITY (required for Supabase Realtime UPDATE events)
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

ALTER TABLE public.suppliers              REPLICA IDENTITY FULL;
ALTER TABLE public.clients                REPLICA IDENTITY FULL;
ALTER TABLE public.supplier_assessments   REPLICA IDENTITY FULL;
ALTER TABLE public.activity_logs          REPLICA IDENTITY FULL;
ALTER TABLE public.tprm_evaluations       REPLICA IDENTITY FULL;
ALTER TABLE public.questionnaire_responses REPLICA IDENTITY FULL;
ALTER TABLE public.admin_announcements    REPLICA IDENTITY FULL;

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'support_tickets'
  ) THEN
    EXECUTE 'ALTER TABLE public.support_tickets REPLICA IDENTITY FULL';
  END IF;
END $$;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- B. ADD TABLES TO REALTIME PUBLICATION
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

DO $$
DECLARE
  _tables text[] := ARRAY[
    'suppliers', 'clients', 'supplier_assessments',
    'activity_logs', 'tprm_evaluations', 'questionnaire_responses',
    'admin_announcements'
  ];
  _t text;
BEGIN
  FOREACH _t IN ARRAY _tables LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public' AND tablename = _t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', _t);
    END IF;
  END LOOP;

  -- support_tickets only if the table exists
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'support_tickets'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public' AND tablename = 'support_tickets'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
  END IF;
END $$;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- C. STORAGE BUCKET: supplier-evidence
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'supplier-evidence',
  'supplier-evidence',
  false,
  26214400, -- 25 MB
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg', 'image/png', 'image/gif', 'image/webp'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies
CREATE POLICY "Suppliers can upload evidence files"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'supplier-evidence');

CREATE POLICY "Authenticated users can download evidence files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'supplier-evidence');

CREATE POLICY "Authenticated users can delete evidence files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'supplier-evidence');

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- D. GRANTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- Sanctions tables
GRANT SELECT ON public.sanctions_watchlist TO authenticated;
GRANT ALL    ON public.screening_results   TO authenticated;
GRANT ALL    ON public.adverse_media       TO authenticated;

-- Public RPC functions (callable without authentication)
REVOKE ALL ON FUNCTION public.get_public_questionnaire(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_public_questionnaire_progress(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_public_questionnaire(TEXT, JSONB) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_public_questionnaire(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_public_questionnaire_progress(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_public_questionnaire(TEXT, JSONB) TO anon, authenticated;

-- Client request tracking (public)
GRANT EXECUTE ON FUNCTION public.get_client_request_tracking(text) TO anon, authenticated;

-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- E. TABLE COMMENTS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

COMMENT ON TABLE public.suppliers IS
  'Supplier records â€“ Realtime enabled for live UI updates.';
COMMENT ON TABLE public.clients IS
  'Client records â€“ Realtime enabled for live UI updates.';
COMMENT ON TABLE public.activity_logs IS
  'Audit trail â€“ Realtime enabled so the admin log view updates live.';
