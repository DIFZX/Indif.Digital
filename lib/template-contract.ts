import { z } from "zod";
import { TEMPLATE_CATEGORY_IDS, type TemplateCategory } from "@/lib/catalog-settings";
import {
  CUSTOM_TEMPLATE_VARIANT_CAPABILITIES,
  TEMPLATE_CAPABILITIES,
  type TemplateCapability,
} from "@/lib/template-capabilities";

export const TEMPLATE_LAYOUT_TYPES = [
  "scroll",
  "slide",
  "interactive",
  "editorial",
  "cinematic",
] as const;

export type TemplateLayoutType = (typeof TEMPLATE_LAYOUT_TYPES)[number];

export const TEMPLATE_VISIBILITY_MODES = ["public_catalog", "custom_private"] as const;
export type TemplateVisibilityMode = (typeof TEMPLATE_VISIBILITY_MODES)[number];

export const TEMPLATE_ASSET_STORAGE_MODES = [
  "r2_native",
  "r2_migrated_manifest",
  "hybrid_shared_protected",
] as const;
export type TemplateAssetStorageMode = (typeof TEMPLATE_ASSET_STORAGE_MODES)[number];

export const templateContractSchema = z
  .object({
    slug: z
      .string()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug template wajib kebab-case huruf kecil dan angka."),
    name: z.string().min(2).max(80),
    version: z.string().regex(/^\d+\.\d+\.\d+$/, "Versi template wajib format semver (x.y.z)."),
    category: z.enum(TEMPLATE_CATEGORY_IDS),
    rendererKey: z.string().min(4).max(80),
    rendererPath: z.string().min(8).max(200),
    layoutType: z.enum(TEMPLATE_LAYOUT_TYPES),
    visibility: z.enum(TEMPLATE_VISIBILITY_MODES),
    baseTemplateSlug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    batch: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
    editableFields: z.object({
      required: z.array(z.string().min(1)).min(4),
      optional: z.array(z.string().min(1)),
      overrideKeys: z.array(z.string().min(1)),
    }),
    defaultConfig: z.object({
      defaultCoverPath: z.string().min(4),
      defaultMusicPath: z.string().min(4).nullable(),
      defaultOpeningVideoPath: z.string().min(4).nullable(),
      defaultTheme: z.record(z.string(), z.string()),
      previewPath: z.string().min(2).nullable(),
      thumbnailPath: z.string().min(4).nullable(),
    }),
    photoSlots: z.object({
      namedSlots: z.array(z.string().min(1)).min(1),
      gallery: z.object({
        enabled: z.boolean(),
        stableIdentityMode: z.literal("canonical_asset_token"),
        recommendedMin: z.number().int().min(0).max(50),
        recommendedMax: z.number().int().min(0).max(50),
      }),
    }),
    photoEditor: z.object({
      modeASupported: z.literal(true),
      modeBAllowedSlots: z.array(z.string().min(1)),
      frameEditingRestrictions: z.string().min(10).max(400),
      excludedDecorativeElements: z.string().min(10).max(400),
      slideNavigationSupported: z.boolean(),
    }),
    mediaSupport: z.object({
      audio: z.boolean(),
      video: z.boolean(),
      r2OnlyForNewAssets: z.literal(true),
    }),
    featureSupport: z.object({
      rsvp: z.boolean(),
      weddingGift: z.boolean(),
      maps: z.boolean(),
      openGraph: z.literal(true),
      guestPersonalization: z.literal(true),
      expiryControl: z.literal(true),
      draftPublishRollback: z.literal(true),
      whatsappShare: z.literal(true),
    }),
    assetManifest: z.object({
      storageMode: z.enum(TEMPLATE_ASSET_STORAGE_MODES),
      r2Prefix: z.string().min(4).max(120),
      localProtectedPaths: z.array(z.string()),
    }),
    testFixture: z.object({
      sampleSlug: z.string().min(3).max(80),
      coupleLabel: z.string().min(3).max(80),
      gallerySampleCount: z.number().int().min(0).max(30),
      supportsMobileTouch: z.boolean(),
    }),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.visibility === "custom_private" && !val.baseTemplateSlug) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["baseTemplateSlug"],
        message: "Custom private variant wajib mendeklarasikan baseTemplateSlug.",
      });
    }
    if (val.photoSlots.gallery.recommendedMax < val.photoSlots.gallery.recommendedMin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["photoSlots", "gallery", "recommendedMax"],
        message: "recommendedMax galeri tidak boleh lebih kecil dari recommendedMin.",
      });
    }
    for (const slot of val.photoEditor.modeBAllowedSlots) {
      if (slot.startsWith("gallery::")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["photoEditor", "modeBAllowedSlots"],
          message: "Slot galeri tidak boleh masuk ke modeBAllowedSlots.",
        });
      }
      if (!val.photoSlots.namedSlots.includes(slot)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["photoEditor", "modeBAllowedSlots"],
          message: `Slot Mode B "${slot}" harus terdaftar pada photoSlots.namedSlots.`,
        });
      }
    }
  });

