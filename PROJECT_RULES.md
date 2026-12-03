# Panduan & Aturan Pengembangan Website InDif Digital (PROJECT_RULES.md)

> **DOKUMEN INI WAJIB DIBACA OLEH AI ASSISTANT / DEVELOPER MANAPUN SEBELUM MELAKUKAN PERUBAHAN APAPUN DI REPOSITORY INI.**
> Dokumen ini mencatat seluruh preferensi pemilik proyek, aturan desain, pantangan revisi (*do's and don'ts*), struktur data, serta standar teknis yang telah disepakati dari iterasi sebelumnya agar tidak terjadi regresi desain.

---

## 1. Profil & Ringkasan Proyek

- **Nama Brand**: **InDif Digital** (Undangan Pernikahan Digital)
- **Repositori**: `Undangan-Digital` (Branch utama: `main`)
- **Tujuan Proyek**: Platform katalog penjualan dan pembuatan website undangan pernikahan digital modern, interaktif, responsif, dan elegan.
- **Teknologi Utama**:
  - **Framework**: Next.js 16 (App Router, Turbopack)
  - **UI Library**: React 19, TypeScript
  - **Styling**: CSS Modules (`*.module.css`) & Global CSS (`app/globals.css`), Vanilla CSS murni tanpa Tailwind kotor.
  - **Database & Auth**: Supabase (PostgreSQL dengan Row Level Security / RLS)
  - **Testing & Tools**: Node.js test runner (`node --test tests/sales-cms.test.mjs`), Playwright & Sharp untuk visual regression dan otomasi render mockup.

---

## 2. Standar Data Mempelai (SANGAT PENTING)

> [!CAUTION]
> **PANTANGAN MUTLAK**: Jangan pernah mengembalikan nama mempelai ke "Intan & Difa"!

Semua template demo katalog resmi menggunakan data pasangan **Dita & Fajar**:

- **Mempelai Wanita**:
  - Nama Lengkap: `Dita Maharani Putri`
  - Nama Panggilan: `Dita`
  - Orang Tua: `Putri Pertama dari Bapak Anas Rifai & Ibu Kholifah`
  - Foto: `/media/sunda-vibes/The Bride.jpg` atau `/media/mustard-black/The Bride.jpg`
- **Mempelai Pria**:
  - Nama Lengkap: `Fajar Sidik`
  - Nama Panggilan: `Fajar`
  - Orang Tua: `Putra Kedua dari Bapak M. Dawam & (Almh) Ibu Dewi Sudarwati`
  - Foto: `/media/sunda-vibes/The Groom.jpg` atau `/media/mustard-black/The Groom.jpg`
- **Informasi Acara**:
  - Tanggal: `2026-12-12` (Sabtu, 12 Desember 2026)
  - Akad / Pemberkatan: `08.00 WIB - Selesai`
  - Resepsi: `11.00 WIB - Selesai`
  - Lokasi: `Waroeng Djoglo Grand Ballroom`, Jl. Joglo Raya No. 45, Kembangan, Jakarta Barat
  - Google Maps: `https://maps.google.com/?q=Waroeng+Djoglo`
- **Hadiah Digital (Wedding Gift)**:
  - Bank: `BCA`
  - Nomor Rekening: `7125091428`
  - Atas Nama: `Fajar Sidik`
- **Salam Penutup**:
  - `"Kami yang berbahagia, Dita & Fajar"`

### Aturan Slug Template
- Slug URL untuk setiap template harus identik dengan nama template (contoh: `/greeny-flowers`, `/pink-vibes`, `/blue-garden`, `/champagne-ivory`, `/dusty-rose`, `/sage-botanical`, dll.).
- Jangan gunakan nama personal lama seperti `/intan-dan-difa` sebagai preview path utama. Namun, sistem di `lib/invitations.ts` dan `lib/demo.ts` tetap menyediakan *alias fallback* agar URL lama tetap dapat dibuka tanpa error 404.

