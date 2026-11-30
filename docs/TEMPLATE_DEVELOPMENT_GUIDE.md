# Panduan Pengembangan & Integrasi Template Baru InDif Digital

Dokumen ini adalah panduan resmi dan permanen bagi pengembang maupun AI Agent setiap kali membuat **template katalog baru** atau **custom variant pelanggan** pada proyek InDif Digital.

Setiap template baru **WAJIB** kompatibel penuh dengan Dynamic Invitation CMS, Adaptive Editor, Canva-like Visual Photo Editor, Cloudflare R2, Live Preview, Draft & Publish, Version History & Rollback, RSVP & Ucapan, Dashboard Pelanggan, WhatsApp Share, Open Graph Thumbnail (`og:image`), Personalisasi Nama Tamu (`?to=`), dan Pengaturan Masa Aktif (`expires_at`).

---

## 1. Cara Membuat Kerangka Template Baru (`template:create`)

Jangan membuat folder template dari nol secara manual tanpa kontrak. Gunakan generator resmi:

```bash
# Dry-run terlebih dahulu untuk melihat daftar file
npm run template:create -- --slug ivory-garden --name "Ivory Garden" --category minimalis --layout scroll --dry-run

# Membuat kerangka template katalog publik
npm run template:create -- --slug ivory-garden --name "Ivory Garden" --category minimalis --layout scroll

# Membuat kerangka custom private variant untuk pesanan custom
npm run template:create -- --slug majestic-minang-gold --name "Majestic Minang Gold" --variant --base majestic-minang --layout slide
```

Generator otomatis memeriksa agar slug tidak bentrok dengan reserved system routes maupun 5 pelanggan production terkunci (`nisa-dan-catur`, `james-dan-dina`, `sari-dan-andi`, `putri-dan-al`, `tania-dan-idil`).

---

## 2. Cara Mendaftarkan Template ke Admin Dashboard (Single Source of Truth)

Arsitektur registrasi menggunakan sumber konfigurasi terpusat agar tidak terjadi ketidaksesuaian antar-registry:

1. **`lib/template-capabilities.ts`**:
   - Template katalog publik: daftarkan di `TEMPLATE_CAPABILITIES`.
   - Custom private variant: daftarkan di `CUSTOM_TEMPLATE_VARIANT_CAPABILITIES` (`isCustomVariant: true`, `publicCatalogListed: false`, `baseTemplateSlug: "<slug-dasar>"`).
2. **`lib/template-contract.ts`**:
   - Tambahkan deklarasi kontrak pada `CONTRACT_SEEDS` berisi seluruh 22 atribut kontrak (versi semver, `rendererKey`, `rendererPath`, `layoutType`, `visibility`, `editableFields`, `defaultConfig`, `photoSlots`, `photoEditor`, `mediaSupport`, `featureSupport`, `assetManifest`, `testFixture`).
   - `lib/photo-editor-registry.ts` (`TEMPLATE_PHOTO_EDITOR_MATRIX`) otomatis diturunkan langsung dari `TEMPLATE_CONTRACTS`, sehingga tidak perlu menyalin data ke dua tempat.
3. **`components/invitation-view.tsx`**:
   - Impor komponen renderer dan hubungkan di `renderSelectedInvitationTemplate(props)`.
   - Jangan pernah menghapus guard `isInvitationRecordLocked(props.invitation)` di `InvitationView`.
4. **`lib/catalog-settings.ts`** (khusus template `public_catalog`):
   - Daftarkan path thumbnail mockup R2/WebP pada `getTemplateThumbnail`.
   - Custom private variant **dilarang** masuk ke katalog penjualan publik.
5. **Database Migration SQL** (khusus template `public_catalog`):
   - Gunakan file SQL yang dihasilkan di `supabase/migrations/` (idempotent dengan `ON CONFLICT (slug) DO UPDATE`), menggunakan data standar demo **Dita & Fajar** (`Dita Maharani Putri` & `Fajar Sidik`, BCA `7125091428`, Waroeng Djoglo Grand Ballroom, 12 Desember 2026).

---

## 3. Cara Mendeklarasikan Field dan Capability (Adaptive Editor)

Setiap template boleh memiliki struktur fitur yang berbeda. Adaptive Editor (`app/admin/invitations/[id]/invitation-editor.tsx`) menyesuaikan form secara otomatis berdasarkan `resolveEffectiveTemplateCapabilities(slug, themeOverrides)`:

