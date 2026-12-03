-- Hard-Lock Permanen Dina & Deden (`dina-dan-deden` / `9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93`)
-- bersama 6 pelanggan production terkunci lainnya (mempertahankan paket 6 bulan & expires_at miliknya).

begin;

do $$
begin
  perform set_config('app.allow_legacy_migration', 'on', true);

  update public.invitations
  set
    status = 'published',
    lifecycle_stage = 'published',
    is_legacy_protected = true,
    slug_locked = true,
    published_at = coalesce(published_at, created_at)
  where slug = 'dina-dan-deden'
     or id = '9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93'::uuid;
end;
$$;

create or replace function public.prevent_legacy_invitation_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    old.slug in (
      'sari-dan-andi',
      'james-dan-dina',
      'nisa-dan-catur',
      'tania-dan-idil',
      'angga-dan-asyifa',
      'dina-dan-deden'
    )
    or old.id in (
      'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid,
      'f65d7e2c-d8b0-4ef4-837f-da197436a603'::uuid,
      '9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93'::uuid
    )
  )
    and coalesce(current_setting('app.allow_legacy_migration', true), '') <> 'on'
  then
    raise exception 'Permanent legacy production invitation (%) cannot be modified, unlocked, or deleted', old.slug
      using errcode = '42501';
  end if;

  if old.is_legacy_protected
    and coalesce(current_setting('app.allow_legacy_migration', true), '') <> 'on'
    and not (
      old.slug = 'putri-dan-al'
      and coalesce(current_setting('app.allow_putri_al_conversion', true), '') = 'on'
    )
  then
    raise exception 'Legacy production invitation (%) is protected and cannot be modified or deleted', old.slug
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.prevent_legacy_dashboard_access_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_slug text;
  target_protected boolean;
begin
  select slug, is_legacy_protected
  into target_slug, target_protected
  from public.invitations
  where id = old.invitation_id;

  if (
    target_protected
    or target_slug in (
      'sari-dan-andi',
      'james-dan-dina',
      'nisa-dan-catur',
      'tania-dan-idil',
      'angga-dan-asyifa',
      'dina-dan-deden'
    )
    or old.invitation_id in (
      'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid,
      'f65d7e2c-d8b0-4ef4-837f-da197436a603'::uuid,
      '9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93'::uuid
    )
  )
    and coalesce(current_setting('app.allow_legacy_migration', true), '') <> 'on'
  then
    if tg_op = 'DELETE'
      or new.access_token is distinct from old.access_token
      or new.invitation_id is distinct from old.invitation_id
    then
      raise exception 'Dashboard access key for protected invitation (%) cannot be rotated or deleted', coalesce(target_slug, old.invitation_id::text)
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.rotate_invitation_dashboard_key(target_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  is_owner boolean;
  target_slug text;
  target_protected boolean;
  new_token uuid := gen_random_uuid();
begin
  select exists (
    select 1 from public.admin_profiles
    where id = caller_id and role = 'owner'
  ) into is_owner;

  if not is_owner then
    raise exception 'Only owner admins can rotate client dashboard keys'
      using errcode = '42501';
  end if;

  select slug, is_legacy_protected
  into target_slug, target_protected
  from public.invitations
  where id = target_invitation_id;

  if target_slug is null then
    raise exception 'Invitation not found'
      using errcode = 'P0002';
  end if;

  if target_protected
    or target_slug in (
      'sari-dan-andi',
      'james-dan-dina',
      'nisa-dan-catur',
      'tania-dan-idil',
      'angga-dan-asyifa',
      'dina-dan-deden'
    )
    or target_invitation_id in (
      'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid,
      'f65d7e2c-d8b0-4ef4-837f-da197436a603'::uuid,
      '9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93'::uuid
    )
  then
    raise exception 'Legacy production invitation (%) dashboard key is protected', target_slug
      using errcode = '42501';
  end if;

  insert into public.invitation_dashboard_access (invitation_id, access_token)
  values (target_invitation_id, new_token)
  on conflict (invitation_id) do update
    set access_token = excluded.access_token;

  return new_token;
end;
$$;

commit;