---

## 3. Aturan Desain & Tampilan Storefront (Halaman Utama)

### A. Palet Warna & Tema
- Tampilan website storefront mengusung gaya **Monokrom Modern (Hitam & Putih)**.
- Tersedia tombol switcher **Mode Gelap (Dark)** dan **Mode Terang (Light)** di sudut kanan atas navbar.

### B. Navigasi & Navbar
- **Fixed/Sticky Navbar**: Saat halaman di-scroll ke bawah, navbar harus tetap berada di posisi atas (diam / *fixed*), tidak boleh ikut hilang ter-scroll.
- Navbar dibuat bersih dan minimalis: logo **InDif Digital.**, tautan menu `Template`, ikon media sosial (Instagram, TikTok, WhatsApp), dan switch tema (Light/Dark).
- Jangan tambahkan tombol berlebih atau menu yang membingungkan.

### C. Teks Berjalan (Looping Marquee Banner)
- Banner teks berjalan (*infinite marquee*) dipertahankan untuk memuat keunggulan undangan:
  - *Dapat Dashboard RSVP*
  - *Bebas Request*
  - *Harga Mulai 35 rb*
  - *Revisi Cepat & Mudah*
- **Ukuran Teks**: Dibuat proporsional dan tidak terlalu besar agar tetap bernuansa elegan dan tidak mendominasi visual.

### D. Tombol CTA Jasa Custom Undangan
- Terdapat tombol/banner khusus penawaran custom:
  - Teks wajib: **"Jasa custom undangan hanya 160 rb"**
  - Dilengkapi tombol konsultasi via WhatsApp yang langsung mengarah ke chat.

### E. 3D Coverflow Showcase (Katalog Interaktif)
- **Interaksi**: Mockup smartphone di hero dapat digeser (*drag*) menggunakan kursor mouse di desktop atau di-swipe dengan sentuhan jari pada perangkat mobile.
- **Kontrol Navigasi**:
  - Gunakan indikator titik/bola putih (*dots navigation*) di bagian bawah carousel.
  - **PANTANGAN**: Jangan menggunakan tombol bulat panah kiri `<` dan kanan `>` yang besar dan menumpuk di atas mockup.
- **Desain Frame Mockup**:
  - Gunakan frame smartphone realistis ramping (iPhone dengan Dynamic Island dan home swipe bar).
  - Background di sekitar frame HP wajib **transparan** (tidak ada kotak latar hitam di sekeliling bodi HP).
  - **PANTANGAN**: Jangan gunakan mockup bertumpuk ganda (*double border/mockup*) yang tampak aneh atau buram.
- **Pengecualian**:
  - Template `adventure-wedding-pixel` sengaja dikecualikan dari carousel coverflow 3D di hero, dan hanya ditampilkan pada grid katalog bawah.

---

## 4. Higienitas Ornamen Template Undangan ("Jangan Terlalu Banyak Bunga")

Ketika mengerjakan atau merevisi template undangan (khususnya tema prewedding seperti *Champagne Ivory*, *Dusty Rose*, *Sage Botanical*, dan *Terracotta Warmth*):

1. **Kualitas & Bentuk Aset Bunga**:
   - Aset bunga/botani harus berupa karangan bunga cat air (*watercolor botanical bouquet*) beresolusi tinggi, berorientasi tegak alami, dan berlatar belakang 100% transparan (*clean alpha cutout*).
   - Jangan gunakan bentuk lengkungan siku kaku, ranting aneh, atau garland yang tidak proporsional.

2. **Tata Letak & Posisi Bunga yang Diizinkan**:
   - **Cover Arch**: Sudut kanan bawah bingkai lengkung foto cover (ukuran proporsional 64×82px).
   - **Hero Arch**: Sudut kanan bawah bingkai lengkung foto pembuka (ukuran 64×82px).
   - **Groom & Bride Arch**: Sudut bawah bingkai foto mempelai pria & wanita (ukuran 62×78px).
   - **Quote Card**: Sudut kanan atas kartu kutipan ayat (ukuran 58px).
   - **Section Header**: Ornamen kecil penanda judul bagian di tengah.

