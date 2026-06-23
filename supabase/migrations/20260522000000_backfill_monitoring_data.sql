-- ── Backfill monitoring_frequency, next_assessment_date, risk_score_threshold ──
--
-- Priority order for monitoring_frequency:
--   1. tprm_evaluations.evaluation_data->'riskScore'->>'monitoringFrequency' (explicit value from last eval)
--   2. Derived from supplier_assessments.criticality_level
--   3. Default: 'quarterly'
--
-- risk_score_threshold defaults:
--   critical / very_high → 70  (alert early)
--   high                 → 60
--   medium               → 50
--   low                  → 40
--   (no criticality)     → 60

-- Step 1: derive frequency from tprm_evaluations when available
UPDATE public.supplier_assessments sa
SET monitoring_frequency = COALESCE(
  -- pull from latest tprm_evaluation for this supplier
  (
    SELECT te.evaluation_data->'riskScore'->>'monitoringFrequency'
    FROM   public.tprm_evaluations te
    WHERE  te.supplier_id = sa.supplier_id
      AND  te.evaluation_data->'riskScore'->>'monitoringFrequency' IS NOT NULL
    ORDER  BY te.created_at DESC
    LIMIT  1
  ),
  -- derive from criticality_level
  CASE sa.criticality_level::text
    WHEN 'very_high'  THEN 'monthly'
    WHEN 'high'       THEN 'quarterly'
    WHEN 'medium'     THEN 'semi-annually'
    WHEN 'low'        THEN 'annually'
    ELSE 'quarterly'
  END
)
WHERE sa.monitoring_frequency IS NULL;

-- Step 2: set risk_score_threshold where missing
UPDATE public.supplier_assessments
SET risk_score_threshold = CASE criticality_level::text
    WHEN 'very_high' THEN 70
    WHEN 'high'      THEN 60
    WHEN 'medium'    THEN 50
    WHEN 'low'       THEN 40
    ELSE 60
  END
WHERE risk_score_threshold IS NULL;

-- Step 3: recompute next_assessment_date for all rows
-- signature: compute_next_assessment_date(p_frequency TEXT, p_from DATE)
UPDATE public.supplier_assessments
SET next_assessment_date = public.compute_next_assessment_date(
  monitoring_frequency,
  COALESCE(assessed_at::date, created_at::date)
)
WHERE next_assessment_date IS NULL
  AND monitoring_frequency IS NOT NULL;

-- Step 4: update suppliers status to 'under_review' for any with open critical/high adverse media
UPDATE public.suppliers s
SET status = 'under_review'
WHERE s.status = 'approved'
  AND EXISTS (
    SELECT 1 FROM public.adverse_media am
    WHERE  am.supplier_id = s.id
      AND  am.severity IN ('critical', 'high')
      AND  am.false_positive IS DISTINCT FROM true
      AND  am.resolved_at IS NULL
  );
