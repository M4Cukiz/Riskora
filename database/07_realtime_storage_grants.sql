-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 7: Realtime, Storage, Grants
-- ============================================================================

-- ═══════════════════════════════════════════════════════════════════════════
-- A. REPLICA IDENTITY (required for Supabase Realtime UPDATE events)
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- B. ADD TABLES TO REALTIME PUBLICATION
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- C. STORAGE BUCKET: supplier-evidence
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- D. GRANTS
-- ═══════════════════════════════════════════════════════════════════════════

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

-- ═══════════════════════════════════════════════════════════════════════════
-- E. TABLE COMMENTS
-- ═══════════════════════════════════════════════════════════════════════════

COMMENT ON TABLE public.suppliers IS
  'Supplier records – Realtime enabled for live UI updates.';
COMMENT ON TABLE public.clients IS
  'Client records – Realtime enabled for live UI updates.';
COMMENT ON TABLE public.activity_logs IS
  'Audit trail – Realtime enabled so the admin log view updates live.';
