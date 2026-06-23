-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 4: Functions (helpers, RPCs, trigger functions)
-- ============================================================================

-- ═══════════════════════════════════════════════════════════════════════════
-- A. UTILITY / HELPER FUNCTIONS
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── updated_at trigger function ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ─── Alternative updated_at (used by tprm_evaluations) ────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- ─── Auto-create profile on signup ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (user_id, email, full_name)
    VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ─── Auto-assign consultant role on signup ─────────────────────────────────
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

-- ═══════════════════════════════════════════════════════════════════════════
-- B. ROLE / OWNERSHIP CHECK FUNCTIONS (used by RLS policies)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Check if user has a specific role ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- ─── Check if user owns a client ───────────────────────────────────────────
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

-- ─── Check if user owns a supplier ─────────────────────────────────────────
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

-- ═══════════════════════════════════════════════════════════════════════════
-- C. SCENARIO-BASED PERMISSION FUNCTIONS
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- D. SANCTIONS / SCREENING FUNCTIONS
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Normalize names for matching ──────────────────────────────────────────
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

-- ─── Normalize company names (for intelligence cache) ─────────────────────
CREATE OR REPLACE FUNCTION public.normalize_company_name(name TEXT)
RETURNS TEXT AS $$
BEGIN
  RETURN lower(trim(
    regexp_replace(
      regexp_replace(name, '\s+', ' ', 'g'),
      '[^a-zA-Z0-9àâäéèêëïîôùûüÿçœæ\s]', '', 'g'
    )
  ));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ─── Fuzzy match against sanctions watchlist ───────────────────────────────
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

-- ─── Log screening activity ───────────────────────────────────────────────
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

-- ═══════════════════════════════════════════════════════════════════════════
-- E. INTELLIGENCE CACHE RPC FUNCTIONS
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- F. PUBLIC QUESTIONNAIRE RPC FUNCTIONS
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- G. CLIENT REQUEST TRACKING RPC
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- H. ADMIN NOTIFICATION TRIGGER FUNCTION
-- ═══════════════════════════════════════════════════════════════════════════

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
