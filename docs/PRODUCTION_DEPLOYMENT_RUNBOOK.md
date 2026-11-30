# Production Deployment & Rollback Runbook - InDif Digital Admin Dashboard

Dokumen ini menjadi panduan operasional wajib untuk rilis Admin Dashboard InDif Digital (Fase 1 hingga Fase 5) ke lingkungan production.

> [!CAUTION]
> **Pemisahan Scope Rilis (WAJIB DIPATUHI)**:
> Rilis ini mencakup **Deployment Admin Dashboard & Dynamic Invitation CMS** saja.
> **Cutover pelanggan `putri-dan-al` ke Dynamic CMS DIPISAHKAN SEPENUHNYA** dari rilis ini dan TIDAK BOLEH dijalankan bersamaan dengan deployment Admin Dashboard. Cutover `putri-dan-al` hanya boleh dieksekusi pada window terpisah setelah Admin Dashboard stabil di production dan setelah izin eksplisit pemilik proyek.

---

## 1. Backup Database Production (Wajib Sebelum Apa Pun)

Sebelum menerapkan satu pun file SQL migration:

1. Buat backup penuh database Supabase production:
   - Melalui **Supabase Dashboard -> Database -> Backups**: pastikan titik PITR (*Point-in-Time Recovery*) terbaru aktif dan buat manual snapshot / unduh logical backup.
   - Melalui CLI terautentikasi dari mesin operator (jangan simpan dump di dalam repository Git!):
     ```bash
     pg_dump "$SUPABASE_PROD_DB_URL" --format=custom --no-owner --no-acl -f "../backups/indif-prod-pre-admin-$(date +%Y%m%d-%H%M).dump"
     ```
2. Catat jumlah baris baseline sebelum migrasi (simpan log di luar repo):
   ```sql
   select 'templates' as tbl, count(*) from public.templates
   union all select 'invitations', count(*) from public.invitations
   union all select 'rsvps', count(*) from public.rsvps
   union all select 'greetings', count(*) from public.greetings
   union all select 'invitation_views', count(*) from public.invitation_views
   union all select 'invitation_dashboard_access', count(*) from public.invitation_dashboard_access
   union all select 'admin_profiles', count(*) from public.admin_profiles;
   ```
3. Catat daftar 5 pelanggan production terkunci beserta `id`, `slug`, `status`, dan hash `access_token` (jangan cetak `access_token` mentah ke log publik):
   ```sql
   select i.id, i.slug, i.status, encode(digest(a.access_token::text, 'sha256'), 'hex') as key_sha256
   from public.invitations i
   left join public.invitation_dashboard_access a on a.invitation_id = i.id
   where i.slug in ('nisa-dan-catur', 'james-dan-dina', 'sari-dan-andi', 'putri-dan-al', 'tania-dan-idil')
   order by i.slug;
   ```

---

## 2. Verifikasi Kemampuan Restore (Restore Drill Wajib)

Backup tidak dianggap valid sebelum terbukti bisa dipulihkan:

