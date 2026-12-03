import { resolveMediaUrl } from "@/lib/media";
import type { TemplateStatus } from "@/lib/template-status";

export const TEMPLATE_CATEGORY_IDS = ["spesial", "animasi", "minimalis", "interactive"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORY_IDS)[number];
export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  spesial: "Tema Spesial", animasi: "Tema Animasi", minimalis: "Tema Minimalis", interactive: "Interactive",
};
export const MAX_TEMPLATE_PRICE = 1_000_000_000;
const numberFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const percentFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export type ManagedCatalogTemplate = {
  id: string;
  slug: string;
  name: string;
  thumbnail_path: string | null;
  preview_path: string | null;
  is_active: boolean;
  catalog_status: TemplateStatus;
  category: TemplateCategory;
  price: number;
  promo_price: number | null;
  updated_at: string;
};

export function isTemplateCategory(value: unknown): value is TemplateCategory {
  return TEMPLATE_CATEGORY_IDS.some((category) => category === value);
}

export function formatRupiah(value: number) {
  return `Rp ${numberFormatter.format(value)}`;
}

export function formatPriceInput(value: string) {
  return value === "" ? "" : numberFormatter.format(Number(value));
}

export function getCatalogPriceInfo(price: number, promoPrice: number | null) {
  const discounted = promoPrice !== null && promoPrice < price;
  return {
    currentPrice: formatRupiah(discounted ? promoPrice : price),
    originalPrice: discounted ? formatRupiah(price) : null,
    discountBadge: discounted && price > 0 ? `DISC. ${percentFormatter.format((price - promoPrice) / price * 100)}%` : null,
  };
}

export function getTemplateThumbnail(slug: string, fallbackPath: string | null) {
  const mockups: Record<string, string> = {
    "adventure-wedding-pixel": "/media/mockups/mockup-adventure-wedding-pixel.webp",
    "java-vibes": "/media/mockups/mockup-java-vibes.webp",
    "royal-maroon": "/media/mockups/mockup-royal-maroon-v2.webp",
    "blush-rose": "/media/mockups/mockup-blush-rose.webp",
    "sunda-vibes": "/media/mockups/mockup-sunda-vibes-v4-1.webp",
    netflix: "/media/mockups/mockup-netflix.webp",
    "blue-garden": "/media/mockups/mockup-blue-garden.webp",
    "pink-vibes": "/media/mockups/mockup-pink-vibes.webp",
    "mustard-black": "/media/mockups/mockup-mustard-black.webp",
    "champagne-ivory": "/media/mockups/mockup-champagne-ivory.webp",
    "dusty-rose": "/media/mockups/mockup-dusty-rose.webp",
    "sage-botanical": "/media/mockups/mockup-sage-botanical.webp",
    "terracotta-warmth": "/media/mockups/mockup-terracotta-warmth.webp",
    "greeny-flowers": "/media/mockups/mockup-greeny-flowers.webp",
    "jade-pavilion": "/media/mockups/mockup-jade-pavilion.webp",
    "majestic-minang": "/media/mockups/mockup-majestic-minang.webp",
    "blue-garden-v2": "/media/mockups/mockup-blue-garden-v2.webp",
    "royale-bugis": "r2://templates/royale-bugis/photos/mockup-royale-bugis-45ef894e.webp",
    "ivory-mosque": "r2://templates/ivory-mosque/mockup-ivory-mosque-1d4ce183.webp",
    "ivory-mosque-tanpa-foto":
      "r2://templates/ivory-mosque-tanpa-foto/mockup-ivory-mosque-tanpa-foto-9a040d95.webp",
  };
  return resolveMediaUrl(mockups[slug] || fallbackPath || "/media/elegant/gallery-couple-v2.png");
}

export function getTemplateScreen(slug: string) {
  const screens: Record<string, string> = {
    "royale-bugis": "r2://templates/royale-bugis/photos/screen-royale-bugis-695419ae.webp",
    "ivory-mosque": "r2://templates/ivory-mosque/screen-ivory-mosque-99e8879b.webp",
    "ivory-mosque-tanpa-foto":
      "r2://templates/ivory-mosque-tanpa-foto/screen-ivory-mosque-tanpa-foto-e2ce1875.webp",
  };
  return resolveMediaUrl(screens[slug] || `/media/screens/${slug}.webp`);
}
