-- Registrasi Template Katalog Baru: Ivory Mosque (Tanpa Foto) (ivory-mosque-tanpa-foto)
-- PERHATIAN: Jalankan ke Supabase production HANYA setelah verifikasi lokal di localhost
-- dan persetujuan eksplisit pemilik proyek.

begin;

-- 1. Register Ivory Mosque (Tanpa Foto) template in Catalog & Admin CMS
insert into public.templates (
  id,
  slug,
  name,
  theme,
  is_active,
  catalog_status,
  category,
  description,
  thumbnail_path,
  preview_path,
  sort_order,
  price,
  promo_price
) values (
  '00000000-0000-0000-0000-000000000020'::uuid,
  'ivory-mosque-tanpa-foto',
  'Ivory Mosque (Tanpa Foto)',
  '{"primary":"#2C4039","accent":"#B89246","background":"#FBF8F1","deep":"#1D2C27"}'::jsonb,
  true,
  'available',
  'spesial',
  'Edisi khusus tanpa foto & tanpa galeri dari Ivory Mosque dengan ilustrasi avatar mempelai transparan tanpa border, video opening masjid gading, lagu Arab Wedding Nasheed, animasi scroll ultra-slow, dan RSVP lengkap.',
  'r2://templates/ivory-mosque-tanpa-foto/mockup-ivory-mosque-tanpa-foto-9a040d95.webp',
  '/ivory-mosque-tanpa-foto?to=Tamu%20Undangan',
  20,
  120000,
  80000
)
on conflict (slug) do update set
  name = excluded.name,
  theme = excluded.theme,
  is_active = excluded.is_active,
  catalog_status = excluded.catalog_status,
  category = excluded.category,
  description = excluded.description,
  thumbnail_path = excluded.thumbnail_path,
  preview_path = excluded.preview_path,
  sort_order = excluded.sort_order,
  price = excluded.price,
  promo_price = excluded.promo_price;

-- 2. Register Ivory Mosque (Tanpa Foto) demo invitation using Dita & Fajar standard data (100% photo-free)
insert into public.invitations (
  id, template_id, slug, status, lifecycle_stage, published_at,
  bride_name, bride_short_name, bride_parents, bride_photo_path,
  groom_name, groom_short_name, groom_parents, groom_photo_path,
  event_date, ceremony_time, reception_time, venue_name, venue_address, maps_url,
  opening_text, quote_text, quote_source, story, story_image_path,
  cover_path, profile_path, gallery_paths, music_path, gift_info,
  theme_overrides, closing_text, closing_greeting
)
select
  '00000000-0000-0000-0000-000000000120'::uuid,
  t.id,
  'ivory-mosque-tanpa-foto',
  'published'::public.invitation_status,
  'published',
  now(),
  src.bride_name, src.bride_short_name, src.bride_parents,
  'r2://templates/ivory-mosque-tanpa-foto/photos/avatar-bride-54334864.webp',
  src.groom_name, src.groom_short_name, src.groom_parents,
  'r2://templates/ivory-mosque-tanpa-foto/photos/avatar-groom-f5551068.webp',
  src.event_date, src.ceremony_time, src.reception_time, src.venue_name, src.venue_address, src.maps_url,
  src.opening_text, src.quote_text, src.quote_source, src.story, null,
  'r2://templates/ivory-mosque-tanpa-foto/photos/desktop-sanctuary-ivory-mosque-f35151d0.webp',
  null,
  '{}'::text[],
  'r2://templates/ivory-mosque/audio/wedding-nasheed-ivory-mosque-ffbb47b8.mp3',
  src.gift_info,
  '{"og_image_path":"r2://templates/ivory-mosque-tanpa-foto/photos/og-share-ivory-mosque-tanpa-foto-e4009875.jpg"}'::jsonb,
  src.closing_text, src.closing_greeting
from public.invitations src
cross join public.templates t
where src.slug = 'majestic-minang' and t.slug = 'ivory-mosque-tanpa-foto'
on conflict (slug) do nothing;

-- 3. Provision isolated Client RSVP Dashboard access token
insert into public.invitation_dashboard_access (invitation_id)
select id from public.invitations
where slug = 'ivory-mosque-tanpa-foto'
on conflict (invitation_id) do nothing;

commit;