1. Siapkan instance Postgres staging/lokal terpisah (BUKAN Supabase production).
2. Jalankan `pg_restore` terhadap file backup langkah 1 ke database kosong staging tersebut:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$STAGING_RESTORE_DB_URL" "../backups/indif-prod-pre-admin-YYYYMMDD-HHMM.dump"
   ```
3. Bandingkan seluruh row count (`templates`, `invitations`, `rsvps`, `greetings`, `invitation_views`, `invitation_dashboard_access`, `admin_profiles`) dan `key_sha256` milik 5 pelanggan terkunci antara production dan hasil restore.
4. Hanya lanjut ke langkah berikutnya jika 100% cocok tanpa error restore.

---

## 3. Audit Environment Variables (Vercel Production)

Verifikasi seluruh environment variables pada proyek Vercel (scope **Production**). Sistem memiliki guard runtime (`isSandboxOrTestCredentialConfig` di `lib/admin-security.ts`) yang **otomatis memblokir login admin pada `NODE_ENV=production`** jika masih memakai nilai sandbox/localhost/test key.

| Variable | Scope | Kriteria Production Wajib |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | `https://<project-ref>.supabase.co` (bukan `localhost` / `127.0.0.1`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Anon key Supabase production asli (bukan prefix `sandbox-` / `test-`) |
| `SUPABASE_SECRET_KEY` | Server Only | Service/Secret key Supabase production asli (tidak boleh `NEXT_PUBLIC_`) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Client & Server | Site key Cloudflare Turnstile production asli (DILARANG test key `1x0000...` / `2x0000...` / `3x0000...`) |
| `NEXT_PUBLIC_MEDIA_SOURCE` | Client & Server | `r2` |
| `NEXT_PUBLIC_R2_PUBLIC_BASE_URL` | Client & Server | `https://assets.indifdigital.my.id` |
| `R2_ACCOUNT_ID` | Server Only | Account ID Cloudflare R2 production |
| `R2_ACCESS_KEY_ID` | Server Only | Access Key ID token least-privilege object R2 |
| `R2_SECRET_ACCESS_KEY` | Server Only | Secret Access Key token R2 (JANGAN pernah prefix `NEXT_PUBLIC_`) |
| `R2_BUCKET_NAME` | Server Only | `indifdigital-media` |
| `R2_PRIVATE_BUCKET_NAME` | Server Only | `indifdigital-media-private` |

Checklist tambahan:
- Pastikan **Turnstile CAPTCHA** aktif di **Supabase Auth -> Attack Protection** (karena `isAuthCaptchaEnforced()` menerapkan fail-closed jika CAPTCHA tidak aktif di Supabase).
- Pastikan seluruh secret (`SUPABASE_SECRET_KEY`, `R2_SECRET_ACCESS_KEY`) tidak pernah masuk ke repo Git, client bundle, atau log.

---

## 4. Pemeriksaan Cloudflare R2 & CORS Bucket Privat (Prasyarat Upload Browser)

Sebelum deployment Vercel dilakukan:

1. **Public Bucket `indifdigital-media`**:
   - Custom domain `https://assets.indifdigital.my.id` aktif, status HTTP `200`, mendukung header `Range` (`206 Partial Content`) untuk video MP4, dan `Cache-Control: public, max-age=31536000, immutable`.
   - Tidak ada prefix `drafts/` yang dapat diakses publik (`404`).
   - Pastikan prefix `clients/tania-dan-idil/` (30 objek) utuh dan tidak dimodifikasi.
2. **Private Bucket `indifdigital-media-private`**:
   - Public Development URL / Custom Domain publik dalam keadaan **NONAKTIF**.
   - **WAJIB CEK MANUAL DI CLOUDFLARE DASHBOARD**: R2 -> `indifdigital-media-private` -> Settings -> **CORS Policy**. Karena API token R2 bersifat least-privilege (tidak memiliki izin `GetBucketCors`), operator wajib memastikan CORS mengizinkan upload presigned PUT dari browser production:
     ```json
     [
       {
         "AllowedOrigins": [
           "https://inv.indifdigital.my.id",
           "https://indifdigital.my.id"
         ],
         "AllowedMethods": ["PUT", "GET", "HEAD"],
         "AllowedHeaders": ["Content-Type", "Content-Length", "Cache-Control"],
         "ExposeHeaders": ["ETag"],
         "MaxAgeSeconds": 3600
       }
     ]
     ```
   - Tanpa konfigurasi CORS di atas, tombol upload media langsung dari browser ke presigned URL R2 akan diblokir browser (CORS preflight error) meskipun seluruh API backend mengembalikan HTTP 200.

---

## 5. Urutan Eksekusi Database Migration (Additive & Backward-Compatible)

Kelima migration berikut bersifat **additive** (tidak menghapus kolom atau tabel lama, sehingga aplikasi production `9c0e59a` tetap berjalan lancar selama transisi). Jalankan **berurutan secara ketat** pada Supabase SQL Editor atau CLI setelah backup & restore drill lulus:

