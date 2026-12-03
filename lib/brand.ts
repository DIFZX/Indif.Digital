import { resolveMediaUrl } from "@/lib/media";

export const BRAND = {
  name: "InDif Digital.",
  websiteUrl: "https://indifdigital.my.id",
  invitationBaseUrl: "https://inv.indifdigital.my.id",
  logoPath: resolveMediaUrl("/media/brand/indif-digital-logo-v1.png"),
  ogImagePath: resolveMediaUrl(
    "r2://templates/storefront/photos/og-storefront-indif-digital-ce8c494a.jpg",
  ),
  whatsappUrl: "https://wa.me/6281776396965",
  instagramUrl: "https://instagram.com/indif.digital",
  tiktokUrl: "https://tiktok.com/@indif.digital",
} as const;

