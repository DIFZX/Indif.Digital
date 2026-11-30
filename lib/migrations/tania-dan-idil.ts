import type { SupabaseClient } from "@supabase/supabase-js";
import type { ManagedMediaKind } from "@/lib/media/validation";
import type { MediaSlotId } from "@/lib/template-capabilities";

export const TANIA_DAN_IDIL_ID = "a3096757-c977-4815-8f1a-e1414e31bea2";
export const TANIA_DAN_IDIL_SLUG = "tania-dan-idil";
export const TANIA_DAN_IDIL_BASE_TEMPLATE_ID = "00000000-0000-0000-0000-000000000016";
export const TANIA_DAN_IDIL_TEMPLATE_VARIANT = "majestic-minang-slide";

export type TaniaIdilPublicR2AssetSpec = {
  publicKey: string;
  r2Uri: string;
  bytes: number;
  sha256: string;
  contentType: string;
  kind: ManagedMediaKind;
  slot: MediaSlotId;
  activeInPublishedInvitation: boolean;
};

// Final locked production baseline for Tania & Idil (`checkpoint/tania-idil-production-final`, commit `9c0e59a`).
export const TANIA_DAN_IDIL_PRODUCTION_BASELINE = {
  syncedFromCommit: "9c0e59a",
  syncedAt: "2026-11-30",
  goldenCheckpointTag: "checkpoint/tania-idil-production-final",
  invitationId: TANIA_DAN_IDIL_ID,
  slug: TANIA_DAN_IDIL_SLUG,
  baseTemplateId: TANIA_DAN_IDIL_BASE_TEMPLATE_ID,
  baseTemplateSlug: "majestic-minang",
  templateVariant: TANIA_DAN_IDIL_TEMPLATE_VARIANT,
  permanentlyLocked: true,
  publicCatalogListed: false,
  slideCount: 13,
  publicR2Prefix: "clients/tania-dan-idil/",
  activeR2Assets: 28,
  activeR2Bytes: 9724420,
  historicalR2Assets: 2,
  historicalR2Bytes: 377668,
  physicalR2Objects: 30,
  physicalR2Bytes: 10102088,
  totalR2Assets: 28,
  totalR2Bytes: 9724420,
  brideName: "Titania Lovena A.Md.I.K",
  groomName: "Idil Fitri, SP",
  ogImageR2Uri: "r2://clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg",
  eventCardUniformWidthPx: 308,
  slideTransitionDurationMs: 2800,
  elementRevealDurationMs: 3000,
  gallerySetCounts: [5, 7, 8] as const,
} as const;

