-- ============================================================================
-- Fix assessment visibility — two root-cause bugs:
--
-- 1. The initial migration only created consultant SELECT policies. The admin
--    SELECT policy ("Admins can view all assessments") was referenced as
--    "already added previously" in enhance_admin_rls.sql but was NEVER
--    actually created by any migration. Admins therefore see 0 assessments.
--
-- 2. Consultants can only see assessments for suppliers whose client they own
--    (consultant_id / assigned_consultant_id). Assessments seeded directly in
--    the database (or created while a different user owned the client) are
--    invisible even to the user who ran them, because assessed_by is ignored
--    by existing policies.
-- ============================================================================

-- ── Fix 1: add the missing admin SELECT policy ──────────────────────────────
DROP POLICY IF EXISTS "Admins can view all assessments" ON public.supplier_assessments;
CREATE POLICY "Admins can view all assessments"
  ON public.supplier_assessments FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- ── Fix 2: allow any user to see assessments they personally ran ─────────────
DROP POLICY IF EXISTS "Users can view assessments they created" ON public.supplier_assessments;
CREATE POLICY "Users can view assessments they created"
  ON public.supplier_assessments FOR SELECT
  USING (assessed_by = auth.uid());
