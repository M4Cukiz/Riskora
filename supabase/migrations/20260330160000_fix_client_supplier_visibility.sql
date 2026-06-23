-- Fix: client users could not see suppliers added by consultants.
-- Root cause: access helpers only checked consultant ownership.
-- This update allows access when user is:
-- 1) Main consultant owner,
-- 2) Assigned consultant,
-- 3) Linked client account (auth_user_id).

CREATE OR REPLACE FUNCTION public.user_owns_client(_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clients
    WHERE id = _client_id
      AND (
        consultant_id = auth.uid()
        OR assigned_consultant_id = auth.uid()
        OR auth_user_id = auth.uid()
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.user_owns_supplier(_supplier_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.suppliers s
    JOIN public.clients c ON s.client_id = c.id
    WHERE s.id = _supplier_id
      AND (
        c.consultant_id = auth.uid()
        OR c.assigned_consultant_id = auth.uid()
        OR c.auth_user_id = auth.uid()
      )
  )
$$;
