-- Add is_active flag to profiles for soft-delete (deactivation without data loss).

alter table public.profiles
  add column if not exists is_active boolean not null default true;

-- Admins can update is_active on any profile
create policy "Admins can deactivate users"
  on public.profiles
  for update
  to authenticated
  using (
    exists (
      select 1 from public.user_roles
      where user_id = auth.uid() and role = 'admin'
    )
  );

comment on column public.profiles.is_active is
  'Soft-delete flag. false = account deactivated by admin; user data is preserved.';
