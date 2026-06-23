-- ============================================================================
-- Backfill supplier_assessments from tprm_evaluations
--
-- Root cause: completeEvaluation() only writes to supplier_assessments when
-- the evaluation is approved via the UI. Evaluations seeded directly into
-- tprm_evaluations never get a mirrored row in supplier_assessments, so the
-- Dashboard ("Activité des évaluations"), History ("Historique"), and the
-- status donut chart all show 0 records even though data exists.
--
-- This migration copies every tprm_evaluation row that has no corresponding
-- supplier_assessments row into supplier_assessments.
-- ============================================================================

INSERT INTO public.supplier_assessments (
  supplier_id,
  assessment_type,
  overall_score,
  criticality_level,
  status,
  assessed_by,
  assessed_at,
  created_at,
  updated_at
)
SELECT
  te.supplier_id,
  'initial'::text                           AS assessment_type,

  -- Round the numeric score to integer (supplier_assessments.overall_score is INTEGER)
  ROUND(te.overall_score)::integer          AS overall_score,

  -- Map 'critical' → 'very_high' to satisfy the criticality_level enum;
  -- NULL or unknown values are left NULL.
  CASE te.criticality_level
    WHEN 'critical'  THEN 'very_high'::public.criticality_level
    WHEN 'very_high' THEN 'very_high'::public.criticality_level
    WHEN 'high'      THEN 'high'::public.criticality_level
    WHEN 'medium'    THEN 'medium'::public.criticality_level
    WHEN 'low'       THEN 'low'::public.criticality_level
    ELSE NULL
  END                                       AS criticality_level,

  -- Map tprm_evaluations status → evaluation_status enum
  -- (both share the same value set; cast is safe)
  te.status::public.evaluation_status       AS status,

  te.evaluator_id                           AS assessed_by,
  te.updated_at                             AS assessed_at,
  te.created_at,
  te.updated_at
FROM public.tprm_evaluations te
WHERE NOT EXISTS (
  -- Avoid duplicates: skip if a supplier_assessment already exists for this
  -- supplier + evaluator created on the same calendar day.
  SELECT 1
  FROM public.supplier_assessments sa
  WHERE sa.supplier_id  = te.supplier_id
    AND sa.assessed_by  = te.evaluator_id
    AND sa.created_at::date = te.created_at::date
);
