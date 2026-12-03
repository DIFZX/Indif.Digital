#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const LOCKED_CLIENT_SLUGS = new Set([
  "nisa-dan-catur",
  "james-dan-dina",
  "sari-dan-andi",
  "putri-dan-al",
  "tania-dan-idil",
  "angga-dan-asyifa",
  "dina-dan-deden",
]);

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "auth",
  "assets",
  "dashboard",
  "expired",
  "favicon",
  "login",
  "logout",
  "media",
  "preview",
  "r2",
  "robots",
  "sitemap",
  "static",
  "_next",
  "prewedding",
]);

const VALID_CATEGORIES = new Set(["spesial", "animasi", "minimalis", "interactive"]);
const VALID_LAYOUTS = new Set(["scroll", "slide", "interactive", "editorial", "cinematic"]);

function parseArgs(argv) {
  const args = {
    slug: "",
    name: "",
    category: "minimalis",
    layout: "scroll",
    variant: false,
    base: "",
    outDir: process.cwd(),
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--help" || token === "-h") args.help = true;
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--variant") args.variant = true;
    else if (token === "--slug") args.slug = String(argv[++i] ?? "").trim().toLowerCase();
    else if (token === "--name") args.name = String(argv[++i] ?? "").trim();
    else if (token === "--category") args.category = String(argv[++i] ?? "").trim().toLowerCase();
    else if (token === "--layout") args.layout = String(argv[++i] ?? "").trim().toLowerCase();
    else if (token === "--base") args.base = String(argv[++i] ?? "").trim().toLowerCase();
    else if (token === "--out-dir") args.outDir = path.resolve(String(argv[++i] ?? process.cwd()));
  }
  return args;
}

function toPascalCase(slug) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function printUsage() {
  console.log(`
InDif Digital Template Scaffolding CLI (npm run template:create)

Penggunaan:
  npm run template:create -- --slug <slug-kebab> --name "<Nama Template>" [--category minimalis|animasi|spesial|interactive] [--layout scroll|slide|interactive|editorial|cinematic] [--dry-run]
  npm run template:create -- --slug <slug-variant> --name "<Nama Variant>" --variant --base <base-slug> [--layout slide] [--out-dir <folder>]

Contoh:
  npm run template:create -- --slug ivory-garden --name "Ivory Garden" --category minimalis --layout scroll --dry-run
  npm run template:create -- --slug majestic-minang-gold --name "Majestic Minang Gold" --variant --base majestic-minang --layout slide
`);
}

