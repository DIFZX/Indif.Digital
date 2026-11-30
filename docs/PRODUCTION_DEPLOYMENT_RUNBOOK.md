# Final Production Deployment & Rollback Runbook - InDif Digital Admin Dashboard

Dokumen ini diperbarui berdasarkan hasil audit independen, migration rehearsal, uji upload browser R2 terisolasi, dan validasi akhir **Fase 6**. Dokumen ini menjadi acuan operasional tunggal saat pemilik proyek menyetujui rilis Admin Dashboard InDif Digital (Fase 1 hingga Fase 6) ke lingkungan production.

> [!CAUTION]
> **Pemisahan Scope Rilis (WAJIB DIPATUHI)**:
> Rilis ini mencakup **Deployment Admin Dashboard & Dynamic Invitation CMS** saja.
> **Migrasi / cutover pelanggan `putri-dan-al` ke Dynamic CMS DIPISAHKAN SEPENUHNYA** dari rilis ini. Environment variable `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` wajib **TIDAK DISET** (atau tidak bernilai `true`) di Vercel Production agar endpoint cutover tetap terkunci secara fisik (`403`).

---

## 1. Kriteria GO / NO-GO Sebelum Eksekusi Rilis

Seluruh poin **GO** wajib terpenuhi tanpa terkecuali. Jika ada 1 saja syarat **NO-GO**, tunda deployment hingga tuntas.

### Syarat Wajib GO
1. **Validasi Teknis Lokal Lulus 100%**: `npm run verify:release` (`84/84` automated tests + `template:validate` 18 kontrak + `typecheck` 0 error + `lint` 0 error) dan `npm run build` (otomatis menjalankan `prebuild` -> `template:validate`) lulus tanpa error.
2. **Backup Database Production Terverifikasi**: File backup penuh (schema + data + role/policy relevan) sudah tersimpan aman di luar repository Git dan **lulus restore drill** pada database Postgres/Supabase staging terpisah dengan kecocokan 100% terhadap 5 pelanggan terkunci.
3. **Audit Environment Variables Vercel Selesai**: Seluruh variable Production terverifikasi memakai nilai production asli (bukan sandbox/localhost/Turnstile test key), `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` tidak diset, dan deployment **Preview** dipastikan terisolasi (tidak terhubung ke database/credential production yang dapat memodifikasi data pelanggan).
4. **Konfigurasi CORS Cloudflare R2 Selesai**: Kebijakan CORS minimal sudah dipasang dan diverifikasi manual pada bucket privat `indifdigital-media-private` di Cloudflare Dashboard.
5. **Kapasitas Vercel & Rollback Target Siap**: Commit baseline stabil `9c0e59a` tercatat di Vercel Deployments sebagai target **Instant Rollback**, dan kuota deployment storage / build minutes mencukupi (estimasi payload sumber `62,38 MB`, di mana `59,55 MB` adalah aset lokal terproteksi dan `2,97 MB` adalah kode aplikasi).
6. **Persetujuan Eksplisit Pemilik Proyek**: Pemilik proyek menyetujui jendela rilis Admin Dashboard secara terpisah dari cutover `putri-dan-al`.

### Kondisi Otomatis NO-GO (Wajib Tunda / Hentikan)
- Restore drill gagal atau ditemukan selisih baris/KEY pada salah satu dari 5 pelanggan terkunci.
- Turnstile Attack Protection belum aktif di Supabase Auth Production atau `NEXT_PUBLIC_TURNSTILE_SITE_KEY` masih memakai dummy test key (`1x0000...`).
- CORS bucket privat `indifdigital-media-private` belum dikonfigurasi untuk domain production.
- Terdapat error pada salah satu dari 5 file SQL migration saat diterapkan di production.

---

## 2. Matriks Environment Variables Vercel (Tanpa Nilai Rahasia)

