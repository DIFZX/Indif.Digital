# Final Production Deployment & Rollback Runbook - InDif Digital Admin Dashboard

Dokumen ini diperbarui berdasarkan hasil audit independen Fase 6, Final Operational Preparation (Vercel & Supabase), serta **Final Production Release Gate** tanggal 1 Desember 2026. Dokumen ini menjadi acuan operasional tunggal saat pemilik proyek memberikan persetujuan final untuk rilis Admin Dashboard InDif Digital ke lingkungan production.

> [!CAUTION]
> **Pemisahan Scope Rilis (WAJIB DIPATUHI)**:
> Rilis ini mencakup **Deployment Admin Dashboard & Dynamic Invitation CMS** saja.
> **Migrasi / cutover pelanggan `putri-dan-al` ke Dynamic CMS DIPISAHKAN SEPENUHNYA** dari rilis ini. Environment variable `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` wajib **TIDAK DISET** di Vercel Production agar endpoint cutover tetap terkunci secara fisik (`403`).

---

## 1. Kriteria GO / NO-GO Sebelum Eksekusi Rilis

Seluruh poin **GO** wajib terpenuhi tanpa terkecuali. Jika ada 1 saja syarat **NO-GO**, tunda deployment hingga tuntas.

### Syarat Wajib GO (Seluruhnya Terverifikasi)
1. **Validasi Teknis Lokal Lulus 100%**: `npm run verify:release` (`84/84` automated tests + `template:validate` 18 kontrak + `typecheck` 0 error + `lint` 0 error), `npm run check:media -- --push` (`0` pelanggaran pada 135 file diff), dan `npm run build` (`prebuild` -> `template:validate`) lulus tanpa error.
2. **Backup Database Production Terenkripsi & Restore Drill 0-Error**: Backup penuh terenkripsi AES-256-GCM + DPAPI tersimpan di luar Git (`C:\Users\alfar\IndifDigital-Backups\`), lulus restore drill 4-pass dependency-ordered **0 error (`exitCode 0`)** pada native PostgreSQL `17.12`, termasuk verifikasi fungsional trigger `auth.users` (`provision_primary_admin`), 46 constraints, 14 RLS policies, 10 functions, dan 5/5 kecocokan KEY SHA-256 pelanggan terkunci. Diambil pula 1 fresh pre-cutover `pg_dump` sesaat sebelum migrasi production.
3. **Environment Variables Vercel Production & Isolasi Preview (Opsi A) Selesai**:
   - Seluruh 6 variabel Cloudflare R2 terpasang khusus pada `Production` saja.
   - Seluruh 5 variabel Supabase/Admin (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, `ADMIN_USERNAME`, `ADMIN_AUTH_EMAIL`) telah dibatasi ke `Production` saja.
   - `R2_ENDPOINT` dan `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` tidak diset; `NEXT_PUBLIC_TURNSTILE_SITE_KEY` menggunakan key production asli (bukan test key).
   - Ignored Build Step aktif (`[ "$VERCEL_GIT_COMMIT_REF" = "main" ] && exit 1 || exit 0`) untuk mencegah automatic Preview deployment non-`main` tanpa mengganggu branch `main`.
4. **Konfigurasi CORS Cloudflare R2 Terverifikasi Live**: `OPTIONS` preflight ke `indifdigital-media-private` mengembalikan `204` untuk 3 domain production (`indifdigital.my.id`, `www.indifdigital.my.id`, `inv.indifdigital.my.id`) dan `403` untuk origin ilegal, sementara bucket tetap 100% private.
5. **Kapasitas Vercel & Target Rollback Siap**: Deployment aktif stabil **`dpl_BtCpMetNPCEnCisUovcnm2SX9bJJ`** (`9c0e59a`, `READY`) tercatat sebagai target Instant Rollback, total deployment project hanya `9` (16 team-wide), dan estimasi payload sumber `62,39 MB` setelah `.vercelignore`.
6. **Persetujuan Eksplisit Pemilik Proyek**: Satu persetujuan final dari Owner untuk eksekusi 5 migrasi terarah + 1x merge/push ke `main`.

### Kondisi Otomatis NO-GO (Wajib Tunda / Hentikan)
- Fresh pre-cutover `pg_dump` gagal atau checksum SHA-256 tidak cocok.
- SHA-256 salah satu dari 5 file SQL migration berubah dari checksum yang lulus rehearsal.
- Terdapat error pada salah satu dari 5 file SQL migration saat diterapkan via `psql -v ON_ERROR_STOP=1`.
- Hak `SELECT` role `anon` pada `public.rsvps` terdeteksi terbuka (`true`) pasca-migrasi.

---

## 2. Matriks Environment Variables Vercel Aktual (`difa-s/indif-digital`, Tanpa Nilai Rahasia)

| Variable | Tipe di Vercel | Target Environment Aktual | Fungsi & Catatan Keamanan |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Secret | **Production ONLY** | Endpoint Supabase Production (`vkuirbpyqshwytdwxzkc.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Secret | **Production ONLY** | Anon / Publishable key Production |
| `SUPABASE_SECRET_KEY` | Secret | **Production ONLY** | Server-only: RPC login, rate limit, HMAC sesi Admin & Photo Editor (`pe1.*`) |
| `ADMIN_USERNAME` | Secret | **Production ONLY** | Konfigurasi admin primary existing (dipertahankan) |
| `ADMIN_AUTH_EMAIL` | Secret | **Production ONLY** | Konfigurasi admin primary existing (dipertahankan) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Config | Production, Preview | Site key Cloudflare Turnstile Production asli (non-test key) |
| `R2_ACCOUNT_ID` | Secret | **Production ONLY** | Account ID Cloudflare R2 Production |
| `R2_ACCESS_KEY_ID` | Secret | **Production ONLY** | Token least-privilege Object Read & Write R2 |
| `R2_SECRET_ACCESS_KEY` | Secret | **Production ONLY** | Secret S3/R2 server-side (dilarang prefix `NEXT_PUBLIC_`) |
| `R2_BUCKET_NAME` | Config | **Production ONLY** | `indifdigital-media` |
| `R2_PRIVATE_BUCKET_NAME` | Config | **Production ONLY** | `indifdigital-media-private` |
| `R2_PUBLIC_BASE_URL` | Config | **Production ONLY** | `https://assets.indifdigital.my.id` |
| `R2_ENDPOINT` | **TIDAK DISET** | N/A | Diabaikan pada `NODE_ENV=production`; production selalu memakai endpoint resmi R2 |
| `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` | **TIDAK DISET** | N/A | Pengaman keras pemisah cutover `putri-dan-al` (`403`) |

Isolasi Preview (Opsi A):
- `commandForIgnoringBuildStep` di Vercel Project Settings: `[ "$VERCEL_GIT_COMMIT_REF" = "main" ] && exit 1 || exit 0` (exit `1` untuk `main` -> build lanjut; exit `0` untuk branch lain -> Preview build dilewati).
- Audit deployment Preview lama: **0 Preview deployment** pada `indif-digital`; seluruh 9 deployment historis adalah `production` dan seluruh URL `*.vercel.app` dilindungi Vercel Authentication (`ssoProtection: all_except_custom_domains`).

---

## 3. Konfigurasi CORS Cloudflare R2 (Sudah Terverifikasi Live)

Bucket privat **`indifdigital-media-private`** (Public Development URL & Custom Domain tetap **NONAKTIF**):
- `AllowedOrigins`: `https://indifdigital.my.id`, `https://www.indifdigital.my.id`, `https://inv.indifdigital.my.id` (serta `http://localhost:3000` & `http://localhost:3030` selama pengembangan lokal; origin lain seperti `https://evil.example` ditolak `403`).
- `AllowedMethods`: `GET, PUT, HEAD`
- `AllowedHeaders`: `content-type` (dan opsional `content-length`, `cache-control`)
- `MaxAgeSeconds`: `3600`

Bucket publik **`indifdigital-media`** (`https://assets.indifdigital.my.id`):
- Browser `PUT` diblokir (`403`); `GET`/`HEAD` melayani ketiga origin production (`200`, `Cache-Control: public, max-age=31536000, immutable`).
- Prefix `/drafts/` tidak terekspos (`404`); `clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg` mengembalikan HTTP `200` `image/jpeg` (`73.664` byte).

---

## 4. Prosedur Backup Database, Portable Recovery Key & Restore 0-Error

> [!IMPORTANT]
> **Keterbatasan Paket Supabase Free**: Project `vkuirbpyqshwytdwxzkc` (`ap-southeast-1`, PostgreSQL `17.6`) tidak memiliki automated daily backup (`backups: []`) maupun PITR (`pitr_enabled: false`). Backup logical manual dengan `pg_dump 17.12` **WAJIB** dilakukan sebelum setiap perubahan skema production.

### A. Pengambilan Backup Terenkripsi & Portable Recovery Key (Di Luar Git!)
- Backup tersimpan di `C:\Users\alfar\IndifDigital-Backups\prod-vkuirbpyqshwytdwxzkc-<timestamp>\` dengan NTFS ACL khusus user lokal (`icacls /inheritance:r /grant:r alfar:(OI)(CI)F`) dan enkripsi **AES-256-GCM** dengan kunci dibungkus **Windows DPAPI `CurrentUser`**.
- **Keterbatasan Windows DPAPI `CurrentUser`**: File `backup-key.dpapi` terikat pada profil user & SID Windows di laptop saat ini. Jika laptop rusak permanen atau Windows diinstal ulang, kunci DPAPI tidak dapat didekripsi di perangkat lain.
- **Mitigasi Disaster Recovery Lintas Perangkat (Recovery Key Terpisah Milik Owner)**:
  1. Jalankan utilitas lokal `C:\Users\alfar\IndifDigital-Backups\portable-recovery-tool.mjs`:
     ```powershell
     node "$env:USERPROFILE\IndifDigital-Backups\portable-recovery-tool.mjs" export-portable `
       --backup-dir "$env:USERPROFILE\IndifDigital-Backups\prod-vkuirbpyqshwytdwxzkc-<timestamp>" `
       --out "E:\Secure-USB\indif-prod-backup-<timestamp>.indifbak"
     ```
  2. Masukkan **Recovery Key offline** (minimal 16 karakter, dibuat & disimpan secara terpisah hanya oleh Owner di password manager terenkripsi / catatan fisik aman; JANGAN pernah dicetak di chat/log/Git/R2).
  3. Utilitas mengenkripsi seluruh 5 artefak + `backup-manifest.json` menggunakan **AES-256-GCM + `scrypt` (`N=32768, r=8, p=1`)** ke satu arsip portabel `.indifbak` yang dapat didekripsi dan diverifikasi SHA-256-nya di Windows, macOS, maupun Linux mana pun dengan `node portable-recovery-tool.mjs verify-and-extract`.
  4. **DILARANG** mengunggah file backup (`.dump`, `.sql`, `.enc`, `.indifbak`) ke Git maupun bucket R2 publik.

### B. Prosedur Restore 4-Pass Dependency-Ordered (0 Error pada PostgreSQL 17.x)
Untuk memulihkan secara penuh tanpa error schema `public` maupun ketergantungan sirkular antara `auth.users` (trigger `provision_primary_admin` -> `private.provision_primary_admin()`) dan `public.admin_profiles` (FK -> `auth.users(id)`):
1. Buat database kosong target staging (DILARANG diarahkan ke production), pasang ekstensi `pgcrypto` & `uuid-ossp` pada schema `extensions`, lalu jalankan `DROP SCHEMA public CASCADE;`.
2. **Pass 1 (`auth` pre-data + data)**:
   `pg_restore --no-owner --no-acl --section=pre-data --section=data -d <staging_db> prod-auth-full.dump`
3. Berikan `GRANT USAGE ON SCHEMA extensions, auth TO anon, authenticated, service_role;` dan `GRANT EXECUTE ON FUNCTION auth.uid(), auth.role(), auth.jwt() TO anon, authenticated, service_role;`.
4. **Pass 2 (`app` pre-data)**:
   `pg_restore --no-owner --section=pre-data -d <staging_db> prod-app-full.dump` (membuat `public`, `private.provision_primary_admin()`, `supabase_migrations`, dan seluruh tabel/fungsi).
5. **Pass 3 (`auth` post-data)**:
   `pg_restore --no-owner --no-acl --section=post-data -d <staging_db> prod-auth-full.dump` (membuat PK `auth.users`, seluruh constraint/index `auth`, serta trigger `provision_primary_admin` pada `auth.users`).
6. **Pass 4 (`app` data + post-data)**:
   `pg_restore --no-owner --section=data --section=post-data -d <staging_db> prod-app-full.dump` (memuat seluruh data, 46 constraints termasuk FK ke `auth.users`, 14 RLS policies, 4 triggers `public`, dan grants).

---

## 5. Aturan Kritis Migrasi Production (5 File Terarah - DILARANG `supabase db push`)

> [!CAUTION]
> **DILARANG KERAS menjalankan `supabase db push` ke production!**
> Database production saat ini memiliki 18 file migrasi legacy lokal yang tidak tercatat di `supabase_migrations.schema_migrations` (serta 6 versi remote-only), termasuk file lama **`20261019163000_allow_anon_read_rsvps.sql`** yang sudah digantikan secara keamanan. Menjalankan `supabase db push` berisiko mengeksekusi ulang migrasi legacy dan membuka kembali akses baca `anon` pada `public.rsvps`.

### Daftar Exact 5 File Migrasi yang Dieksekusi (SHA-256 Terverifikasi)
Setiap file dibungkus blok transaksi eksplisit `begin; ... commit;` tanpa DDL non-transaksional (`CONCURRENTLY` / `ALTER TYPE ... ADD VALUE`), sehingga gagal di tengah file otomatis melakukan rollback atomik pada file tersebut:

| Urutan | Versi | Nama File | Ukuran | SHA-256 Terverifikasi |
| :---: | :--- | :--- | ---: | :--- |
| 1 | `20261129120000` | `20261129120000_admin_dynamic_invitations_foundation.sql` | `21,340 B` | `9ca33d2bc6c78c3e5c1affd2fe933231edd4914b241d86e2577c745501839453` |
| 2 | `20261129130000` | `20261129130000_assign_multi_owner_roles.sql` | `1,149 B` | `ab0609ebd6ebdfbd978ae1eca5e76ed82319bd8e4af456d30a892cdee1fb7e04` |
| 3 | `20261129140000` | `20261129140000_admin_dynamic_invitations_phase4.sql` | `22,639 B` | `6bd18bbf60816ee636f6b8748bc6bf2852c37f4b623d82a3d025054ac4fa2731` |
| 4 | `20261130223000` | `20261130223000_admin_phase4_1_hardlock_tania_idil.sql` | `6,266 B` | `cb0a9a3338754cf1b192148af1c1ca933cc02e2c0768cd280e75803c71080e87` |
| 5 | `20261201010000` | `20261201010000_admin_phase5_security_hardening.sql` | `7,257 B` | `3b569f8a0798ba79af34840edc614cbf9f014913b8e2d80891775f84c184a8c1` |

Prosedur eksekusi & pemulihan kegagalan parsial antar-file:
- Eksekusi dilakukan per file dengan `psql -v ON_ERROR_STOP=1` (diawali `SET ROLE postgres;`).
- Pencatatan ke `supabase_migrations.schema_migrations` (`INSERT ... ON CONFLICT (version) DO NOTHING`) dilakukan **hanya setelah** masing-masing file commit sukses (exit code `0`), tanpa menghapus atau memalsukan 28 entri lama.
- Jika file ke-N gagal: file ke-N otomatis rollback penuh oleh blok `begin; ... commit;`. **JANGAN** lanjut ke file berikutnya dan **JANGAN** melakukan push kode baru. Karena seluruh 5 file bersifat additive dan kompatibel dengan aplikasi production lama `9c0e59a`, aplikasi production lama tetap berjalan normal sementara investigasi/perbaikan dilakukan di staging.

---

## 6. Urutan Eksekusi Release Production Final (16 Langkah)

Eksekusi secara ketat sesuai urutan berikut **hanya setelah persetujuan final Owner**:

1. **Fresh Backup Production Terenkripsi & Verifikasi Integritas**: Ambil snapshot `pg_dump 17.12` baru sesaat sebelum migrasi (simpan di direktori timestamp baru di luar repo tanpa menghapus backup `20261201-0723`), verifikasi SHA-256, dan catat baseline jumlah baris & `key_sha256` 5 klien terkunci (kenaikan organik RSVP/ucapan/views adalah sah, bukan kerusakan).
2. **Verifikasi Ulang Migration History & Kompatibilitas Database**: Cek `schema_migrations` production masih `28` entri, cek SHA-256 ke-5 file migrasi, dan pastikan `origin/main` masih `9c0e59a`.
3. **Eksekusi Hanya Lima Migration Admin Dashboard**: Jalankan 5 file terarah via `psql -v ON_ERROR_STOP=1` + pencatatan 5 versi di `schema_migrations`. Verifikasi `has_table_privilege('anon', 'public.rsvps', 'SELECT') = false` dan 0 policy `anon SELECT` pada `public.rsvps`.
4. **Verifikasi Aplikasi Production Lama (`9c0e59a`) Tetap Berfungsi**: Akses `/`, `/admin/login`, dan 5 URL klien terkunci di `https://inv.indifdigital.my.id` -> seluruhnya wajib `200 OK` sebelum push kode baru.
5. **Verifikasi Role Admin**: Konfirmasi `admin_profiles` menampilkan tepat `Difa` = `owner`, `queentan` = `owner`, dan `Difa56` = `sales`.
6. **Verifikasi Proteksi Lima Pelanggan**: Konfirmasi seluruh 5 klien terkunci (`nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, `tania-dan-idil`) memiliki `status = 'published'`, `is_legacy_protected = true`, `slug_locked = true`, dan `key_sha256` identik 100% dengan baseline.
7. **Merge Branch Admin Dashboard ke `main`**: Merge lokal `feat/admin-dynamic-invitations` ke `main` dengan status working tree bersih.
8. **Satu Kali `git push origin main`**: Memicu tepat 1x deployment Vercel Production `difa-s/indif-digital`.
9. **Pantau Deployment Hingga `READY`**: Pantau build log Vercel hingga `prebuild` (`template:validate` 18 kontrak), Next.js build, dan status `READY` selesai tanpa error.
10. **Verifikasi Seluruh Domain Production**: Cek HTTP `200` pada `https://inv.indifdigital.my.id/`, `https://www.indifdigital.my.id/`, serta redirect `308`->`200` pada `https://indifdigital.my.id/`.
11. **Smoke Test Lima Undangan Pelanggan**: Cek render 5 URL klien terkunci, zero console error, zero `photo-editor-overlay`, OG meta `tania-dan-idil` tetap mengarah ke `og-share-img8249-a12da955dc67.jpg` (`200 image/jpeg`), dan 1 link dashboard klien lama terbuka normal (read-only).
12. **Login Kedua Owner & Sales**: Verifikasi login Turnstile asli untuk `Difa` (`owner`), `queentan` (`owner`, tercatat terpisah di `/admin/audit`), dan `Difa56` (`sales`, hanya `/admin/catalog`, akses Owner ditolak `403`/redirect).
13. **Uji Upload Media pada Draft Pengujian Terisolasi**: Buat draft pengujian privat (bukan pada undangan pelanggan asli!) -> upload 1 gambar WebP dari browser ke `indifdigital-media-private` -> verifikasi CORS `204`/`200` + `/confirm` + preview signed URL privat.
14. **Uji Visual Photo Editor**: Uji klik, drag, zoom, crop, dan simpan draft pada draft pengujian terisolasi (termasuk verifikasi singkat di perangkat fisik Owner).
15. **Uji Publish, Revisi & Rollback Terkendali**: Hanya setelah persetujuan data uji production dari Owner, uji publish -> revisi -> rollback pada slug pengujian terisolasi, lalu bersihkan/arsipkan data pengujian tersebut tanpa menyentuh undangan pelanggan asli.
16. **Monitoring Error Log Vercel & Supabase**: Pantau menit ke-15, jam ke-1, jam ke-6, dan jam ke-24 pada Vercel Runtime Logs (5xx < 1%), Supabase Postgres/Auth Logs, Cloudflare R2 Analytics (`/drafts/` tetap `404`), dan `admin_audit_logs`.

---

## 7. Prosedur Rollback Kode vs Pemulihan Database (DIPISAHKAN)

> [!IMPORTANT]
> **Rollback Vercel TIDAK membatalkan perubahan skema atau data database Supabase.** Jangan pernah merestore database production secara menyeluruh karena dapat menghapus RSVP, ucapan, dan statistik pengunjung baru yang masuk setelah backup.

### A. Rollback Kode Aplikasi (Vercel Instant Rollback)
1. Buka **Vercel Dashboard -> `difa-s/indif-digital` -> Deployments -> pilih deployment stabil `dpl_BtCpMetNPCEnCisUovcnm2SX9bJJ` (`9c0e59a`)**.
2. Klik **Instant Rollback** (aktif < 30 detik).
3. Verifikasi kembali `/` dan seluruh 5 URL pelanggan terkunci.
4. **DILARANG** menjalankan `DROP TABLE`, `DROP COLUMN`, atau `TRUNCATE` di Supabase. Aplikasi lama `9c0e59a` telah lulus uji live langsung di atas native PostgreSQL `17.12` pasca-5-migrasi, sehingga seluruh RSVP, ucapan, dan views baru tetap 100% utuh dan terbaca.

### B. Pemulihan Database (Hanya Bila Terjadi Korupsi Data Berat)
1. Hentikan penulisan di `/admin`.
2. Restore backup terenkripsi terbaru ke database **staging** menggunakan prosedur 4-pass Bagian 4B.
3. Ekstrak dan gabungkan delta baris `rsvps`, `greetings`, dan `invitation_views` yang masuk setelah timestamp backup agar tidak ada satu pun data tamu baru yang hilang.
4. Jangan menimpa production secara langsung tanpa persetujuan eksplisit pemilik proyek.

---

## 8. Rencana Terpisah: Cutover Putri & AL

Cutover `putri-dan-al` ke Dynamic CMS **TIDAK** termasuk dalam rilis Admin Dashboard ini dan tetap terkunci permanen oleh `ALLOW_PUTRI_AL_PRODUCTION_CUTOVER` yang tidak diset serta trigger database. Jadwal cutover hanya dapat dibuka setelah Admin Dashboard stabil minimal 48 jam di production dengan persetujuan tertulis terpisah dari Owner.

---

## 9. Catatan Insiden `.vercelignore` (1 Desember 2026) & Gerbang Verifikasi Runtime Terisolasi

### Kronologi & Akar Masalah
1. **Deployment `dpl_AX1ow1z3Y96fbGyno6y9GCNRZFtH` (`a353898`, GAGAL BUILD)**: Aturan `/scripts/` pada `.vercelignore` menghapus `scripts/template-validate.mjs` dari payload Vercel sehingga hook `prebuild` (`node scripts/template-validate.mjs`) gagal. Diperbaiki dengan mengganti aturan menjadi `/scripts/*` dan `!/scripts/template-validate.mjs`.
2. **Deployment `dpl_iTMxzMrQkne7NmQ7N34QLBAPgZex` (`b32927a`, READY namun ROLLBACK INSTANT)**: Build berhasil, namun Post-Deployment Smoke Test otomatis di Chromium langsung mendeteksi **19 error HTTP `404`** pada undangan pelanggan terkunci `/tania-dan-idil`. Vercel Instant Rollback langsung dijalankan dalam 3 detik kembali ke `dpl_BtCpMetNPCEnCisUovcnm2SX9bJJ` (`9c0e59a`) tanpa rollback database.
3. **Akar Masalah**: Blok `# BEGIN:r2-migrated-exact-121` (`121` file, `40,13 MB`) di `.vercelignore` menghapus 20 file `/public/media/majestic-minang/web/*` dan `opening-web-720p.mp4` yang dipakai langsung oleh komponen terkunci `components/templates/majestic-minang-slide/` (tanpa `resolveMediaUrl()`), serta 16 file CSS statis `url("/media/...")` di 6 template katalog dan jalur fallback lokal `MEDIA_R2_DISABLED=true`. Pengujian `next build` saja di workspace lokal tidak mendeteksi error ini karena file di disk lokal tetap ada.

### Perbaikan & Syarat Wajib Pra-Push Permanen
1. Seluruh blok `# BEGIN:r2-migrated-exact-121` dihapus permanen dari `.vercelignore` (Opsi 2, disetujui Owner), sementara `/scripts/*` + `!/scripts/template-validate.mjs` dan aturan `FUTURE_R2_ONLY` untuk media/template baru tetap dipertahankan.
2. Sebelum setiap `git push origin main` untuk rilis besar atau perubahan `.vercelignore`, wajib menjalankan **Simulasi Runtime Terisolasi Berbasis `.vercelignore`**:
   - Salin source sesuai filter `.vercelignore` ke direktori terisolasi **di luar workspace repo** agar tidak ada file workspace yang bocor saat runtime.
   - Jalankan `npm ci`, `npm run build`, dan `next start` dari direktori terisolasi tersebut.
   - Jalankan pengujian Chromium penuh pada **seluruh 18 template & variant**, **seluruh 5 pelanggan terkunci** (termasuk seluruh slide `/tania-dan-idil`: opening video, dekorasi, galeri, musik, dan penutup), baik dalam **mode R2 aktif** maupun **mode fallback media lokal (`MEDIA_R2_DISABLED=true`)**, serta pengujian **Admin Dashboard & Visual Photo Editor** pada sandbox.
   - Syarat lulus: `0` HTTP `404`, `0` media gagal muat (gambar, video, audio, font, CSS background, aset statis), dan `0` browser console/page error.