- Deklarasikan `mediaSlots` secara jujur (`profile: false` bila template tidak punya foto profil terpisah, `openingVideo.supported: true` hanya bila template memang merender `<video>` opening).
- Deklarasikan `sections` (`story`, `vendors`, `liveStream`, dll.) sesuai komponen aktual.
- Deklarasikan `features` (`multiBankAccounts`, `dualEventVenues`, `coupleInstagram`, `interactivePixelWorld`, `storyAsEpisodes`, dll.) dan `overrideFields` agar form admin hanya menampilkan opsi yang benar-benar didukung template.
- Jangan memaksakan fitur yang tidak relevan (misalnya template game pixel tidak perlu menampilkan pengaturan bingkai yang dapat merusak kanvas game).

---

## 4. Cara Mengintegrasikan Visual Photo Editor (Mode A & Mode B)

Visual Photo Editor (`components/photo-editor/photo-editor-runtime.tsx` dan `components/photo-editor/photo-transform-applier.tsx`) bekerja secara non-destructive menggunakan `theme_overrides.photo_transforms`:

1. **Mode A (Edit Foto di Dalam Frame)**:
   - Wajib didukung pada seluruh template (`modeASupported: true`).
   - Pastikan kontainer foto menggunakan `overflow: hidden` (atau CSS `mask-image`) dan elemen `<img>` berada di dalamnya agar pan/zoom/rotate/crop (`clip-path: inset(...)`) tidak keluar bingkai.
2. **Mode B (Edit Ukuran & Posisi Frame)**:
   - Hanya masukkan slot foto mandiri yang aman secara layout ke `modeBAllowedSlots` di `lib/template-contract.ts`.
   - Dilarang memasukkan slot galeri (`gallery::...`), kartu poster rasio tetap (`netflix`), dialog game (`adventure-wedding-pixel`), atau potret sejajar rapat (`majestic-minang-slide`) ke `modeBAllowedSlots`.
   - Tuliskan alasan pembatasan dalam bahasa Indonesia yang jelas pada `frameEditingRestrictions`.
3. **Pengecualian Elemen Dekoratif**:
   - Berikan atribut `data-photo-exclude="true"` dan `aria-hidden="true"` pada **seluruh gambar dekorasi** (bunga cat air, tirai, awan, ornamen sudut, logo bank, ikon, badge, brand footer) agar klik di kanvas editor tidak pernah salah memilih ornamen.

---

## 5. Cara Mengelola Slot Foto Bernama dan Identitas Galeri Stabil

- Tambahkan atribut `data-photo-slot="cover" | "profile" | "bride_photo" | "groom_photo" | "story_image" | "salam_0" | "closing_photo"` pada elemen foto utama.
- Untuk foto galeri di dalam section `#galeri` / `.gallery-grid`, jangan pernah menyimpan transformasi memakai indeks array (`0`, `1`, `2`). Sistem otomatis memakai `buildStableGallerySlotId(uri, duplicateOccurrence)` berbasis token aset kanonik (`gallery::<token>` dan `gallery::<token>#2` jika foto yang sama dipakai lebih dari sekali).
- Identitas galeri tetap terjaga saat foto diurutkan ulang, diganti, dipakai berulang, maupun saat URI `r2://drafts/<slug>/...` dipromosikan menjadi `r2://clients/<slug>/...` pada proses Publish.

---

## 6. Cara Mengoptimalkan & Mengunggah Aset ke Cloudflare R2 (`FUTURE_R2_ONLY`)

Seluruh media template baru dan pelanggan baru **WAJIB** menggunakan Cloudflare R2, bukan ditambahkan mentah ke `public/media/`:

1. Optimalkan media lokal di folder sementara di luar repo:
   - Foto: WebP (`<= 1920px`, alpha terjaga untuk dekorasi).
   - Video: MP4 H.264 `libx264`, `yuv420p`, `-movflags +faststart`, CRF 23-26, 720p, tanpa trek audio jika `<video muted>`.
   - Audio: MP3 `96-128 kbps`, tanpa embedded cover art besar.
   - Open Graph (`og:image`): WAJIB **JPEG `.jpg`**, ukuran **`1080x1080` px**, ukuran **`< 300 KB`** (target `70-150 KB`) berisi foto mempelai, bukan tirai/dekorasi.
2. Unggah ke bucket publik `indifdigital-media` (prefix `templates/<slug>/...` atau `clients/<slug>/...`):
   ```bash
   npm run r2:upload -- --type template --slug <slug> --dir "<folder-media-optimal>"
   npm run r2:upload -- --type template --slug <slug> --dir "<folder-media-optimal>" --apply
   ```
3. Simpan referensi dalam format `r2://templates/<slug>/...` dan resolve lewat `resolveMediaUrl()` di komponen template.