3. **PANTANGAN BESAR (Anti-Slop Bunga)**:
   - **JANGAN** menaruh ornamen bunga di:
     - Kartu **Wedding Gift** (nomor rekening & info kirim kado).
     - Kartu **Wedding Event** (detail akad & resepsi).
     - Formulir **RSVP & Buku Tamu**.
   - Bunga pada kartu-kartu fungsional tersebut membuat UI menjadi kotor, ramai, dan tidak terbaca (*cluttered*).
   - Pastikan bunga **TIDAK PERNAH** menutupi wajah mempelai pada foto atau menutupi teks bacaan.

---

## 5. Standar Mockup & Tangkapan Layar Katalog

Setiap kali melakukan pembaruan visual pada sebuah template:
1. **Regenerasi Mobile Screen Capture**:
   - Simpan di: `public/media/screens/{slug}.webp`
   - Ukuran: Viewport 390×844 dengan `deviceScaleFactor: 2` (output 780×1688 px), format WebP kualitas 92.
   - Digunakan oleh carousel 3D Coverflow storefront.
2. **Regenerasi Mockup Studio Katalog**:
   - Simpan di: `public/media/mockups/mockup-{slug}.webp`
   - Ukuran: 600×540 dengan `deviceScaleFactor: 2` (output 1200×1080 px), format WebP kualitas 88.
   - Menggunakan gradien studio radial elips yang senada dengan warna tema dan frame smartphone titanium gelap.

---

## 6. Daftar Template & Arsitektur Kode

| No | Slug Template | Nama Template | Kategori | Arsitektur / Komponen |
|:---|:---|:---|:---|:---|
| 1 | `greeny-flowers` | Greeny Flowers | Minimalis | `components/invitation-view.tsx` (GreenyInvitationView) |
| 2 | `pink-vibes` | Pink Vibes | Animasi | `components/templates/pink-vibes/` |
| 3 | `blue-garden` | Blue Garden | Animasi | `components/templates/blue-garden/` |
| 4 | `netflix` | Netflix | Spesial | `components/templates/netflix/` |
| 5 | `mustard-black` | Mustard Black | Minimalis | `components/templates/mustard-black/` |
| 6 | `java-vibes` | Java Vibes | Spesial | `components/templates/java-vibes/` |
| 7 | `sunda-vibes` | Sunda Vibes | Adat | `components/templates/sunda-vibes/` |
| 8 | `royal-maroon` | Royal Maroon | Spesial | `components/templates/royal-maroon/` |
| 9 | `blush-rose` | Pinky Bloom | Animasi | `components/templates/blush-rose/` |
| 10 | `champagne-ivory` | Champagne Ivory | Minimalis | `components/templates/prewedding/` |
| 11 | `dusty-rose` | Dusty Rose | Minimalis | `components/templates/prewedding/` |
| 12 | `sage-botanical` | Sage Botanical | Minimalis | `components/templates/prewedding/` |
| 13 | `terracotta-warmth`| Terracotta Warmth | Minimalis | `components/templates/prewedding/` |
| 14 | `adventure-wedding-pixel` | Adventure Wedding Pixel | Interaktif | `components/templates/adventure-wedding-pixel/` |
| 15 | `jade-pavilion` | Jade Pavilion | Spesial | `components/templates/jade-pavilion/` |
| 16 | `majestic-minang` | Majestic Minang | Spesial | `components/templates/majestic-minang/` |
| 17 | `blue-garden-v2` | Blue Garden V2 | Spesial | `components/templates/blue-garden-v2/` |