function buildRendererSource(slug, componentName, displayName) {
  return `"use client";

import Image from "next/image";
import { GiftCard } from "@/components/gift-card";
import { Guestbook } from "@/components/guestbook";
import { formatCoupleNames, getInvitationEvents } from "@/lib/invitation-display";
import { resolveMediaUrl } from "@/lib/media";
import type { Greeting, Invitation } from "@/lib/types";
import styles from "./${slug}.module.css";

type Props = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
};

export function ${componentName}({
  invitation,
  greetings,
  guestName,
}: Props) {
  const coupleNames = formatCoupleNames(invitation);
  const events = getInvitationEvents(invitation);
  const coverUrl = resolveMediaUrl(invitation.cover_path) || "";
  const brideUrl = resolveMediaUrl(invitation.bride_photo_path || invitation.cover_path) || "";
  const groomUrl = resolveMediaUrl(invitation.groom_photo_path || invitation.cover_path) || "";
  const galleryUrls = (invitation.gallery_paths ?? [])
    .map((item) => resolveMediaUrl(item))
    .filter((u): u is string => Boolean(u));

  return (
    <main className={styles.page} data-template-slug="${slug}">
      <section className={styles.hero} id="home">
        <div className={styles.coverFrame}>
          {coverUrl && (
            <Image
              src={coverUrl}
              alt={\`Sampul \${coupleNames}\`}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 520px"
              data-photo-slot="cover"
            />
          )}
        </div>
        <div className={styles.heroCopy}>
          <div className={styles.ornamentDivider} aria-hidden="true" data-photo-exclude="true" />
          <p className={styles.eyebrow}>Undangan Pernikahan</p>
          <h1>{coupleNames}</h1>
          {guestName && (
            <p className={styles.guestBadge}>
              Kepada Yth. <strong>{guestName}</strong>
            </p>
          )}
        </div>
      </section>

      <section className={styles.section} id="mempelai" aria-label="Profil Mempelai ${displayName}">
        <p className={styles.intro}>{invitation.opening_text}</p>
        <div className={styles.coupleGrid}>
          <article className={styles.personCard} data-role="bride">
            <div className={styles.portraitFrame}>
              {brideUrl && (
                <Image
                  src={brideUrl}
                  alt={invitation.bride_name}
                  fill
                  sizes="220px"
                  data-photo-slot="bride_photo"
                />
              )}
            </div>
            <h2>{invitation.bride_name}</h2>
            <p>{invitation.bride_parents}</p>
          </article>

          <article className={styles.personCard} data-role="groom">
            <div className={styles.portraitFrame}>
              {groomUrl && (
                <Image
                  src={groomUrl}
                  alt={invitation.groom_name}
                  fill
                  sizes="220px"
                  data-photo-slot="groom_photo"
                />
              )}
            </div>
            <h2>{invitation.groom_name}</h2>
            <p>{invitation.groom_parents}</p>
          </article>
        </div>
      </section>

      <section className={styles.section} id="acara">
        <h2>Jadwal Acara</h2>
        <div className={styles.eventGrid}>
          {events.map((ev) => (
            <article key={ev.id} className={styles.eventCard}>
              <h3>{ev.label}</h3>
              <p>{ev.time}</p>
              <p>{ev.venue}</p>
              <p>{ev.address}</p>
              {ev.mapsUrl && (
                <a href={ev.mapsUrl} target="_blank" rel="noreferrer">
                  Lihat Google Maps
                </a>
              )}
            </article>
          ))}
        </div>
      </section>

      {galleryUrls.length > 0 && (
        <section className={styles.section} id="galeri">
          <h2>Galeri Foto</h2>
          <div className={styles.galleryGrid}>
            {galleryUrls.map((url, idx) => (
              <div key={\`\${url}-\${idx}\`} className={styles.galleryTile}>
                <Image src={url} alt={\`Galeri \${idx + 1}\`} fill sizes="220px" />
              </div>
            ))}
          </div>
        </section>
      )}

      {!invitation.theme_overrides?.hide_gift_section && invitation.gift_info?.account_number && (
        <section className={styles.section} id="hadiah">
          <GiftCard gift={invitation.gift_info} />
        </section>
      )}

      <Guestbook invitationId={invitation.id} initialGreetings={greetings} />

      <footer className={styles.footer}>
        <p>{invitation.closing_text}</p>
        {invitation.closing_greeting && <p>{invitation.closing_greeting}</p>}
      </footer>
    </main>
  );
}
`;
}