---

## 7. Cara Membuat Preview, Personalisasi Tamu & Metadata Open Graph

- Seluruh komponen template wajib menerima `guestName: string | null` dan `initiallyOpened?: boolean` agar `?to=Nama+Tamu` dan Live Preview (`?opened=1`) langsung berfungsi.
- Pasang `theme_overrides.og_image_path` ke URI JPEG `1080x1080` R2 agar `generateMetadata` di `app/[slug]/page.tsx` otomatis menyajikan preview foto mempelai yang rapi di WhatsApp dan Instagram DM.
- Pastikan tombol RSVP memanggil `POST /api/guest-response` (memakai `Guestbook` atau handler sepadan yang menghormati `invitation.id`).

---

## 8. Cara Menguji Responsivitas & Performa

- Uji layout pada viewport mobile (`390x844`), tablet (`768x1024`), dan desktop (`1366x900`) tanpa horizontal overflow.
- Hormati `prefers-reduced-motion: reduce`.
- Jangan memuat komponen editor interaktif pada halaman publik tamu: `InvitationView` hanya memuat `PhotoEditorRuntime` interaktif saat `photoEditorBridge` terverifikasi di preview Owner.

---

## 9. Cara Menjalankan Validasi & Regression Test Wajib

Template **belum boleh dinyatakan siap production** sebelum seluruh perintah berikut lulus dengan exit code `0`:

```bash
npm run template:validate
npm run typecheck
npm run lint
npm run test:cms
npm run test:media
npm run test:phase1
npm run test:phase2
npm run test:phase3
npm run test:phase4
npm run test:phase4-1
npm run test:phase5
npm run build
```

---

## 10. Cara Melindungi 5 Pelanggan Production Terkunci

Lima undangan pelanggan berikut **TERKUNCI PERMANEN** dan tidak boleh tersentuh saat membuat template baru atau pesanan baru:
1. `nisa-dan-catur`
2. `james-dan-dina`
3. `sari-dan-andi`
4. `putri-dan-al`
5. `tania-dan-idil` (`a3096757-c977-4815-8f1a-e1414e31bea2`)

Dilarang mengubah file di `public/media/client/`, `public/media/invitations/`, `data/invitations/`, `components/templates/majestic-minang-slide/`, `public/media/majestic-minang/web/`, maupun prefix R2 `clients/tania-dan-idil/*` tanpa perintah eksplisit dari pemilik proyek.

---

## 11. Cara Membuat Custom Template atau Private Variant untuk Pelanggan

Untuk pesanan custom yang berbeda struktur dari template dasar:
1. Buat variant dengan `npm run template:create -- --slug <nama-variant> --name "<Nama Variant>" --variant --base <template-dasar>`.
2. Daftarkan di `CUSTOM_TEMPLATE_VARIANT_CAPABILITIES` (`publicCatalogListed: false`) dan `CONTRACT_SEEDS` (`visibility: "custom_private"`).
3. Variant dapat dipilih oleh Owner pada Wizard Pembuatan Undangan Admin Dashboard untuk pelanggan terkait melalui `theme_overrides.template_variant`, tanpa muncul di katalog penjualan publik dan tanpa memengaruhi pelanggan lain yang memakai template dasar.
4. Catatan deployment: jika custom variant membutuhkan komponen renderer React/CSS baru, diperlukan 1x deployment kode awal ke production. Setelah renderer tayang di production, seluruh revisi teks, jadwal, galeri, musik, dan transformasi foto pelanggan dapat dipublikasikan langsung dari Admin Dashboard tanpa deployment ulang.

---

## 12. Checklist Persiapan Release Template Baru

- [ ] `npm run template:validate` lulus 100% (0 error).
- [ ] Seluruh media baru dioptimalkan dan diunggah ke R2 (`r2://templates/<slug>/...`), 0 file mentah di `public/`.
- [ ] Thumbnail `og_image_path` JPEG `1080x1080` (`< 300 KB`) terverifikasi HTTP `200` di CDN R2.
- [ ] Demo katalog memakai data standar **Dita & Fajar**.
- [ ] Visual Photo Editor Mode A (dan Mode B jika aman) teruji pada Desktop & Mobile.
- [ ] Draft, Publish, Revision History, Rollback, RSVP, dan Expired state teruji di sandbox lokal.
- [ ] Kelima pelanggan production terkunci terbukti tidak terdampak (`0` perubahan file terproteksi).
- [ ] Menunggu tinjauan lokal dan izin eksplisit pemilik proyek sebelum `git push` atau menjalankan migrasi SQL ke production.
