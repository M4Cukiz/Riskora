-- ============================================
-- TPRM Evaluations persistence table
-- Stores the full EvaluationData JSON for each
-- supplier evaluation session, enabling resume.
-- ============================================

CREATE TABLE IF NOT EXISTS public.tprm_evaluations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id     UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  client_id       UUID NOT NULL REFERENCES public.clients(id)   ON DELETE CASCADE,
  evaluator_id    UUID NOT NULL,                                  -- auth.users.id
  
  -- Current wizard step
  current_step    TEXT NOT NULL DEFAULT 'service-selection',
  
  -- Full EvaluationData JSON blob (single source of truth)
  evaluation_data JSONB NOT NULL DEFAULT '{}',
  
  -- Denormalized status for fast querying
  status          TEXT NOT NULL DEFAULT 'in_progress'
                  CHECK (status IN ('in_progress','pending_questionnaire','completed','approved','rejected')),
  
  -- Overall risk score (denormalized for dashboard queries)
  overall_score       NUMERIC(5,2),
  criticality_level   TEXT,
  
  -- Timestamps
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure only one active evaluation per supplier at a time
CREATE UNIQUE INDEX IF NOT EXISTS tprm_evaluations_supplier_active_idx
  ON public.tprm_evaluations(supplier_id)
  WHERE status NOT IN ('completed','approved','rejected');

-- Row-Level Security
ALTER TABLE public.tprm_evaluations ENABLE ROW LEVEL SECURITY;

-- Consultants can read/write their own evaluations
CREATE POLICY "Consultants manage own evaluations"
  ON public.tprm_evaluations
  FOR ALL
  USING (evaluator_id = auth.uid())
  WITH CHECK (evaluator_id = auth.uid());

-- Trigger: auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tprm_evaluations_updated_at ON public.tprm_evaluations;
CREATE TRIGGER tprm_evaluations_updated_at
  BEFORE UPDATE ON public.tprm_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================
-- Enrich questionnaire_responses with supplier
-- context so the public portal can filter the
-- correct questions dynamically.
-- ============================================

ALTER TABLE public.questionnaire_responses
  ADD COLUMN IF NOT EXISTS supplier_sector    TEXT,   -- 'it' | 'non-it'
  ADD COLUMN IF NOT EXISTS supplier_scenario  TEXT,   -- 'new' | 'referenced' | 'existing'
  ADD COLUMN IF NOT EXISTS service_type       TEXT,   -- e.g. 'cloud_saas', 'logistics_transport'
  ADD COLUMN IF NOT EXISTS tprm_evaluation_id UUID REFERENCES public.tprm_evaluations(id) ON DELETE SET NULL;

-- Index for token-based lookups (already used by public portal)
CREATE INDEX IF NOT EXISTS questionnaire_responses_token_idx
  ON public.questionnaire_responses(token)
  WHERE token IS NOT NULL;
