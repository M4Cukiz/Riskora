-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 3: Indexes
-- ============================================================================

-- ─── sanctions_watchlist indexes ────────────────────────────────────────────
CREATE INDEX idx_sanctions_name_normalized ON public.sanctions_watchlist USING gin(name_normalized gin_trgm_ops);
CREATE INDEX idx_sanctions_name            ON public.sanctions_watchlist(name);
CREATE INDEX idx_sanctions_source          ON public.sanctions_watchlist(source);
CREATE INDEX idx_sanctions_program         ON public.sanctions_watchlist(program);
CREATE INDEX idx_sanctions_country         ON public.sanctions_watchlist(country);
CREATE INDEX idx_sanctions_list_type       ON public.sanctions_watchlist(list_type);

-- ─── screening_results indexes ─────────────────────────────────────────────
CREATE INDEX idx_screening_entity      ON public.screening_results(entity_id, entity_type);
CREATE INDEX idx_screening_date        ON public.screening_results(screening_date DESC);
CREATE INDEX idx_screening_match_found ON public.screening_results(match_found);
CREATE INDEX idx_screening_reviewed    ON public.screening_results(reviewed);

-- ─── adverse_media indexes ─────────────────────────────────────────────────
CREATE INDEX idx_adverse_media_entity   ON public.adverse_media(entity_id, entity_type);
CREATE INDEX idx_adverse_media_resolved ON public.adverse_media(resolved);

-- ─── supplier_intelligence_cache indexes ───────────────────────────────────
CREATE INDEX idx_supplier_cache_name_normalized ON public.supplier_intelligence_cache(company_name_normalized);
CREATE INDEX idx_supplier_cache_industry        ON public.supplier_intelligence_cache(industry);
CREATE INDEX idx_supplier_cache_country         ON public.supplier_intelligence_cache(country);

-- ─── activity_logs indexes ─────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS activity_logs_user_id_idx     ON public.activity_logs(user_id);
CREATE INDEX IF NOT EXISTS activity_logs_action_idx      ON public.activity_logs(action);
CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx  ON public.activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_entity_type_idx ON public.activity_logs(entity_type);

-- ─── admin_announcements indexes ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS admin_announcements_created_at_idx ON public.admin_announcements(created_at DESC);