function buildCssSource() {
  return `.page {
  max-width: 520px;
  margin: 0 auto;
  background: var(--paper, #f7f4ee);
  color: var(--primary, #2c3e35);
  min-height: 100vh;
}

.hero {
  position: relative;
  padding: 24px 16px;
}

.coverFrame {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border-radius: 16px;
}

.coverFrame img,
.portraitFrame img,
.galleryTile img {
  object-fit: cover;
}

.heroCopy {
  text-align: center;
  margin-top: 16px;
}

.eyebrow {
  font-size: 0.78rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.guestBadge {
  margin-top: 10px;
}

.section {
  padding: 28px 16px;
}

.intro {
  text-align: center;
  margin-bottom: 20px;
}

.coupleGrid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 16px;
}

.personCard {
  text-align: center;
}

.portraitFrame {
  position: relative;
  width: 180px;
  aspect-ratio: 3 / 4;
  margin: 0 auto 12px;
  overflow: hidden;
  border-radius: 999px 999px 16px 16px;
}

.eventGrid {
  display: grid;
  gap: 12px;
}

.eventCard {
  padding: 16px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 12px;
}

.galleryGrid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.galleryTile {
  position: relative;
  aspect-ratio: 4 / 5;
  overflow: hidden;
  border-radius: 10px;
}

.footer {
  padding: 28px 16px 48px;
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .page * {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;
}

function buildFixtureJson(args, componentName) {
  const isCustomPrivate = args.variant;
  const isInteractive = args.layout === "interactive";
  return {
    contract: {
      slug: args.slug,
      name: args.name,
      version: "1.0.0",
      category: args.category,
      rendererKey: componentName,
      rendererPath: `components/templates/${args.slug}/${args.slug}-invitation.tsx`,
      layoutType: args.layout,
      visibility: isCustomPrivate ? "custom_private" : "public_catalog",
      ...(isCustomPrivate ? { baseTemplateSlug: args.base } : {}),
      batch: 3,
      editableFields: {
        required: [
          "bride_name",
          "bride_short_name",
          "groom_name",
          "groom_short_name",
          "event_date",
          "ceremony_time",
          "venue_name",
          "venue_address",
          "cover_path",
        ],
        optional: [
          "bride_parents",
          "groom_parents",
          "bride_photo_path",
          "groom_photo_path",
          "reception_time",
          "maps_url",
          "opening_text",
          "quote_text",
          "quote_source",
          "gallery_paths",
          "music_path",
          "gift_info",
          "closing_text",
          "closing_greeting",
          "theme_overrides.og_image_path",
          "theme_overrides.photo_transforms",
        ],
        overrideKeys: ["og_image_path", "photo_transforms"],
      },
      defaultConfig: {
        defaultCoverPath: `r2://templates/${args.slug}/photos/cover-default.webp`,
        defaultMusicPath: `r2://templates/${args.slug}/audio/theme-music.mp3`,
        defaultOpeningVideoPath: null,
        defaultTheme: { primary: "#2c3e35", accent: "#b8915d", background: "#f7f4ee" },
        previewPath: isCustomPrivate ? null : `/${args.slug}?to=Tamu%20Undangan`,
        thumbnailPath: isCustomPrivate ? null : `r2://templates/${args.slug}/photos/mockup-${args.slug}.webp`,
      },
      photoSlots: {
        namedSlots: ["cover", "bride_photo", "groom_photo"],
        gallery: {
          enabled: true,
          stableIdentityMode: "canonical_asset_token",
          recommendedMin: 4,
          recommendedMax: 12,
        },
      },
      photoEditor: {
        modeASupported: true,
        modeBAllowedSlots: isInteractive ? [] : ["bride_photo", "groom_photo"],
        frameEditingRestrictions: isInteractive
          ? "Seluruh slot dikunci pada Mode A untuk menjaga stabilitas elemen interaktif."
          : "Cover penuh dan grid galeri dikunci pada Mode A agar proporsi kartu tetap terjaga.",
        excludedDecorativeElements:
          "Seluruh elemen ornamen bunga, divider, dan ikon diberi data-photo-exclude=true.",
        slideNavigationSupported: args.layout === "slide",
      },
      mediaSupport: {
        audio: true,
        video: false,
        r2OnlyForNewAssets: true,
      },
      featureSupport: {
        rsvp: true,
        weddingGift: true,
        maps: true,
        openGraph: true,
        guestPersonalization: true,
        expiryControl: true,
        draftPublishRollback: true,
        whatsappShare: true,
      },
      assetManifest: {
        storageMode: "r2_native",
        r2Prefix: `templates/${args.slug}/`,
        localProtectedPaths: [],
      },
      testFixture: {
        sampleSlug: `qa-test-${args.slug}`,
        coupleLabel: "Dita & Fajar",
        gallerySampleCount: 4,
        supportsMobileTouch: true,
      },
    },
    demoData: {
      slug: args.slug,
      bride_name: "Dita Maharani Putri",
      bride_short_name: "Dita",
      groom_name: "Fajar Sidik",
      groom_short_name: "Fajar",
      event_date: "2026-12-12",
      venue_name: "Waroeng Djoglo Grand Ballroom",
      gift_info: {
        bank: "BCA",
        account_number: "7125091428",
        account_name: "Fajar Sidik",
      },
      theme_overrides: {
        og_image_path: `r2://templates/${args.slug}/photos/og-share-dita-fajar.jpg`,
      },
    },
  };
}

function buildMigrationSql(args) {
  return `-- Registrasi Template Katalog Baru: ${args.name} (${args.slug})
-- PERHATIAN: Jangan jalankan ke Supabase production sebelum lulus \`npm run template:validate\`,
-- optimasi media R2 (\`npm run r2:upload\`), dan verifikasi lokal di localhost.

begin;

insert into public.templates (
  slug, name, theme, is_active, catalog_status, category,
  description, thumbnail_path, preview_path, sort_order, price, promo_price
) values (
  '${args.slug}',
  '${args.name.replace(/'/g, "''")}',
  '{"primary":"#2c3e35","accent":"#b8915d","background":"#f7f4ee"}'::jsonb,
  true,
  'available',
  '${args.category}',
  'Template undangan digital ${args.name.replace(/'/g, "''")} dengan dukungan Adaptive Editor, Visual Photo Editor, RSVP, dan Cloudflare R2.',
  'r2://templates/${args.slug}/photos/mockup-${args.slug}.webp',
  '/${args.slug}?to=Tamu%20Undangan',
  99,
  70000,
  35000
)
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  thumbnail_path = excluded.thumbnail_path,
  preview_path = excluded.preview_path;

commit;
`;
}

