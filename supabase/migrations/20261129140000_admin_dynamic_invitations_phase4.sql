-- Fase 4 (Subphase 4A): Dynamic Invitation CMS Complete Schema, Draft-Revision Staging,
-- Optimistic Concurrency, Extended Customer CRM, Lifecycle Stages, & Explicit Single-Client
-- Migration Mechanism for Putri & AL (while keeping Sari & Andi, James & Dina, Nisa & Catur permanently locked).
--
-- CATATAN PENTING:
-- File migrasi ini 100% lokal, additive, dan backward-compatible.
-- TIDAK dijalankan ke database Supabase production sebelum persetujuan eksplisit pemilik proyek.

begin;

-- 1. Perluasan modul Manajemen Pelanggan (CRM) pada public.customers
alter table public.customers
  add column if not exists order_date date not null default current_date,
  add column if not exists work_status text not null default 'new',
  add column if not exists ordered_template_slug text,
  add column if not exists package_tier text not null default '12_months',
  add column if not exists payment_status text not null default 'unpaid';

alter table public.customers
  drop constraint if exists customers_work_status_check,
  add constraint customers_work_status_check
    check (work_status in ('new', 'in_progress', 'review', 'published', 'completed', 'cancelled'));

alter table public.customers
  drop constraint if exists customers_package_tier_check,
  add constraint customers_package_tier_check
    check (package_tier in ('3_months', '6_months', '12_months', 'lifetime', 'custom'));

alter table public.customers
  drop constraint if exists customers_payment_status_check,
  add constraint customers_payment_status_check
    check (payment_status in ('unpaid', 'dp', 'paid', 'refunded'));

create index if not exists customers_work_payment_idx
  on public.customers (work_status, payment_status);

-- 2. Perluasan public.invitations untuk lifecycle lengkap, slug lock, working draft revisi,
--    dan optimistic concurrency (tanpa mengganggu undangan yang sedang tayang publik)
alter table public.invitations
  add column if not exists lifecycle_stage text not null default 'draft',
  add column if not exists slug_locked boolean not null default false,
  add column if not exists working_draft jsonb,
  add column if not exists working_draft_updated_at timestamptz,
  add column if not exists working_draft_actor_id uuid references auth.users(id) on delete set null,
  add column if not exists migrated_from_legacy_at timestamptz;

alter table public.invitations
  drop constraint if exists invitations_lifecycle_stage_check,
  add constraint invitations_lifecycle_stage_check
    check (lifecycle_stage in ('draft', 'published', 'unpublished', 'archived'));

alter table public.invitations
  drop constraint if exists invitations_working_draft_object_check,
  add constraint invitations_working_draft_object_check
    check (working_draft is null or jsonb_typeof(working_draft) = 'object');

-- Sinkronisasi awal lifecycle_stage & slug_locked untuk baris yang sudah ada
do $$
begin
  perform set_config('app.allow_legacy_migration', 'on', true);

  update public.invitations
  set
    lifecycle_stage = case
      when status = 'published' then 'published'
      when status = 'archived' then 'archived'
      else 'draft'
    end,
    slug_locked = (status = 'published' or published_at is not null);
end;
$$;

