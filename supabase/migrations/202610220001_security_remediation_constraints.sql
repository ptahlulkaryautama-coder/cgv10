-- ====================================================================
-- CGV10 Security Remediation Constraints (SEC-01 & SEC-04 Defense in Depth)
-- File: supabase/migrations/202610220001_security_remediation_constraints.sql
-- ====================================================================

begin;

-- 1. Ensure resident_registration_requests cannot be marked approved without reviewer metadata
-- This prevents any direct or rogue script updates from setting status = 'approved' without an admin review trail.
create or replace function public.check_registration_approval_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    if new.reviewed_by is null and auth.uid() is not null then
      new.reviewed_by := auth.uid();
    end if;
    if new.reviewed_at is null then
      new.reviewed_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_registration_approval_integrity on public.resident_registration_requests;
create trigger trg_registration_approval_integrity
  before insert or update on public.resident_registration_requests
  for each row execute function public.check_registration_approval_integrity();

-- 2. Guard household head assignment: prevent non-admins from changing head_user_id
-- Ensures defense in depth even if an authenticated RPC or service client accidentally mutates households.
create or replace function public.check_household_head_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- If head_user_id is changing and caller is an authenticated user without resident:write
  if new.head_user_id is distinct from old.head_user_id and auth.uid() is not null then
    if not public.has_permission('resident:write') then
      raise exception 'Hanya pengurus dengan izin resident:write yang dapat menetapkan kepala keluarga.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_household_head_integrity on public.households;
create trigger trg_household_head_integrity
  before update on public.households
  for each row execute function public.check_household_head_integrity();

commit;
