-- ============================================================
-- Report delivery schedules
-- Consultants configure weekly/monthly PDF report delivery
-- to one or more email recipients.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.report_schedules (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID NOT NULL,
  label         TEXT NOT NULL,
  frequency     TEXT NOT NULL CHECK (frequency IN ('weekly','monthly')),
  day_of_week   INTEGER CHECK (day_of_week BETWEEN 0 AND 6),   -- 0=Sun for weekly
  day_of_month  INTEGER CHECK (day_of_month BETWEEN 1 AND 28), -- for monthly
  recipients    TEXT[] NOT NULL DEFAULT '{}',
  report_types  TEXT[] NOT NULL DEFAULT '{portfolio,compliance}',
  active        BOOLEAN NOT NULL DEFAULT true,
  last_sent_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.report_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Consultants manage own report schedules"
  ON public.report_schedules FOR ALL
  USING (consultant_id = auth.uid())
  WITH CHECK (consultant_id = auth.uid());

CREATE POLICY "Admins view all report schedules"
  ON public.report_schedules FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS report_schedules_updated_at ON public.report_schedules;
CREATE TRIGGER report_schedules_updated_at
  BEFORE UPDATE ON public.report_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