1. `supabase/migrations/20261129120000_admin_dynamic_invitations_foundation.sql`
   - Menambahkan tabel `customers`, `invitation_media_assets`, `invitation_revisions`, `admin_audit_logs`, kolom lifecycle/expiry pada `invitations`, RLS Owner vs Sales, dan proteksi awal legacy.
2. `supabase/migrations/20261129130000_assign_multi_owner_roles.sql`
   - Mempromosikan akun eksisting `Difa` dan `queentan` menjadi role `owner` setara, menjaga `Difa56` tetap `sales`, tanpa membuat akun duplikat.
3. `supabase/migrations/20261129140000_admin_dynamic_invitations_phase4.sql`
   - Menambahkan kolom `working_draft`, CRM status pada `customers`, RPC transaksional `commit_invitation_publish`, `rollback_invitation_to_revision`, dan trigger `prevent_legacy_invitation_mutation`.
4. `supabase/migrations/20261130223000_admin_phase4_1_hardlock_tania_idil.sql`
   - Mengunci permanen `tania-dan-idil` (`a3096757-c977-4815-8f1a-e1414e31bea2`) bersama 4 klien production lama lainnya, termasuk proteksi rotasi KEY dashboard.
5. `supabase/migrations/20261201010000_admin_phase5_security_hardening.sql`
   - Menambahkan `set search_path = ''` pada helper SQL, membatasi flag `app.allow_legacy_migration` dan `app.allow_putri_al_conversion` hanya untuk role superuser/migrasi, memperbarui CHECK constraint `templates.thumbnail_path` agar menerima URI `r2://...`, serta menambahkan indeks performa admin.

---

## 6. Pemeriksaan Kompatibilitas Data Pasca-Migration (Sebelum Deploy Kode)

Jalankan query verifikasi berikut segera setelah migration ke-5 selesai:

```sql
-- 1. Verifikasi 3 akun admin dan role exact
select username, role from public.admin_profiles order by username;
-- Harapan: Difa = owner, Difa56 = sales, queentan = owner (total 3 baris)

-- 2. Verifikasi 5 pelanggan production terkunci tetap published, lifetime, dan protected
select id, slug, status, lifecycle_stage, is_legacy_protected, slug_locked, plan_tier
from public.invitations
where slug in ('nisa-dan-catur', 'james-dan-dina', 'sari-dan-andi', 'putri-dan-al', 'tania-dan-idil')
order by slug;
-- Harapan: 5 baris, status = 'published', is_legacy_protected = true, slug_locked = true

-- 3. Verifikasi seluruh key_sha256 5 pelanggan sama persis dengan baseline langkah 1
select i.id, i.slug, encode(digest(a.access_token::text, 'sha256'), 'hex') as key_sha256
from public.invitations i
join public.invitation_dashboard_access a on a.invitation_id = i.id
where i.slug in ('nisa-dan-catur', 'james-dan-dina', 'sari-dan-andi', 'putri-dan-al', 'tania-dan-idil')
order by i.slug;

-- 4. Verifikasi Supabase Security Advisor: cek search_path pada seluruh fungsi baru
select proname, proconfig
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and proname in (
    'is_valid_media_uri', 'is_reserved_invitation_slug', 'prevent_legacy_invitation_mutation',
    'prevent_legacy_dashboard_access_mutation', 'commit_invitation_publish',
    'rollback_invitation_to_revision', 'rotate_invitation_dashboard_key',
    'resolve_admin_login', 'get_invitation_dashboard_data', 'save_invitation_share_message'
  );
```

---

## 7. Urutan Deployment Aplikasi & Pemeriksaan Domain

1. Pastikan seluruh validasi lokal lulus sebelum merge ke `main` (hanya atas persetujuan pemilik proyek):
   - `npm run template:validate`
   - `npm run typecheck`
   - `npm run lint`
   - `npm run test:cms`, `npm run test:media`, `npm run test:phase1` s.d. `npm run test:phase5`
   - `npm run build`