> [!WARNING]
> **Isolasi Deployment Preview**: JANGAN menghubungkan Vercel **Preview** ke database Supabase Production atau kredensial R2 Production yang dapat mengubah data pelanggan live. Gunakan proyek Supabase staging/terpisah atau nonaktifkan akses mutasi admin di Preview.

| Variable | Status | Exposure | Production | Preview | Development | Fungsi |
|---|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Sudah tersedia | Public | URL Supabase Production (`https://<ref>.supabase.co`) | URL Supabase Staging / Terpisah | URL Sandbox / Dev | Endpoint Supabase client & server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sudah tersedia | Public | Anon / Publishable key Production | Anon key Staging | Anon key Sandbox/Dev | Autentikasi client & query publik RLS |
| `SUPABASE_SECRET_KEY` | Sudah tersedia | **Server-Only** | Secret / Service key Production | Secret key Staging (BUKAN Prod) | Secret key Sandbox/Dev | RPC login, rate limit, signing HMAC sesi Admin & Photo Editor (`pe1.*`) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Sudah tersedia | Public | Cloudflare Turnstile Site Key Production asli | Site Key Staging / Test | Test key (`1x0000...`) | CAPTCHA login admin (diblokir otomatis bila test key di `NODE_ENV=production`) |
| `R2_PUBLIC_BASE_URL` | Sudah tersedia / Pastikan set | Server (+ forwarded via `next.config.ts`) | `https://assets.indifdigital.my.id` | `https://assets.indifdigital.my.id` (read-only) | `https://assets.indifdigital.my.id` atau sandbox | Base URL CDN publik aset R2 |
| `NEXT_PUBLIC_R2_PUBLIC_BASE_URL` | Opsional (otomatis di-forward `next.config.ts`) | Public | `https://assets.indifdigital.my.id` | `https://assets.indifdigital.my.id` | URL CDN / sandbox | Resolver URL publik sisi browser |
| `R2_ACCOUNT_ID` | **Baru dibutuhkan di Vercel** | **Server-Only** | Account ID Cloudflare R2 Production | Kosong / Bucket Staging | Account ID / sandbox | Membentuk endpoint resmi `https://<accountId>.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID` | **Baru dibutuhkan di Vercel** | **Server-Only** | Access Key ID token least-privilege R2 | Kosong / Token Staging | Key lokal / sandbox | Signing presigned PUT/GET & promosi objek R2 |
| `R2_SECRET_ACCESS_KEY` | **Baru dibutuhkan di Vercel** | **Server-Only** | Secret Access Key token R2 | Kosong / Token Staging | Secret lokal / sandbox | Kredensial S3/R2 server-side (JANGAN pernah prefix `NEXT_PUBLIC_`) |
| `R2_BUCKET_NAME` | **Baru dibutuhkan di Vercel** (default: `indifdigital-media`) | **Server-Only** | `indifdigital-media` | Bucket staging | `indifdigital-media` | Nama bucket R2 publik |
| `R2_PRIVATE_BUCKET_NAME` | **Baru dibutuhkan di Vercel** (default: `indifdigital-media-private`) | **Server-Only** | `indifdigital-media-private` | Bucket staging | `indifdigital-media-private` | Nama bucket R2 privat draft |
| `R2_ENDPOINT` | **JANGAN diset di Production** | **Server-Only** | **Kosong / Tidak digunakan** (diabaikan di `NODE_ENV=production`) | Kosong | Opsional `http://127.0.0.1:54401` | Khusus uji sandbox lokal; production selalu mengunci `https://<accountId>.r2.cloudflarestorage.com` |
| `MEDIA_R2_DISABLED` / `NEXT_PUBLIC_MEDIA_R2_DISABLED` | Opsional kill-switch | Server / Public | Tidak diset (`false`) | Tidak diset | Tidak diset | Set `"true"` hanya untuk darurat fallback lokal `/media/...` |
| `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` | **Wajib TIDAK diset** | **Server-Only** | **TIDAK DISET** (terkunci `403`) | Tidak diset | Tidak diset | Pengaman keras pemisah cutover Putri & AL |

