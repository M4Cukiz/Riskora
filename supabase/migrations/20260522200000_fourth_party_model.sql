-- ============================================================
-- Fourth-party / subcontractor model
-- Adds a self-referencing parent_supplier_id to suppliers so
-- that each supplier can declare sub-contractors (4th parties).
-- Includes a recursive hierarchy view and a risk propagation
-- trigger: when a sub-contractor's score drops critically its
-- parent is flagged under_review with an in-app notification.
-- ============================================================

-- ── 1. Self-referencing FK ────────────────────────────────────────────────────

ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS parent_supplier_id UUID
    REFERENCES public.suppliers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_suppliers_parent
  ON public.suppliers(parent_supplier_id)
  WHERE parent_supplier_id IS NOT NULL;

-- ── 2. Recursive hierarchy view ───────────────────────────────────────────────

CREATE OR REPLACE VIEW public.v_supplier_hierarchy AS
WITH RECURSIVE hierarchy AS (
  -- Roots: suppliers with no parent
  SELECT
    id,
    name,
    client_id,
    parent_supplier_id,
    status,
    0 AS depth,
    ARRAY[id] AS path,
    name AS root_name
  FROM public.suppliers
  WHERE parent_supplier_id IS NULL

  UNION ALL

  SELECT
    s.id,
    s.name,
    s.client_id,
    s.parent_supplier_id,
    s.status,
    h.depth + 1,
    h.path || s.id,
    h.root_name
  FROM public.suppliers s
  JOIN hierarchy h ON h.id = s.parent_supplier_id
  WHERE s.id <> ALL(h.path)   -- cycle guard
)
SELECT
  h.id,
  h.name,
  h.client_id,
  h.parent_supplier_id,
  h.status,
  h.depth,
  h.root_name,
  -- Latest risk score for this supplier
  (SELECT rsh.inherent_score
   FROM   public.risk_score_history rsh
   WHERE  rsh.supplier_id = h.id
   ORDER  BY rsh.recorded_at DESC
   LIMIT  1) AS latest_score,
  -- Count of direct children
  (SELECT count(*) FROM public.suppliers ch WHERE ch.parent_supplier_id = h.id) AS child_count
FROM hierarchy h;

-- ── 3. Risk propagation trigger ───────────────────────────────────────────────
-- When a sub-supplier's risk score is recorded and it falls below
-- the parent's threshold, flag the parent under_review + notify.

CREATE OR REPLACE FUNCTION public.propagate_subcontractor_risk()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_parent_id     UUID;
  v_parent_name   TEXT;
  v_child_name    TEXT;
  v_consultant_id UUID;
  v_threshold     INTEGER;
BEGIN
  -- Resolve the direct parent of this supplier
  SELECT s.parent_supplier_id, s.name
  INTO   v_parent_id, v_child_name
  FROM   public.suppliers s
  WHERE  s.id = NEW.supplier_id;

  IF v_parent_id IS NULL THEN RETURN NEW; END IF;

  -- Only propagate on critical scores (< 40) or large drops (>= 15 pts)
  DECLARE
    v_prev_score NUMERIC;
    v_drop       NUMERIC;
  BEGIN
    SELECT rsh.inherent_score INTO v_prev_score
    FROM   public.risk_score_history rsh
    WHERE  rsh.supplier_id = NEW.supplier_id AND rsh.id <> NEW.id
    ORDER  BY rsh.recorded_at DESC LIMIT 1;

    v_drop := COALESCE(v_prev_score - NEW.inherent_score, 0);

    IF NEW.inherent_score >= 40 AND v_drop < 15 THEN
      RETURN NEW;
    END IF;
  END;

  -- Resolve parent name and consultant
  SELECT s.name, c.consultant_id
  INTO   v_parent_name, v_consultant_id
  FROM   public.suppliers s
  JOIN   public.clients   c ON c.id = s.client_id
  WHERE  s.id = v_parent_id LIMIT 1;

  IF v_consultant_id IS NULL THEN RETURN NEW; END IF;

  -- Flag parent under_review
  UPDATE public.suppliers
  SET    status = 'under_review', updated_at = now()
  WHERE  id = v_parent_id AND status NOT IN ('rejected');

  -- In-app notification
  INSERT INTO public.notifications (user_id, title, message, is_read)
  VALUES (
    v_consultant_id,
    'Sous-traitant à risque : ' || v_parent_name,
    'Le sous-traitant ' || v_child_name
      || ' (score ' || round(NEW.inherent_score, 1) || ') présente un risque élevé.'
      || ' Le fournisseur parent ' || v_parent_name || ' a été marqué "en révision".',
    false
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_propagate_subcontractor_risk ON public.risk_score_history;
CREATE TRIGGER trg_propagate_subcontractor_risk
  AFTER INSERT ON public.risk_score_history
  FOR EACH ROW EXECUTE FUNCTION public.propagate_subcontractor_risk();
