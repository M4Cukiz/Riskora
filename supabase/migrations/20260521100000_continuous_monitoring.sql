-- ============================================================
-- Continuous Monitoring Infrastructure
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. monitoring_frequency + next_assessment_date on assessments
-- ────────────────────────────────────────────────────────────

ALTER TABLE public.supplier_assessments
  ADD COLUMN IF NOT EXISTS monitoring_frequency TEXT
    CHECK (monitoring_frequency IN ('monthly','quarterly','semi-annually','annually')),
  ADD COLUMN IF NOT EXISTS next_assessment_date DATE,
  ADD COLUMN IF NOT EXISTS risk_score_threshold INTEGER DEFAULT 60
    CHECK (risk_score_threshold BETWEEN 0 AND 100);

UPDATE public.supplier_assessments
SET next_assessment_date = CASE monitoring_frequency
  WHEN 'monthly'       THEN (assessed_at::DATE + INTERVAL '1 month')::DATE
  WHEN 'quarterly'     THEN (assessed_at::DATE + INTERVAL '3 months')::DATE
  WHEN 'semi-annually' THEN (assessed_at::DATE + INTERVAL '6 months')::DATE
  WHEN 'annually'      THEN (assessed_at::DATE + INTERVAL '1 year')::DATE
  ELSE NULL
END
WHERE monitoring_frequency IS NOT NULL
  AND assessed_at IS NOT NULL
  AND next_assessment_date IS NULL;

CREATE INDEX IF NOT EXISTS idx_supplier_assessments_next_date
  ON public.supplier_assessments(next_assessment_date)
  WHERE next_assessment_date IS NOT NULL;

-- ────────────────────────────────────────────────────────────
-- 2. Extend existing adverse_media table with new columns
--    (table was created in 20260211000000_create_sanctions_watchlist.sql
--     with entity_id/entity_type schema — we add supplier_id + new fields)
-- ────────────────────────────────────────────────────────────

