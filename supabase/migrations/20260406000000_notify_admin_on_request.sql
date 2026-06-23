-- Trigger: insert a notification for every admin user when a new client_request arrives.

create or replace function public.notify_admins_on_new_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only fire on new pending requests
  if NEW.status = 'pending' then
    insert into public.notifications (user_id, title, message, is_read)
    select
      ur.user_id,
      'Nouvelle demande client',
      'L''organisation ' || NEW.organization_name || ' a soumis une demande d''inscription.'
    , false
    from public.user_roles ur
    where ur.role = 'admin';
  end if;
  return NEW;
end;
$$;

drop trigger if exists on_client_request_inserted on public.client_requests;

create trigger on_client_request_inserted
  after insert on public.client_requests
  for each row execute procedure public.notify_admins_on_new_request();
