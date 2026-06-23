-- Public RPC: lets anyone look up the status of their own client request by tracking token.
-- SECURITY DEFINER so it can be called without authentication (public tracking page).
-- Returns only the columns the applicant needs to see — no sensitive admin data.
-- When approved, also returns the assigned consultant display name (no email — public page).

create or replace function public.get_client_request_tracking(p_tracking_token text)
returns table (
  organization_name  text,
  status             text,
  selected_tier      text,
  rejection_reason   text,
  consultant_name    text,
  created_at         timestamp with time zone,
  updated_at         timestamp with time zone
)
language sql
security definer
stable
set search_path = public
as $$
  select
    cr.organization_name,
    cr.status::text,
    cr.selected_tier,
    cr.rejection_reason,
    case
      when cr.status = 'approved' then (
        select p.full_name
        from public.clients c
        join public.profiles p on p.user_id = c.consultant_id
        where lower(c.contact_email) = lower(cr.contact_email)
        limit 1
      )
      else null
    end as consultant_name,
    cr.created_at,
    cr.updated_at
  from public.client_requests cr
  where cr.tracking_token = p_tracking_token::uuid
  limit 1;
$$;

-- Allow anonymous and authenticated callers to execute this function
grant execute on function public.get_client_request_tracking(text) to anon, authenticated;
