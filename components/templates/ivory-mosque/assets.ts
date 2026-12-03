import { resolveMediaUrl } from "@/lib/media";

/**
 * Cloudflare R2 asset URIs for Ivory Mosque (FUTURE_R2_ONLY).
 * Every decorative watercolor layer, opening video, and OG thumbnail is hosted on `indifdigital-media`.
 */
export const IVORY_MOSQUE_R2 = {
  openingVideo: "r2://templates/ivory-mosque/video/opening-web-720p-0bde0e5b.mp4",
  defaultMusic: "r2://templates/ivory-mosque/audio/wedding-nasheed-ivory-mosque-ffbb47b8.mp3",
  ogShareImage: "r2://templates/ivory-mosque/photos/og-share-ivory-mosque-985d3642.jpg",

  // Core layered Ivory Mosque watercolor illustrations (WebP, alpha preserved)
  dawnSkyBackdrop: "r2://templates/ivory-mosque/photos/01-dawn-sky-backdrop-0fcd9239.webp",
  mistyArcadeBackdrop: "r2://templates/ivory-mosque/photos/02-misty-arcade-backdrop-aaf7f2cf.webp",
  grandMosque: "r2://templates/ivory-mosque/photos/03-grand-mosque-61b32f3b.webp",
  paradiseFountainGarden: "r2://templates/ivory-mosque/photos/04-paradise-fountain-garden-a0603dc6.webp",
  carvedArchPortal: "r2://templates/ivory-mosque/photos/05-carved-arch-portal-98e3185f.webp",
  palmFloralLeft: "r2://templates/ivory-mosque/photos/06-palm-floral-left-5025491d.webp",
  palmFloralRight: "r2://templates/ivory-mosque/photos/07-palm-floral-right-685b9c30.webp",
  doveLeft: "r2://templates/ivory-mosque/photos/08-dove-left-85b4d514.webp",
  doveRight: "r2://templates/ivory-mosque/photos/09-dove-right-5a718953.webp",
  floralBottomBack: "r2://templates/ivory-mosque/photos/10-floral-bottom-back-8a3185d0.webp",
  floralBottomHero: "r2://templates/ivory-mosque/photos/11-floral-bottom-hero-88f4cd55.webp",
  arabesqueMandalaLace: "r2://templates/ivory-mosque/photos/12-arabesque-mandala-lace-73aa8aea.webp",
  islamicMedallionFrame: "r2://templates/ivory-mosque/photos/13-islamic-medallion-frame-3855309f.webp",
  frameAkhir: "r2://templates/ivory-mosque/photos/14-islamic-frame-akhir-6d524dc8.webp",
  portraitFloralCorner: "r2://templates/ivory-mosque/photos/15-portrait-floral-corner-a08510b1.webp",
  quoteFloralCorner: "r2://templates/ivory-mosque/photos/16-quote-floral-corner-91758bc8.webp",
} as const;

export const IVORY_MOSQUE_TANPA_FOTO_R2 = {
  avatarBride: "r2://templates/ivory-mosque-tanpa-foto/photos/avatar-bride-54334864.webp",
  avatarGroom: "r2://templates/ivory-mosque-tanpa-foto/photos/avatar-groom-f5551068.webp",
  desktopSanctuary:
    "r2://templates/ivory-mosque-tanpa-foto/photos/desktop-sanctuary-ivory-mosque-f35151d0.webp",
  ogShareImage:
    "r2://templates/ivory-mosque-tanpa-foto/photos/og-share-ivory-mosque-tanpa-foto-e4009875.jpg",
} as const;

export type IvoryMosqueAssetKey = keyof typeof IVORY_MOSQUE_R2;

export function imAsset(key: IvoryMosqueAssetKey): string {
  return resolveMediaUrl(IVORY_MOSQUE_R2[key]);
}

export function imNoPhotoAsset(key: keyof typeof IVORY_MOSQUE_TANPA_FOTO_R2): string {
  return resolveMediaUrl(IVORY_MOSQUE_TANPA_FOTO_R2[key]);
}
