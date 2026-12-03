import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { getSupabase } from "@/lib/supabase";
import {
  TemplateCatalog,
  type CatalogTemplate,
} from "./dashboard/template-catalog";
import { isTemplateStatus } from "@/lib/template-status";
import { isTemplateCategory } from "@/lib/catalog-settings";
import { StorefrontWrapper } from "@/components/storefront/storefront-wrapper";
import { StorefrontNav } from "@/components/storefront/storefront-nav";
import { CoverflowShowcase } from "@/components/storefront/coverflow-showcase";
import { FeatureHighlights } from "@/components/storefront/feature-highlights";
import { FaqSection } from "@/components/storefront/faq-section";
import { NewTemplatePopup } from "@/components/storefront/new-template-popup";
import catalogStyles from "./dashboard/dashboard.module.css";
import styles from "./home.module.css";

const storefrontTitle = `${BRAND.name} | Undangan Pernikahan Digital Mulai Rp 35.000`;
const storefrontDescription =
  "18+ pilihan template undangan pernikahan digital elegan, adat hingga modern yang siap sebar dan bisa custom tema. Lengkap dengan RSVP, nama tamu otomatis, musik & amplop digital.";

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.websiteUrl),
  title: storefrontTitle,
  description: storefrontDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: BRAND.name,
    url: BRAND.websiteUrl,
    title: storefrontTitle,
    description: storefrontDescription,
    images: [
      {
        url: BRAND.ogImagePath,
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "InDif Digital. Katalog Undangan Pernikahan Digital",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: storefrontTitle,
    description: storefrontDescription,
    images: [BRAND.ogImagePath],
  },
};

export const dynamic = "force-dynamic";

