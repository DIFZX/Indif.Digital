-- Fase 4.1: Hard-Lock Permanen Tania & Idil (`tania-dan-idil` / `a3096757-c977-4815-8f1a-e1414e31bea2`)
-- bersama 3 pelanggan legacy permanen (`sari-dan-andi`, `james-dan-dina`, `nisa-dan-catur`)
-- serta proteksi tambahan rotasi KEY & share_message_template untuk seluruh 5 pelanggan terproteksi.
--
-- CATATAN PENTING:
-- File migrasi ini 100% lokal, additive, dan backward-compatible.
-- DILARANG dijalankan ke database Supabase production sebelum persetujuan eksplisit pemilik proyek.

begin;

-- 1. Tandai `tania-dan-idil` sebagai protected production invitation (idempotent)
do $$
begin
  perform set_config('app.allow_legacy_migration', 'on', true);

  update public.invitations
  set
    status = 'published',
    lifecycle_stage = 'published',
    is_legacy_protected = true,
    slug_locked = true,
    plan_tier = 'lifetime',
    expires_at = null,
    published_at = coalesce(published_at, created_at)
  where slug in (
    'nisa-dan-catur',
    'james-dan-dina',
    'sari-dan-andi',
    'putri-dan-al',
    'tania-dan-idil'
  )
  or id = 'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid;
end;
$$;

-- 2. Perketat trigger proteksi 4 pelanggan production permanen + mekanisme khusus Putri & AL
create or replace function public.prevent_legacy_invitation_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    old.slug in ('sari-dan-andi', 'james-dan-dina', 'nisa-dan-catur', 'tania-dan-idil')
    or old.id = 'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid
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

-- 3. Proteksi tabel `invitation_dashboard_access` agar KEY (`access_token`) pelanggan
--    production terkunci tidak pernah dapat dirotasi atau dihapus (sembari tetap mengizinkan
--    mempelai menyimpan template pesan mereka sendiri melalui RPC ber-token `save_invitation_share_message`).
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
    or target_slug in ('sari-dan-andi', 'james-dan-dina', 'nisa-dan-catur', 'tania-dan-idil')
    or old.invitation_id = 'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid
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

drop trigger if exists protect_legacy_dashboard_access on public.invitation_dashboard_access;
create trigger protect_legacy_dashboard_access
before update or delete on public.invitation_dashboard_access
for each row execute function public.prevent_legacy_dashboard_access_mutation();

-- 4. Selaraskan kedua nama RPC rotasi KEY dashboard pelanggan agar Owner-only & menolak seluruh 5 pelanggan terkunci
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
    or target_slug in ('sari-dan-andi', 'james-dan-dina', 'nisa-dan-catur', 'tania-dan-idil')
    or target_invitation_id = 'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid
  then
    raise exception 'Legacy production invitation (%) dashboard key is protected', target_slug
      using errcode = '42501';
  end if;

  insert into public.invitation_dashboard_access (invitation_id, access_token)
  values (target_invitation_id, new_token)
  on conflict (invitation_id) do update
    set access_token = excluded.access_token;

  insert into public.admin_audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  values (
    caller_id,
    'owner',
    'rotate_dashboard_key',
    'dashboard_key',
    target_invitation_id::text,
    jsonb_build_object('slug', target_slug)
  );

  return new_token;
end;
$$;

revoke all on function public.rotate_invitation_dashboard_key(uuid) from public, anon;
grant execute on function public.rotate_invitation_dashboard_key(uuid) to authenticated;

create or replace function public.rotate_client_dashboard_token(target_invitation_id uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select public.rotate_invitation_dashboard_key(target_invitation_id);
$$;

revoke all on function public.rotate_client_dashboard_token(uuid) from public, anon;
grant execute on function public.rotate_client_dashboard_token(uuid) to authenticated;

commit;
