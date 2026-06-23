-- ============================================================
-- Event-driven reassessment trigger
-- When critical/high adverse media is detected for a supplier,
-- automatically open a new tprm_evaluation (status=in_progress)
-- so the consultant can resume from the dashboard immediately.
-- ============================================================

CREATE OR REPLACE FUNCTION public.auto_open_reassessment_on_adverse_media()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_client_id      UUID;
  v_consultant_id  UUID;
BEGIN
  -- Only act on critical/high severity, non-false-positive, supplier-linked events
  IF NEW.false_positive         THEN RETURN NEW; END IF;
  IF NEW.supplier_id IS NULL    THEN RETURN NEW; END IF;
  IF NEW.severity NOT IN ('critical', 'high') THEN RETURN NEW; END IF;

  -- Resolve client and consultant from the supplier
  SELECT s.client_id, c.consultant_id
  INTO   v_client_id, v_consultant_id
  FROM   public.suppliers s
  JOIN   public.clients   c ON c.id = s.client_id
  WHERE  s.id = NEW.supplier_id
  LIMIT  1;

  IF v_client_id IS NULL OR v_consultant_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Open a new evaluation only when no active one already exists.
  -- The unique index on (supplier_id) WHERE status NOT IN ('completed','approved','rejected')
  -- prevents duplicates; ON CONFLICT DO NOTHING is the safety net.
  INSERT INTO public.tprm_evaluations (
    supplier_id,
    client_id,
    evaluator_id,
    status,
    current_step,
    evaluation_data
  )
  SELECT
    NEW.supplier_id,
    v_client_id,
    v_consultant_id,
    'in_progress',
    'service-selection',
    jsonb_build_object(
      'trigger', 'adverse_media',
      'adverse_media_id', NEW.id,
      'severity', NEW.severity,
      'headline', COALESCE(NEW.headline, ''),
      'opened_at', now()
    )
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tprm_evaluations e
    WHERE  e.supplier_id = NEW.supplier_id
      AND  e.status NOT IN ('completed', 'approved', 'rejected')
  )
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_reassessment_on_adverse_media ON public.adverse_media;
CREATE TRIGGER trg_auto_reassessment_on_adverse_media
  AFTER INSERT ON public.adverse_media
  FOR EACH ROW EXECUTE FUNCTION public.auto_open_reassessment_on_adverse_media();