Catatan keamanan signing & guard:
- Session boundary cookie (`indif-sales-session`) dan token sesi Visual Photo Editor (`pe1.*`) ditandatangani HMAC-SHA256 menggunakan derivasi key dari `SUPABASE_SECRET_KEY` (tidak perlu secret tambahan, tetapi rotasi `SUPABASE_SECRET_KEY` akan otomatis membatalkan seluruh sesi admin aktif).
- Guard `isSandboxOrTestCredentialConfig()` pada `lib/admin-security.ts` menolak login admin otomatis jika `NODE_ENV === "production"` masih memakai URL `localhost`/`127.0.0.1`, kunci prefix `sandbox-`/`unit-test-`, atau Turnstile dummy key (`1x0000...`/`2x0000...`/`3x0000...`).

---

## 3. Konfigurasi CORS Cloudflare R2 (Panduan Manual Dashboard)

Token API R2 aplikasi berprinsip **least-privilege** (tidak memiliki izin `GetBucketCors`/`PutBucketCors` sehingga audit CORS tidak dapat dan tidak boleh dieksekusi lewat token aplikasi). Operator wajib mengatur CORS secara manual di **Cloudflare Dashboard**:

1. Masuk ke **Cloudflare Dashboard -> R2 Object Storage -> `indifdigital-media-private` -> Settings -> CORS Policy**.
2. Pastikan **Public Development URL** dan **Custom Domain** pada `indifdigital-media-private` tetap **NONAKTIF**.
3. Masukkan konfigurasi JSON minimal berikut (hanya mengizinkan origin production aktual, method `PUT/GET/HEAD`, dan header yang dibutuhkan XHR browser):

```json
[
  {
    "AllowedOrigins": [
      "https://indifdigital.my.id",
      "https://www.indifdigital.my.id",
      "https://inv.indifdigital.my.id"
    ],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Content-Length", "Cache-Control"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

4. *(Opsional khusus development lokal)*: Apabila Anda masih ingin menguji upload langsung dari `localhost:3000` atau `localhost:3030` ke bucket privat, tambahkan sementara `"http://localhost:3000"` dan `"http://localhost:3030"` pada `AllowedOrigins`, lalu hapus kembali setelah tidak dibutuhkan.
5. Untuk bucket publik **`indifdigital-media`**: pastikan Custom Domain `https://assets.indifdigital.my.id` aktif, mendukung `Range` (`206 Partial Content`) untuk MP4, tidak menayangkan prefix `/drafts/` (`404`), dan `clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg` mengembalikan HTTP `200` `image/jpeg` (`73.664` byte).

---

## 4. Prosedur Backup Database & Restore Drill (Tanpa Asumsi PITR)

> [!IMPORTANT]
> **Jangan Mengasumsikan PITR Aktif**: Fitur *Point-in-Time Recovery (PITR)* hanya tersedia pada paket **Supabase Pro + Add-on PITR** (pada paket Free hanya tersedia *logical backup* / ekspor manual, sedangkan paket Pro standar menyediakan *Daily Backups*). Cek status paket aktual di **Supabase Dashboard -> Project Settings -> Billing & Database -> Backups** sebelum memulai!