const fallbackTemplates: CatalogTemplate[] = [
  {
    id: "00000000-0000-0000-0000-000000000010",
    slug: "adventure-wedding-pixel",
    name: "Adventure Wedding Pixel",
    description: "Jelajahi taman pixel, temui hewan, dan bagikan kabar kehadiran lewat undangan interaktif.",
    thumbnail_path: "/media/adventure-wedding-pixel/thumbnail.webp",
    preview_path: "/adventure-wedding-pixel?to=Tamu%20Undangan",
    category: "interactive",
    price: 120000,
    promo_price: 80000,
    sort_order: 10,
  },
  {
    id: "00000000-0000-0000-0000-000000000001",
    slug: "greeny-flowers",
    name: "Greeny Flowers",
    description: "Nuansa hijau yang lembut, detail bunga yang hangat, dan susunan elegan untuk kisah yang terasa dekat dan personal.",
    thumbnail_path: "/media/mockups/mockup-greeny-flowers.webp",
    preview_path: "/greeny-flowers?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 1,
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    slug: "pink-vibes",
    name: "Pink Vibes",
    description: "Nuansa dusty pink yang romantis, bunga-bunga lembut, dan komposisi modern untuk perayaan yang hangat dan manis.",
    thumbnail_path: "/media/mockups/mockup-pink-vibes.webp",
    preview_path: "/pink-vibes?to=Tamu%20Undangan",
    category: "animasi",
    price: 100000,
    promo_price: 50000,
    sort_order: 2,
  },
  {
    id: "00000000-0000-0000-0000-000000000003",
    slug: "blue-garden",
    name: "Blue Garden",
    description: "Nuansa biru vintage, detail bunga berlapis, serta aksen emas yang anggun untuk perayaan yang klasik dan berkelas.",
    thumbnail_path: "/media/mockups/mockup-blue-garden.webp",
    preview_path: "/blue-garden?to=Tamu%20Undangan",
    category: "animasi",
    price: 100000,
    promo_price: 50000,
    sort_order: 3,
  },
  {
    id: "00000000-0000-0000-0000-000000000004",
    slug: "netflix",
    name: "Netflix",
    description: "Template cinematic bertema serial Netflix dengan pemutar lagu melayang, format trailer & cerita per-episode, dan desain mobile portrait modern.",
    thumbnail_path: "/media/mockups/mockup-netflix.webp",
    preview_path: "/netflix?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 4,
  },
  {
    id: "00000000-0000-0000-0000-000000000005",
    slug: "mustard-black",
    name: "Mustard Black",
    description: "Template mewah bernuansa matte black & mustard gold dengan bingkai arch lengkung botanis, animasi scroll anggun, dan fitur digital lengkap.",
    thumbnail_path: "/media/mockups/mockup-mustard-black.webp",
    preview_path: "/mustard-black?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 5,
  },
  {
    id: "00000000-0000-0000-0000-000000000006",
    slug: "java-vibes",
    name: "Java Vibes",
    description: "Template adat Jawa modern bernuansa Royal Maroon & Emas Keraton dengan motif gunungan 3D, ronce melati berayun, dan fitur digital lengkap.",
    thumbnail_path: "/media/mockups/mockup-java-vibes.webp",
    preview_path: "/java-vibes?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 6,
  },
  {
    id: "00000000-0000-0000-0000-000000000007",
    slug: "sunda-vibes",
    name: "Sunda Vibes",
    description: "Template adat Sunda modern bernuansa Warm Bronze & Ivory dengan ornamen Mahkota Siger, bingkai lengkung floral, alunan kecapi suling, dan animasi scroll dinamis.",
    thumbnail_path: "/media/mockups/mockup-sunda-vibes-v4-1.webp",
    preview_path: "/sunda-vibes?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 7,
  },
  {
    id: "00000000-0000-0000-0000-000000000008",
    slug: "royal-maroon",
    catalog_status: "in_progress",
    name: "Royal Maroon",
    description: "Nuansa marun dan ivory dengan monogram klasik, floral anggrek, lanskap Nusantara, serta fitur RSVP dan dashboard lengkap.",
    thumbnail_path: "/media/mockups/mockup-royal-maroon-v2.webp",
    preview_path: "/royal-maroon?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 8,
  },
  {
    id: "00000000-0000-0000-0000-000000000009",
    slug: "blush-rose",
    name: "Pinky Bloom",
    description: "Tema minimalis romantis bernuansa pink dan merah mawar, dengan bingkai lengkung, ilustrasi floral, serta animasi lembut.",
    thumbnail_path: "/media/mockups/mockup-blush-rose.webp",
    preview_path: "/blush-rose?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 9,
  },
  {
    id: "00000000-0000-0000-0000-000000000011",
    slug: "champagne-ivory",
    name: "Champagne Ivory",
    description: "Template mewah bernuansa champagne & white silk prewedding dengan aksen arch emas halus, layout minimalis, dan fitur digital lengkap.",
    thumbnail_path: "/media/mockups/mockup-champagne-ivory.webp",
    preview_path: "/champagne-ivory?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 11,
  },
  {
    id: "00000000-0000-0000-0000-000000000012",
    slug: "dusty-rose",
    name: "Dusty Rose",
    description: "Template romantis bernuansa blush pink & dusty rose dress prewedding dengan kelopak mawar anggun, nuansa manis, dan RSVP interaktif.",
    thumbnail_path: "/media/mockups/mockup-dusty-rose.webp",
    preview_path: "/dusty-rose?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 12,
  },
  {
    id: "00000000-0000-0000-0000-000000000013",
    slug: "sage-botanical",
    name: "Sage Botanical",
    description: "Template sejuk bernuansa sage green & eucalyptus prewedding dengan ornamen botanical organik, sentuhan alami, dan amplop digital.",
    thumbnail_path: "/media/mockups/mockup-sage-botanical.webp",
    preview_path: "/sage-botanical?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 13,
  },
  {
    id: "00000000-0000-0000-0000-000000000014",
    slug: "terracotta-warmth",
    name: "Terracotta Warmth",
    description: "Template bohemian hangat bernuansa terracotta & desert sand prewedding dengan aksen sunburst earthy, tata letak chic, dan buku tamu online.",
    thumbnail_path: "/media/mockups/mockup-terracotta-warmth.webp",
    preview_path: "/terracotta-warmth?to=Tamu%20Undangan",
    category: "minimalis",
    price: 70000,
    promo_price: 35000,
    sort_order: 14,
  },
  {
    id: "00000000-0000-0000-0000-000000000015",
    slug: "jade-pavilion",
    name: "Jade Pavilion",
    description: "Template taman botani cat air bernuansa hijau sage & ivory dengan video opening sinematik, paviliun klasik, burung merak, dan fitur RSVP lengkap.",
    thumbnail_path: "/media/mockups/mockup-jade-pavilion.webp",
    preview_path: "/jade-pavilion?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 15,
  },
  {
    id: "00000000-0000-0000-0000-000000000016",
    slug: "majestic-minang",
    name: "Majestic Minang",
    description: "Template adat Minangkabau mewah bernuansa merah maroon & emas ukiran dengan video opening Rumah Gadang, payung kuniang, bingkai emas, dan fitur RSVP lengkap.",
    thumbnail_path: "/media/mockups/mockup-majestic-minang.webp",
    preview_path: "/majestic-minang?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 16,
  },
  {
    id: "00000000-0000-0000-0000-000000000017",
    slug: "blue-garden-v2",
    name: "Blue Garden V2",
    description: "Versi upgrade HD Blue Garden bernuansa taman konservatori biru pastel & bingkai barok emas dengan video opening sinematik, wisteria, burung bluebird, dan fitur RSVP lengkap.",
    thumbnail_path: "/media/mockups/mockup-blue-garden-v2.webp",
    preview_path: "/blue-garden-v2?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 17,
  },
  {
    id: "00000000-0000-0000-0000-000000000018",
    slug: "royale-bugis",
    name: "Royale Bugis",
    description: "Template adat Bugis Makassar mewah bernuansa hijau zamrud Sengkang, merah marun bangsawan & emas Timpa Laja dengan video opening Bola Ugi, kapal Phinisi, payung kerajaan, lagu Indo Logo, dan fitur RSVP lengkap.",
    thumbnail_path: "r2://templates/royale-bugis/photos/mockup-royale-bugis-45ef894e.webp",
    preview_path: "/royale-bugis?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 18,
  },
  {
    id: "00000000-0000-0000-0000-000000000019",
    slug: "ivory-mosque",
    name: "Ivory Mosque",
    description: "Template Islami mewah bernuansa putih pualam, kubah masjid gading & aksen emas champagne dengan video opening sinematik, animasi scroll ultra-slow, bingkai mempelai pualam putih, dan fitur RSVP lengkap.",
    thumbnail_path: "r2://templates/ivory-mosque/mockup-ivory-mosque-1d4ce183.webp",
    preview_path: "/ivory-mosque?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 19,
  },
  {
    id: "00000000-0000-0000-0000-000000000020",
    slug: "ivory-mosque-tanpa-foto",
    name: "Ivory Mosque (Tanpa Foto)",
    description: "Edisi khusus tanpa foto & tanpa galeri dari Ivory Mosque dengan ilustrasi avatar mempelai transparan tanpa border, video opening masjid gading, lagu Arab Wedding Nasheed, animasi scroll ultra-slow, dan RSVP lengkap.",
    thumbnail_path:
      "r2://templates/ivory-mosque-tanpa-foto/mockup-ivory-mosque-tanpa-foto-9a040d95.webp",
    preview_path: "/ivory-mosque-tanpa-foto?to=Tamu%20Undangan",
    category: "spesial",
    price: 120000,
    promo_price: 80000,
    sort_order: 20,
  },
];

