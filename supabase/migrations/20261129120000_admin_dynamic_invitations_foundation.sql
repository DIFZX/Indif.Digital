-- Fase 1: Pondasi Database Admin Dashboard & Sistem Undangan Dinamis InDif Digital
-- Catatan:
-- 1. 100% additive & backward-compatible terhadap 4 undangan production lama,
--    seluruh tabel RSVP/ucapan/views/dashboard keys, dan CMS penjualan (role = 'sales').
-- 2. Mendukung dua bucket Cloudflare R2:
--    - indifdigital-media (publik)
--    - indifdigital-media-private (draft/privat, tanpa akses publik)
-- 3. Tidak mengubah role akun admin eksisting dan tidak membuat akun duplikat.

begin;

-- 1. Helper validasi URI media (/media/... untuk legacy/shared atau r2://... untuk R2)
create or replace function public.is_valid_media_uri(value text)
returns boolean
language sql
immutable
as $$
  select value is not null
    and char_length(value) between 8 and 1024
    and value ~ '^(/media/|r2://)[^[:cntrl:]]+$'
    and position('..' in value) = 0
    and position('\' in value) = 0;
$$;

-- Helper validasi reserved slug agar tidak bentrok dengan route sistem
create or replace function public.is_reserved_invitation_slug(candidate text)
returns boolean
language sql
immutable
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

-- 2. Tabel pelanggan (CRM internal khusus role = 'owner')
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  whatsapp_phone text not null check (whatsapp_phone ~ '^[0-9+() -]{8,24}$'),
  email text check (email is null or (char_length(email) <= 160 and position('@' in email) > 1)),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customers_full_name_idx
  on public.customers (lower(full_name));

drop trigger if exists customers_updated_at on public.customers;
create trigger customers_updated_at
before update on public.customers
for each row execute function public.set_updated_at();

alter table public.customers enable row level security;
revoke all on table public.customers from public, anon, authenticated;
grant select, insert, update, delete on table public.customers to authenticated;

drop policy if exists "owners can manage customers" on public.customers;
create policy "owners can manage customers"
on public.customers
for all
to authenticated
using (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
)
with check (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

-- 3. Perluasan tabel public.invitations (additive, tanpa menyentuh konten eksisting)
alter table public.invitations
  add column if not exists customer_id uuid references public.customers(id) on delete set null,
  add column if not exists is_legacy_protected boolean not null default false,
  add column if not exists plan_tier text not null default '12_months',
  add column if not exists published_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists preview_token uuid,
  add column if not exists preview_token_expires_at timestamptz,
  add column if not exists current_revision integer not null default 1,
  add column if not exists archived_at timestamptz;

alter table public.invitations
  drop constraint if exists invitations_plan_tier_check,
  add constraint invitations_plan_tier_check
    check (plan_tier in ('3_months', '6_months', '12_months', 'lifetime', 'custom'));

alter table public.invitations
  drop constraint if exists invitations_current_revision_check,
  add constraint invitations_current_revision_check
    check (current_revision >= 1);

alter table public.invitations
  drop constraint if exists invitations_reserved_slug_check,
  add constraint invitations_reserved_slug_check
    check (not public.is_reserved_invitation_slug(slug));

create unique index if not exists invitations_preview_token_unique
  on public.invitations (preview_token)
  where preview_token is not null;

create index if not exists invitations_customer_idx
  on public.invitations (customer_id)
  where customer_id is not null;

create index if not exists invitations_expires_at_idx
  on public.invitations (expires_at)
  where status = 'published' and expires_at is not null;

-- Relaksasi 6 CHECK constraint media path agar mendukung /media/... (legacy) DAN r2://... (R2 baru)
do $$
declare
  constraint_row record;
begin
  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.invitations'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ~* '\m(cover_path|music_path|profile_path|bride_photo_path|groom_photo_path|story_image_path)\M'
      )
  loop
    execute format('alter table public.invitations drop constraint if exists %I', constraint_row.conname);
  end loop;
end;
$$;

alter table public.invitations
  add constraint invitations_cover_path_uri_check
    check (public.is_valid_media_uri(cover_path)),
  add constraint invitations_music_path_uri_check
    check (music_path is null or public.is_valid_media_uri(music_path)),
  add constraint invitations_profile_path_uri_check
    check (profile_path is null or public.is_valid_media_uri(profile_path)),
  add constraint invitations_bride_photo_path_uri_check
    check (bride_photo_path is null or public.is_valid_media_uri(bride_photo_path)),
  add constraint invitations_groom_photo_path_uri_check
    check (groom_photo_path is null or public.is_valid_media_uri(groom_photo_path)),
  add constraint invitations_story_image_path_uri_check
    check (story_image_path is null or public.is_valid_media_uri(story_image_path));

-- 4. Tandai 4 undangan production lama sebagai terlindungi permanen (idempotent)
do $$
begin
  perform set_config('app.allow_legacy_migration', 'on', true);

  update public.invitations
  set
    is_legacy_protected = true,
    plan_tier = 'lifetime',
    expires_at = null,
    published_at = coalesce(published_at, created_at)
  where slug in (
    'nisa-dan-catur',
    'james-dan-dina',
    'sari-dan-andi',
    'putri-dan-al'
  );

  update public.invitations
  set published_at = coalesce(published_at, created_at)
  where status = 'published' and published_at is null;
end;
$$;

-- Trigger kunci keras: mencegah UPDATE atau DELETE terhadap undangan production lama
create or replace function public.prevent_legacy_invitation_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_legacy_protected
    and coalesce(current_setting('app.allow_legacy_migration', true), '') <> 'on'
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

drop trigger if exists protect_legacy_invitations on public.invitations;
create trigger protect_legacy_invitations
before update or delete on public.invitations
for each row execute function public.prevent_legacy_invitation_mutation();

-- Perluas permission write public.invitations khusus owner & non-legacy
grant select, insert, update, delete on table public.invitations to authenticated;

drop policy if exists "owners can update non-legacy invitations" on public.invitations;
create policy "owners can update non-legacy invitations"
on public.invitations
for update
to authenticated
using (
  not is_legacy_protected
  and exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
)
with check (
  not is_legacy_protected
  and exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

drop policy if exists "owners can delete non-legacy invitations" on public.invitations;
create policy "owners can delete non-legacy invitations"
on public.invitations
for delete
to authenticated
using (
  not is_legacy_protected
  and exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

-- Pastikan policy publik RSVP, ucapan, dan view menolak undangan yang sudah melewati masa aktif
-- (undangan dengan expires_at IS NULL, termasuk 4 klien lama, tetap 100% aktif)
drop policy if exists "guests can submit rsvp" on public.rsvps;
create policy "guests can submit rsvp"
on public.rsvps
for insert
to anon, authenticated
with check (
  exists (
    select 1
    from public.invitations i
    where i.id = invitation_id
      and i.status = 'published'
      and (i.expires_at is null or i.expires_at > now())
  )
);

drop policy if exists "guests can submit approved greetings" on public.greetings;
create policy "guests can submit approved greetings"
on public.greetings
for insert
to anon, authenticated
with check (
  is_approved
  and exists (
    select 1
    from public.invitations i
    where i.id = invitation_id
      and i.status = 'published'
      and (i.expires_at is null or i.expires_at > now())
  )
);

create or replace function public.record_invitation_view(
  target_invitation_id uuid,
  target_visitor_id uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.invitation_views (invitation_id, visitor_id)
  select target_invitation_id, target_visitor_id
  where exists (
    select 1
    from public.invitations
    where id = target_invitation_id
      and status = 'published'
      and (expires_at is null or expires_at > now())
  )
  on conflict (invitation_id, visitor_id) do nothing;
$$;

revoke all on function public.record_invitation_view(uuid, uuid) from public;
grant execute on function public.record_invitation_view(uuid, uuid) to anon, authenticated;

-- 5. Tabel tracking media Cloudflare R2 (2 bucket: publik vs draft/privat + monitoring storage)
create table if not exists public.invitation_media_assets (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  slot text not null check (slot in (
    'cover',
    'profile',
    'bride_photo',
    'groom_photo',
    'story_image',
    'gallery',
    'music',
    'opening_video'
  )),
  kind text not null check (kind in ('photos', 'audio', 'video')),
  visibility text not null check (visibility in ('private', 'public')),
  r2_bucket text not null check (r2_bucket in ('indifdigital-media', 'indifdigital-media-private')),
  r2_key text not null unique check (
    char_length(r2_key) between 5 and 512
    and position('..' in r2_key) = 0
    and r2_key ~ '^(drafts|clients)/[a-z0-9-]+/(photos|audio|video)/[a-z0-9._-]+$'
  ),
  content_type text not null check (char_length(content_type) between 3 and 120),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  sha256 text check (sha256 is null or sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'draft' check (status in ('draft', 'published', 'orphaned', 'deleted')),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invitation_media_bucket_visibility_check check (
    (visibility = 'private' and r2_bucket = 'indifdigital-media-private' and r2_key like 'drafts/%')
    or
    (visibility = 'public' and r2_bucket = 'indifdigital-media' and r2_key like 'clients/%')
  )
);

create index if not exists invitation_media_assets_invitation_idx
  on public.invitation_media_assets (invitation_id, status);

create index if not exists invitation_media_assets_bucket_status_idx
  on public.invitation_media_assets (r2_bucket, status);

drop trigger if exists invitation_media_assets_updated_at on public.invitation_media_assets;
create trigger invitation_media_assets_updated_at
before update on public.invitation_media_assets
for each row execute function public.set_updated_at();

alter table public.invitation_media_assets enable row level security;
revoke all on table public.invitation_media_assets from public, anon, authenticated;
grant select, insert, update, delete on table public.invitation_media_assets to authenticated;

drop policy if exists "owners can manage invitation media assets" on public.invitation_media_assets;
create policy "owners can manage invitation media assets"
on public.invitation_media_assets
for all
to authenticated
using (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
)
with check (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

-- 6. Tabel riwayat revisi undangan (snapshot JSON untuk rollback 1-klik tanpa deployment)
create table if not exists public.invitation_revisions (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  revision_number integer not null check (revision_number >= 1),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  change_note text not null default '' check (char_length(change_note) <= 500),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint invitation_revisions_unique_num unique (invitation_id, revision_number)
);

create index if not exists invitation_revisions_invitation_idx
  on public.invitation_revisions (invitation_id, revision_number desc);

alter table public.invitation_revisions enable row level security;
revoke all on table public.invitation_revisions from public, anon, authenticated;
grant select, insert on table public.invitation_revisions to authenticated;

drop policy if exists "owners can read invitation revisions" on public.invitation_revisions;
create policy "owners can read invitation revisions"
on public.invitation_revisions
for select
to authenticated
using (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

drop policy if exists "owners can insert invitation revisions" on public.invitation_revisions;
create policy "owners can insert invitation revisions"
on public.invitation_revisions
for insert
to authenticated
with check (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

-- 7. Tabel audit log aktivitas admin (append-only; tanpa UPDATE/DELETE untuk authenticated)
create table if not exists public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null check (actor_role in ('sales', 'owner', 'system')),
  action text not null check (char_length(btrim(action)) between 2 and 80),
  entity_type text not null check (entity_type in (
    'auth',
    'template',
    'customer',
    'invitation',
    'media',
    'dashboard_key',
    'rsvp'
  )),
  entity_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs (created_at desc);

create index if not exists admin_audit_logs_entity_idx
  on public.admin_audit_logs (entity_type, entity_id);

alter table public.admin_audit_logs enable row level security;
revoke all on table public.admin_audit_logs from public, anon, authenticated;
grant select, insert on table public.admin_audit_logs to authenticated;

drop policy if exists "owners can read admin audit logs" on public.admin_audit_logs;
create policy "owners can read admin audit logs"
on public.admin_audit_logs
for select
to authenticated
using (
  exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = 'owner'
  )
);

drop policy if exists "admins can append own audit logs" on public.admin_audit_logs;
create policy "admins can append own audit logs"
on public.admin_audit_logs
for insert
to authenticated
with check (
  actor_id = (select auth.uid())
  and exists (
    select 1 from public.admin_profiles as admin
    where admin.id = (select auth.uid()) and admin.role = actor_role
  )
);

-- 8. Evolusi resolusi login admin (mendukung sales & owner tanpa mengganti auth eksisting)
-- resolve_sales_admin_login() tetap dipertahankan 100% utuh untuk backward compatibility.
create or replace function public.resolve_admin_login(login_username text)
returns table (user_id uuid, email text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id, account.email::text, profile.role::text
  from public.admin_profiles as profile
  join auth.users as account on account.id = profile.id
  where lower(profile.username) = lower(btrim(login_username))
    and profile.role in ('sales', 'owner')
    and account.email_confirmed_at is not null
  limit 1;
$$;

revoke all on function public.resolve_admin_login(text) from public, anon, authenticated;
grant execute on function public.resolve_admin_login(text) to service_role;

-- 9. RPC Rotasi KEY dashboard pelanggan (owner-only, memblokir 4 undangan legacy)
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

  if target_protected then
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

-- 10. RPC Ringkasan penggunaan storage R2 per bucket & status (owner-only)
create or replace function public.get_r2_storage_summary()
returns table (
  r2_bucket text,
  visibility text,
  status text,
  kind text,
  object_count bigint,
  total_bytes bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if not exists (
    select 1 from public.admin_profiles
    where id = caller_id and role = 'owner'
  ) then
    raise exception 'Only owner admins can view R2 storage summary'
      using errcode = '42501';
  end if;

  return query
  select
    asset.r2_bucket,
    asset.visibility,
    asset.status,
    asset.kind,
    count(*)::bigint as object_count,
    coalesce(sum(asset.size_bytes), 0)::bigint as total_bytes
  from public.invitation_media_assets as asset
  where asset.status <> 'deleted'
  group by asset.r2_bucket, asset.visibility, asset.status, asset.kind
  order by asset.r2_bucket, asset.status, asset.kind;
end;
$$;

revoke all on function public.get_r2_storage_summary() from public, anon;
grant execute on function public.get_r2_storage_summary() to authenticated;

-- 11. RPC Verifikasi token preview privat untuk undangan draft (tanpa mempublikasikan undangan)
create or replace function public.verify_invitation_preview_token(
  target_slug text,
  token uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.invitations as invitation
    where invitation.slug = target_slug
      and invitation.preview_token = token
      and (
        invitation.preview_token_expires_at is null
        or invitation.preview_token_expires_at > now()
      )
  );
$$;

revoke all on function public.verify_invitation_preview_token(text, uuid) from public;
grant execute on function public.verify_invitation_preview_token(text, uuid) to anon, authenticated;

commit;
