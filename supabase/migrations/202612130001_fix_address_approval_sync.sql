-- ====================================================================
-- CGV10 Fix Address Approval Sync & Supersede Stale Approved Requests
-- File: supabase/migrations/202612130001_fix_address_approval_sync.sql
--
-- Safety guarantees:
-- 1. Does NOT modify any RLS policies on households or household_members
--    (prevents infinite RLS recursion).
-- 2. Updates approve_resident_registration_request so newer approvals
--    supersede prior approved requests and detach old household links.
-- 3. Updates get_my_resident_address() to prioritize reviewed_at/updated_at.
-- 4. Cleans up any existing duplicate approved requests safely.
-- 5. Enables supabase_realtime for resident_registration_requests.
-- ====================================================================

begin;

-- 1. Supersede older approved requests and detach old household links upon new approval
create or replace function public.approve_resident_registration_request(
  p_request_id uuid,
  p_admin_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id       uuid := auth.uid();
  target_request        public.resident_registration_requests%rowtype;
  target_user_id        uuid;
  clean_note            text := btrim(coalesce(p_admin_note, ''));
  resolved_household_id uuid;
  auth_user_id          uuid;
  existing_head_id      uuid;
begin
  -- Permission check
  if current_user_id is null or not public.has_permission('resident:write') then
    raise exception 'Akses verifikasi warga diperlukan';
  end if;

  -- Fetch and lock the request row
  select *
  into target_request
  from public.resident_registration_requests
  where id = p_request_id
  for update;

  if target_request.id is null then
    raise exception 'Pendaftaran warga tidak ditemukan';
  end if;

  if target_request.status <> 'pending_review' then
    raise exception 'Pendaftaran ini sudah diproses';
  end if;

  -- Resolve household (best-effort, not required)
  resolved_household_id := target_request.matched_household_id;

  if resolved_household_id is null then
    select id into resolved_household_id
    from public.households
    where public.normalize_resident_cluster(cluster) = public.normalize_resident_cluster(target_request.cluster)
      and public.normalize_resident_unit(block_or_unit) = public.normalize_resident_unit(target_request.block_or_unit)
    limit 1;
  end if;

  if resolved_household_id is null then
    select id into resolved_household_id
    from public.households
    where public.normalize_resident_cluster(cluster) = public.normalize_resident_cluster(target_request.cluster)
      and public.normalize_resident_unit(block_or_unit) =
          substring(public.normalize_resident_unit(target_request.block_or_unit) from '^[0-9]+')
    limit 1;
  end if;

  -- Try to find existing profile (by user_id or email match)
  select id into target_user_id
  from public.profiles
  where id = target_request.requested_user_id
     or lower(email::text) = lower(target_request.email::text)
  order by case when id = target_request.requested_user_id then 0 else 1 end
  limit 1;

  -- If no profile, check auth.users by email
  if target_user_id is null then
    select id into auth_user_id
    from auth.users
    where lower(email) = lower(target_request.email::text)
    limit 1;

    if auth_user_id is not null then
      insert into public.profiles (id, email, display_name, phone, status, created_at, updated_at)
      values (
        auth_user_id,
        target_request.email,
        target_request.display_name,
        target_request.phone,
        'active',
        now(),
        now()
      )
      on conflict (id) do update
        set display_name = excluded.display_name,
            phone        = excluded.phone,
            status       = 'active',
            updated_at   = now();

      target_user_id := auth_user_id;
    end if;
  end if;

  -- If profile exists: activate it and grant warga role
  if target_user_id is not null then
    update public.profiles
    set display_name = target_request.display_name,
        email        = target_request.email,
        phone        = target_request.phone,
        status       = 'active',
        updated_at   = now()
    where id = target_user_id;

    insert into public.user_roles (user_id, role, assigned_by)
    values (target_user_id, 'warga', current_user_id)
    on conflict (user_id, role) do nothing;
  end if;

  -- Supersede any previous approved registration requests for the same resident
  update public.resident_registration_requests
  set status     = 'cancelled',
      admin_note = concat_ws(E'\n', nullif(admin_note, ''), 'Digantikan oleh persetujuan alamat terbaru'),
      updated_at = now()
  where id <> p_request_id
    and status = 'approved'
    and (
      (target_user_id is not null and requested_user_id = target_user_id)
      or lower(email::text) = lower(target_request.email::text)
    );

  -- Detach old household head/member links if moving to a newly matched household
  if target_user_id is not null and resolved_household_id is not null then
    update public.households
    set head_user_id = null,
        updated_at   = now()
    where head_user_id = target_user_id
      and id <> resolved_household_id;

    delete from public.household_members
    where user_id = target_user_id
      and household_id <> resolved_household_id;
  end if;

  -- Update household if found
  if resolved_household_id is not null then
    select head_user_id into existing_head_id
    from public.households
    where id = resolved_household_id;

    update public.households
    set primary_contact_name = coalesce(nullif(primary_contact_name, ''), target_request.display_name),
        primary_phone        = coalesce(nullif(primary_phone, ''), target_request.phone),
        occupancy_status     = 'active',
        verification_status  = 'verified',
        updated_at           = now()
    where id = resolved_household_id;

    if existing_head_id is null and target_user_id is not null then
      update public.households
      set head_user_id = target_user_id
      where id = resolved_household_id;
    end if;

    insert into public.household_members (
      household_id,
      user_id,
      full_name,
      relationship,
      verification_status,
      approved_via_request_id
    )
    values (
      resolved_household_id,
      target_user_id,
      target_request.display_name,
      'penghuni',
      'verified',
      p_request_id
    )
    on conflict (household_id, full_name) do update
      set user_id                 = coalesce(excluded.user_id, household_members.user_id),
          verification_status     = 'verified',
          approved_via_request_id = excluded.approved_via_request_id,
          updated_at              = now();
  end if;

  -- Mark target request as approved with explicit updated_at
  update public.resident_registration_requests
  set requested_user_id    = coalesce(target_user_id, target_request.requested_user_id),
      matched_household_id = coalesce(resolved_household_id, target_request.matched_household_id),
      status               = 'approved',
      admin_note           = concat_ws(E'\n',
                               nullif(target_request.admin_note, ''),
                               nullif(clean_note, '')),
      reviewed_by          = current_user_id,
      reviewed_at          = now(),
      updated_at           = now()
  where id = p_request_id;

  -- Audit log
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, after_snapshot)
  values (
    current_user_id,
    'resident_registration.approved',
    'resident_registration_request',
    p_request_id,
    jsonb_build_object(
      'user_id',          target_user_id,
      'household_id',     resolved_household_id,
      'email',            target_request.email,
      'auto_matched',     (resolved_household_id is not null),
      'profile_created',  (target_request.requested_user_id is null and target_user_id is not null),
      'pending_auth',     (target_user_id is null),
      'head_overwritten', false
    )
  );

  return target_user_id;