2. Merge branch `feat/admin-dynamic-invitations` ke `main` dan lakukan **1x push** ke `origin/main` untuk memicu 1x deployment Vercel production.
3. Verifikasi domain & TLS aktif setelah build Vercel status `Ready`:
   - `https://indifdigital.my.id/` (Storefront katalog utama: 200 OK)
   - `https://inv.indifdigital.my.id/admin/login` (Halaman login admin dengan widget Turnstile asli: 200 OK)
   - `https://assets.indifdigital.my.id/clients/tania-dan-idil/photos/og-share-img8249-79440b4464.jpg` (CDN R2 publik: 200 OK, `image/jpeg`)

---

## 8. Pemeriksaan 5 Pelanggan Lama & Smoke Testing Pasca-Deploy

### A. Pemeriksaan 5 Pelanggan Production Terkunci (WAJIB)
Buka dan verifikasi setiap URL secara langsung (tanpa mengubah data production):
1. `/nisa-dan-catur` - render normal, foto & musik tampil, zero console error, zero `photo-editor-overlay`.
2. `/james-dan-dina` - render normal, jadwal WITA tampil, zero console error.
3. `/sari-dan-andi` - render normal, media lokal tampil, zero console error.
4. `/putri-dan-al` - render normal (Blue Garden V2), video opening & foto lokal tampil, zero console error.
5. `/tania-dan-idil` - render normal (13 slide Majestic Minang Slide Edition), gelar `Titania Lovena A.Md.I.K`, meta tag `og:image` mengarah ke `og-share-img8249-79440b4464.jpg`, zero `photo-editor-overlay`.
6. Buka link dashboard pelanggan salah satu undangan lama (read-only check) -> statistik RSVP & ucapan tampil normal.

### B. Smoke Testing Admin Dashboard
1. Login sebagai **`Difa`** (`owner`) dengan Cloudflare Turnstile asli -> masuk ke `/admin` (Ringkasan Bisnis, Pelanggan, Undangan, Media R2, Katalog).
2. Buka `/admin/invitations` -> pastikan 5 pelanggan lama bertanda **Terkunci Permanen (Read-Only)** dan `access_token` TIDAK ditampilkan atau dapat dirotasi.
3. Logout, lalu login sebagai **`queentan`** (`owner`) -> pastikan hak akses identik 100% dengan `Difa` dan tercatat di `admin_audit_logs` dengan `actor_id` milik `queentan`.
4. Logout, lalu login sebagai **`Difa56`** (`sales`) -> pastikan hanya diarahkan ke `/admin/catalog` dan mengakses `/admin/invitations` atau `/admin/api/invitations` otomatis ditolak (`redirect` / HTTP `403`).
5. Akses `/admin/api/invitations` tanpa cookie (incognito) -> pastikan mengembalikan HTTP `401`.
6. Buka salah satu halaman publik `/greeny-flowers` di DevTools Network -> pastikan tidak ada chunk CSS/JS milik `photo-editor-runtime` atau `photo-editor.module.css` yang dimuat.

---

## 9. Rollback Kode (Vercel)

Apabila terjadi regresi aplikasi setelah deployment:

1. Buka **Vercel Dashboard -> Project -> Deployments**.
2. Pilih deployment stabil terakhir sebelum rilis Admin Dashboard (commit baseline `9c0e59a`).
3. Klik **Instant Rollback** (waktu efektif < 30 detik).
4. Verifikasi kembali halaman storefront dan 5 URL pelanggan production terkunci.

> [!IMPORTANT]
> **PERINGATAN KRITIS**: Rollback di Vercel **HANYA mengembalikan kode aplikasi Next.js** dan **TIDAK membatalkan SQL migration atau perubahan data di database Supabase**.

---

## 10. Strategi Pemulihan Database

Karena seluruh 5 migration bersifat additive dan backward-compatible:

- **Skenario 1 - Bug pada UI/API Admin, data database bersih**:
  - Cukup lakukan **Vercel Instant Rollback** ke `9c0e59a`.
  - **JANGAN menjalankan `DROP TABLE`, `DROP COLUMN`, atau `TRUNCATE`** pada Supabase production. Aplikasi `9c0e59a` kompatibel penuh dengan skema database setelah 5 migration.
  - Jika perlu mengembalikan role `Difa` / `queentan` sementara ke `sales`, lakukan hanya lewat SQL eksplisit teraudit (bukan delete akun).
