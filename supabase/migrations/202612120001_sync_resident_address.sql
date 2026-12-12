-- ====================================================================
-- CGV10 Resident Address Sync & Single-Source Lookup
-- File: supabase/migrations/202612120001_sync_resident_address.sql
--
-- Safety guarantees:
-- 1. Does NOT modify any RLS policies on households or household_members
--    (prevents infinite RLS recursion).
-- 2. Adds read-only SECURITY DEFINER RPC get_my_resident_address() for auth.uid().
-- 3. Replaces admin_update_household & admin_update_resident_registration_request
--    with identical signatures so both tables stay synchronized.
-- ====================================================================

begin;

-- 1. Single read-only RPC for Portal Warga to resolve the logged-in resident's address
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
      when h.id is not null and h.updated_at > r.updated_at then h.cluster
      else r.cluster
    end as cluster,
    case
      when h.id is not null and h.updated_at > r.updated_at then h.block_or_unit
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
  order by r.updated_at desc, r.created_at desc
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

-- 2. Replace admin_update_household (identical signature) to also keep approved registration requests in sync
create or replace function public.admin_update_household(
  p_household_id uuid,
  p_cluster text,
  p_block_or_unit text,
  p_unit_number text default null,
  p_primary_contact_name text default null,
  p_primary_phone text default null,
  p_occupancy_status text default null,
  p_verification_status text default null,
  p_family_count integer default 0,
  p_vehicle_count integer default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  target_household public.households%rowtype;
  clean_cluster   text := btrim(coalesce(p_cluster, ''));
  clean_block     text := btrim(coalesce(p_block_or_unit, ''));
  clean_unit      text := nullif(btrim(coalesce(p_unit_number, '')), '');
  clean_name      text := nullif(btrim(coalesce(p_primary_contact_name, '')), '');
  clean_phone     text := nullif(btrim(coalesce(p_primary_phone, '')), '');
  clean_occupancy text := coalesce(nullif(p_occupancy_status, ''), 'active');
  clean_verif     public.verification_status;
  final_cluster   text;
  final_block     text;
begin
  if current_user_id is null or not public.has_permission('resident:write') then
    raise exception 'Akses pengelolaan data rumah diperlukan';
  end if;

  select *
  into target_household
  from public.households
  where id = p_household_id
  for update;

  if target_household.id is null then
    raise exception 'Data rumah tidak ditemukan';
  end if;

  clean_verif := coalesce(p_verification_status::public.verification_status, target_household.verification_status);
  final_cluster := coalesce(nullif(clean_cluster, ''), target_household.cluster);
  final_block := coalesce(nullif(clean_block, ''), target_household.block_or_unit);

  update public.households
  set cluster              = final_cluster,
      block_or_unit        = final_block,
      unit_number          = clean_unit,
      primary_contact_name = clean_name,
      primary_phone        = clean_phone,
      occupancy_status     = clean_occupancy,
      verification_status  = clean_verif,
      family_count         = greatest(0, coalesce(p_family_count, family_count)),
      vehicle_count        = greatest(0, coalesce(p_vehicle_count, vehicle_count)),
      updated_at           = now()
  where id = p_household_id;

  -- Keep approved resident_registration_requests pointing to this household synchronized
  update public.resident_registration_requests
  set cluster       = final_cluster,
      block_or_unit = final_block,
      updated_at    = now()
  where matched_household_id = p_household_id
    and status = 'approved'
    and (cluster is distinct from final_cluster or block_or_unit is distinct from final_block);

  -- Record audit log
  insert into public.audit_logs (
    actor_user_id,
    action,
    entity_type,
    entity_id,
    before_snapshot,
    after_snapshot
  )
  values (
    current_user_id,
    'household.updated',
    'household',
    p_household_id,
    to_jsonb(target_household),
    jsonb_build_object(
      'cluster', final_cluster,
      'block_or_unit', final_block,
      'primary_contact_name', clean_name,
      'primary_phone', clean_phone,
      'occupancy_status', clean_occupancy,
      'verification_status', clean_verif
    )
  );
end;
$$;

revoke all on function public.admin_update_household(uuid, text, text, text, text, text, text, text, integer, integer) from public;
grant execute on function public.admin_update_household(uuid, text, text, text, text, text, text, text, integer, integer) to authenticated;

-- 3. Replace admin_update_resident_registration_request (identical signature) to re-match household cleanly
create or replace function public.admin_update_resident_registration_request(
  p_request_id uuid,
  p_display_name text,
  p_phone text,
  p_email text,
  p_cluster text,
  p_block_or_unit text,
  p_status text default null,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id    uuid := auth.uid();
  target_request     public.resident_registration_requests%rowtype;
  clean_name         text := btrim(coalesce(p_display_name, ''));
  clean_phone        text := btrim(coalesce(p_phone, ''));
  clean_email        citext := lower(btrim(coalesce(p_email, '')))::citext;
  clean_cluster      text := btrim(coalesce(p_cluster, ''));
  clean_block        text := btrim(coalesce(p_block_or_unit, ''));
  clean_note         text := btrim(coalesce(p_admin_note, ''));
  new_status         text;
  new_household_id   uuid;
  existing_member_id uuid;
begin
  if current_user_id is null or not public.has_permission('resident:write') then
    raise exception 'Akses pengelolaan pendaftaran warga diperlukan';
  end if;

  if clean_name = '' then
    raise exception 'Nama warga tidak boleh kosong';
  end if;

  if clean_email::text !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Format email tidak valid';
  end if;

  select *
  into target_request
  from public.resident_registration_requests
  where id = p_request_id
  for update;

  if target_request.id is null then
    raise exception 'Data pendaftaran tidak ditemukan';
  end if;

  new_status := coalesce(nullif(p_status, ''), target_request.status);

  -- Re-match household using normalized cluster & unit when address is provided
  if clean_cluster <> '' and clean_block <> '' then
    select id
    into new_household_id
    from public.households
    where public.normalize_resident_cluster(cluster) = public.normalize_resident_cluster(clean_cluster)
      and public.normalize_resident_unit(block_or_unit) = public.normalize_resident_unit(clean_block)
    limit 1;

    if new_household_id is null then
      select id
      into new_household_id
      from public.households
      where public.normalize_resident_cluster(cluster) = public.normalize_resident_cluster(clean_cluster)
        and public.normalize_resident_unit(block_or_unit) =
            substring(public.normalize_resident_unit(clean_block) from '^[0-9]+')
      limit 1;
    end if;
  else
    new_household_id := target_request.matched_household_id;
  end if;

  update public.resident_registration_requests
  set display_name         = clean_name,
      phone                = clean_phone,
      email                = clean_email,
      cluster              = clean_cluster,
      block_or_unit        = clean_block,
      matched_household_id = new_household_id,
      status               = new_status,
      admin_note           = coalesce(nullif(clean_note, ''), admin_note),
      updated_at           = now()
  where id = p_request_id;

  -- If matched household changed, reconcile household_members link created via this request
  if new_household_id is distinct from target_request.matched_household_id then
    if new_household_id is null then
      delete from public.household_members
      where approved_via_request_id = p_request_id;
    else
      select id
      into existing_member_id
      from public.household_members
      where household_id = new_household_id
        and full_name = clean_name
      limit 1;

      if existing_member_id is not null then
        delete from public.household_members
        where approved_via_request_id = p_request_id
          and id <> existing_member_id;
      else
        update public.household_members
        set household_id = new_household_id,
            full_name    = clean_name,
            updated_at   = now()
        where approved_via_request_id = p_request_id;
      end if;
    end if;
  end if;

  -- If request is linked to a profile, update profile info too
  if target_request.requested_user_id is not null then
    update public.profiles
    set display_name = clean_name,
        phone        = clean_phone,
        updated_at   = now()
    where id = target_request.requested_user_id;
  end if;

  -- Record audit log
  insert into public.audit_logs (
    actor_user_id,
    action,
    entity_type,
    entity_id,
    before_snapshot,
    after_snapshot
  )
  values (
    current_user_id,
    'resident_registration.updated',
    'resident_registration_request',
    p_request_id,
    to_jsonb(target_request),
    jsonb_build_object(
      'display_name', clean_name,
      'email', clean_email,
      'phone', clean_phone,
      'cluster', clean_cluster,
      'block_or_unit', clean_block,
      'matched_household_id', new_household_id,
      'status', new_status,
      'admin_note', clean_note
    )
  );
end;
$$;

revoke all on function public.admin_update_resident_registration_request(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.admin_update_resident_registration_request(uuid, text, text, text, text, text, text, text) to authenticated;

-- 4. One-time safe backfill: align approved registration requests where linked household was updated more recently
update public.resident_registration_requests r
set cluster       = h.cluster,
    block_or_unit = h.block_or_unit,
    updated_at    = now()
from public.households h
where r.matched_household_id = h.id
  and r.status = 'approved'
  and h.updated_at > r.updated_at
  and (r.cluster is distinct from h.cluster or r.block_or_unit is distinct from h.block_or_unit);

commit;