export type TemplateContract = z.infer<typeof templateContractSchema>;

const CORE_REQUIRED_FIELDS = [
  "bride_name",
  "bride_short_name",
  "groom_name",
  "groom_short_name",
  "event_date",
  "ceremony_time",
  "venue_name",
  "venue_address",
  "cover_path",
] as const;

const CORE_OPTIONAL_FIELDS = [
  "bride_parents",
  "groom_parents",
  "bride_photo_path",
  "groom_photo_path",
  "profile_path",
  "reception_time",
  "maps_url",
  "opening_text",
  "quote_text",
  "quote_source",
  "story",
  "story_image_path",
  "gallery_paths",
  "music_path",
  "gift_info",
  "closing_text",
  "closing_greeting",
  "theme_overrides.og_image_path",
  "theme_overrides.photo_transforms",
] as const;

type ContractSeed = {
  slug: string;
  version: string;
  rendererKey: string;
  rendererPath: string;
  layoutType: TemplateLayoutType;
  batch: 1 | 2 | 3;
  defaultCoverPath: string;
  defaultTheme: Record<string, string>;
  namedPhotoSlots: readonly string[];
  modeBAllowedSlots: readonly string[];
  excludedDecorativeElements: string;
  frameEditingRestrictions: string;
  slideNavigationSupported?: boolean;
  storageMode: TemplateAssetStorageMode;
  r2Prefix: string;
  localProtectedPaths?: readonly string[];
  gallerySampleCount?: number;
  thumbnailPath?: string;
};