### A. Pengambilan Backup Lengkap (Di Luar Repo Git!)
Siapkan folder backup di luar repository (misalnya `../Undangan-Digital-DB-Backups/`):
1. **Via Supabase Dashboard** (jika Pro): Buat snapshot / unduh backup terbaru di menu **Database -> Backups**.
2. **Via `pg_dump` (Wajib bila Free plan atau sebagai cadangan portabel lintas host)**:
   - Ambil *Direct / Session Pooler connection string* (port `5432`) dari **Supabase Dashboard -> Connect**.
   - Backup schema + RLS + triggers + functions + data skema `public`:
     ```bash
     pg_dump "$SUPABASE_PROD_DB_URL" --schema=public --format=custom --no-owner --no-acl \
       -f "../Undangan-Digital-DB-Backups/indif-prod-public-$(date +%Y%m%d-%H%M).dump"
     ```
   - Backup metadata pengguna & role referensi terkait (`auth.users` hanya untuk daftar ID admin jika diperlukan pemulihan staging, simpan terenkripsi dan JANGAN pernah masukkan ke Git!):
     ```bash
     pg_dump "$SUPABASE_PROD_DB_URL" --schema=public --schema-only --no-owner --no-acl \
       -f "../Undangan-Digital-DB-Backups/indif-prod-schema-$(date +%Y%m%d-%H%M).sql"
     ```
3. **Catat Baseline 5 Pelanggan Production Terkunci** (simpan hasil query ke log lokal di luar Git, tanpa mencetak `access_token` mentah):
   ```sql
   select i.id, i.slug, i.status,
     (select count(*) from public.rsvps r where r.invitation_id = i.id) as rsvps,
     (select count(*) from public.greetings g where g.invitation_id = i.id) as greetings,
     (select count(*) from public.invitation_views v where v.invitation_id = i.id) as views,
     encode(digest(a.access_token::text, 'sha256'), 'hex') as key_sha256
   from public.invitations i
   left join public.invitation_dashboard_access a on a.invitation_id = i.id
   where i.slug in ('nisa-dan-catur', 'james-dan-dina', 'sari-dan-andi', 'putri-dan-al', 'tania-dan-idil')
   order by i.slug;
   ```
   Baseline terverifikasi read-only per 1 Desember 2026:
   - `james-dan-dina`: ID `6d663f04-bd2d-4007-a8b1-2332953d924b`
   - `nisa-dan-catur`: ID `591fca51-a182-450c-8289-72597b6beef6`
   - `putri-dan-al`: ID `1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72`
   - `sari-dan-andi`: ID `47690024-518a-4314-b509-c04b2b13e200`
   - `tania-dan-idil`: ID `a3096757-c977-4815-8f1a-e1414e31bea2` (`og_image_path`: `r2://clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg`)

### B. Restore Drill ke Database Staging Terisolasi
1. Jalankan `pg_restore` ke instance Postgres/Supabase staging kosong (DILARANG keras menjalankan restore ke production):
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$STAGING_DB_URL" \
     "../Undangan-Digital-DB-Backups/indif-prod-public-YYYYMMDD-HHMM.dump"
   ```
2. Jalankan ulang query baseline langkah A.3 pada database staging dan pastikan seluruh jumlah baris `invitations`, `rsvps`, `greetings`, `invitation_views`, `templates`, `admin_profiles`, serta `key_sha256` 5 pelanggan terkunci cocok 100%.

---

## 5. Urutan Release Production (15 Langkah Terstruktur)

Eksekusi secara ketat sesuai urutan berikut (hanya setelah persetujuan eksplisit pemilik proyek):

1. **Audit Production Terbaru**: Pastikan `origin/main` masih berada pada `9c0e59a` dan tidak ada hotfix pelanggan baru yang belum tersinkronisasi ke `feat/admin-dynamic-invitations`.
2. **Verifikasi Deployment Rollback**: Catat ID deployment stabil `9c0e59a` di Vercel Dashboard -> Deployments sebagai target Instant Rollback.
3. **Audit Kapasitas Vercel**: Cek sisa build minutes, deployment storage, dan serverless execution quota di Vercel Dashboard.
4. **Backup Database Production**: Jalankan Bagian 4A dan simpan hash baseline 5 pelanggan terkunci.
5. **Restore Drill di Staging**: Jalankan Bagian 4B dan pastikan integritas backup 100%.
6. **Verifikasi Environment Variables**: Cocokkan seluruh baris Bagian 2 di Vercel Production (dan isolasi Preview). Pastikan Supabase Auth Attack Protection (Turnstile) aktif.
7. **Verifikasi R2 CORS**: Terapkan dan cek CORS JSON Bagian 3 pada `indifdigital-media-private` di Cloudflare Dashboard.
8. **Eksekusi 5 SQL Migration Additive Secara Berurutan** pada Supabase Production (SQL Editor atau CLI):
   1. `supabase/migrations/20261129120000_admin_dynamic_invitations_foundation.sql`
   2. `supabase/migrations/20261129130000_assign_multi_owner_roles.sql`
   3. `supabase/migrations/20261129140000_admin_dynamic_invitations_phase4.sql`
   4. `supabase/migrations/20261130223000_admin_phase4_1_hardlock_tania_idil.sql`
   5. `supabase/migrations/20261201010000_admin_phase5_security_hardening.sql`
   Verifikasi hasil pasca-migrasi:
   - `admin_profiles`: `Difa` = `owner`, `queentan` = `owner`, `Difa56` = `sales` (exact 3 baris).
   - 5 pelanggan terkunci: seluruhnya `status = 'published'`, `is_legacy_protected = true`, `slug_locked = true`, dan `key_sha256` identik 100% dengan baseline.
   - `templates_thumbnail_path_media_check` menerima `/media/...` dan `r2://...`.