const args = parseArgs(process.argv.slice(2));
if (args.help || !args.slug || !args.name) {
  printUsage();
  process.exit(args.help ? 0 : 1);
}

if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(args.slug) || args.slug.length < 3 || args.slug.length > 64) {
  console.error(`ERROR: Slug "${args.slug}" tidak valid. Gunakan huruf kecil kebab-case (3-64 karakter).`);
  process.exit(1);
}
if (LOCKED_CLIENT_SLUGS.has(args.slug)) {
  console.error(`ERROR: Slug "${args.slug}" adalah pelanggan production terkunci dan dilarang dipakai.`);
  process.exit(1);
}
if (RESERVED_SLUGS.has(args.slug)) {
  console.error(`ERROR: Slug "${args.slug}" dicadangkan oleh sistem.`);
  process.exit(1);
}
if (!VALID_CATEGORIES.has(args.category)) {
  console.error(`ERROR: Kategori "${args.category}" tidak valid. Pilih: ${[...VALID_CATEGORIES].join(", ")}.`);
  process.exit(1);
}
if (!VALID_LAYOUTS.has(args.layout)) {
  console.error(`ERROR: Layout "${args.layout}" tidak valid. Pilih: ${[...VALID_LAYOUTS].join(", ")}.`);
  process.exit(1);
}
if (args.variant && !args.base) {
  console.error("ERROR: Mode --variant wajib menyertakan --base <base-template-slug>.");
  process.exit(1);
}

const componentName = `${toPascalCase(args.slug)}InvitationView`;
const tsStamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
const filesToCreate = [
  {
    rel: `components/templates/${args.slug}/${args.slug}-invitation.tsx`,
    content: buildRendererSource(args.slug, componentName, args.name),
  },
  {
    rel: `components/templates/${args.slug}/${args.slug}.module.css`,
    content: buildCssSource(),
  },
  {
    rel: `data/template-fixtures/${args.slug}.fixture.json`,
    content: `${JSON.stringify(buildFixtureJson(args, componentName), null, 2)}\n`,
  },
];

if (!args.variant) {
  filesToCreate.push({
    rel: `supabase/migrations/${tsStamp}_add_${args.slug.replace(/-/g, "_")}_template.sql`,
    content: buildMigrationSql(args),
  });
}

for (const file of filesToCreate) {
  const fullPath = path.join(args.outDir, file.rel);
  if (fs.existsSync(fullPath)) {
    console.error(`ERROR: File sudah ada dan tidak akan ditimpa: ${fullPath}`);
    process.exit(1);
  }
}

if (args.dryRun) {
  console.log("[DRY RUN] File yang akan dibuat:");
  for (const file of filesToCreate) {
    console.log(`  + ${path.join(args.outDir, file.rel)}`);
  }
  process.exit(0);
}

for (const file of filesToCreate) {
  const fullPath = path.join(args.outDir, file.rel);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, file.content, "utf8");
  console.log(`[CREATED] ${fullPath}`);
}

console.log(`
Langkah Registrasi Selanjutnya (lihat docs/TEMPLATE_DEVELOPMENT_GUIDE.md):
1. Daftarkan capability di lib/template-capabilities.ts (${args.variant ? "CUSTOM_TEMPLATE_VARIANT_CAPABILITIES" : "TEMPLATE_CAPABILITIES"}).
2. Daftarkan kontrak di lib/template-contract.ts (CONTRACT_SEEDS).
3. Hubungkan renderer ${componentName} di components/invitation-view.tsx.
${args.variant ? "4. Custom private variant TIDAK perlu dimasukkan ke lib/catalog-settings.ts agar tetap privat." : `4. Tambahkan thumbnail R2/mockup di lib/catalog-settings.ts dan unggah media + OG JPEG 1080x1080 lewat npm run r2:upload.`}
5. Jalankan: npm run template:validate
`);