ALTER TABLE public.adverse_media
  ADD COLUMN IF NOT EXISTS supplier_id    UUID REFERENCES public.suppliers(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS source_name    TEXT,
  ADD COLUMN IF NOT EXISTS category       TEXT CHECK (category IN (
                             'breach','sanction','litigation','financial',
                             'reputation','operational','regulatory','other'
                           )),
  ADD COLUMN IF NOT EXISTS resolved_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolved_by    UUID,
  ADD COLUMN IF NOT EXISTS false_positive BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_by     UUID;

-- Severity constraint: upgrade existing column to include 'info'
ALTER TABLE public.adverse_media
  DROP CONSTRAINT IF EXISTS adverse_media_severity_check;

ALTER TABLE public.adverse_media
  ADD CONSTRAINT adverse_media_severity_check
  CHECK (severity IN ('critical','high','medium','low','info'));

-- Resolved default: ensure NOT NULL with default
ALTER TABLE public.adverse_media
  ALTER COLUMN resolved SET DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_adverse_media_supplier
  ON public.adverse_media(supplier_id, detected_at DESC)
  WHERE supplier_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_adverse_media_fp
  ON public.adverse_media(false_positive, resolved);

-- ────────────────────────────────────────────────────────────
-- 3. monitoring_scheduler_log
-- ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.monitoring_scheduler_log (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  run_type           TEXT NOT NULL CHECK (run_type IN ('cron','manual','trigger')),
  suppliers_checked  INTEGER DEFAULT 0,
  notifications_sent INTEGER DEFAULT 0,
  errors             JSONB DEFAULT '[]',
  duration_ms        INTEGER
);

ALTER TABLE public.monitoring_scheduler_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view scheduler logs"
  ON public.monitoring_scheduler_log FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- ────────────────────────────────────────────────────────────
-- 4. Helper: compute_next_assessment_date
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.compute_next_assessment_date(
  p_frequency TEXT,
  p_from      DATE DEFAULT CURRENT_DATE
) RETURNS DATE LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_frequency
    WHEN 'monthly'       THEN (p_from + INTERVAL '1 month')::DATE
    WHEN 'quarterly'     THEN (p_from + INTERVAL '3 months')::DATE
    WHEN 'semi-annually' THEN (p_from + INTERVAL '6 months')::DATE
    WHEN 'annually'      THEN (p_from + INTERVAL '1 year')::DATE
    ELSE NULL
  END;
$$;

-- ────────────────────────────────────────────────────────────
-- 5. Trigger: auto-set next_assessment_date on upsert
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_next_assessment_date()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.monitoring_frequency IS NOT NULL THEN
    NEW.next_assessment_date := public.compute_next_assessment_date(
      NEW.monitoring_frequency,
      COALESCE(NEW.assessed_at::DATE, CURRENT_DATE)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_next_assessment_date ON public.supplier_assessments;
CREATE TRIGGER trg_set_next_assessment_date
  BEFORE INSERT OR UPDATE OF monitoring_frequency, assessed_at
  ON public.supplier_assessments
  FOR EACH ROW EXECUTE FUNCTION public.set_next_assessment_date();

-- ────────────────────────────────────────────────────────────
-- 6. Function: notify_due_reassessments()
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.notify_due_reassessments()
RETURNS TABLE(supplier_id UUID, consultant_id UUID, supplier_name TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (s.id)
      s.id            AS supplier_id,
      c.consultant_id AS consultant_id,
      s.name          AS supplier_name,
      sa.monitoring_frequency,
      sa.next_assessment_date,
      sa.criticality_level
    FROM public.supplier_assessments sa
    JOIN public.suppliers s ON s.id  = sa.supplier_id
    JOIN public.clients   c ON c.id  = s.client_id
    WHERE sa.next_assessment_date <= CURRENT_DATE
      AND sa.monitoring_frequency IS NOT NULL
      AND sa.status IN ('completed', 'approved')
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = c.consultant_id
          AND n.title LIKE '%' || s.name || '%reassessment%'
          AND n.created_at >= now() - INTERVAL '7 days'
      )
    ORDER BY s.id, sa.created_at DESC
  LOOP
    INSERT INTO public.notifications (user_id, title, message, is_read)
    VALUES (
      r.consultant_id,
      'Reassessment due: ' || r.supplier_name,
      'The ' || r.monitoring_frequency || ' reassessment for ' || r.supplier_name
        || ' was due on ' || to_char(r.next_assessment_date, 'DD Mon YYYY') || '.'
        || CASE WHEN r.criticality_level::text IN ('very_high','high')
                THEN ' High-criticality supplier — action required.'
                ELSE '' END,
      false
    );
    RETURN NEXT;
  END LOOP;
END;
$$;

-- ────────────────────────────────────────────────────────────
-- 7. Trigger: risk threshold breach → notification
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.notify_risk_threshold_breach()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_consultant_id UUID;
  v_supplier_name TEXT;
  v_threshold     INTEGER;
  v_prev_score    NUMERIC;
  v_drop          NUMERIC;
BEGIN
  SELECT c.consultant_id, s.name
  INTO   v_consultant_id, v_supplier_name
  FROM   public.suppliers s
  JOIN   public.clients   c ON c.id = s.client_id
  WHERE  s.id = NEW.supplier_id LIMIT 1;

  IF v_consultant_id IS NULL THEN RETURN NEW; END IF;

  SELECT COALESCE(sa.risk_score_threshold, 60)
  INTO   v_threshold
  FROM   public.supplier_assessments sa
  WHERE  sa.supplier_id = NEW.supplier_id
  ORDER  BY sa.created_at DESC LIMIT 1;

  SELECT inherent_score INTO v_prev_score
  FROM   public.risk_score_history
  WHERE  supplier_id = NEW.supplier_id AND id <> NEW.id
  ORDER  BY recorded_at DESC LIMIT 1;

  v_drop := COALESCE(v_prev_score - NEW.inherent_score, 0);

  IF NEW.inherent_score < v_threshold OR v_drop >= 10 THEN
    INSERT INTO public.notifications (user_id, title, message, is_read)
    VALUES (
      v_consultant_id,
      'Risk score alert: ' || v_supplier_name,
      CASE
        WHEN v_drop >= 10 THEN
          v_supplier_name || ' risk score dropped by ' || round(v_drop,1)
          || ' points (now ' || round(NEW.inherent_score,1) || '). Review recommended.'
        ELSE
          v_supplier_name || ' risk score (' || round(NEW.inherent_score,1)
          || ') fell below the threshold of ' || v_threshold || '.'
      END,
      false
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_risk_threshold_alert ON public.risk_score_history;
CREATE TRIGGER trg_risk_threshold_alert
  AFTER INSERT ON public.risk_score_history
  FOR EACH ROW EXECUTE FUNCTION public.notify_risk_threshold_breach();

-- ────────────────────────────────────────────────────────────
-- 8. Trigger: adverse media critical/high → notification + under_review
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.notify_adverse_media_event()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_consultant_id UUID;
  v_supplier_name TEXT;
BEGIN
  IF NEW.false_positive THEN RETURN NEW; END IF;
  IF NEW.severity NOT IN ('critical','high') THEN RETURN NEW; END IF;
  IF NEW.supplier_id IS NULL THEN RETURN NEW; END IF;

  SELECT c.consultant_id, s.name
  INTO   v_consultant_id, v_supplier_name
  FROM   public.suppliers s
  JOIN   public.clients   c ON c.id = s.client_id
  WHERE  s.id = NEW.supplier_id LIMIT 1;

  IF v_consultant_id IS NULL THEN RETURN NEW; END IF;

  INSERT INTO public.notifications (user_id, title, message, is_read)
  VALUES (
    v_consultant_id,
    UPPER(NEW.severity) || ' adverse media: ' || v_supplier_name,
    COALESCE(NEW.headline,
      'A ' || NEW.severity || ' adverse media event was detected for ' || v_supplier_name || '.')
      || ' Urgent reassessment recommended.',
    false
  );

  UPDATE public.suppliers
  SET status = 'under_review', updated_at = now()
  WHERE id = NEW.supplier_id AND status NOT IN ('rejected');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_adverse_media_alert ON public.adverse_media;
CREATE TRIGGER trg_adverse_media_alert
  AFTER INSERT ON public.adverse_media
  FOR EACH ROW EXECUTE FUNCTION public.notify_adverse_media_event();

-- ────────────────────────────────────────────────────────────
-- 9. View: v_monitoring_dashboard
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW public.v_monitoring_dashboard AS
SELECT
  s.id                        AS supplier_id,
  s.name                      AS supplier_name,
  s.client_id,
  c.consultant_id,
  c.name                      AS client_name,
  sa.monitoring_frequency,
  sa.next_assessment_date,
  sa.overall_score            AS last_score,
  sa.criticality_level,
  sa.risk_score_threshold,
  sa.assessed_at              AS last_assessed_at,
  CASE
    WHEN sa.next_assessment_date < CURRENT_DATE             THEN 'overdue'
    WHEN sa.next_assessment_date <= CURRENT_DATE + 14       THEN 'due_soon'
    ELSE 'ok'
  END                         AS monitoring_status,
  (SELECT count(*) FROM public.adverse_media am
   WHERE am.supplier_id = s.id
     AND am.resolved = false
     AND am.false_positive = false)  AS open_adverse_media_count,
  (SELECT count(*) FROM public.remediation_actions ra
   WHERE ra.supplier_id = s.id
     AND ra.status IN ('open','in_progress'))  AS open_actions_count
FROM public.supplier_assessments sa
JOIN public.suppliers s ON s.id  = sa.supplier_id
JOIN public.clients   c ON c.id  = s.client_id
WHERE sa.monitoring_frequency IS NOT NULL
  AND sa.status IN ('completed','approved');