9. **Verifikasi Kompatibilitas Aplikasi Lama (`9c0e59a`) Sebelum Push Kode Baru**:
   - Buka `https://inv.indifdigital.my.id/tania-dan-idil`, `/putri-dan-al`, `/nisa-dan-catur`, `/james-dan-dina`, `/sari-dan-andi`, dan `/` -> seluruhnya wajib `200 OK` pada kode lama `9c0e59a` di atas skema database baru.
10. **Satu Kali Merge & Push ke Production**:
    - Merge `feat/admin-dynamic-invitations` ke `main` dan lakukan **1x `git push origin main`** untuk memicu tepat 1x deployment Vercel.
11. **Verifikasi Deployment READY**: Pantau build log Vercel hingga `prebuild` (`template:validate` 18 kontrak), Next.js build, dan status `Ready` selesai tanpa error.
12. **Smoke Test 5 Pelanggan Lama**:
    - Verifikasi seluruh 5 URL pelanggan terkunci (`nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, `tania-dan-idil`), zero console error, zero `photo-editor-overlay`, OG meta Tania & Idil mengarah ke `og-share-img8249-a12da955dc67.jpg` (`200 image/jpeg`), dan 1 link dashboard pelanggan lama terbuka normal (read-only).
13. **Verifikasi Login Admin Dashboard (3 Akun)**:
    - Login `Difa` (`owner`) dengan Turnstile asli -> cek `/admin`, `/admin/customers`, `/admin/invitations` (5 klien bertanda terkunci Read-Only, zero KEY bocor).
    - Login `queentan` (`owner`) -> cek hak setara dengan `Difa` dan tercatat terpisah di `/admin/audit`.
    - Login `Difa56` (`sales`) -> cek hanya bisa akses `/admin/catalog`, akses `/admin/invitations` diarahkan ke `/admin/catalog?denied=owner`, dan `/admin/api/owner/customers` mengembalikan `403`.
    - Cek incognito tanpa cookie ke `/admin/api/owner/customers` -> mengembalikan `401`.
14. **Uji Pesanan Fiktif Terbatas (Opsional Draft Privat Tanpa Publish Publik)**:
    - Uji buat draft pelanggan fiktif -> upload 1 gambar WebP dari browser ke `indifdigital-media-private` (membuktikan CORS & magic-byte `/confirm` live berfungsi) -> preview -> lalu hapus/arsipkan draft uji dan bersihkan objek draft uji.
15. **Monitoring Pasca-Deployment (24 Jam Pertama)**:
    - Pantau menit ke-15, jam ke-1, jam ke-6, dan jam ke-24 pada Vercel Logs (error 5xx < 1%), Supabase Postgres/Auth Logs (tidak ada error `42501`/`23514` tak terduga), Cloudflare R2 Analytics (4xx/5xx & `/drafts/` tetap `404`), dan `admin_audit_logs`.

---

## 6. Prosedur Rollback Kode vs Pemulihan Database (DIPISAHKAN)

> [!IMPORTANT]
> **Rollback Vercel TIDAK membatalkan perubahan skema atau data database Supabase.** Tangani keduanya sebagai dua prosedur terpisah.

### A. Rollback Kode Aplikasi (Vercel Instant Rollback)
Jika terjadi bug UI/API Admin atau regresi aplikasi pasca-deployment:
1. Buka **Vercel Dashboard -> Deployments -> pilih deployment stabil `9c0e59a`**.
2. Klik **Instant Rollback** (aktif dalam < 30 detik).
3. Verifikasi kembali `/` dan seluruh 5 URL pelanggan terkunci.
4. **DILARANG** menjalankan `DROP TABLE`, `DROP COLUMN`, atau `TRUNCATE` di Supabase. Aplikasi lama `9c0e59a` sudah diuji langsung berjalan normal (`200 OK` + RSVP `201`) di atas skema hasil 5 migrasi additive, sehingga seluruh RSVP, ucapan, dan statistik tamu yang masuk pasca-deployment **tetap 100% aman dan tidak hilang**.

### B. Pemulihan Database (Hanya Bila Terjadi Anomali / Korupsi Data)
1. Hentikan seluruh aktivitas penulisan di `/admin`.
2. Jika paket Supabase Pro dengan PITR aktif: evaluasi pemulihan PITR pada branch/instance staging terlebih dahulu.
3. Jika memakai logical backup (`pg_dump` Bagian 4): restore dump ke database staging, lalu **rekonsiliasi delta** baris `rsvps`, `greetings`, dan `invitation_views` yang masuk setelah waktu backup agar **tidak ada satu pun data tamu baru yang terhapus**.
4. Jangan pernah menjalankan `pg_restore --clean` langsung menimpa production tanpa persetujuan eksplisit pemilik proyek dan pengamanan delta data tamu terbaru.

---

## 7. Kriteria Penghentian Release (Abort / Halt Criteria)

Segera hentikan rilis dan jalankan **Rollback Kode (Bagian 6A)** jika terjadi salah satu kondisi berikut:
1. Salah satu dari 5 undangan production terkunci gagal tampil, kehilangan media, gagal menerima RSVP/ucapan tamu, atau gagal membuka dashboard pelanggan dengan KEY lama.
2. Terjadi kebocoran otorisasi (anonim atau `Difa56` dapat mengakses data pelanggan, draft, KEY dashboard, atau signed URL privat).
3. Error 5xx pada `/[slug]` atau `/api/guest-response` melebihi **1%** dalam 5 menit.
4. Salah satu dari 3 akun admin (`Difa`, `queentan`, `Difa56`) gagal login saat kredensial & Turnstile valid.
5. Media draft privat (`drafts/...`) dapat diakses publik melalui `assets.indifdigital.my.id`.

---

## 8. Rencana Terpisah: Cutover Putri & AL

Cutover `putri-dan-al` ke Dynamic CMS **TIDAK** boleh dijalankan dalam window rilis Admin Dashboard. Syarat untuk jadwal terpisah di masa mendatang:
1. Admin Dashboard telah stabil di production minimal 48 jam tanpa insiden.
2. Persetujuan tertulis eksplisit dari pemilik proyek khusus untuk cutover `putri-dan-al`.
3. Backup khusus sesaat sebelum cutover + verifikasi pasca-cutover bahwa ID (`1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72`), slug, `access_token`, seluruh RSVP/ucapan/views, dan tampilan visual Blue Garden V2 tetap 100% identik.
