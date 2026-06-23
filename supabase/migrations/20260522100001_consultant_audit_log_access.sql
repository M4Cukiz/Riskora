-- ============================================================
-- Audit log access for consultants
-- Consultants can read their own activity log entries.
-- The RLS filter (user_id = auth.uid()) means they only see
-- actions they personally performed — no cross-consultant leak.
-- ============================================================

CREATE POLICY "Consultants view own activity logs"
  ON public.activity_logs FOR SELECT
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role IN ('consultant', 'client')
    )
  );