function buildContractFromCapability(cap: TemplateCapability, seed: ContractSeed): TemplateContract {
  const isCustomPrivate = Boolean(cap.isCustomVariant || cap.publicCatalogListed === false);
  const contract: TemplateContract = {
    slug: cap.slug,
    name: cap.displayName,
    version: seed.version,
    category: cap.category as TemplateCategory,
    rendererKey: seed.rendererKey,
    rendererPath: seed.rendererPath,
    layoutType: seed.layoutType,
    visibility: isCustomPrivate ? "custom_private" : "public_catalog",
    ...(cap.baseTemplateSlug ? { baseTemplateSlug: cap.baseTemplateSlug } : {}),
    batch: seed.batch,
    editableFields: {
      required: [...CORE_REQUIRED_FIELDS],
      optional: CORE_OPTIONAL_FIELDS.filter((field) => {
        if (field === "profile_path" && !cap.mediaSlots.profile) return false;
        if (field === "story_image_path" && !cap.mediaSlots.storyImage) return false;
        if (field === "story" && !cap.sections.story) return false;
        return true;
      }),
      overrideKeys: [
        "og_image_path",
        "photo_transforms",
        ...cap.overrideFields.map((f) => f.key),
      ],
    },
    defaultConfig: {
      defaultCoverPath: seed.defaultCoverPath,
      defaultMusicPath: cap.mediaSlots.music.defaultPath,
      defaultOpeningVideoPath: cap.mediaSlots.openingVideo.defaultPath,
      defaultTheme: seed.defaultTheme,
      previewPath: isCustomPrivate ? null : `/${cap.slug}?to=Tamu%20Undangan`,
      thumbnailPath: isCustomPrivate
        ? null
        : (seed.thumbnailPath ?? `/media/mockups/mockup-${cap.slug}.webp`),
    },
    photoSlots: {
      namedSlots: [...seed.namedPhotoSlots],
      gallery: {
        enabled: cap.mediaSlots.gallery.enabled,
        stableIdentityMode: "canonical_asset_token",
        recommendedMin: cap.mediaSlots.gallery.recommendedMin,
        recommendedMax: cap.mediaSlots.gallery.recommendedMax,
      },
    },
    photoEditor: {
      modeASupported: true,
      modeBAllowedSlots: [...seed.modeBAllowedSlots],
      frameEditingRestrictions: seed.frameEditingRestrictions,
      excludedDecorativeElements: seed.excludedDecorativeElements,
      slideNavigationSupported: Boolean(seed.slideNavigationSupported),
    },
    mediaSupport: {
      audio: cap.mediaSlots.music.enabled,
      video: cap.mediaSlots.openingVideo.supported,
      r2OnlyForNewAssets: true,
    },
    featureSupport: {
      rsvp: cap.sections.rsvp,
      weddingGift: cap.sections.gift,
      maps: cap.sections.events,
      openGraph: true,
      guestPersonalization: true,
      expiryControl: true,
      draftPublishRollback: true,
      whatsappShare: true,
    },
    assetManifest: {
      storageMode: seed.storageMode,
      r2Prefix: seed.r2Prefix,
      localProtectedPaths: [...(seed.localProtectedPaths ?? [])],
    },
    testFixture: {
      sampleSlug: `qa-test-${cap.slug}`,
      coupleLabel: "Dita & Fajar",
      gallerySampleCount: seed.gallerySampleCount ?? Math.max(4, cap.mediaSlots.gallery.recommendedMin),
      supportsMobileTouch: true,
    },
  };

  return contract;
}

