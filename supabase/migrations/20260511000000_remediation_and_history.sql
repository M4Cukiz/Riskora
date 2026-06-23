-- ============================================
-- Remediation Actions & Risk Score History
-- Enables tracked action items from evaluation
-- findings, and score trend tracking over time.
-- ============================================

-- ────────────────────────────────────────────
-- TABLE 1: remediation_actions
-- Tracks action items generated from findings
-- ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.remediation_actions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id       UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  evaluation_id     UUID REFERENCES public.tprm_evaluations(id) ON DELETE SET NULL,

  -- Content
  title             TEXT NOT NULL,
  description       TEXT,
  source_pillar     TEXT CHECK (source_pillar IN (
                      'questionnaire', 'criticality', 'documents', 'sanctions', 'general'
                    )),
  source_finding    TEXT,           -- Original finding text that generated this action

  -- Workflow
  status            TEXT NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open','in_progress','resolved','accepted','deferred')),
  priority          TEXT NOT NULL DEFAULT 'medium'
                    CHECK (priority IN ('critical','high','medium','low')),
  assigned_to       TEXT,           -- Free-text owner name (flexible)
  due_date          DATE,
  resolved_at       TIMESTAMPTZ,
  resolved_by       UUID,
  resolution_notes  TEXT,

  -- Metadata
  created_by        UUID NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_remediation_actions_supplier
  ON public.remediation_actions(supplier_id, status);

CREATE INDEX IF NOT EXISTS idx_remediation_actions_evaluation
  ON public.remediation_actions(evaluation_id)
  WHERE evaluation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_remediation_actions_due_date
  ON public.remediation_actions(due_date)
  WHERE status NOT IN ('resolved', 'accepted');

-- Row-Level Security
ALTER TABLE public.remediation_actions ENABLE ROW LEVEL SECURITY;

-- Consultants can manage remediation actions they created
CREATE POLICY "Consultants manage own remediation actions"
  ON public.remediation_actions
  FOR ALL
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

-- Auto-update updated_at trigger
DROP TRIGGER IF EXISTS remediation_actions_updated_at ON public.remediation_actions;
CREATE TRIGGER remediation_actions_updated_at
  BEFORE UPDATE ON public.remediation_actions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ────────────────────────────────────────────
-- TABLE 2: risk_score_history
-- Score snapshots recorded when evaluations
-- complete, enabling trend charts over time.
-- ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.risk_score_history (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id            UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  evaluation_id          UUID REFERENCES public.tprm_evaluations(id) ON DELETE SET NULL,

  -- Scores
  inherent_score         NUMERIC(5,2) NOT NULL,   -- Composite score before mitigations
  residual_score         NUMERIC(5,2) NOT NULL,   -- Score after mitigations applied
  criticality_level      TEXT NOT NULL,

  -- Pillar breakdown (for tooltip in trend chart)
  pillar_scores          JSONB NOT NULL DEFAULT '{}',

  -- Context at time of recording
  data_completeness      INTEGER,
  confidence_level       TEXT,
  open_actions_count     INTEGER DEFAULT 0,
  resolved_actions_count INTEGER DEFAULT 0,

  -- Timestamp
  recorded_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for trend queries (sorted by date)
CREATE INDEX IF NOT EXISTS idx_risk_score_history_supplier
  ON public.risk_score_history(supplier_id, recorded_at DESC);

-- Row-Level Security
ALTER TABLE public.risk_score_history ENABLE ROW LEVEL SECURITY;

-- Consultants can read/write score history
CREATE POLICY "Consultants manage risk score history"
  ON public.risk_score_history
  FOR ALL
  USING (true)
  WITH CHECK (true);
