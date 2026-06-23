-- ─── Activity Logs ──────────────────────────────────────────────────────────
-- Records every significant action performed in the application so that
-- administrators can audit what happened, when, and by whom.

CREATE TABLE IF NOT EXISTS public.activity_logs (
    id          UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email  TEXT,
    action      TEXT NOT NULL,           -- e.g. 'supplier.created', 'client.deleted'
    entity_type TEXT,                    -- e.g. 'supplier', 'client', 'user', 'assessment'
    entity_id   TEXT,                    -- UUID or other identifier of the affected record
    entity_name TEXT,                    -- Human-readable name of the affected record
    details     JSONB DEFAULT '{}',      -- Extra context (old values, changes, etc.)
    ip_address  TEXT,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS activity_logs_user_id_idx  ON public.activity_logs (user_id);
CREATE INDEX IF NOT EXISTS activity_logs_action_idx   ON public.activity_logs (action);
CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_entity_type_idx ON public.activity_logs (entity_type);

-- Enable Row-Level Security
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Admins can read all logs
CREATE POLICY "Admins can read all activity logs"
ON public.activity_logs FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_roles.user_id = auth.uid()
          AND user_roles.role = 'admin'
    )
);

-- Any authenticated user can insert their own log entries
CREATE POLICY "Authenticated users can insert activity logs"
ON public.activity_logs FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- Add a comment for documentation
COMMENT ON TABLE public.activity_logs IS
    'Audit trail of all significant actions performed in the Riskora application.';