const CONTRACT_SEEDS: readonly ContractSeed[] = [
  {
    slug: "blue-garden-v2",
    version: "2.0.0",
    rendererKey: "BlueGardenV2InvitationView",
    rendererPath: "components/templates/blue-garden-v2/blue-garden-v2-invitation.tsx",
    layoutType: "scroll",
    batch: 1,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#2e4d6c", accent: "#c7a46b", background: "#f7f5f0" },
    namedPhotoSlots: ["cover", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["cover", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements:
      "Awan langit, wisteria gantung, burung biru, paviliun, koi pond, dan bingkai porselen emas dikecualikan.",
    frameEditingRestrictions:
      "Grid galeri multi-kolom dikunci pada Mode A agar susunan kartu porselen tetap rapi.",
    storageMode: "hybrid_shared_protected",
    r2Prefix: "templates/blue-garden-v2/",
    localProtectedPaths: ["/media/blue-garden-v2/"],
  },
  {
    slug: "majestic-minang-slide",
    version: "1.0.0",
    rendererKey: "MajesticMinangSlideInvitationView",
    rendererPath: "components/templates/majestic-minang-slide/majestic-minang-slide-invitation.tsx",
    layoutType: "slide",
    batch: 1,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#581c28", accent: "#d8b261", background: "#f7efe7" },
    namedPhotoSlots: ["cover", "salam_0", "bride_photo", "groom_photo"],
    modeBAllowedSlots: ["salam_0"],
    excludedDecorativeElements:
      "Tirai pelaminan, Rumah Gadang, pohon emas, monogram, logo bank, dan bunga sudut dikecualikan.",
    frameEditingRestrictions:
      "Potret mempelai kanan-kiri dan mosaik galeri 13 slide (5+7+8) dikunci pada Mode A agar tidak menabrak monogram tengah maupun kisi mosaik.",
    slideNavigationSupported: true,
    storageMode: "hybrid_shared_protected",
    r2Prefix: "templates/majestic-minang/",
    localProtectedPaths: ["/media/majestic-minang/web/"],
    gallerySampleCount: 20,
  },
  {
    slug: "greeny-flowers",
    version: "1.0.0",
    rendererKey: "GreenyInvitationView",
    rendererPath: "components/invitation-view.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/elegant/photos/cover-couple-garden-v1.jpg",
    defaultTheme: { primary: "#30493b", accent: "#b8915d", background: "#f5f1e8" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements:
      "Bunga sudut cat air, siluet burung terbang, wave SVG, dan latar hutan dikecualikan.",
    frameEditingRestrictions:
      "Foto hero latar penuh dan grid galeri dikunci pada Mode A agar tepi layar tidak berlubang.",
    storageMode: "hybrid_shared_protected",
    r2Prefix: "templates/greeny-flowers/",
    localProtectedPaths: ["/media/elegant/"],
  },
  {
    slug: "pink-vibes",
    version: "1.0.0",
    rendererKey: "PinkVibesInvitationView",
    rendererPath: "components/templates/pink-vibes/pink-vibes-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/pink-vibes/photos/cover-main.jpg",
    defaultTheme: { primary: "#6f334c", accent: "#d986a5", background: "#fff7f8" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Ornamen bunga cat air merah muda dan divider dekoratif dikecualikan.",
    frameEditingRestrictions:
      "Latar sampul penuh dan grid galeri dibatasi pada Mode A demi menjaga struktur kartu.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/pink-vibes/",
  },
  {
    slug: "blue-garden",
    version: "1.0.0",
    rendererKey: "BlueGardenInvitationView",
    rendererPath: "components/templates/blue-garden/blue-garden-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/blue-garden/photos/cover-main.jpg",
    defaultTheme: { primary: "#456482", accent: "#b89c7a", background: "#f6f3ec" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Bunga biru cat air dan aksen sudut dekoratif dikecualikan.",
    frameEditingRestrictions: "Latar hero penuh dan kisi galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/blue-garden/",
  },
  {
    slug: "netflix",
    version: "1.0.0",
    rendererKey: "NetflixInvitationView",
    rendererPath: "components/templates/netflix/netflix-invitation.tsx",
    layoutType: "cinematic",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#e50914", accent: "#ffffff", background: "#141414" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: [],
    excludedDecorativeElements:
      "Logo badge streaming, ikon kontrol UI, dan gradien vignette sinematik dikecualikan.",
    frameEditingRestrictions:
      "Seluruh slot menggunakan kartu poster rasio tetap dan billboard sinematik sehingga dibatasi pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/netflix/",
  },
  {
    slug: "mustard-black",
    version: "1.0.0",
    rendererKey: "MustardBlackInvitationView",
    rendererPath: "components/templates/mustard-black/mustard-black-invitation.tsx",
    layoutType: "editorial",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#d4a017", accent: "#f5e6c8", background: "#111111" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Garis editorial emas-mustard, bunga lili, chip ATM, dan ikon dekoratif dikecualikan.",
    frameEditingRestrictions: "Hero sampul penuh dan grid galeri editorial dibatasi pada Mode A.",
    storageMode: "hybrid_shared_protected",
    r2Prefix: "templates/mustard-black/",
    localProtectedPaths: ["/media/mustard-black/"],
  },
  {
    slug: "java-vibes",
    version: "1.0.0",
    rendererKey: "JavaVibesInvitationView",
    rendererPath: "components/templates/java-vibes/java-vibes-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#5a3921", accent: "#c79b52", background: "#f7f0e4" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Gunungan wayang, motif kawung/batik, melati goyang, dan ornamen keraton dikecualikan.",
    frameEditingRestrictions: "Sampul latar penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "hybrid_shared_protected",
    r2Prefix: "templates/java-vibes/",
    localProtectedPaths: ["/media/java-vibes/"],
  },
  {
    slug: "sunda-vibes",
    version: "1.0.0",
    rendererKey: "SundaVibesInvitationView",
    rendererPath: "components/templates/sunda-vibes/sunda-vibes-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#2f4f4f", accent: "#d4af37", background: "#f7f3eb" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements:
      "Ornamen mega mendung, siger/melati dekoratif, chip kartu, logo bank, dan pola latar dikecualikan.",
    frameEditingRestrictions: "Sampul latar penuh dan kisi galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/sunda-vibes/",
  },
  {
    slug: "royal-maroon",
    version: "1.0.0",
    rendererKey: "RoyalMaroonInvitationView",
    rendererPath: "components/templates/royal-maroon/royal-maroon-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/royal-maroon/hero.webp",
    defaultTheme: { primary: "#631d28", accent: "#d8b261", background: "#faf5f0" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Crest emas kerajaan, ornamen sudut bunga, dan tekstur beludru dikecualikan.",
    frameEditingRestrictions: "Hero penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/royal-maroon/",
  },
  {
    slug: "blush-rose",
    version: "1.0.0",
    rendererKey: "BlushRoseInvitationView",
    rendererPath: "components/templates/blush-rose/blush-rose-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#9b4f64", accent: "#e8b4c2", background: "#fff8f9" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Mawar cat air, seal kutipan, dan garis lengkung emas dikecualikan.",
    frameEditingRestrictions: "Hero sampul dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/blush-rose/",
  },
  {
    slug: "champagne-ivory",
    version: "1.0.0",
    rendererKey: "ChampagneIvoryInvitationView",
    rendererPath: "components/templates/champagne-ivory/champagne-ivory-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#B89358", accent: "#E8D5B5", background: "#FAF7F2" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Aksen garis sampanye, bunga prewedding cat air, dan crest tipografi dikecualikan.",
    frameEditingRestrictions: "Hero penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/prewedding/",
  },
  {
    slug: "dusty-rose",
    version: "1.0.0",
    rendererKey: "DustyRoseInvitationView",
    rendererPath: "components/templates/dusty-rose/dusty-rose-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#B86B7B", accent: "#EBB8C2", background: "#FCF6F7" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Ornamen botani dusty rose dan divider halus dikecualikan.",
    frameEditingRestrictions: "Hero penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/prewedding/",
  },
  {
    slug: "sage-botanical",
    version: "1.0.0",
    rendererKey: "SageBotanicalInvitationView",
    rendererPath: "components/templates/sage-botanical/sage-botanical-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#52704E", accent: "#A3C09F", background: "#F4F6F2" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Daun eucalyptus cat air dan sulur botani dikecualikan.",
    frameEditingRestrictions: "Hero penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/prewedding/",
  },
  {
    slug: "terracotta-warmth",
    version: "1.0.0",
    rendererKey: "TerracottaWarmthInvitationView",
    rendererPath: "components/templates/terracotta-warmth/terracotta-warmth-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#B55B39", accent: "#E8A285", background: "#FAF4EE" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements: "Aksen lengkung terakota dan daun kering dekoratif dikecualikan.",
    frameEditingRestrictions: "Hero penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/prewedding/",
  },
  {
    slug: "adventure-wedding-pixel",
    version: "1.0.0",
    rendererKey: "AdventureWeddingPixelInvitation",
    rendererPath: "components/templates/adventure-wedding-pixel/adventure-wedding-pixel-invitation.tsx",
    layoutType: "interactive",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#3b5e3c", accent: "#e8b954", background: "#1f2b22" },
    namedPhotoSlots: ["cover", "bride_photo", "groom_photo"],
    modeBAllowedSlots: [],
    excludedDecorativeElements:
      "Seluruh kanvas dunia game pixel 2D, sprite karakter berjalan, hewan, peta taman, dan ikon navigasi pixel dikecualikan sepenuhnya.",
    frameEditingRestrictions:
      "Foto pasangan dan galeri tampil di dalam kartu panel dialog pixel sehingga dikunci pada Mode A agar kotak dialog retro tidak pecah.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/adventure-wedding-pixel/",
    gallerySampleCount: 4,
  },
  {
    slug: "jade-pavilion",
    version: "1.0.0",
    rendererKey: "JadePavilionInvitationView",
    rendererPath: "components/templates/jade-pavilion/jade-pavilion-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#1e5645", accent: "#d4af37", background: "#f2f7f4" },
    namedPhotoSlots: ["cover", "profile", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["profile", "bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements:
      "Simbol Shuangxi, gazebo, burung merak, lentera giok, awan oriental, dan bingkai kisi dikecualikan.",
    frameEditingRestrictions: "Hero sampul dan grid galeri dikunci pada Mode A.",
    storageMode: "r2_migrated_manifest",
    r2Prefix: "templates/jade-pavilion/",
  },
  {
    slug: "majestic-minang",
    version: "1.0.0",
    rendererKey: "MajesticMinangInvitationView",
    rendererPath: "components/templates/majestic-minang/majestic-minang-invitation.tsx",
    layoutType: "scroll",
    batch: 2,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#581c28", accent: "#d8b261", background: "#f7efe7" },
    namedPhotoSlots: ["cover", "bride_photo", "groom_photo", "story_image"],
    modeBAllowedSlots: ["bride_photo", "groom_photo", "story_image"],
    excludedDecorativeElements:
      "Atap gonjong Rumah Gadang, tirai, payung, pohon emas, bingkai potret emas, dan bunga sudut dikecualikan.",
    frameEditingRestrictions: "Hero penuh dan grid galeri dikunci pada Mode A.",
    storageMode: "hybrid_shared_protected",
    r2Prefix: "templates/majestic-minang/",
    localProtectedPaths: ["/media/majestic-minang/web/"],
  },
  {
    slug: "royale-bugis",
    version: "1.0.0",
    rendererKey: "RoyaleBugisInvitationView",
    rendererPath: "components/templates/royale-bugis/royale-bugis-invitation.tsx",
    layoutType: "scroll",
    batch: 3,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#0d3829", accent: "#b3842b", background: "#faf3e5" },
    namedPhotoSlots: ["cover", "bride_photo", "groom_photo"],
    modeBAllowedSlots: ["bride_photo", "groom_photo"],
    excludedDecorativeElements:
      "Tirai Sengkang, Bola Ugi Palace, Kapal Phinisi, Payung Kerajaan, pohon cempaka emas, ronce melati, bingkai lengkung Timpa Laja, dan ornamen bunga sudut dikecualikan.",
    frameEditingRestrictions:
      "Foto desktop showcase (cover) dan grid galeri 4:5 dikunci pada Mode A agar proporsi bingkai tetap presisi.",
    storageMode: "r2_native",
    r2Prefix: "templates/royale-bugis/",
    localProtectedPaths: [],
    thumbnailPath: "r2://templates/royale-bugis/photos/mockup-royale-bugis-45ef894e.webp",
  },
  {
    slug: "ivory-mosque",
    version: "1.0.0",
    rendererKey: "IvoryMosqueInvitationView",
    rendererPath: "components/templates/ivory-mosque/ivory-mosque-invitation.tsx",
    layoutType: "scroll",
    batch: 3,
    defaultCoverPath: "/media/sunda-vibes/1.jpg",
    defaultTheme: { primary: "#2c4039", accent: "#b89246", background: "#fbf8f1" },
    namedPhotoSlots: ["cover", "bride_photo", "groom_photo"],
    modeBAllowedSlots: ["bride_photo", "groom_photo"],
    excludedDecorativeElements:
      "Latar langit fajar, lengkung arkade kabut, Masjid Agung kubah gading, air mancur taman surga, portal lengkung ukir, daun palem bunga putih, merpati, renda arabesque, medali Islam emas, dan bingkai akhir dikecualikan.",
    frameEditingRestrictions:
      "Foto desktop showcase (cover) dan grid galeri 4:5 dikunci pada Mode A agar proporsi bingkai pualam putih-emas tetap presisi.",
    storageMode: "r2_native",
    r2Prefix: "templates/ivory-mosque/",
    localProtectedPaths: [],
    thumbnailPath: "r2://templates/ivory-mosque/mockup-ivory-mosque-1d4ce183.webp",
  },
  {
    slug: "ivory-mosque-tanpa-foto",
    version: "1.0.0",
    rendererKey: "IvoryMosqueTanpaFotoInvitationView",
    rendererPath: "components/templates/ivory-mosque/ivory-mosque-invitation.tsx",
    layoutType: "scroll",
    batch: 3,
    defaultCoverPath:
      "r2://templates/ivory-mosque-tanpa-foto/photos/desktop-sanctuary-ivory-mosque-f35151d0.webp",
    defaultTheme: { primary: "#2c4039", accent: "#b89246", background: "#fbf8f1" },
    namedPhotoSlots: ["cover", "bride_photo", "groom_photo"],
    modeBAllowedSlots: [],
    excludedDecorativeElements:
      "Latar langit fajar, lengkung arkade kabut, Masjid Agung kubah gading, air mancur taman surga, portal lengkung ukir, merpati, renda arabesque, medali Islam emas, dan bunga sudut dikecualikan.",
    frameEditingRestrictions:
      "Edisi tanpa foto dan tanpa galeri ini memakai avatar mempelai transparan tanpa border serta ilustrasi Masjid Agung sehingga seluruh slot dikunci pada Mode A.",
    storageMode: "r2_native",
    r2Prefix: "templates/ivory-mosque-tanpa-foto/",
    localProtectedPaths: [],
    thumbnailPath:
      "r2://templates/ivory-mosque-tanpa-foto/mockup-ivory-mosque-tanpa-foto-9a040d95.webp",
    gallerySampleCount: 0,
  },
];

export const TEMPLATE_CONTRACTS: Record<string, TemplateContract> = Object.fromEntries(
  CONTRACT_SEEDS.map((seed) => {
    const cap =
      TEMPLATE_CAPABILITIES[seed.slug] ?? CUSTOM_TEMPLATE_VARIANT_CAPABILITIES[seed.slug];
    if (!cap) {
      throw new Error(`Capability untuk template "${seed.slug}" tidak ditemukan.`);
    }
    return [seed.slug, buildContractFromCapability(cap, seed)];
  }),
);

export const ALL_CONTRACT_SLUGS = Object.keys(TEMPLATE_CONTRACTS);

export function validateTemplateContract(
  candidate: unknown,
): { valid: true; contract: TemplateContract } | { valid: false; errors: string[] } {
  const parsed = templateContractSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`),
    };
  }
  return { valid: true, contract: parsed.data };
}

export function getTemplateContract(
  slug: string,
  themeOverrides?: Record<string, unknown> | null,
): TemplateContract {
  const rawVariant =
    typeof themeOverrides?.template_variant === "string"
      ? themeOverrides.template_variant.trim()
      : typeof themeOverrides?.custom_template_variant === "string"
        ? themeOverrides.custom_template_variant.trim()
        : "";
  if (rawVariant && TEMPLATE_CONTRACTS[rawVariant]) {
    return TEMPLATE_CONTRACTS[rawVariant];
  }
  return TEMPLATE_CONTRACTS[slug] ?? TEMPLATE_CONTRACTS["greeny-flowers"];
}

export function listTemplateContracts(options?: {
  visibility?: TemplateVisibilityMode;
}): TemplateContract[] {
  const all = Object.values(TEMPLATE_CONTRACTS);
  if (!options?.visibility) return all;
  return all.filter((c) => c.visibility === options.visibility);
}

export function listCustomVariantsForBaseTemplate(baseSlug: string): TemplateContract[] {
  return Object.values(TEMPLATE_CONTRACTS).filter(
    (c) => c.visibility === "custom_private" && c.baseTemplateSlug === baseSlug,
  );
}
