-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 2: All Tables (dependency-ordered for clean execution)
-- ============================================================================

-- ─── 1. profiles ────────────────────────────────────────────────────────────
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

-- ─── 2. user_roles ──────────────────────────────────────────────────────────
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

-- ─── 3. user_settings ──────────────────────────────────────────────────────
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

-- ─── 4. notifications ──────────────────────────────────────────────────────
CREATE TABLE public.notifications (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    message    TEXT NOT NULL,
    is_read    BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ─── 5. clients ────────────────────────────────────────────────────────────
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

-- ─── 6. suppliers ──────────────────────────────────────────────────────────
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

-- ─── 7. supplier_intelligence ──────────────────────────────────────────────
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

-- ─── 8. supplier_assessments ───────────────────────────────────────────────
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

-- ─── 9. tprm_evaluations ──────────────────────────────────────────────────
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

-- ─── 10. questionnaire_responses ───────────────────────────────────────────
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

-- ─── 11. rejected_suppliers ────────────────────────────────────────────────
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

-- ─── 12. evaluations (legacy) ──────────────────────────────────────────────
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

-- ─── 13. sanctions_watchlist ───────────────────────────────────────────────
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

-- ─── 14. screening_results ────────────────────────────────────────────────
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

-- ─── 15. adverse_media ────────────────────────────────────────────────────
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

-- ─── 16. supplier_intelligence_cache ──────────────────────────────────────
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

-- ─── 17. activity_logs ────────────────────────────────────────────────────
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

-- ─── 18. admin_announcements ──────────────────────────────────────────────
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

-- ─── 19. client_requests ──────────────────────────────────────────────────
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

-- ─── 20. support_tickets ──────────────────────────────────────────────────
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