const whatsappUrl = "https://wa.me/6281776396965";

function orderUrl(templateName: string) {
  const message = `Halo InDif Digital, saya tertarik memesan template ${templateName}.`;
  return `${whatsappUrl}?text=${encodeURIComponent(message)}`;
}

async function getCatalogTemplates(): Promise<CatalogTemplate[]> {
  const supabase = getSupabase();
  if (!supabase) return fallbackTemplates;

  const { data, error } = await supabase
    .from("templates")
    .select("id, slug, name, description, thumbnail_path, preview_path, catalog_status, category, price, promo_price, sort_order, created_at")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  // Supabase is the source of truth. Empty catalogs and query failures must
  // never resurrect deleted templates from the local demonstration data.
  if (error || !data) return [];
  return data.map((template) => ({
    ...template,
    category: isTemplateCategory(template.category) ? template.category : "minimalis",
    catalog_status: isTemplateStatus(template.catalog_status) ? template.catalog_status : "maintenance",
  }));
}

export default async function HomePage() {
  const templates = await getCatalogTemplates();

  const invitationQuotes = [
    "Bikin undangan yang kamu banget!",
    "Kabar bahagia, dibagikan dengan indah.",
    "Sebuah undangan. Awal dari kenangan.",
  ];

  return (
    <StorefrontWrapper>
      <NewTemplatePopup templates={templates} />
      <main className={`${catalogStyles.dashboard} ${styles.page}`}>
        <a className={styles.skipLink} href="#templates">
          Langsung ke koleksi undangan
        </a>

        {/* Sticky Animated Navbar with Monochrome Dark/Light Theme Switcher */}
        <StorefrontNav />

        {/* Hero Section with Interactive 3D Coverflow Showcase */}
        <section className={styles.hero} aria-labelledby="home-title">
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={styles.kicker}>Undangan pernikahan digital</p>
              <h1 id="home-title">
                Bikin undangan
                <em>yang kamu banget!</em>
              </h1>
              <p className={styles.lead}>
                Ada cerita kalian di setiap detailnya. Bagikan kabar bahagia lewat undangan yang personal, hangat, dan berkesan.
              </p>
              <div className={styles.heroActions}>
                <a className={styles.primaryAction} href="#templates">
                  Lihat Katalog Harga
                </a>
                <a
                  className={styles.customActionCard}
                  href={orderUrl("jasa custom undangan (160 rb)")}
                  target="_blank"
                  rel="noreferrer"
                  title="Konsultasi jasa custom undangan via WhatsApp"
                >
                  <div className={styles.customIconCircle} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.771-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.312.045-.634.074-1.89-.447-1.488-.616-2.434-2.122-2.508-2.222-.074-.099-.607-.808-.607-1.542 0-.734.385-1.096.522-1.245.137-.149.301-.186.402-.186.101 0 .202.001.29.006.094.004.22-.036.344.263.129.313.441 1.077.48 1.157.039.08.065.174.013.279-.052.105-.078.17-.156.26-.078.09-.163.201-.233.27-.078.077-.16.16-.068.318.092.158.408.673.876 1.09.602.536 1.11.702 1.268.78.158.078.25.069.344-.039.094-.108.402-.468.51-.628.108-.16.216-.134.364-.079.148.056.938.442 1.1.523.162.081.27.121.31.189.04.068.04.394-.104.799z"/>
                      <path fillRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 1.891.524 3.662 1.435 5.176L2 22l4.981-1.308A9.957 9.957 0 0012 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18.25c-1.637 0-3.155-.494-4.423-1.341l-.317-.213-3.076.807.821-3-.232-.369A8.204 8.204 0 013.75 12c0-4.549 3.701-8.25 8.25-8.25s8.25 3.701 8.25 8.25-3.701 8.25-8.25 8.25z" clipRule="evenodd"/>
                    </svg>
                  </div>
                  <div className={styles.customActionDetails}>
                    <div className={styles.customActionHeading}>
                      <span className={styles.customActionTitle}>Jasa custom undangan</span>
                      <span className={styles.customPriceBadge}>hanya 160 rb</span>
                    </div>
                    <span className={styles.customActionSub}>Konsultasi via WhatsApp &rarr;</span>
                  </div>
                </a>
              </div>
              <p className={styles.heroNote}>Pilih desainnya. Jadikan milik kalian.</p>
            </div>

            {/* 3D Coverflow Showcase (Desktop Drag + Mobile Touch Swipe) */}
            <CoverflowShowcase templates={templates} initialSlug="sunda-vibes" />
          </div>
        </section>

        {/* Refined Scaled-Down Looping Running Ticker */}
        <div className={styles.quoteRibbon} role="region" aria-label="Kutipan tentang undangan">
          <div className={styles.quoteTrack}>
            {[0, 1].map((copy) => (
              <div className={styles.quoteGroup} aria-hidden={copy === 1 ? true : undefined} key={copy}>
                {invitationQuotes.map((quote) => (
                  <span className={styles.quote} key={quote}>
                    <span className={styles.quoteDivider} aria-hidden="true">&amp;</span>
                    {quote}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Value Proposition: Kelebihan Undangan InDif Digital */}
        <FeatureHighlights />

        {/* Template Catalog Grid */}
        <TemplateCatalog templates={templates} />

        {/* Customer Help Center & FAQ Section */}
        <FaqSection />

        {/* Modern Footer */}
        <footer className={styles.footer}>
          <Link className={styles.footerBrand} href="/" aria-label={`${BRAND.name} beranda`}>
            <Image src={BRAND.logoPath} alt={BRAND.name} width={360} height={130} />
          </Link>
          <p className={styles.footerTagline}>Bikin undangan yang kamu banget!</p>

          <div className={styles.footerSocials}>
            <a
              className={styles.footerSocialLink}
              href={BRAND.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram InDif Digital"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
              </svg>
              <span>Instagram</span>
            </a>
            <a
              className={styles.footerSocialLink}
              href={BRAND.tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok InDif Digital"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 3 15.68 6.34 6.34 0 0 0 9.34 22a6.33 6.33 0 0 0 6.34-6.32V8.75a8.28 8.28 0 0 0 4.81 1.52V6.8a4.84 4.84 0 0 1-.9-.11z"/>
              </svg>
              <span>TikTok</span>
            </a>
            <a
              className={styles.footerSocialLink}
              href={BRAND.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp InDif Digital"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.771-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.312.045-.634.074-1.89-.447-1.488-.616-2.434-2.122-2.508-2.222-.074-.099-.607-.808-.607-1.542 0-.734.385-1.096.522-1.245.137-.149.301-.186.402-.186.101 0 .202.001.29.006.094.004.22-.036.344.263.129.313.441 1.077.48 1.157.039.08.065.174.013.279-.052.105-.078.17-.156.26-.078.09-.163.201-.233.27-.078.077-.16.16-.068.318.092.158.408.673.876 1.09.602.536 1.11.702 1.268.78.158.078.25.069.344-.039.094-.108.402-.468.51-.628.108-.16.216-.134.364-.079.148.056.938.442 1.1.523.162.081.27.121.31.189.04.068.04.394-.104.799z"/>
                <path fillRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 1.891.524 3.662 1.435 5.176L2 22l4.981-1.308A9.957 9.957 0 0012 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18.25c-1.637 0-3.155-.494-4.423-1.341l-.317-.213-3.076.807.821-3-.232-.369A8.204 8.204 0 013.75 12c0-4.549 3.701-8.25 8.25-8.25s8.25 3.701 8.25 8.25-3.701 8.25-8.25 8.25z" clipRule="evenodd"/>
              </svg>
              <span>WhatsApp</span>
            </a>
          </div>

          <span className={styles.footerCopy}>© 2026 {BRAND.name} Dibuat untuk cerita yang istimewa.</span>
        </footer>
      </main>
    </StorefrontWrapper>
  );
}