> Empat tema prewedding modern (*Champagne Ivory*, *Dusty Rose*, *Sage Botanical*, dan *Terracotta Warmth*) berbagi arsitektur bersama di `components/templates/prewedding/prewedding-client-app.tsx` dan `prewedding.module.css`.

---

## 7. Prosedur Pengujian & Catatan Teknis Next.js

Sebelum melakukan commit dan mengumumkan pekerjaan selesai, selalu jalankan urutan pengujian berikut:

```bash
# 1. Pengecekan Type TypeScript (harus 0 error)
npm run typecheck

# 2. Pengujian Sales CMS & Security (seluruh 41 tes harus lolos)
npm run test:cms

# 3. Production Build
npm run build
```

### Catatan Keamanan Next.js 16.4.2 (Security Advisory Quirk)
Pada sesi terminal baru, perintah `npm run build` atau `npx next dev` akan berhenti satu kali dengan pesan `SecurityFatalError` untuk menampilkan saran pembaruan Next.js. **Cukup jalankan ulang (*retry*) perintah yang sama secara langsung**, maka proses build akan berlanjut dan selesai sukses dengan exit code 0.

---

## 8. Standar Git & Repositori

- Selalu gunakan pesan commit konvensional (*conventional commits*) yang jelas dalam bahasa Inggris atau Indonesia, contoh:
  - `feat(templates): update Greeny Flowers, Pink Vibes, and Blue Garden to Dita & Fajar with updated slug`
  - `fix(sage-botanical): update botanical floral asset, align layout format, and regenerate mockups`
- Target push utama adalah branch `main`:
  ```bash
  git push origin main
  ```
- Jaga kebersihan repositori: jangan pernah commit file temporary scratch ke git tracking kecuali skrip utilitas yang memang dibutuhkan jangka panjang.

---

## 9. Perlindungan File & Data Production Client (WAJIB DIPATUHI — TERKUNCI PERMANEN)

> [!CAUTION]
> **ATURAN MUTLAK PRODUCTION CLIENT**:
> Seluruh file, komponen custom, media R2, dan data database untuk 7 undangan production customer yang sudah final (**`nisa-dan-catur`**, **`james-dan-dina`**, **`sari-dan-andi`**, **`putri-dan-al`**, **`tania-dan-idil`**, **`angga-dan-asyifa`**, dan **`dina-dan-deden`**) adalah **aset production terkunci (*locked*)**.

1. **Cakupan Aset Terkunci**:
   - Folder lokal client: `public/media/client/`, `public/media/invitations/`, dan `data/invitations/`.
   - Variant custom & dependensi aktif Tania & Idil: `components/templates/majestic-minang-slide/*`, `data/invitations/tania-dan-idil.json`, `public/media/majestic-minang/web/*`, namespace Cloudflare R2 `clients/tania-dan-idil/*` (`28` objek publik), serta baris Supabase `a3096757-c977-4815-8f1a-e1414e31bea2` + token dashboard RSVP + data tamu.
   - Aset & data aktif Angga & Asyifa (`angga-dan-asyifa`): namespace Cloudflare R2 `clients/angga-dan-asyifa/*` (`4` objek publik: avatar PNG transparan, OG JPEG, dan audio MP3), serta baris Supabase `f65d7e2c-d8b0-4ef4-837f-da197436a603` + token dashboard RSVP + data tamu (paket `6_months`, status lunas).
   - Aset & data aktif Dina & Deden (`dina-dan-deden`): namespace Cloudflare R2 `clients/dina-dan-deden/*` (foto sampul/profil/mempelai WebP, OG JPEG `1080x1080`, dan audio MP3), serta baris Supabase `9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93` + token dashboard RSVP + data tamu (paket `6_months`, status lunas).
2. **Dilarang Mengubah Tanpa Perintah**:
   - Jika **TIDAK ADA perintah eksplisit** dari pemilik proyek, **JANGAN PERNAH** mengubah, menghapus, mengganti, atau memodifikasi apapun milik 7 customer di atas saat membuat template baru atau mengerjakan client baru.
