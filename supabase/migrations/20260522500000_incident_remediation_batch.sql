-- ============================================================
-- Incident & Remediation Batch
-- 1. incidents — formal incident lifecycle (severity, MTTD/MTTR)
-- 2. risk_register — inherent/residual/target risk per supplier
-- 3. remediation_actions — add contract_id FK + escalation columns
-- 4. escalation_check() helper + pg_cron schedule
-- ============================================================

-- ── 1. Incidents ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.incidents (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id      UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  description      TEXT,
  severity         TEXT NOT NULL DEFAULT 'medium'
                     CHECK (severity IN ('low','medium','high','critical')),
  status           TEXT NOT NULL DEFAULT 'open'
                     CHECK (status IN ('open','investigating','contained','resolved','closed')),
  detected_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  contained_at     TIMESTAMPTZ,
  resolved_at      TIMESTAMPTZ,
  reported_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_to      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  root_cause       TEXT,
  lessons_learned  TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Computed columns via view
CREATE OR REPLACE VIEW public.v_incidents AS
SELECT
  i.*,
  EXTRACT(EPOCH FROM (COALESCE(i.contained_at, now()) - i.detected_at)) / 3600.0  AS mttd_hours,
  CASE
    WHEN i.resolved_at IS NOT NULL
    THEN EXTRACT(EPOCH FROM (i.resolved_at - i.detected_at)) / 3600.0
    ELSE NULL
  END AS mttr_hours
FROM public.incidents i;

ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "consultant_manage_incidents"
  ON public.incidents FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      JOIN public.clients c ON c.id = s.client_id
      WHERE s.id = incidents.supplier_id
        AND c.consultant_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      JOIN public.clients c ON c.id = s.client_id
      WHERE s.id = incidents.supplier_id
        AND c.consultant_id = auth.uid()
    )
  );

CREATE POLICY "admin_view_incidents"
  ON public.incidents FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS incidents_updated_at ON public.incidents;
CREATE TRIGGER incidents_updated_at
  BEFORE UPDATE ON public.incidents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Notify when a critical incident is created
CREATE OR REPLACE FUNCTION public.notify_critical_incident()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.severity = 'critical' AND NEW.reported_by IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, message, entity_type, entity_id)
    VALUES (
      NEW.reported_by,
      'incident_critical',
      'Incident critique ouvert',
      'Un incident critique a été enregistré : ' || NEW.title,
      'incident',
      NEW.id
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_critical_incident ON public.incidents;
CREATE TRIGGER trg_notify_critical_incident
  AFTER INSERT ON public.incidents
  FOR EACH ROW EXECUTE FUNCTION public.notify_critical_incident();

-- ── 2. Risk register ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.risk_register (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id          UUID REFERENCES public.suppliers(id) ON DELETE CASCADE,
  consultant_id        UUID NOT NULL,
  title                TEXT NOT NULL,
  description          TEXT,
  category             TEXT CHECK (category IN ('operational','financial','compliance','reputational','cyber','strategic')),
  -- Inherent risk (before controls)
  inherent_likelihood  INTEGER CHECK (inherent_likelihood BETWEEN 1 AND 5),
  inherent_impact      INTEGER CHECK (inherent_impact BETWEEN 1 AND 5),
  -- Residual risk (after current controls)
  residual_likelihood  INTEGER CHECK (residual_likelihood BETWEEN 1 AND 5),
  residual_impact      INTEGER CHECK (residual_impact BETWEEN 1 AND 5),
  -- Target risk (desired future state)
  target_likelihood    INTEGER CHECK (target_likelihood BETWEEN 1 AND 5),
  target_impact        INTEGER CHECK (target_impact BETWEEN 1 AND 5),
  risk_owner           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  appetite_level       TEXT CHECK (appetite_level IN ('low','medium','high')),
  treatment            TEXT CHECK (treatment IN ('accept','mitigate','transfer','avoid')),
  status               TEXT NOT NULL DEFAULT 'open'
                         CHECK (status IN ('open','mitigated','closed','accepted')),
  review_date          DATE,
  created_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.risk_register ENABLE ROW LEVEL SECURITY;

CREATE POLICY "consultant_manage_risk_register"
  ON public.risk_register FOR ALL
  USING (consultant_id = auth.uid())
  WITH CHECK (consultant_id = auth.uid());

CREATE POLICY "admin_view_risk_register"
  ON public.risk_register FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS risk_register_updated_at ON public.risk_register;
CREATE TRIGGER risk_register_updated_at
  BEFORE UPDATE ON public.risk_register
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 3. Remediation actions — contract linking + escalation ────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'remediation_actions' AND column_name = 'contract_id'
  ) THEN
    ALTER TABLE public.remediation_actions
      ADD COLUMN contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'remediation_actions' AND column_name = 'escalation_level'
  ) THEN
    ALTER TABLE public.remediation_actions
      ADD COLUMN escalation_level INTEGER NOT NULL DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'remediation_actions' AND column_name = 'escalated_at'
  ) THEN
    ALTER TABLE public.remediation_actions
      ADD COLUMN escalated_at TIMESTAMPTZ;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'remediation_actions' AND column_name = 'sla_obligation'
  ) THEN
    ALTER TABLE public.remediation_actions
      ADD COLUMN sla_obligation TEXT;
  END IF;
END;
$$;

-- ── 4. Escalation helper function ─────────────────────────────────────────────
-- Called by the escalation-check edge function (or directly by pg_cron).
-- Returns the number of actions escalated.

CREATE OR REPLACE FUNCTION public.run_escalation_check()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_count INTEGER := 0;
  r RECORD;
BEGIN
  FOR r IN
    SELECT ra.id, ra.title, ra.supplier_id, ra.assigned_to, ra.created_by, ra.escalation_level
    FROM public.remediation_actions ra
    WHERE ra.status IN ('open','in_progress')
      AND ra.due_date < now()
      AND ra.priority IN ('high','critical')
      AND (ra.escalated_at IS NULL OR ra.escalated_at < now() - INTERVAL '24 hours')
  LOOP
    -- Bump escalation level
    UPDATE public.remediation_actions
    SET escalation_level = escalation_level + 1,
        escalated_at = now()
    WHERE id = r.id;

    -- Notify the creator/supervisor
    IF r.created_by IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, title, message, entity_type, entity_id)
      VALUES (
        r.created_by,
        'escalation',
        'Action escaladée — niveau ' || (r.escalation_level + 1),
        'L''action "' || r.title || '" est en retard et a été escaladée.',
        'remediation_action',
        r.id
      )
      ON CONFLICT DO NOTHING;
    END IF;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.run_escalation_check() TO service_role;
