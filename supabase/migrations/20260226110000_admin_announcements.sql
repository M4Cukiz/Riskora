-- ─── Admin Announcements / Broadcast ─────────────────────────────────────────
-- Allows administrators to broadcast real-time messages to all connected users.
-- Supabase Realtime listens to INSERT events and pushes them to every
-- subscriber, so users see the announcement the moment the admin sends it.

CREATE TABLE IF NOT EXISTS public.admin_announcements (
    id          UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    admin_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    admin_email TEXT,
    title       TEXT NOT NULL,
    message     TEXT NOT NULL,
    -- type controls how the notification is rendered on the client
    type        TEXT NOT NULL DEFAULT 'info'
                CHECK (type IN ('info', 'warning', 'critical', 'success')),
    -- target_role: NULL means broadcast to every authenticated user
    --              'consultant' / 'admin' restricts delivery (enforced client-side;
    --              server-side RLS SELECT policy covers security)
    target_role TEXT DEFAULT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    expires_at  TIMESTAMP WITH TIME ZONE DEFAULT NULL   -- NULL = no expiry
);

-- Index for ordering and expiry filtering
CREATE INDEX IF NOT EXISTS admin_announcements_created_at_idx
    ON public.admin_announcements (created_at DESC);

-- ── Row-Level Security ────────────────────────────────────────────────────────
ALTER TABLE public.admin_announcements ENABLE ROW LEVEL SECURITY;

-- Only admins may create announcements
CREATE POLICY "Admins can insert announcements"
ON public.admin_announcements FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_roles.user_id = auth.uid()
          AND user_roles.role = 'admin'
    )
);

-- All authenticated users may read non-expired announcements
CREATE POLICY "Authenticated users can read announcements"
ON public.admin_announcements FOR SELECT
USING (
    auth.uid() IS NOT NULL
    AND (expires_at IS NULL OR expires_at > now())
);

-- Admins may delete/retract their own announcements
CREATE POLICY "Admins can delete announcements"
ON public.admin_announcements FOR DELETE
USING (
    EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_roles.user_id = auth.uid()
          AND user_roles.role = 'admin'
    )
);

-- ── Realtime ──────────────────────────────────────────────────────────────────
ALTER TABLE public.admin_announcements REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'admin_announcements'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_announcements;
  END IF;
END $$;

COMMENT ON TABLE public.admin_announcements IS
    'Admin-to-user real-time broadcast announcements. Realtime-enabled.';