3. **Wajib Tanya & Minta Izin Terlebih Dahulu**:
   - Apabila dalam suatu tugas atau perbaikan bug dirasa **harus** menyentuh file/komponen/aset terkait customer terkunci, AI Assistant / Developer **WAJIB bertanya dan meminta persetujuan user terlebih dahulu** sebelum melakukan perubahan apapun.
4. **Isolasi Data Demo vs Client**:
   - Pastikan pembaruan pada template demo katalog (data Dita & Fajar) atau template baru tidak pernah menimpa atau memengaruhi undangan production milik customer (seperti yang dijaga pada `lib/invitations.ts`).

---

## 10. Standar Wajib Optimasi Media Sebelum Commit / Push

> [!IMPORTANT]
> Setiap AI Assistant / Developer yang menambahkan **template baru** atau **undangan pelanggan baru** **WAJIB** mengoptimalkan seluruh aset video, foto, dan audio sebelum melakukan `git commit` atau `git push`.

1. **Gunakan Script Resmi (`scripts/optimize-media.mjs`)**:
   - Jalankan dry-run terlebih dahulu hanya pada folder baru:
     ```bash
     npm run optimize:media -- --scope public/media/<folder-baru>
     ```
   - Terapkan optimasi dengan backup eksternal di luar repo (jangan pernah menyimpan backup di dalam folder repo yang ter-deploy ke Vercel):
     ```bash
     npm run optimize:media -- --scope public/media/<folder-baru> --apply --convert-webp --strip-audio --backup-dir "../Undangan-Digital-Media-Backup"
     ```
   - Untuk folder undangan pelanggan baru di `public/media/invitations/<slug-baru>`, tambahkan flag `--allow-client` dan hanya arahkan ke folder pelanggan baru tersebut.
   - Pastikan validasi otomatis pre-commit & pre-push aktif (`npm run hooks:install` → `git config core.hooksPath .githooks`) yang menjalankan `scripts/check-media-budget.mjs` untuk memblokir video non-faststart/non-yuv420p/>8MB, gambar mentah >2MB/>2560px, PNG baru >600KB, audio >160kbps/cover art, serta file cache/backup.
2. **Standar Teknis Media**:
   - **Video**: MP4 H.264 (`libx264`), pixel format `yuv420p` (kompatibel iPhone/Safari/WhatsApp), `-movflags +faststart`, CRF 23–26 (`preset slow`), resolusi 720p untuk opening/background (1080p hanya jika diperlukan detail), 24–30 FPS, hapus audio (`-an`) jika `<video muted>`. Target opening pendek 1–5 MB, background pendek 2–8 MB (prioritaskan kualitas visual).
   - **Gambar**: Gunakan WebP bila lebih efisien & kompatibel (pertahankan alpha transparansi penuh untuk ornamen bunga/dekorasi), batasi sisi terpanjang <=1920px, jangan ubah warna kulit/wajah foto pelanggan, jangan konversi gambar animasi menjadi statis.
   - **Audio**: MP3 96–128 kbps 44.1 kHz tanpa embedded PNG/JPG cover art, tanpa mengubah durasi/tempo/karakter musik.
3. **Larangan Mutlak**:
   - **JANGAN** commit file mentah (video 20+ MB, foto DSLR 20+ MB, atau duplikat PNG raw saat versi `.webp` sudah dipakai) ke dalam `public/`.
   - **JANGAN** melakukan kompresi massal terhadap undangan lama setiap kali membuat undangan baru (manifest SHA-256 di `data/media-manifest.json` dan pembatasan `--scope` wajib digunakan).

---

## 11. Kebijakan Cek Lokal Sebelum Push & Deploy Vercel (WAJIB DIPATUHI)

