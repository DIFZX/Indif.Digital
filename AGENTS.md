<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AI Agent Instructions & Project Rules

> **PENTING UNTUK AI AGENT**:
> Silakan baca file [PROJECT_RULES.md](file:///d:/Projek%20Coding/Undangan-Digital/PROJECT_RULES.md) sebagai referensi panduan lengkap aturan proyek InDif Digital.

## Ringkasan Aturan Inti (Must-Follow):

1. **Standar Data Mempelai (Dita & Fajar)**:
   - Semua demo template katalog WAJIB menggunakan data pasangan **Dita & Fajar** (`Dita Maharani Putri` & `Fajar Sidik`).
   - JANGAN PERNAH mengembalikan nama mempelai ke "Intan & Difa"!
   - Rekening: BCA `7125091428` a.n. Fajar Sidik.
   - Waktu & Tempat: Waroeng Djoglo Grand Ballroom, Jakarta Barat, 12 Desember 2026.
   - Slug URL: Gunakan slug sesuai nama template (contoh: `/greeny-flowers`, `/pink-vibes`, dll.).

2. **Aturan Bunga & Ornamen Template ("Jangan Terlalu Banyak Bunga")**:
   - Aset bunga harus cat air (*watercolor*) beresolusi tinggi, berlatar transparan, dan tegak natural.
   - Penempatan: Sudut kanan bawah bingkai foto lengkung (*arch*), sudut kanan atas *quote card*, dan penanda judul bagian.
   - **PANTANGAN**: DILARANG menaruh bunga di kartu Wedding Gift (rekening), kartu Wedding Event (acara), atau form RSVP. JANGAN sampai menutupi wajah mempelai atau teks!

3. **Storefront & UI**:
   - Nuansa warna: Hitam & Putih (monokrom elegan) dengan tombol switch Dark/Light mode di kanan atas navbar.
   - Navbar: Harus *fixed* / diam saat di-scroll.
   - Banner teks berjalan (*marquee*): Tetap ada namun ukurannya proporsional (tidak terlalu besar).
   - Tombol CTA: "Jasa custom undangan hanya 160 rb" dengan tombol konsultasi WhatsApp.
   - 3D Coverflow: Bodi smartphone tunggal transparan tanpa border ganda (*no double mockup*), navigasi menggunakan titik/bola putih di bawah (*dots navigation* tanpa tombol panah bulat kanan-kiri).

4. **Validasi & Verifikasi Sebelum Selesai**:
   - `npm run template:validate` (seluruh kontrak template & proteksi pelanggan lolos)
   - `npm run typecheck` (0 error)
   - `npm run lint` (0 error)
   - `npm run test:cms` (41/41 tes lolos) serta regression test Fase 1 sampai Fase 5 (`test:media`, `test:phase1`..`test:phase5`)
   - `npm run build` (retry jika muncul prompt advisory Next.js pada first run)

5. **Perlindungan File Production Client (WAJIB — TERKUNCI PERMANEN)**:
   - Folder `public/media/client/`, `public/media/invitations/`, `data/invitations/`, komponen custom khusus pelanggan (`components/templates/majestic-minang-slide/`), aset bersama yang dipakai pelanggan aktif (`/media/majestic-minang/web/`), serta namespace Cloudflare R2 pelanggan production (`clients/tania-dan-idil/*`, `clients/angga-dan-asyifa/*`, dan `clients/dina-dan-deden/*`) adalah **file production customer yang sudah final & terkunci**.
   - Daftar 7 undangan production customer yang **TERKUNCI PERMANEN**: `nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, **`tania-dan-idil`** (`a3096757-c977-4815-8f1a-e1414e31bea2`), **`angga-dan-asyifa`** (`f65d7e2c-d8b0-4ef4-837f-da197436a603`), dan **`dina-dan-deden`** (`9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93`).
   - **JANGAN ubah apapun** pada data, komponen, media lokal, media R2, maupun baris database Supabase milik 7 pelanggan di atas jika tidak ada perintah eksplisit dari pemilik proyek.
   - Jika memang terpaksa harus mengubah file terkait client terkunci, **WAJIB tanya dan minta izin user terlebih dahulu**.
   - Pastikan pembaruan template demo katalog atau pembuatan client/template baru tidak pernah menimpa atau mengubah undangan customer yang sudah terkunci.

6. **Wajib Optimasi Media Sebelum Commit/Push (Template & Undangan Baru)**:
   - Setiap pembuatan template baru atau undangan pelanggan baru **WAJIB** mengoptimalkan seluruh video, foto, dan audio terlebih dahulu menggunakan `node scripts/optimize-media.mjs --scope <folder-baru>` (`--dry-run` dulu, lalu `--apply` dengan backup eksternal di luar repo).
   - Validasi otomatis aktif melalui Git hooks `.githooks/pre-commit` & `.githooks/pre-push` (`npm run hooks:install`) yang menjalankan `npm run check:media -- --staged` / `--push`.
   - **Standar Video**: MP4 H.264 (`libx264`), `yuv420p` (kompatibel Apple/iOS), `-movflags +faststart`, CRF 23–26 (`slow`), 720p untuk opening/background (pertahankan 1080p hanya jika perlu detail desain), hapus audio jika `<video muted>`, target 1–5 MB (opening) / 2–8 MB (background).
   - **Standar Gambar**: WebP untuk dekorasi & foto baru (pertahankan transparansi alpha, maks 1920px, jangan ubah tampilan wajah/warna kulit pelanggan, jangan ubah gambar animasi menjadi statis).
   - **Standar Audio**: MP3 96–128 kbps tanpa embedded cover art besar.
   - **Larangan**: JANGAN pernah commit file mentah/raw kamera atau video uncompressed ke `public/`, JANGAN simpan backup di dalam folder repo yang ikut ter-deploy ke Vercel, dan JANGAN melakukan kompresi massal terhadap undangan lama setiap kali membuat undangan baru.

7. **Dilarang Auto-Push / Auto-Deploy Sebelum Cek Lokal & Izin User (WAJIB)**:
   - **JANGAN PERNAH** langsung menjalankan `git push` atau memicu deployment Vercel setelah mengedit kode/data/revisi tanpa perintah eksplisit dari pemilik proyek.
   - Alur wajib: kerjakan & verifikasi perubahan di lokal (`typecheck`, `test:cms`, `build`), lalu biarkan user meninjau di preview lokal (`localhost:3000`) terlebih dahulu.
   - Gabungkan seluruh revisi dan lakukan `git push` **hanya satu kali** setelah user menyatakan hasil lokal sudah final dan mengizinkan push — demi menghemat *deployment storage* dan *build minutes* Vercel.

8. **Wajib Cloudflare R2 untuk Media Template & Pelanggan Baru (`FUTURE_R2_ONLY`)**:
   - Seluruh foto, musik, dan video untuk **template baru** maupun **pelanggan baru** WAJIB dioptimalkan terlebih dahulu lalu diunggah ke bucket Cloudflare R2 (`indifdigital-media` / `https://assets.indifdigital.my.id`) menggunakan `npm run r2:upload -- --type client|template --slug <slug> --dir <folder> --apply`, bukan dimasukkan ke `public/media/`.
   - Simpan referensi media baru di database/JSON menggunakan format `r2://clients/<slug>/<photos|audio|video>/<nama-hash>.<ext>` atau `r2://templates/<slug>/...` agar otomatis ter-resolve lewat `lib/media/resolver.ts`.
   - **JANGAN PERNAH** mencampur atau menimpa object key antar pelanggan, **JANGAN** mengekspos secret `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` ke client/Git, dan **JANGAN** mengubah atau memindahkan aset 7 undangan production terkunci (`nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, `tania-dan-idil` beserta `clients/tania-dan-idil/*`, `components/templates/majestic-minang-slide/*`, & `/media/majestic-minang/web/*`, `angga-dan-asyifa` beserta `clients/angga-dan-asyifa/*`, serta `dina-dan-deden` beserta `clients/dina-dan-deden/*`) maupun dependency lokal terproteksinya (`PROTECTED_PRODUCTION` & `SHARED_PROTECTED`).

9. **Wajib Thumbnail Open Graph (`og:image`) Foto Mempelai untuk Link Preview WhatsApp & Instagram (WAJIB)**:
   - Setiap pembuatan **template baru** maupun **undangan pelanggan baru** WAJIB menyiapkan thumbnail share khusus di `theme_overrides.og_image_path` berisi **foto mempelai / foto utama undangan** agar saat link dikirim ke WhatsApp, Instagram DM, Facebook, atau Telegram langsung tampil foto mempelai (BUKAN tirai, ornamen bunga, latar langit/backdrop, atau logo favicon).
   - **Standar Teknis Wajib**: Format **`.jpg` (`image/jpeg`)** (bukan `.webp` karena WhatsApp sering mengabaikan WebP, dan bukan PNG/WebP transparan karena Instagram menjadikan area transparan hitam), ukuran **`1080x1080` px** (1:1 aman untuk IG DM & WA tanpa memotong wajah), ukuran file **`< 300 KB`** (target `70-150 KB`), diunggah ke Cloudflare R2 (`r2://clients/<slug>/photos/og-share-<nama>-<hash>.jpg` atau `r2://templates/<slug>/...`).
   - Pastikan `generateMetadata` di `app/[slug]/page.tsx` mengeluarkan `openGraph.title` (`The Wedding of <Nama Pasangan>`), `openGraph.images` (`url`, `width`, `height`, `type: "image/jpeg"`), serta `twitter.card: "summary_large_image"`, dan tidak pernah jatuh ke aset dekorasi (tirai/backdrop/ornamen).

10. **Wajib Standar Kontrak & Integrasi Template Baru (`docs/TEMPLATE_DEVELOPMENT_GUIDE.md`)**:
   - Setiap pembuatan **template katalog baru** maupun **custom private variant pelanggan** WAJIB membaca [TEMPLATE_DEVELOPMENT_GUIDE.md](file:///d:/Projek%20Coding/Undangan-Digital/docs/TEMPLATE_DEVELOPMENT_GUIDE.md) dan menggunakan arsitektur registry terpusat (`lib/template-contract.ts`, `lib/template-capabilities.ts`, `lib/photo-editor-registry.ts`, dan `components/invitation-view.tsx`).
   - Gunakan `npm run template:create` untuk membuat kerangka template/variant yang kompatibel dengan Dynamic Invitation CMS, Adaptive Editor, Canva-like Visual Photo Editor (Mode A wajib, Mode B hanya pada slot aman), identitas galeri stabil (`canonical_asset_token`), `data-photo-slot`, `data-photo-exclude="true"` pada seluruh ornamen dekoratif, Cloudflare R2, RSVP, Wedding Gift, Google Maps, Open Graph JPEG, personalisasi tamu, dan masa aktif.
   - Custom private variant (`visibility: "custom_private"`, `publicCatalogListed: false`) tidak boleh dimasukkan ke katalog publik dan tidak boleh mengubah template dasar maupun pelanggan lain.
   - Sebelum menyatakan template baru siap, WAJIB lulus `npm run template:validate` (0 error) dan seluruh regression test. Template yang belum lulus kontrak dilarang dirilis ke production.

11. **Larangan Mengecualikan Aset Runtime/CSS/Prebuild di `.vercelignore` & Wajib Uji Runtime Terisolasi (INSIDEN 1 DESEMBER 2026)**:
   - **Akar Masalah Historis**:
     1. Aturan `/scripts/` di `.vercelignore` sempat menghapus `scripts/template-validate.mjs` yang dibutuhkan hook `prebuild` di `package.json`, menyebabkan build Vercel gagal. Aturan wajib tetap `/scripts/*` + `!/scripts/template-validate.mjs`.
     2. Blok `# BEGIN:r2-migrated-exact-121` di `.vercelignore` sempat mengecualikan 121 file `/public/media/...` dari payload Vercel, termasuk 20 aset lokal `/media/majestic-minang/web/*` milik klien terkunci `/tania-dan-idil` (yang dimuat tanpa `resolveMediaUrl()` oleh `components/templates/majestic-minang-slide/`) serta 16 file CSS statis `url("/media/...")` pada 6 template katalog. Akibatnya deployment `b32927a` memicu 19 error HTTP `404` pada `/tania-dan-idil` hingga harus dilakukan Vercel Instant Rollback ke `9c0e59a`.
   - **Aturan Permanen Pencegahan**:
     - **DILARANG** mengecualikan file tracked di `/public/media/` melalui `.vercelignore` (hanya folder raw lokal untracked seperti `/public/media/client/Andi & Fransiska/` dan `/public/media/client/Putri & AL/` yang boleh di-ignore). Aset lokal tetap diperlukan untuk komponen klien terkunci, CSS statis `url("/media/...")`, dan fallback darurat `MEDIA_R2_DISABLED=true`, sementara seluruh media template baru & pelanggan baru tetap WAJIB masuk Cloudflare R2 (`FUTURE_R2_ONLY`).
     - **DILARANG** mengecualikan script yang dipakai `prebuild` / `build` di `package.json`.
     - **WAJIB Uji Runtime Terisolasi Sebelum Push `.vercelignore` atau Rilis Besar**: Pengujian `next build` saja di workspace lokal TIDAK cukup karena file yang di-ignore `.vercelignore` masih ada di disk lokal. Wajib salin payload terfilter ke direktori terisolasi di luar workspace -> jalankan `npm ci`, `npm run build`, dan `next start` dari direktori terfilter -> verifikasi seluruh template, seluruh 5 pelanggan terkunci, serta seluruh media (gambar, video, audio, CSS background, font) di Chromium dengan hasil `0` HTTP `404` dan `0` browser error.