end;
$$;

revoke all on function public.approve_resident_registration_request(uuid, text) from public;
grant execute on function public.approve_resident_registration_request(uuid, text) to authenticated;

-- 2. Harden get_my_resident_address() to prefer coalesce(reviewed_at, updated_at)
create or replace function public.get_my_resident_address()
returns table (
  cluster text,
  block_or_unit text,
  household_id uuid,
  registration_status text,
  admin_note text,
  display_name text,
  source text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
begin
  if v_user_id is null then
    return;
  end if;

  select lower(btrim(coalesce(p.email::text, u.email, '')))
  into v_email
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_user_id
  limit 1;

  -- Priority 1: Latest approved registration request (synced with matched household if household was edited more recently)
  return query
  select
    case
      when h.id is not null and h.updated_at > coalesce(r.reviewed_at, r.updated_at) then h.cluster
      else r.cluster
    end as cluster,
    case
      when h.id is not null and h.updated_at > coalesce(r.reviewed_at, r.updated_at) then h.block_or_unit
      else r.block_or_unit
    end as block_or_unit,
    coalesce(h.id, r.matched_household_id) as household_id,
    r.status::text as registration_status,
    coalesce(r.admin_note, '')::text as admin_note,
    r.display_name::text as display_name,
    'approved_registration'::text as source
  from public.resident_registration_requests r
  left join public.households h on h.id = r.matched_household_id
  where r.status = 'approved'
    and (
      r.requested_user_id = v_user_id
      or (coalesce(v_email, '') <> '' and lower(r.email::text) = v_email)
    )
  order by coalesce(r.reviewed_at, r.updated_at) desc, r.updated_at desc, r.created_at desc
  limit 1;

  if found then
    return;
  end if;

  -- Priority 2: Verified household linked via head_user_id or household_members
  return query
  select
    h.cluster,
    h.block_or_unit,
    h.id as household_id,
    'approved'::text as registration_status,
    ''::text as admin_note,
    coalesce(h.primary_contact_name, '')::text as display_name,
    'household'::text as source
  from public.households h
  where h.head_user_id = v_user_id
     or exists (
       select 1
       from public.household_members hm
       where hm.household_id = h.id
         and hm.user_id = v_user_id
     )
  order by
    case when h.head_user_id = v_user_id then 0 else 1 end,
    h.updated_at desc
  limit 1;

  if found then
    return;
  end if;

  -- Priority 3: Latest pending_review or rejected registration request
  return query
  select
    r.cluster,
    r.block_or_unit,
    r.matched_household_id as household_id,
    r.status::text as registration_status,
    coalesce(r.admin_note, '')::text as admin_note,
    r.display_name::text as display_name,
    'registration_request'::text as source
  from public.resident_registration_requests r
  where r.status in ('pending_review', 'rejected')
    and (
      r.requested_user_id = v_user_id
      or (coalesce(v_email, '') <> '' and lower(r.email::text) = v_email)
    )
  order by
    case when r.status = 'pending_review' then 0 else 1 end,
    r.updated_at desc,
    r.created_at desc
  limit 1;
end;
$$;

revoke all on function public.get_my_resident_address() from public;
grant execute on function public.get_my_resident_address() to authenticated;

-- 3. One-time safe cleanup: supersede duplicate approved requests keeping the newest per resident
with ranked_approved as (
  select
    r.id,
    row_number() over (
      partition by coalesce(r.requested_user_id::text, lower(r.email::text))
      order by coalesce(r.reviewed_at, r.updated_at) desc, r.updated_at desc, r.created_at desc
    ) as rn
  from public.resident_registration_requests r
  where r.status = 'approved'
)
update public.resident_registration_requests r
set status     = 'cancelled',
    admin_note = concat_ws(E'\n', nullif(r.admin_note, ''), 'Digantikan oleh persetujuan alamat terbaru'),
    updated_at = now()
from ranked_approved ra
where r.id = ra.id
  and ra.rn > 1;

-- Detach old household links for residents whose newest approved request points to a different household
with latest_approved as (
  select distinct on (coalesce(r.requested_user_id::text, lower(r.email::text)))
    r.requested_user_id,
    r.matched_household_id
  from public.resident_registration_requests r
  where r.status = 'approved'
    and r.requested_user_id is not null
    and r.matched_household_id is not null
  order by
    coalesce(r.requested_user_id::text, lower(r.email::text)),
    coalesce(r.reviewed_at, r.updated_at) desc,
    r.updated_at desc,
    r.created_at desc
)
update public.households h
set head_user_id = null,
    updated_at   = now()
from latest_approved la
where h.head_user_id = la.requested_user_id
  and h.id <> la.matched_household_id;

with latest_approved as (
  select distinct on (coalesce(r.requested_user_id::text, lower(r.email::text)))
    r.requested_user_id,
    r.matched_household_id
  from public.resident_registration_requests r
  where r.status = 'approved'
    and r.requested_user_id is not null
    and r.matched_household_id is not null
  order by
    coalesce(r.requested_user_id::text, lower(r.email::text)),
    coalesce(r.reviewed_at, r.updated_at) desc,
    r.updated_at desc,
    r.created_at desc
)
delete from public.household_members hm
using latest_approved la
where hm.user_id = la.requested_user_id
  and hm.household_id <> la.matched_household_id;

-- 4. Ensure supabase_realtime publishes changes to resident_registration_requests
do $$
begin
  execute 'alter publication supabase_realtime add table public.resident_registration_requests';
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;
