-- Normalize request status values and expose secure token-based tracking for public users.

-- 1) Normalize legacy status values.
UPDATE public.client_requests
SET status = 'approved'
WHERE status = 'accepted';

-- 2) Keep a single canonical status constraint.
ALTER TABLE public.client_requests
DROP CONSTRAINT IF EXISTS client_requests_status_check;

ALTER TABLE public.client_requests
ADD CONSTRAINT client_requests_status_check
CHECK (status IN ('pending', 'under_review', 'approved', 'rejected'));

-- 3) Public-safe tracking endpoint using token lookup only.
DROP FUNCTION IF EXISTS public.get_client_request_tracking(uuid);

CREATE OR REPLACE FUNCTION public.get_client_request_tracking(p_tracking_token uuid)
RETURNS TABLE (
  organization_name text,
  status text,
  created_at timestamptz,
  selected_tier text,
  requested_evaluations integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    cr.organization_name,
    cr.status,
    cr.created_at,
    cr.selected_tier,
    cr.requested_evaluations
  FROM public.client_requests cr
  WHERE cr.tracking_token = p_tracking_token
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_client_request_tracking(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_client_request_tracking(uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_client_request_tracking(uuid) TO authenticated;