> [!IMPORTANT]
> **DILARANG AUTO-PUSH KE GITHUB / VERCEL**:
> Setiap `git push` ke branch yang terhubung ke Vercel menghasilkan snapshot deployment baru beserta aset statisnya, yang mengonsumsi *deployment storage* dan *build minutes* Vercel.

1. **Verifikasi Lokal Terlebih Dahulu**:
   - Setelah menyelesaikan perubahan atau revisi, jalankan pengujian lokal (`npm run typecheck`, `npm run test:cms`, `npm run build`) dan siapkan preview lokal (`localhost:3000`) agar pemilik proyek dapat mengecek tampilannya secara langsung.
2. **Tunggu Persetujuan Eksplisit Sebelum `git push`**:
   - **JANGAN** langsung menjalankan `git push` pada setiap revisi kecil.
   - Kumpulkan seluruh revisi hingga dinyatakan final oleh pemilik proyek, lalu lakukan **1× push** setelah mendapat izin eksplisit untuk deploy.

---

## 12. Standar Permanen Cloudflare R2 untuk Template & Pelanggan Baru (`FUTURE_R2_ONLY`)

> [!IMPORTANT]
> Mulai setelah migrasi Cloudflare R2 aktif, **repository GitHub & Vercel difokuskan untuk source code, konfigurasi, dan aset production terproteksi yang sudah ada**. Seluruh media berat untuk **template baru** dan **pelanggan baru** wajib disimpan di Cloudflare R2 (`indifdigital-media` / `https://assets.indifdigital.my.id`).

1. **Alur Wajib Upload Media Baru**:
   - Optimalkan seluruh foto (WebP ≤1920px), video (MP4 H.264 `yuv420p` `+faststart` / WebM VP9), dan audio (MP3 96–128 kbps tanpa cover art) di folder lokal di luar repo.
   - Jalankan dry-run terlebih dahulu lalu upload ke R2 dengan key terisolasi & cache-busting hash:
     ```bash
     npm run r2:upload -- --type client --slug <slug-pelanggan> --dir "<folder-media-optimal>"
     npm run r2:upload -- --type client --slug <slug-pelanggan> --dir "<folder-media-optimal>" --apply
     ```
   - Gunakan URI `r2://clients/<slug>/<photos|audio|video>/<nama-hash>.<ext>` atau `r2://templates/<slug>/...` pada data undangan/template agar di-resolve oleh `lib/media/resolver.ts`.
2. **Isolasi & Keamanan**:
   - Setiap pelanggan wajib memiliki prefix object key unik `clients/<slug>/...` (dilarang mencampur atau menimpa media pelanggan lain).
   - Kredensial `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, dan `R2_SECRET_ACCESS_KEY` bersifat **server-only** (dilarang memakai `NEXT_PUBLIC_`, dilarang di-commit ke Git, dan token wajib scoped khusus ke bucket `indifdigital-media`).
   - Aset `PROTECTED_PRODUCTION` (`nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, `tania-dan-idil` di `clients/tania-dan-idil/*`, `angga-dan-asyifa` di `clients/angga-dan-asyifa/*`, dan `dina-dan-deden` di `clients/dina-dan-deden/*`) serta `SHARED_PROTECTED` tetap dilindungi secara permanen di `lib/media/manifest.ts`.

---

## 13. Standar Wajib Thumbnail Open Graph (`og:image`) untuk Link Preview WhatsApp & Instagram

> [!IMPORTANT]
> Setiap pembuatan **template katalog baru** maupun **undangan pelanggan baru** WAJIB menyertakan thumbnail Open Graph (`og_image_path`) berisi **foto mempelai / foto utama undangan**. Dilarang membiarkan link preview WhatsApp atau Instagram DM menampilkan gambar tirai, ornamen bunga, latar langit/backdrop, atau logo favicon.