- **Skenario 2 - Terjadi anomali/korupsi data pada tabel production**:
  - Aktifkan mode freeze penulisan admin (hentikan penggunaan `/admin`).
  - Gunakan **Supabase Point-in-Time Recovery (PITR)** ke timestamp tepat sebelum insiden, ATAU restore selektif dari file backup terverifikasi langkah 1 (`indif-prod-pre-admin-*.dump`) ke instance staging lalu rekonsiliasi delta RSVP/ucapan tamu yang masuk selama window insiden agar **tidak ada satu pun RSVP tamu yang hilang**.

---

## 11. Pemantauan Pasca-Deployment (24 Jam Pertama)

Pantau metrik berikut pada menit ke-15, jam ke-1, jam ke-6, dan jam ke-24:

1. **Vercel Logs & Analytics**: error 5xx pada `/[slug]`, `/api/guest-response`, `/admin/api/**`, serta durasi cold start & execution time serverless function.
2. **Supabase Logs (Postgres & Auth)**: query error `42501` / `23514`, rate limit login (`admin_login_attempts`), serta aktivitas anomali pada `admin_audit_logs`.
3. **Cloudflare R2 Analytics**: rasio HTTP 4xx/5xx pada `indifdigital-media` dan `indifdigital-media-private`, serta anomali Class A/B operations.
4. **Feedback Pelanggan**: pastikan tidak ada laporan kendala akses undangan, RSVP, ucapan, atau preview WhatsApp/Instagram dari 5 pelanggan aktif.

---

## 12. Kriteria Penghentian Release (Abort / Halt Criteria)

**HENTIKAN rilis segera dan lakukan rollback kode (Vercel Instant Rollback)** apabila salah satu kondisi berikut terjadi:

1. Salah satu dari **5 undangan production terkunci** gagal render, kehilangan gambar/musik/video, gagal menyimpan RSVP/ucapan tamu, atau gagal membuka dashboard pelanggan dengan KEY lama.
2. Ditemukan kebocoran akses: user anonim atau `Difa56` (`sales`) berhasil membaca/mengubah data pelanggan, draft undangan, KEY dashboard, atau URL signed R2 privat.
3. Error rate HTTP 5xx pada halaman publik `/[slug]` atau `/api/guest-response` melebihi **1%** dalam jendela 5 menit.
4. Salah satu akun admin terdaftar (`Difa`, `queentan`, atau `Difa56`) terkunci dan tidak dapat login padahal kredensial & Turnstile valid.
5. Terjadi kegagalan eksekusi SQL migration pada tahap 1-5 yang menyebabkan transaksi tidak lengkap (hentikan sebelum deployment Vercel; jangan paksa deploy kode baru).
6. Media draft privat (`drafts/...`) terdeteksi dapat diakses dari domain CDN publik `assets.indifdigital.my.id`.

---

## 13. Rencana Terpisah: Cutover Putri & AL (TIDAK Bagian dari Rilis Ini)

Konversi `putri-dan-al` ke Dynamic CMS **dilarang digabung** dengan rilis Admin Dashboard. Persyaratan untuk jadwal cutover terpisah di kemudian hari:

1. Admin Dashboard sudah berjalan stabil di production minimal 48 jam tanpa insiden.
2. Pemilik proyek memberikan persetujuan tertulis eksplisit khusus untuk cutover `putri-dan-al`.
3. Dilakukan backup database khusus tepat sebelum cutover.
4. Pengujian konversi dan rollback sudah diverifikasi ulang pada clone sandbox terbaru, dan verifikasi pasca-cutover membuktikan `id` (`1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72`), `slug`, `access_token`, seluruh `rsvps`, `greetings`, `invitation_views`, serta tampilan visual Blue Garden V2 tetap 100% identik.