export const TANIA_DAN_IDIL_PUBLIC_R2_ASSETS: readonly TaniaIdilPublicR2AssetSpec[] = [
  {
    publicKey: "clients/tania-dan-idil/audio/musik-web-7e49c672c462.mp3",
    r2Uri: "r2://clients/tania-dan-idil/audio/musik-web-7e49c672c462.mp3",
    bytes: 3757497,
    sha256: "7e49c672c4626d22c5efbe53cc2ebd783ee8d6589f0342b9e4f9cf28446dae27",
    contentType: "audio/mpeg",
    kind: "audio",
    slot: "music",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/video/opening-majestic-minang-b8383d84bf64.mp4",
    r2Uri: "r2://clients/tania-dan-idil/video/opening-majestic-minang-b8383d84bf64.mp4",
    bytes: 4114129,
    sha256: "b8383d84bf64ef0893dd620387c002ea7adf2d54ad2517fe280bc487aeedbb2d",
    contentType: "video/mp4",
    kind: "video",
    slot: "opening_video",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/opening-couple-fac334ebef76.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/opening-couple-fac334ebef76.webp",
    bytes: 121500,
    sha256: "fac334ebef765733cf16a2e25afc0ce4b9dc355d0834662176dc6da8daac3cbc",
    contentType: "image/webp",
    kind: "photos",
    slot: "cover",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg",
    r2Uri: "r2://clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg",
    bytes: 73664,
    sha256: "a12da955dc67404276003c4d9c493ac985b7c66661c8f1b4c50a5d3e7ce28ecc",
    contentType: "image/jpeg",
    kind: "photos",
    slot: "cover",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/bride-tania-a52348d71081.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/bride-tania-a52348d71081.webp",
    bytes: 76936,
    sha256: "a52348d71081581d5a0be1d3a52ba70730ae34928400af9515f22f6c8e6c1cb2",
    contentType: "image/webp",
    kind: "photos",
    slot: "bride_photo",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/groom-idil-b9f1b41e2b08.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/groom-idil-b9f1b41e2b08.webp",
    bytes: 25926,
    sha256: "b9f1b41e2b0873c923c01c58bddc750d0a9434930cf6a974c84373c782a9a11c",
    contentType: "image/webp",
    kind: "photos",
    slot: "groom_photo",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/logo-bni-7659fd997f29.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/logo-bni-7659fd997f29.webp",
    bytes: 6782,
    sha256: "7659fd997f2909c6c4a3ec3fc596394a96c3346b7895b2857e023faa74583bf7",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/logo-bca-3aac990594be.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/logo-bca-3aac990594be.webp",
    bytes: 18616,
    sha256: "3aac990594bea367ecdab13f1d8ce5e6fbe3edd99cf3e4dbcd127b49bc854218",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  // Gallery Set 1 (Slide 10 / 13) - 5 photos
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s1-01-img5982-7e25288a1e4a.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s1-01-img5982-7e25288a1e4a.webp",
    bytes: 138038,
    sha256: "7e25288a1e4a4f002d917f54e72dce38106081eab69ec2664c1930751fa820b0",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s1-02-img5983-371a260e9544.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s1-02-img5983-371a260e9544.webp",
    bytes: 140440,
    sha256: "371a260e9544f05610e4b16563ec9719eb3e5521840e16ce3fa652d589f96ba6",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s1-03-img6162-287ce9404868.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s1-03-img6162-287ce9404868.webp",
    bytes: 118386,
    sha256: "287ce94048689322a193d493e79d6c51ee769cdd67d8eb6185a1f1f5ac7aed8e",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s1-04-img8353-50154120258a.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s1-04-img8353-50154120258a.webp",
    bytes: 133796,
    sha256: "50154120258af9122e51769583518900354d630434e5acc3f6315fc83000be49",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s1-05-img8376-2a14064fdc00.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s1-05-img8376-2a14064fdc00.webp",
    bytes: 130090,
    sha256: "2a14064fdc003a8a916304c6d49fee5c3dc174c8547518d6e97802e9412786d8",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  // Gallery Set 2 (Slide 11 / 13) - 7 photos in exact customer 1-7 sequence
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-04-img6400-dc3e6797b688.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-04-img6400-dc3e6797b688.webp",
    bytes: 35644,
    sha256: "dc3e6797b688bb8145651e101890818f156718e3a91405441d657a93d8479c31",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-01-img6372-de87a1493ef2.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-01-img6372-de87a1493ef2.webp",
    bytes: 46338,
    sha256: "de87a1493ef29f14c73e417e2766efe061d67f77e9939802aac08bff80dccff2",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-02-img6378-3920e46ed658.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-02-img6378-3920e46ed658.webp",
    bytes: 40658,
    sha256: "3920e46ed658e6453d34cb7b2042589cf155ce7ddb0c0fb6aa63ea86627a666b",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-05-img7682-9a0bba5b837b.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-05-img7682-9a0bba5b837b.webp",
    bytes: 101096,
    sha256: "9a0bba5b837bb8355cf2113fadb214c119307b4e60fca11009aca79bc9eb7655",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-03-img6380-58e70247deab.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-03-img6380-58e70247deab.webp",
    bytes: 88534,
    sha256: "58e70247deab65ce1cca0f6fe24ea2fecc9789d550c98fdd876dc7f863cda7fe",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-07-img7828-0e02130ca2b7.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-07-img7828-0e02130ca2b7.webp",
    bytes: 41634,
    sha256: "0e02130ca2b7070b28fda24a95a7051be172319b0bb70a2be692c2630dd16e54",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-06-img7729-dd0084cf5950.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-06-img7729-dd0084cf5950.webp",
    bytes: 31082,
    sha256: "dd0084cf5950608b78fe64cb18715c3bdc5d33a3f4d224c9fff52fbd419fc4da",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  // Gallery Set 3 (Slide 12 / 13) - 8 photos
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-01-img7913-17f28b84b12f.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-01-img7913-17f28b84b12f.webp",
    bytes: 60614,
    sha256: "17f28b84b12f99793a328366bb2bad98b8f2b37174fd49182442d486e12d540e",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-02-img7919-9b5d4b6288e2.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-02-img7919-9b5d4b6288e2.webp",
    bytes: 73644,
    sha256: "9b5d4b6288e24bd1930e07ead71e1d40751db182e64a9bdfafa97d040f6fd0ba",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-03-img7939-fb83838110fa.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-03-img7939-fb83838110fa.webp",
    bytes: 55630,
    sha256: "fb83838110fa923f932ea20d261ec15ed46c204f1550895eef975ecff22b8df7",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-04-img7947-d3aeb7760d5a.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-04-img7947-d3aeb7760d5a.webp",
    bytes: 53490,
    sha256: "d3aeb7760d5aeb046d08a42b58bd563a9e65006da24a87d2ee8d549a13bd187d",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-05-img8008-91356da92ac7.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-05-img8008-91356da92ac7.webp",
    bytes: 76326,
    sha256: "91356da92ac76de12061fc302825c8eb67dc37b2b5dfd52e0a45a3122ad7e953",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-06-img8051-b4d812138d33.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-06-img8051-b4d812138d33.webp",
    bytes: 57734,
    sha256: "b4d812138d33f4d6d6dabb39c2f436e11ae9cc091c8bb8540a9414e8ae09991d",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-07-img8076-0c1443a9d5f0.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-07-img8076-0c1443a9d5f0.webp",
    bytes: 54604,
    sha256: "0c1443a9d5f0e01047b50e96a21747373ccaefdcb3087638e34212a60f13850b",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-09-img8130-42b6644f8a95.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-09-img8130-42b6644f8a95.webp",
    bytes: 51592,
    sha256: "42b6644f8a95ac5c87caf38e63c6b1456944be69da143bc93af19773cc437e4a",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: true,
  },
] as const;