1. **Standar Teknis Thumbnail Share (`og:image`)**:
   - **Format**: WAJIB **JPEG (`.jpg`, `image/jpeg`)**, bukan `.webp` (sering diabaikan oleh crawler WhatsApp) dan bukan gambar transparan (area transparan berubah menjadi hitam di Instagram DM).
   - **Resolusi & Framing**: Ideal **`1080×1080` px** (rasio `1:1` agar aman di kartu Instagram DM maupun WhatsApp tanpa memotong wajah mempelai).
   - **Ukuran File**: WAJIB **`< 300 KB`** (target `70–150 KB`, kompresi `mozjpeg` kualitas `80–84`) agar langsung dimuat oleh WhatsApp mobile tanpa timeout.
   - **Penyimpanan**: Unggah ke Cloudflare R2 pada namespace masing-masing (`r2://clients/<slug>/photos/og-share-<nama>-<hash>.jpg` atau `r2://templates/<slug>/photos/og-share-<nama>-<hash>.jpg`) dengan `Content-Type: image/jpeg` dan verifikasi HTTP `200`.
2. **Integrasi Metadata (`app/[slug]/page.tsx`)**:
   - Simpan referensi di `theme_overrides.og_image_path`.
   - Pastikan `generateMetadata` mengisi `openGraph.title` (`The Wedding of <Nama Pasangan>`), `openGraph.description`, `openGraph.images` (lengkap dengan `url`, `width`, `height`, `type: "image/jpeg"`), serta `twitter.card: "summary_large_image"`.
   - Fallback gambar dilarang mengambil aset dekorasi/scenery (seperti `curtain`, `backdrop`, atau `floral`).

---

## 14. Standar Permanen Kontrak & Registrasi Template Baru (Admin Dashboard & Visual Photo Editor)

