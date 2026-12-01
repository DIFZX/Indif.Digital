import { resolveMediaUrl } from "@/lib/media";

/**
 * Cloudflare R2 asset URIs for Royale Bugis (FUTURE_R2_ONLY).
 * Every media file is optimized and stored under `templates/royale-bugis/` on indifdigital-media.
 */
export const ROYALE_BUGIS_R2 = {
  openingVideo: "r2://templates/royale-bugis/video/opening-web-720p-a432ca08.mp4",
  defaultMusic: "r2://templates/royale-bugis/audio/indo-logo-royal-bugis-0a022bbc.mp3",
  ogShareImage: "r2://templates/royale-bugis/photos/og-share-dita-fajar-f529a901.jpg",

  // Core layered Royal Bugis watercolor illustrations (WebP, alpha preserved)
  skyBackdrop: "r2://templates/royale-bugis/web/01-sky-backdrop-44a7758d.webp",
  openingCurtain: "r2://templates/royale-bugis/web/02-opening-curtain-9d494db4.webp",
  sengkangTopValance: "r2://templates/royale-bugis/web/03-sengkang-top-valance-df0ca2fd.webp",
  phinisiShip: "r2://templates/royale-bugis/web/04-phinisi-ship-e079a17e.webp",
  woodlandLeft: "r2://templates/royale-bugis/web/05-woodland-left-dad9630e.webp",
  woodlandRight: "r2://templates/royale-bugis/web/06-woodland-right-35095d57.webp",
  goldenCempakaTree: "r2://templates/royale-bugis/web/07-golden-cempaka-tree-11f10f86.webp",
  courtyardGarden: "r2://templates/royale-bugis/web/08-courtyard-garden-ad55660a.webp",
  bolaUgiPalace: "r2://templates/royale-bugis/web/09-bola-ugi-palace-b4477aee.webp",
  payungLeft: "r2://templates/royale-bugis/web/10-payung-kerajaan-left-c0745eb4.webp",
  payungRight: "r2://templates/royale-bugis/web/11-payung-kerajaan-right-687bd396.webp",
  melatiLeft: "r2://templates/royale-bugis/web/12-melati-garland-left-ae65a440.webp",
  melatiRight: "r2://templates/royale-bugis/web/13-melati-garland-right-f1513c38.webp",
  floralSideLeft: "r2://templates/royale-bugis/web/14-floral-side-left-f2b5438d.webp",
  floralSideRight: "r2://templates/royale-bugis/web/15-floral-side-right-7aa952ec.webp",
  floralBottomCushion: "r2://templates/royale-bugis/web/16-floral-bottom-cushion-2c3bdfe2.webp",
  floralBottomHero: "r2://templates/royale-bugis/web/17-floral-bottom-hero-1ade56f8.webp",
  royalArchFrame: "r2://templates/royale-bugis/web/18-bugis-royal-arch-frame-5343be30.webp",
  frameAkhir: "r2://templates/royale-bugis/web/19-bugis-frame-akhir-869f27d6.webp",

  // Derived hollow royal portrait arch + exact interior alpha mask
  portraitArchCutout: "r2://templates/royale-bugis/web/bugis-portrait-arch-cutout-3017e161.webp",
  portraitArchMask: "r2://templates/royale-bugis/web/bugis-portrait-arch-mask-598239ee.webp",

  // Seamless Sengkang Lipa Sabbe woven silk textures
  silkEmeraldTile: "r2://templates/royale-bugis/web/sengkang-emerald-tile-2416acf9.webp",
  silkCreamTile: "r2://templates/royale-bugis/web/sengkang-cream-tile-591eb346.webp",
  silkBurgundyTile: "r2://templates/royale-bugis/web/sengkang-burgundy-tile-6eedede7.webp",
} as const;

export type RoyaleBugisAssetKey = keyof typeof ROYALE_BUGIS_R2;

export function rbAsset(key: RoyaleBugisAssetKey): string {
  return resolveMediaUrl(ROYALE_BUGIS_R2[key]);
}
