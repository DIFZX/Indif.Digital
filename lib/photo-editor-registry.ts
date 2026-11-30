import { z } from "zod";
import {
  photoTransformEntrySchema,
  type PhotoTransformsMap,
} from "@/lib/photo-transforms";

export const PHOTO_EDITOR_CHANNEL = "INDIF_PHOTO_EDITOR_V1" as const;

export type PhotoEditorTemplateSupportLevel = "full_mode_a_and_b" | "mode_a_only";

export type TemplatePhotoEditorSpec = {
  slug: string;
  displayName: string;
  batch: 1 | 2;
  supportLevel: PhotoEditorTemplateSupportLevel;
  supportedNamedSlots: readonly string[];
  supportsGalleryItems: boolean;
  modeBAllowedSlots: readonly string[];
  excludedElementsNote: string;
  modeBLimitationReason: string;
  slideNavigationSupported?: boolean;
};

/**
 * Exhaustive Phase 4.1 compatibility matrix across all 17 public catalog templates
 * plus the custom `majestic-minang-slide` variant (18 total templates/variants).
 */
export const TEMPLATE_PHOTO_EDITOR_MATRIX: Record<string, TemplatePhotoEditorSpec> = {
  "blue-garden-v2": {
    slug: "blue-garden-v2",
    displayName: "Blue Garden V2",
    batch: 1,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["cover", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Awan langit, wisteria gantung, burung biru, paviliun, koi pond, dan bingkai porselen emas dikecualikan.",
    modeBLimitationReason: "Grid galeri multi-kolom dikunci pada Mode A agar susunan kartu porselen tetap rapi.",
  },
  "majestic-minang-slide": {
    slug: "majestic-minang-slide",
    displayName: "Majestic Minang (Slide Edition)",
    batch: 1,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "salam_0", "bride_photo", "groom_photo"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["salam_0"],
    excludedElementsNote: "Tirai pelaminan, Rumah Gadang, pohon emas, monogram, logo bank, dan bunga sudut dikecualikan.",
    modeBLimitationReason: "Potret mempelai kanan-kiri dan mosaik galeri 13 slide (5+7+8) dikunci pada Mode A agar tidak menabrak monogram tengah maupun kisi mosaik.",
    slideNavigationSupported: true,
  },
  "greeny-flowers": {
    slug: "greeny-flowers",
    displayName: "Greeny Flowers",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Bunga sudut cat air, siluet burung terbang, wave SVG, dan latar hutan dikecualikan.",
    modeBLimitationReason: "Foto hero latar penuh dan grid galeri dikunci pada Mode A agar tepi layar tidak berlubang.",
  },
  "pink-vibes": {
    slug: "pink-vibes",
    displayName: "Pink Vibes",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Ornamen bunga cat air merah muda dan divider dekoratif dikecualikan.",
    modeBLimitationReason: "Latar sampul penuh dan grid galeri dibatasi pada Mode A demi menjaga struktur kartu.",
  },
  "blue-garden": {
    slug: "blue-garden",
    displayName: "Blue Garden",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Bunga biru cat air dan aksen sudut dekoratif dikecualikan.",
    modeBLimitationReason: "Latar hero penuh dan kisi galeri dikunci pada Mode A.",
  },
  netflix: {
    slug: "netflix",
    displayName: "Netflix Luxury Stream",
    batch: 2,
    supportLevel: "mode_a_only",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: [],
    excludedElementsNote: "Logo badge streaming, ikon kontrol UI, dan gradien vignette sinematik dikecualikan.",
    modeBLimitationReason: "Seluruh slot menggunakan kartu poster rasio tetap dan billboard sinematik sehingga dibatasi pada Mode A.",
  },
  "mustard-black": {
    slug: "mustard-black",
    displayName: "Mustard Black Editorial",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Garis editorial emas-mustard dan ikon dekoratif dikecualikan.",
    modeBLimitationReason: "Hero sampul penuh dan grid galeri editorial dibatasi pada Mode A.",
  },
  "java-vibes": {
    slug: "java-vibes",
    displayName: "Java Vibes",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Gunungan wayang, motif kawung/batik, dan ornamen keraton dikecualikan.",
    modeBLimitationReason: "Sampul latar penuh dan grid galeri dikunci pada Mode A.",
  },
  "sunda-vibes": {
    slug: "sunda-vibes",
    displayName: "Sunda Vibes",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Ornamen mega mendung, siger/melati dekoratif, dan pola latar dikecualikan.",
    modeBLimitationReason: "Sampul latar penuh dan kisi galeri dikunci pada Mode A.",
  },
  "royal-maroon": {
    slug: "royal-maroon",
    displayName: "Royal Maroon",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Crest emas kerajaan, ornamen sudut, dan tekstur beludru dikecualikan.",
    modeBLimitationReason: "Hero penuh dan grid galeri dikunci pada Mode A.",
  },
  "blush-rose": {
    slug: "blush-rose",
    displayName: "Blush Rose",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Mawar cat air dan garis lengkung emas dikecualikan.",
    modeBLimitationReason: "Hero sampul dan grid galeri dikunci pada Mode A.",
  },
  "champagne-ivory": {
    slug: "champagne-ivory",
    displayName: "Champagne Ivory",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Aksen garis sampanye dan crest tipografi dikecualikan.",
    modeBLimitationReason: "Hero penuh dan grid galeri dikunci pada Mode A.",
  },
  "dusty-rose": {
    slug: "dusty-rose",
    displayName: "Dusty Rose",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Ornamen botani dusty rose dan divider halus dikecualikan.",
    modeBLimitationReason: "Hero penuh dan grid galeri dikunci pada Mode A.",
  },
  "sage-botanical": {
    slug: "sage-botanical",
    displayName: "Sage Botanical",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Daun eucalyptus cat air dan sulur botani dikecualikan.",
    modeBLimitationReason: "Hero penuh dan grid galeri dikunci pada Mode A.",
  },
  "terracotta-warmth": {
    slug: "terracotta-warmth",
    displayName: "Terracotta Warmth",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Aksen lengkung terakota dan daun kering dekoratif dikecualikan.",
    modeBLimitationReason: "Hero penuh dan grid galeri dikunci pada Mode A.",
  },
  "adventure-wedding-pixel": {
    slug: "adventure-wedding-pixel",
    displayName: "Adventure Wedding Pixel",
    batch: 2,
    supportLevel: "mode_a_only",
    supportedNamedSlots: ["cover", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: [],
    excludedElementsNote: "Seluruh kanvas dunia game pixel 2D, sprite karakter berjalan, hewan, dan tilemap dikecualikan sepenuhnya.",
    modeBLimitationReason: "Foto pasangan dan galeri tampil di dalam kartu panel dialog pixel sehingga dikunci pada Mode A agar kotak dialog retro tidak pecah.",
  },
  "jade-pavilion": {
    slug: "jade-pavilion",
    displayName: "Jade Pavilion",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Simbol Shuangxi, lentera giok, awan oriental, dan bingkai kisi dikecualikan.",
    modeBLimitationReason: "Hero sampul dan grid galeri dikunci pada Mode A.",
  },
  "majestic-minang": {
    slug: "majestic-minang",
    displayName: "Majestic Minang",
    batch: 2,
    supportLevel: "full_mode_a_and_b",
    supportedNamedSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    supportsGalleryItems: true,
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedElementsNote: "Atap gonjong Rumah Gadang, ukiran songket emas, dan bunga sudut dikecualikan.",
    modeBLimitationReason: "Hero penuh dan grid galeri dikunci pada Mode A.",
  },
};

export function resolveTemplatePhotoEditorSpec(
  templateSlug: string,
  themeOverrides?: Record<string, unknown> | null,
): TemplatePhotoEditorSpec {
  const variant =
    typeof themeOverrides?.template_variant === "string"
      ? themeOverrides.template_variant.trim()
      : typeof themeOverrides?.custom_template_variant === "string"
        ? themeOverrides.custom_template_variant.trim()
        : "";
  if (variant && TEMPLATE_PHOTO_EDITOR_MATRIX[variant]) {
    return TEMPLATE_PHOTO_EDITOR_MATRIX[variant];
  }
  return TEMPLATE_PHOTO_EDITOR_MATRIX[templateSlug] ?? TEMPLATE_PHOTO_EDITOR_MATRIX["greeny-flowers"];
}

export function doesSlotSupportModeB(spec: TemplatePhotoEditorSpec, slotId: string): boolean {
  if (slotId.startsWith("gallery::")) return false;
  return spec.modeBAllowedSlots.includes(slotId);
}

export function formatPhotoSlotLabel(slotId: string, galleryDisplayIndex?: number): string {
  switch (slotId) {
    case "cover":
      return "Foto Sampul / Cover";
    case "profile":
      return "Foto Profil Pembuka";
    case "salam_0":
      return "Foto Oval Salam";
    case "salam_1":
      return "Foto Salam Kedua";
    case "salam_2":
      return "Foto Salam Ketiga";
    case "save_date":
      return "Foto Save the Date";
    case "bride_photo":
      return "Foto Mempelai Wanita";
    case "groom_photo":
      return "Foto Mempelai Pria";
    case "story_image":
      return "Foto Kisah Cinta";
    case "closing_photo":
      return "Foto Penutup";
    default:
      if (slotId.startsWith("gallery::")) {
        return galleryDisplayIndex !== undefined
          ? `Foto Galeri #${galleryDisplayIndex + 1}`
          : "Foto Galeri";
      }
      return slotId;
  }
}

export const detectedPhotoSlotSchema = z.object({
  slotId: z.string().min(1).max(200),
  label: z.string().min(1).max(120),
  supportsModeB: z.boolean(),
  slideIndex: z.number().int().min(0).max(30).optional(),
  visible: z.boolean(),
});

export type DetectedPhotoSlotSummary = z.infer<typeof detectedPhotoSlotSchema>;

export const parentToPreviewMessageSchema = z.discriminatedUnion("type", [
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("sync-state"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    interactiveMode: z.enum(["edit", "preview"]),
    editingMode: z.enum(["photo", "frame"]),
    selectedSlotId: z.string().max(200).nullable(),
    transforms: z.record(z.string(), photoTransformEntrySchema),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("focus-slot"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    slotId: z.string().min(1).max(200),
  }),
]);

export type ParentToPreviewMessage = z.infer<typeof parentToPreviewMessageSchema>;

export const previewToParentMessageSchema = z.discriminatedUnion("type", [
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("ready"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    templateSlug: z.string().min(1).max(80),
    detectedSlots: z.array(detectedPhotoSlotSchema).max(80),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("slots-updated"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    detectedSlots: z.array(detectedPhotoSlotSchema).max(80),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("select-slot"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    slotId: z.string().max(200).nullable(),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("live-transform"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    slotId: z.string().min(1).max(200),
    entry: photoTransformEntrySchema,
    commit: z.boolean(),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("shortcut"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    action: z.enum(["undo", "redo", "reset"]),
  }),
]);

export type PreviewToParentMessage = z.infer<typeof previewToParentMessageSchema>;

export function buildPhotoTransformsPayloadHelper(map: PhotoTransformsMap): Record<string, unknown> {
  return map;
}