-- Trigger sinkronisasi dua arah status <-> lifecycle_stage + penguncian slug otomatis setelah publish
create or replace function public.sync_invitation_lifecycle_and_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Jika hanya kolom status lama yang diubah oleh kode legacy, selaraskan lifecycle_stage
    if new.status is distinct from old.status and new.lifecycle_stage is not distinct from old.lifecycle_stage then
      new.lifecycle_stage := case
        when new.status = 'published' then 'published'
        when new.status = 'archived' then 'archived'
        else 'draft'
      end;
    else
      new.status := case
        when new.lifecycle_stage = 'published' then 'published'::public.invitation_status
        when new.lifecycle_stage = 'archived' then 'archived'::public.invitation_status
        else 'draft'::public.invitation_status
      end;
    end if;

    -- Slug yang sudah pernah dipublikasikan dikunci secara default agar link tamu tidak rusak
    if old.slug_locked and new.slug is distinct from old.slug then
      raise exception 'Published invitation slug (%) is locked and cannot be changed', old.slug
        using errcode = '42501';
    end if;
  else
    new.status := case
      when new.lifecycle_stage = 'published' then 'published'::public.invitation_status
      when new.lifecycle_stage = 'archived' then 'archived'::public.invitation_status
      else 'draft'::public.invitation_status
    end;
  end if;

  if new.status = 'published' then
    new.published_at := coalesce(new.published_at, now());
    new.slug_locked := true;
  end if;

  if new.lifecycle_stage = 'archived' then
    new.archived_at := coalesce(new.archived_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists sync_invitation_lifecycle on public.invitations;
create trigger sync_invitation_lifecycle
before insert or update on public.invitations
for each row execute function public.sync_invitation_lifecycle_and_slug();

-- 3. Perketat trigger proteksi 3 pelanggan legacy permanen + mekanisme khusus Putri & AL
create or replace function public.prevent_legacy_invitation_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Tiga pelanggan legacy permanen TIDAK PERNAH boleh dibuka kuncinya melalui mekanisme konversi aplikasi
  if old.slug in ('sari-dan-andi', 'james-dan-dina', 'nisa-dan-catur')
    and coalesce(current_setting('app.allow_legacy_migration', true), '') <> 'on'
  then
    raise exception 'Permanent legacy production invitation (%) cannot be modified, unlocked, or deleted', old.slug
      using errcode = '42501';
  end if;

  -- Baris mana pun yang masih bertanda is_legacy_protected = true tetap terkunci kecuali konversi eksplisit putri-dan-al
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

-- 4. Izinkan Owner memperbarui share_message_template pelanggan non-legacy dari dashboard admin
grant update (share_message_template) on table public.invitation_dashboard_access to authenticated;

drop policy if exists "owners can update non-legacy share message" on public.invitation_dashboard_access;
create policy "owners can update non-legacy share message"
on public.invitation_dashboard_access
for update
to authenticated
using (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
  and exists (
    select 1 from public.invitations as inv
    where inv.id = invitation_id and not inv.is_legacy_protected
  )
)
with check (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
  and exists (
    select 1 from public.invitations as inv
    where inv.id = invitation_id and not inv.is_legacy_protected
  )
);

-- 5. RPC Transaksional Publish / Publish Perubahan dengan Optimistic Concurrency Check
--    (menerapkan perubahan secara atomik di DB + mencatat snapshot revision + audit log)
create or replace function public.commit_invitation_publish(
  target_invitation_id uuid,
  expected_revision integer,
  patch jsonb,
  change_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  caller_username text;
  current_row public.invitations%rowtype;
  next_rev integer;
  snapshot_payload jsonb;
begin
  select username into caller_username
  from public.admin_profiles
  where id = caller_id and role = 'owner';

  if caller_username is null then
    raise exception 'Only owner admins can publish invitations'
      using errcode = '42501';
  end if;

  select * into current_row
  from public.invitations
  where id = target_invitation_id
  for update;

  if current_row.id is null then
    raise exception 'Invitation not found'
      using errcode = 'P0002';
  end if;

  if current_row.is_legacy_protected then
    raise exception 'Legacy production invitation (%) is protected', current_row.slug
      using errcode = '42501';
  end if;

  if current_row.current_revision <> expected_revision then
    raise exception 'Revision conflict: expected %, actual % (another Owner saved newer changes)',
      expected_revision, current_row.current_revision
      using errcode = '40001';
  end if;

  next_rev := current_row.current_revision + 1;

  update public.invitations
  set
    template_id = coalesce(nullif(btrim(patch->>'template_id'), '')::uuid, template_id),
    customer_id = case when patch ? 'customer_id' then nullif(btrim(patch->>'customer_id'), '')::uuid else customer_id end,
    slug = coalesce(nullif(btrim(patch->>'slug'), ''), slug),
    lifecycle_stage = 'published',
    plan_tier = coalesce(nullif(patch->>'plan_tier', ''), plan_tier),
    expires_at = case when patch ? 'expires_at' then nullif(btrim(patch->>'expires_at'), '')::timestamptz else expires_at end,
    bride_name = coalesce(patch->>'bride_name', bride_name),
    bride_short_name = coalesce(patch->>'bride_short_name', bride_short_name),
    bride_parents = coalesce(patch->>'bride_parents', bride_parents),
    bride_photo_path = case when patch ? 'bride_photo_path' then nullif(patch->>'bride_photo_path', '') else bride_photo_path end,
    groom_name = coalesce(patch->>'groom_name', groom_name),
    groom_short_name = coalesce(patch->>'groom_short_name', groom_short_name),
    groom_parents = coalesce(patch->>'groom_parents', groom_parents),
    groom_photo_path = case when patch ? 'groom_photo_path' then nullif(patch->>'groom_photo_path', '') else groom_photo_path end,
    event_date = coalesce(nullif(btrim(patch->>'event_date'), '')::date, event_date),
    ceremony_time = coalesce(patch->>'ceremony_time', ceremony_time),
    reception_time = coalesce(patch->>'reception_time', reception_time),
    venue_name = coalesce(patch->>'venue_name', venue_name),
    venue_address = coalesce(patch->>'venue_address', venue_address),
    maps_url = case when patch ? 'maps_url' then nullif(patch->>'maps_url', '') else maps_url end,
    opening_text = coalesce(patch->>'opening_text', opening_text),
    quote_text = coalesce(patch->>'quote_text', quote_text),
    quote_source = coalesce(patch->>'quote_source', quote_source),
    story = case when patch ? 'story' then patch->'story' else story end,
    story_image_path = case when patch ? 'story_image_path' then nullif(patch->>'story_image_path', '') else story_image_path end,
    cover_path = coalesce(nullif(patch->>'cover_path', ''), cover_path),
    profile_path = case when patch ? 'profile_path' then nullif(patch->>'profile_path', '') else profile_path end,
    gallery_paths = case
      when patch ? 'gallery_paths' and jsonb_typeof(patch->'gallery_paths') = 'array' then
        array(select jsonb_array_elements_text(patch->'gallery_paths'))
      else gallery_paths
    end,
    music_path = case when patch ? 'music_path' then nullif(patch->>'music_path', '') else music_path end,
    gift_info = case when patch ? 'gift_info' then patch->'gift_info' else gift_info end,
    theme_overrides = case when patch ? 'theme_overrides' then patch->'theme_overrides' else theme_overrides end,
    closing_text = coalesce(patch->>'closing_text', closing_text),
    closing_greeting = coalesce(patch->>'closing_greeting', closing_greeting),
    working_draft = null,
    working_draft_updated_at = null,
    working_draft_actor_id = null,
    current_revision = next_rev
  where id = target_invitation_id
  returning * into current_row;

  snapshot_payload := jsonb_build_object(
    'template_id', current_row.template_id,
    'bride_name', current_row.bride_name,
    'bride_short_name', current_row.bride_short_name,
    'bride_parents', current_row.bride_parents,
    'bride_photo_path', current_row.bride_photo_path,
    'groom_name', current_row.groom_name,
    'groom_short_name', current_row.groom_short_name,
    'groom_parents', current_row.groom_parents,
    'groom_photo_path', current_row.groom_photo_path,
    'event_date', current_row.event_date,
    'ceremony_time', current_row.ceremony_time,
    'reception_time', current_row.reception_time,
    'venue_name', current_row.venue_name,
    'venue_address', current_row.venue_address,
    'maps_url', current_row.maps_url,
    'opening_text', current_row.opening_text,
    'quote_text', current_row.quote_text,
    'quote_source', current_row.quote_source,
    'story', current_row.story,
    'story_image_path', current_row.story_image_path,
    'cover_path', current_row.cover_path,
    'profile_path', current_row.profile_path,
    'gallery_paths', to_jsonb(current_row.gallery_paths),
    'music_path', current_row.music_path,
    'gift_info', current_row.gift_info,
    'theme_overrides', current_row.theme_overrides,
    'closing_text', current_row.closing_text,
    'closing_greeting', current_row.closing_greeting,
    'plan_tier', current_row.plan_tier,
    'expires_at', current_row.expires_at
  );

  insert into public.invitation_revisions (invitation_id, revision_number, snapshot, change_note, actor_id)
  values (
    target_invitation_id,
    next_rev,
    snapshot_payload,
    coalesce(btrim(change_note), ''),
    caller_id
  );

  insert into public.admin_audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  values (
    caller_id,
    'owner',
    'publish_invitation',
    'invitation',
    target_invitation_id::text,
    jsonb_build_object(
      'username', caller_username,
      'slug', current_row.slug,
      'revision', next_rev,
      'note', coalesce(btrim(change_note), '')
    )
  );

  return jsonb_build_object(
    'id', current_row.id,
    'slug', current_row.slug,
    'status', current_row.status,
    'lifecycle_stage', current_row.lifecycle_stage,
    'current_revision', current_row.current_revision
  );
end;
$$;

revoke all on function public.commit_invitation_publish(uuid, integer, jsonb, text) from public, anon;
grant execute on function public.commit_invitation_publish(uuid, integer, jsonb, text) to authenticated;

-- 6. RPC Rollback Revisi Tanpa Mengubah ID, Slug, KEY Dashboard, RSVP, Ucapan, atau Views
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
  snap jsonb;
begin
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

-- 7. Mekanisme Migrasi Khusus SATU Pelanggan (`putri-dan-al` SAJA) — Owner-Only & Diaudit
--    TIDAK BISA digunakan untuk sari-dan-andi, james-dan-dina, maupun nisa-dan-catur.
create or replace function public.convert_putri_dan_al_to_dynamic(
  confirm_slug text,
  r2_media_patch jsonb default null,
  migration_note text default 'Konversi terencana Putri & AL ke Dynamic Invitation CMS'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  caller_username text;
  target_row public.invitations%rowtype;
  baseline_snapshot jsonb;
begin
  select username into caller_username
  from public.admin_profiles
  where id = caller_id and role = 'owner';

  if caller_username is null then
    raise exception 'Only owner admins can execute Putri & AL dynamic conversion'
      using errcode = '42501';
  end if;

  if btrim(coalesce(confirm_slug, '')) <> 'putri-dan-al' then
    raise exception 'Conversion rejected: ONLY putri-dan-al is authorized (received: %)', coalesce(confirm_slug, 'null')
      using errcode = '42501';
  end if;

  select * into target_row
  from public.invitations
  where slug = 'putri-dan-al'
  for update;

  if target_row.id is null then
    raise exception 'Invitation putri-dan-al not found'
      using errcode = 'P0002';
  end if;

  -- Simpan snapshot baseline kondisi legacy asli pada revisi #1 jika belum ada
  baseline_snapshot := jsonb_build_object(
    'template_id', target_row.template_id,
    'bride_name', target_row.bride_name,
    'bride_short_name', target_row.bride_short_name,
    'bride_parents', target_row.bride_parents,
    'bride_photo_path', target_row.bride_photo_path,
    'groom_name', target_row.groom_name,
    'groom_short_name', target_row.groom_short_name,
    'groom_parents', target_row.groom_parents,
    'groom_photo_path', target_row.groom_photo_path,
    'event_date', target_row.event_date,
    'ceremony_time', target_row.ceremony_time,
    'reception_time', target_row.reception_time,
    'venue_name', target_row.venue_name,
    'venue_address', target_row.venue_address,
    'maps_url', target_row.maps_url,
    'opening_text', target_row.opening_text,
    'quote_text', target_row.quote_text,
    'quote_source', target_row.quote_source,
    'story', target_row.story,
    'story_image_path', target_row.story_image_path,
    'cover_path', target_row.cover_path,
    'profile_path', target_row.profile_path,
    'gallery_paths', to_jsonb(target_row.gallery_paths),
    'music_path', target_row.music_path,
    'gift_info', target_row.gift_info,
    'theme_overrides', target_row.theme_overrides,
    'closing_text', target_row.closing_text,
    'closing_greeting', target_row.closing_greeting,
    'plan_tier', 'lifetime',
    'expires_at', null
  );

  insert into public.invitation_revisions (invitation_id, revision_number, snapshot, change_note, actor_id)
  values (
    target_row.id,
    1,
    baseline_snapshot,
    'Baseline snapshot asli sebelum konversi dinamis Putri & AL (media lokal)',
    caller_id
  )
  on conflict (invitation_id, revision_number) do nothing;

  perform set_config('app.allow_putri_al_conversion', 'on', true);

  update public.invitations
  set
    is_legacy_protected = false,
    migrated_from_legacy_at = coalesce(migrated_from_legacy_at, now()),
    slug_locked = true,
    lifecycle_stage = 'published',
    plan_tier = 'lifetime',
    expires_at = null,
    current_revision = greatest(current_revision, 1)
  where id = target_row.id
  returning * into target_row;

  -- Jika disertakan patch media R2 yang sudah terverifikasi, terapkan sebagai revisi baru tanpa mengubah konten lain
  if r2_media_patch is not null and jsonb_typeof(r2_media_patch) = 'object' then
    perform public.commit_invitation_publish(
      target_row.id,
      target_row.current_revision,
      r2_media_patch,
      migration_note
    );
  end if;

  insert into public.admin_audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  values (
    caller_id,
    'owner',
    'convert_putri_dan_al_dynamic',
    'invitation',
    target_row.id::text,
    jsonb_build_object(
      'username', caller_username,
      'slug', 'putri-dan-al',
      'with_r2_patch', r2_media_patch is not null
    )
  );

  select * into target_row from public.invitations where id = target_row.id;
  return jsonb_build_object(
    'id', target_row.id,
    'slug', target_row.slug,
    'is_legacy_protected', target_row.is_legacy_protected,
    'current_revision', target_row.current_revision,
    'migrated_from_legacy_at', target_row.migrated_from_legacy_at
  );
end;
$$;

revoke all on function public.convert_putri_dan_al_to_dynamic(text, jsonb, text) from public, anon;
grant execute on function public.convert_putri_dan_al_to_dynamic(text, jsonb, text) to authenticated;

-- RPC Rollback Khusus Putri & AL kembali ke mode Legacy + Media Lokal Asli (Revisi #1)
create or replace function public.rollback_putri_dan_al_to_legacy()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  caller_username text;
  target_row public.invitations%rowtype;
begin
  select username into caller_username
  from public.admin_profiles
  where id = caller_id and role = 'owner';

  if caller_username is null then
    raise exception 'Only owner admins can rollback Putri & AL to legacy mode'
      using errcode = '42501';
  end if;

  select * into target_row from public.invitations where slug = 'putri-dan-al' for update;
  if target_row.id is null then
    raise exception 'Invitation putri-dan-al not found' using errcode = 'P0002';
  end if;

  if not target_row.is_legacy_protected then
    perform public.rollback_invitation_to_revision(
      target_row.id,
      1,
      target_row.current_revision,
      'Rollback penuh Putri & AL ke baseline media lokal asli'
    );

    update public.invitations
    set is_legacy_protected = true
    where id = target_row.id;
  end if;

  insert into public.admin_audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  values (
    caller_id,
    'owner',
    'rollback_putri_dan_al_legacy',
    'invitation',
    target_row.id::text,
    jsonb_build_object('username', caller_username, 'slug', 'putri-dan-al')
  );

  select * into target_row from public.invitations where id = target_row.id;
  return jsonb_build_object(
    'id', target_row.id,
    'slug', target_row.slug,
    'is_legacy_protected', target_row.is_legacy_protected,
    'cover_path', target_row.cover_path,
    'current_revision', target_row.current_revision
  );
end;
$$;

revoke all on function public.rollback_putri_dan_al_to_legacy() from public, anon;
grant execute on function public.rollback_putri_dan_al_to_legacy() to authenticated;

commit;
