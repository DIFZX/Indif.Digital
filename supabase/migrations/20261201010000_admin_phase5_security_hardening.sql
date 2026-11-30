-- Fase 5: Security & Database Hardening Migration (100% Lokal, Additive, Backward-Compatible)
-- CATATAN PENTING:
-- 1. DILARANG dijalankan ke Supabase production sebelum izin eksplisit pemilik proyek.
-- 2. Menambahkan `set search_path = ''` pada helper SQL murni (kepatuhan Supabase Security Advisor).
-- 3. Memperketat guard trigger agar flag `app.allow_legacy_migration` hanya dihormati untuk role
--    superuser/migrasi database (`postgres`, `supabase_admin`, `service_role`), bukan `authenticated`/`anon`.
-- 4. Memastikan pelanggan legacy terkunci tetap dapat menerima RSVP, ucapan, views, dan menyimpan
--    pesan WhatsApp sendiri melalui token dashboard pelanggan yang sah.

begin;

-- 1. Tambahkan `set search_path = ''` pada fungsi helper Fase 1
create or replace function public.is_valid_media_uri(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value is not null
    and char_length(value) between 8 and 1024
    and value ~ '^(/media/|r2://)[^[:cntrl:]]+$'
    and position('..' in value) = 0
    and position('\' in value) = 0;
$$;

create or replace function public.is_reserved_invitation_slug(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(coalesce(candidate, ''))) = any (array[
    'admin',
    'api',
    'auth',
    'assets',
    'dashboard',
    'expired',
    'favicon',
    'login',
    'logout',
    'media',
    'preview',
    'r2',
    'robots',
    'sitemap',
    'static',
    '_next'
  ]);
$$;

-- 2. Perketat trigger proteksi 5 undangan production agar `app.allow_legacy_migration`
--    dan `app.allow_putri_al_conversion` hanya dihormati untuk role superuser/migrasi DDL
--    (`postgres`, `supabase_admin`), BUKAN `service_role`, `authenticated`, maupun `anon`.
create or replace function public.prevent_legacy_invitation_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_migration_role boolean := current_user in ('postgres', 'supabase_admin');
  allow_migration boolean := is_migration_role
    and coalesce(current_setting('app.allow_legacy_migration', true), '') = 'on';
  allow_putri_conversion boolean := is_migration_role
    and old.slug = 'putri-dan-al'
    and coalesce(current_setting('app.allow_putri_al_conversion', true), '') = 'on';
begin
  if (
    old.slug in ('sari-dan-andi', 'james-dan-dina', 'nisa-dan-catur', 'tania-dan-idil')
    or old.id = 'a3096757-c977-4815-8f1a-e1414e31bea2'::uuid
  )
    and not allow_migration
  then
    raise exception 'Permanent legacy production invitation (%) cannot be modified, unlocked, or deleted', old.slug
      using errcode = '42501';
  end if;

  if old.is_legacy_protected
    and not allow_migration
    and not allow_putri_conversion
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
  is_migration_role boolean := current_user in ('postgres', 'supabase_admin');
  allow_migration boolean := is_migration_role
    and coalesce(current_setting('app.allow_legacy_migration', true), '') = 'on';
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
    and not allow_migration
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

-- 2b. Perketat RPC SECURITY DEFINER `rollback_invitation_to_revision`:
--     Verifikasi role Owner & proteksi 5 pelanggan SEBELUM membaca tabel revisi (mencegah oracle eksistensi revisi).
create or replace function public.rollback_invitation_to_revision(
  target_invitation_id uuid,
  target_revision_number integer,
  expected_current_revision integer,
  rollback_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  is_owner_caller boolean;
  target_slug text;
  target_protected boolean;
  snap jsonb;
begin
  select exists(
    select 1 from public.admin_profiles
    where id = caller_id and role = 'owner'
  ) into is_owner_caller;

  if not coalesce(is_owner_caller, false) then
    raise exception 'Only owner admins can rollback invitation revisions'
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
    raise exception 'Legacy production invitation (%) is protected and cannot be rolled back', target_slug
      using errcode = '42501';
  end if;

  select snapshot into snap
  from public.invitation_revisions
  where invitation_id = target_invitation_id
    and revision_number = target_revision_number;

  if snap is null then
    raise exception 'Target revision #% not found', target_revision_number
      using errcode = 'P0002';
  end if;

  return public.commit_invitation_publish(
    target_invitation_id,
    expected_current_revision,
    snap,
    coalesce(nullif(btrim(rollback_note), ''), format('Rollback ke revisi #%s', target_revision_number))
  );
end;
$$;

revoke all on function public.rollback_invitation_to_revision(uuid, integer, integer, text) from public, anon;
grant execute on function public.rollback_invitation_to_revision(uuid, integer, integer, text) to authenticated;

-- 3. Perbarui CHECK constraint `templates.thumbnail_path` agar menerima baik `/media/...` (legacy)
--    maupun `r2://templates/...` / `r2://catalog/...` (template baru R2-native) sesuai aturan FUTURE_R2_ONLY.
alter table public.templates
  drop constraint if exists templates_thumbnail_path_media_check,
  add constraint templates_thumbnail_path_media_check
    check (thumbnail_path is null or public.is_valid_media_uri(thumbnail_path));

-- 4. Indeks tambahan untuk performa query Admin Dashboard & audit log tanpa mengubah perilaku publik
create index if not exists invitations_lifecycle_stage_idx
  on public.invitations (lifecycle_stage, updated_at desc);

create index if not exists admin_audit_logs_actor_created_idx
  on public.admin_audit_logs (actor_id, created_at desc);

commit;
