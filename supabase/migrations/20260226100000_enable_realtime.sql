-- ─── Enable Supabase Realtime ────────────────────────────────────────────────
-- This migration enables Realtime on all key tables so that client-side
-- subscriptions (Postgres Changes) can receive INSERT / UPDATE / DELETE events.
--
-- Step 1 – Make sure each table has REPLICA IDENTITY FULL so that
--          Realtime can broadcast OLD + NEW row data for UPDATE events.
-- Step 2 – Add each table to the supabase_realtime publication.

-- suppliers ──────────────────────────────────────────────────────────────────
ALTER TABLE public.suppliers REPLICA IDENTITY FULL;

-- clients ────────────────────────────────────────────────────────────────────
ALTER TABLE public.clients REPLICA IDENTITY FULL;

-- supplier_assessments ───────────────────────────────────────────────────────
ALTER TABLE public.supplier_assessments REPLICA IDENTITY FULL;

-- activity_logs ──────────────────────────────────────────────────────────────
ALTER TABLE public.activity_logs REPLICA IDENTITY FULL;

-- support_tickets (may not exist yet – guard with a DO block) ────────────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'support_tickets'
  ) THEN
    EXECUTE 'ALTER TABLE public.support_tickets REPLICA IDENTITY FULL';
  END IF;
END $$;

-- tprm_evaluations ───────────────────────────────────────────────────────────
ALTER TABLE public.tprm_evaluations REPLICA IDENTITY FULL;

-- questionnaire_responses ────────────────────────────────────────────────────
ALTER TABLE public.questionnaire_responses REPLICA IDENTITY FULL;

-- ─── Add tables to the realtime publication ─────────────────────────────────
-- The publication already exists (created by Supabase); we just need to
-- register our tables.  Using ALTER PUBLICATION … ADD TABLE is idempotent
-- in Postgres 15+ but may error on older versions if the table is already a
-- member, so we use a safe DO block.

DO $$
DECLARE
  _tables text[] := ARRAY[
    'suppliers',
    'clients',
    'supplier_assessments',
    'activity_logs',
    'tprm_evaluations',
    'questionnaire_responses'
  ];
  _t text;
BEGIN
  FOREACH _t IN ARRAY _tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = _t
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
      AND schemaname = 'public'
      AND tablename = 'support_tickets'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
  END IF;
END $$;

-- ─── RLS policies for Realtime ───────────────────────────────────────────────
-- Supabase Realtime respects RLS automatically.  The existing SELECT policies
-- on each table already control who sees what in realtime channels.
-- No extra policies are needed.

COMMENT ON TABLE public.suppliers IS
  'Supplier records – Realtime enabled for live UI updates.';
COMMENT ON TABLE public.clients IS
  'Client records – Realtime enabled for live UI updates.';
COMMENT ON TABLE public.activity_logs IS
  'Audit trail – Realtime enabled so the admin log view updates live.';