// Retained in R2 from initial release (`63935e6`) for rollback safety; never delete automatically.
export const TANIA_DAN_IDIL_HISTORICAL_R2_ASSETS: readonly TaniaIdilPublicR2AssetSpec[] = [
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s2-08-img7864-7fd66a44d9b4.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s2-08-img7864-7fd66a44d9b4.webp",
    bytes: 300908,
    sha256: "7fd66a44d9b448375bf311e20bee10b1408040ddaf09011c8c8add3dc3572146",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: false,
  },
  {
    publicKey: "clients/tania-dan-idil/photos/memories-s3-08-img8089-a9d41992308b.webp",
    r2Uri: "r2://clients/tania-dan-idil/photos/memories-s3-08-img8089-a9d41992308b.webp",
    bytes: 76760,
    sha256: "a9d41992308be7a6d190998a1f295d5e8a9896875929d6a1aaf3f68969f677c6",
    contentType: "image/webp",
    kind: "photos",
    slot: "gallery",
    activeInPublishedInvitation: false,
  },
] as const;

export const TANIA_DAN_IDIL_ALL_PHYSICAL_R2_OBJECTS: readonly TaniaIdilPublicR2AssetSpec[] = [
  ...TANIA_DAN_IDIL_PUBLIC_R2_ASSETS,
  ...TANIA_DAN_IDIL_HISTORICAL_R2_ASSETS,
] as const;

export const TANIA_DAN_IDIL_PHOTO_EDITOR_SLOTS = [
  { id: "cover", overridePathKey: "cover_photo_path", focalKey: "cover_photo_position", aspect: "16:9" },
  { id: "salam_oval", overridePathKey: "salam_photo_paths", focalKey: "salam_photo_positions", count: 1, maxCount: 3 },
  { id: "bride_photo", overridePathKey: "bride_photo_path", focalKey: "bride_photo_position", aspect: "3:4" },
  { id: "groom_photo", overridePathKey: "groom_photo_path", focalKey: "groom_photo_position", aspect: "3:4" },
  { id: "gallery_sets", overridePathKey: "gallery_sets", count: 20, fixedSlides: [9, 10, 11], totalSlides: 13 },
] as const;

export async function findExistingTaniaDanIdilRecord(supabase: SupabaseClient): Promise<{
  id: string;
  slug: string;
  status: string;
} | null> {
  const { data } = await supabase
    .from("invitations")
    .select("id, slug, status")
    .or(`id.eq.${TANIA_DAN_IDIL_ID},slug.eq.${TANIA_DAN_IDIL_SLUG}`)
    .maybeSingle();
  return data ?? null;
}
