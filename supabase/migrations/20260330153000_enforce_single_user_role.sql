-- Enforce exactly one role row per user in public.user_roles.
-- 1) Cleanup existing duplicates by priority: admin > client > consultant
-- 2) Add unique index on user_id so future writes remain single-role.

WITH ranked_roles AS (
  SELECT
    id,
    user_id,
    role,
    ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY
        CASE role
          WHEN 'admin' THEN 1
          WHEN 'client' THEN 2
          WHEN 'consultant' THEN 3
          ELSE 4
        END,
        created_at DESC,
        id DESC
    ) AS rn
  FROM public.user_roles
)
DELETE FROM public.user_roles ur
USING ranked_roles rr
WHERE ur.id = rr.id
  AND rr.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS user_roles_user_id_unique_idx
  ON public.user_roles(user_id);