> [!IMPORTANT]
> Setiap pembuatan **template katalog baru** maupun **custom private variant** oleh developer atau AI Agent WAJIB mengikuti panduan lengkap di [docs/TEMPLATE_DEVELOPMENT_GUIDE.md](file:///d:/Projek%20Coding/Undangan-Digital/docs/TEMPLATE_DEVELOPMENT_GUIDE.md) dan WAJIB lulus validasi otomatis `npm run template:validate`.

1. **Single Source of Truth**:
   - Kontrak template (22 atribut wajib termasuk slug, versi, kategori, renderer, layoutType, visibility, editableFields, defaultConfig, named photo slots, identitas galeri stabil, Mode A/B Photo Editor, batasan frame, daftar ornamen non-editable, dukungan audio/video/RSVP/gift/maps/OG, asset manifest R2, dan test fixture) dideklarasikan di `lib/template-contract.ts` dan diselaraskan dengan `lib/template-capabilities.ts`, `lib/photo-editor-registry.ts`, serta `components/invitation-view.tsx`.
   - Dilarang membuat registry paralel baru yang menduplikasi daftar template.
2. **CLI Resmi Scaffolding & Validasi**:
   - Buat kerangka template atau variant baru menggunakan `npm run template:create`.
   - Jalankan `npm run template:validate` setiap selesai mendaftarkan atau memodifikasi template. Validasi ini juga berjalan otomatis pada hook `.githooks/pre-push`.
3. **Aturan Custom Private Variant**:
   - Pesanan custom pelanggan menggunakan `visibility: "custom_private"` (`publicCatalogListed: false` di `CUSTOM_TEMPLATE_VARIANT_CAPABILITIES`) agar tersedia di Admin Dashboard tanpa muncul di katalog penjualan publik dan tanpa mengganggu pelanggan lain pada template dasar.
   - Renderer baru tetap memerlukan 1x deployment kode awal; setelah itu seluruh pembaruan konten dan pengaturan visual pelanggan dilakukan langsung melalui Admin Dashboard tanpa deployment ulang.
4. **Perlindungan 7 Pelanggan Production Tetap Mutlak**:
   - Seluruh aturan pada Bagian 9 (`nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, `tania-dan-idil`, `angga-dan-asyifa`, dan `dina-dan-deden`) tetap terkunci penuh dan divalidasi otomatis oleh `npm run template:validate`.

---

## 15. Kebijakan `.vercelignore` & Uji Runtime Payload Terisolasi (Pelajaran Insiden 1 Desember 2026)

> [!CAUTION]
> **JANGAN PERNAH mengecualikan aset runtime `/public/media/` tracked atau script `prebuild` di `.vercelignore`!**

### Akar Masalah Insiden Rilis 1 Desember 2026
1. **Build Failure `a353898`**: Aturan `/scripts/` pada `.vercelignore` menghapus `scripts/template-validate.mjs` dari payload Vercel sehingga hook `prebuild` di `package.json` gagal (`MODULE_NOT_FOUND`). Solusi permanen: gunakan `/scripts/*` diikuti pengecualian eksplisit `!/scripts/template-validate.mjs`.
2. **Runtime 404 pada `/tania-dan-idil` di Deployment `b32927a`**: Blok `# BEGIN:r2-migrated-exact-121` di `.vercelignore` menghapus 121 file `/public/media/...` dari payload Vercel, termasuk:
   - `20` file `/public/media/majestic-minang/web/*` dan `/public/media/majestic-minang/opening-web-720p.mp4` yang dipakai langsung tanpa `resolveMediaUrl()` oleh komponen pelanggan terkunci `components/templates/majestic-minang-slide/` (memicu **19 error HTTP `404`** pada live `/tania-dan-idil` dan memaksa Vercel Instant Rollback ke `9c0e59a`).
   - `16` file aset CSS statis `url("/media/...")` pada 6 template katalog (`blush-rose`, `royal-maroon`, `jade-pavilion`, `pink-vibes`, `sunda-vibes`, `adventure-wedding-pixel`), karena CSS statis tidak dapat menjalankan fungsi JS `resolveMediaUrl()`.
   - Selain itu, penghapusan aset lokal tersebut merusak jalur fallback darurat `MEDIA_R2_DISABLED=true`.
3. **Kenapa Tidak Tertangkap di Build Lokal Biasa**: Saat menjalankan `next dev`, `next build`, atau `next start` langsung dari folder workspace, file yang terdaftar di `.vercelignore` tetap berada di disk sehingga permintaan `/media/...` tetap mengembalikan HTTP `200` di lokal, tetapi gagal `404` di Vercel.

### Aturan Permanen Pencegahan
1. **Keamanan & Kompatibilitas Pelanggan Lebih Utama daripada Penghematan Storage Kecil**: Jangan pernah menambahkan kembali blok pengecualian aset runtime `/public/media/` di `.vercelignore` (pengecualian di `public/media/` hanya untuk folder raw lokal untracked seperti `/public/media/client/Andi & Fransiska/` dan `/public/media/client/Putri & AL/`).
2. **Kebijakan R2 untuk Aset Baru Tetap Berlaku**: Seluruh media untuk template baru dan undangan pelanggan baru tetap WAJIB dioptimalkan dan diunggah ke Cloudflare R2 (`FUTURE_R2_ONLY`, Bagian 12).
3. **Wajib Uji Runtime Terfilter `.vercelignore` Sebelum Push**: Setiap perubahan pada `.vercelignore`, pipeline build, media resolver, atau rilis besar WAJIB diuji dengan menyalin source yang sudah difilter `.vercelignore` ke direktori terisolasi di luar workspace, menjalankan `npm ci`, `npm run build`, dan `next start` dari direktori terfilter tersebut, lalu menguji seluruh template, seluruh 5 pelanggan terkunci, serta seluruh media (gambar, video, audio, font, CSS background) di Chromium hingga `0` HTTP `404` dan `0` browser error.

---
*Dokumen ini dibuat dan diperbarui untuk menjaga konsistensi kualitas desain InDif Digital.*
