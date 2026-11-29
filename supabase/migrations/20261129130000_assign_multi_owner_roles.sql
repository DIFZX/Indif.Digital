-- Fase 2: Penetapan Role Multi-Owner Tanpa Akun Baru (Lokal — JANGAN dijalankan ke production sebelum disetujui)
-- Pembagian role sesuai persetujuan pemilik proyek:
--   - Difa     -> owner (akses penuh setara)
--   - queentan -> owner (akses penuh setara)
--   - Difa56   -> sales (katalog template saja)
--
-- Keamanan:
-- 1. Tidak membuat akun baru, tidak mengubah password/email/username.
-- 2. Idempotent dan aman terhadap session yang sedang aktif (role dibaca live di server + RLS).
-- 3. Mencatat penetapan role ke admin_audit_logs.

begin;

update public.admin_profiles
set role = 'owner'
where lower(username) in ('difa', 'queentan')
  and role <> 'owner';

update public.admin_profiles
set role = 'sales'
where lower(username) = 'difa56'
  and role <> 'sales';

insert into public.admin_audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
select
  profile.id,
  'system',
  'assign_admin_role',
  'auth',
  profile.id::text,
  jsonb_build_object('username', profile.username, 'role', profile.role)
from public.admin_profiles as profile
where lower(profile.username) in ('difa', 'queentan', 'difa56');

commit;
