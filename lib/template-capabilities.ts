import type { TemplateCategory } from "@/lib/catalog-settings";

export type TemplateEngineFamily =
  | "classic-floral"
  | "prewedding-dress"
  | "animated-video"
  | "editorial-dark"
  | "cultural-special"
  | "cinematic-series"
  | "interactive-pixel";

export type MediaSlotId =
  | "cover"
  | "profile"
  | "bride_photo"
  | "groom_photo"
  | "story_image"
  | "gallery"
  | "music"
  | "opening_video";

export type OverrideFieldKind = "text" | "url" | "select" | "boolean" | "tags";

export type TemplateOverrideFieldSpec = {
  key: string;
  label: string;
  kind: OverrideFieldKind;
  helperText?: string;
  placeholder?: string;
  options?: readonly { value: string; label: string }[];
};

export type TemplateCapability = {
  slug: string;
  displayName: string;
  category: TemplateCategory;
  engineFamily: TemplateEngineFamily;
  isLegacyVersion?: boolean;
  isCustomVariant?: boolean;
  publicCatalogListed?: boolean;
  baseTemplateSlug?: string;
  mediaSlots: {
    cover: boolean;
    profile: boolean;
    bridePhoto: boolean;
    groomPhoto: boolean;
    storyImage: boolean;
    gallery: {
      enabled: boolean;
      recommendedMin: number;
      recommendedMax: number;
    };
    music: {
      enabled: boolean;
      defaultPath: string | null;
    };
    openingVideo: {
      supported: boolean;
      defaultPath: string | null;
      allowCustomOverride: boolean;
    };
  };
  sections: {
    couple: boolean;
    quote: boolean;
    story: boolean;
    events: boolean;
    gallery: boolean;
    gift: boolean;
    rsvp: boolean;
    closing: boolean;
    vendors: boolean;
    liveStream: boolean;
  };
  features: {
    multiBankAccounts: boolean;
    shippingGiftAddress: boolean;
    coupleInstagram: boolean;
    dualEventVenues: boolean;
    customEventLabels: boolean;
    coupleOrderSwitch: boolean;
    photoFocalPositions: boolean;
    hideCoverPhotoOption: boolean;
    portraitNamesOnlyOption: boolean;
    galleryLayoutVariants: boolean;
    interactivePixelWorld: boolean;
    storyAsEpisodes: boolean;
  };
  overrideFields: readonly TemplateOverrideFieldSpec[];
};

const INSTAGRAM_FIELDS: readonly TemplateOverrideFieldSpec[] = [
  { key: "bride_instagram", label: "Instagram Mempelai Wanita", kind: "text", placeholder: "tanpa @" },
  { key: "groom_instagram", label: "Instagram Mempelai Pria", kind: "text", placeholder: "tanpa @" },
];

const DUAL_VENUE_FIELDS: readonly TemplateOverrideFieldSpec[] = [
  { key: "ceremony_label", label: "Label Acara Pertama", kind: "text", placeholder: "Akad Nikah / Pemberkatan" },
  { key: "reception_venue_name", label: "Nama Venue Resepsi (Jika Berbeda)", kind: "text" },
  { key: "reception_venue_address", label: "Alamat Venue Resepsi", kind: "text" },
  { key: "reception_maps_url", label: "Link Google Maps Resepsi", kind: "url", placeholder: "https://maps.google.com/..." },
];

const OPENING_VIDEO_FIELD: TemplateOverrideFieldSpec = {
  key: "opening_video_path",
  label: "Video Opening Kustom (Opsional)",
  kind: "text",
  helperText: "Kosongkan untuk memakai video opening bawaan template.",
};

function makePreweddingCapability(slug: string, displayName: string): TemplateCapability {
  return {
    slug,
    displayName,
    category: "minimalis",
    engineFamily: "prewedding-dress",
    mediaSlots: {
      cover: true,
      profile: true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "/media/elegant/Bergema Selamanya.mp4" },
      openingVideo: { supported: false, defaultPath: null, allowCustomOverride: false },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: false,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      { key: "hide_gallery", label: "Sembunyikan Bagian Galeri", kind: "boolean" },
      {
        key: "profile_arch_shape",
        label: "Bentuk Bingkai Foto Sampul",
        kind: "select",
        options: [
          { value: "default", label: "Tegak (Portrait Arch)" },
          { value: "wide", label: "Lebar (Wide Studio Arch)" },
        ],
      },
      {
        key: "animation_pace",
        label: "Kecepatan Animasi",
        kind: "select",
        options: [
          { value: "default", label: "Standar" },
          { value: "ultra-slow", label: "Sangat Pelan (Sinematik 3 Detik)" },
        ],
      },
    ],
  };
}

function makeAnimatedVideoCapability(
  slug: string,
  displayName: string,
  category: TemplateCategory,
  engineFamily: TemplateEngineFamily,
  defaultVideoPath: string,
  defaultMusicPath: string,
  options?: { hasProfile?: boolean; isLegacyVersion?: boolean },
): TemplateCapability {
  return {
    slug,
    displayName,
    category,
    engineFamily,
    isLegacyVersion: options?.isLegacyVersion,
    mediaSlots: {
      cover: true,
      profile: options?.hasProfile ?? true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: defaultMusicPath },
      openingVideo: { supported: true, defaultPath: defaultVideoPath, allowCustomOverride: true },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: false,
      shippingGiftAddress: false,
      coupleInstagram: false,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: false,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [OPENING_VIDEO_FIELD],
  };
}

export const TEMPLATE_CAPABILITIES: Record<string, TemplateCapability> = {
  "greeny-flowers": {
    slug: "greeny-flowers",
    displayName: "Greeny Flowers",
    category: "minimalis",
    engineFamily: "classic-floral",
    mediaSlots: {
      cover: true,
      profile: true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "/media/elegant/romantic-piano-v1.ogg" },
      openingVideo: { supported: false, defaultPath: null, allowCustomOverride: false },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: true,
      liveStream: false,
    },
    features: {
      multiBankAccounts: false,
      shippingGiftAddress: false,
      coupleInstagram: false,
      dualEventVenues: true,
      customEventLabels: true,
      coupleOrderSwitch: true,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: true,
      galleryLayoutVariants: true,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...DUAL_VENUE_FIELDS,
      {
        key: "name_order",
        label: "Urutan Nama Mempelai",
        kind: "select",
        options: [
          { value: "bride-first", label: "Wanita & Pria" },
          { value: "groom-first", label: "Pria & Wanita" },
        ],
      },
      {
        key: "portrait_layout",
        label: "Gaya Profil Mempelai",
        kind: "select",
        options: [
          { value: "default", label: "Dengan Foto Mempelai" },
          { value: "names-only", label: "Tanpa Foto (Nama Saja)" },
        ],
      },
      {
        key: "gallery_layout",
        label: "Layout Galeri",
        kind: "select",
        options: [
          { value: "default", label: "Grid Standar" },
          { value: "featured-top", label: "Foto Utama di Atas" },
        ],
      },
      { key: "vendors", label: "Daftar Wedding Vendor", kind: "tags", placeholder: "WO, MUA, Fotografer" },
    ],
  },

  "pink-vibes": makeAnimatedVideoCapability(
    "pink-vibes",
    "Pink Vibes",
    "animasi",
    "animated-video",
    "/media/pink-vibes/decor/Video-Opening.mp4",
    "/media/elegant/Bergema Selamanya.mp4",
  ),

  "blue-garden": makeAnimatedVideoCapability(
    "blue-garden",
    "Blue Garden",
    "animasi",
    "animated-video",
    "/media/blue-garden/decor/Video-Opening.mp4",
    "/media/elegant/Bergema Selamanya.mp4",
    { isLegacyVersion: true },
  ),

  "blue-garden-v2": {
    slug: "blue-garden-v2",
    displayName: "Blue Garden V2",
    category: "animasi",
    engineFamily: "animated-video",
    mediaSlots: {
      cover: true,
      profile: false,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "/media/elegant/Bergema Selamanya.mp4" },
      openingVideo: {
        supported: true,
        defaultPath: "/media/blue-garden-v2/opening-web-720p.mp4",
        allowCustomOverride: true,
      },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: false,
      coupleInstagram: true,
      dualEventVenues: false,
      customEventLabels: true,
      coupleOrderSwitch: false,
      photoFocalPositions: true,
      hideCoverPhotoOption: true,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      { key: "ceremony_label", label: "Label Acara Pertama", kind: "text", placeholder: "Akad Nikah" },
      { key: "reception_label", label: "Label Acara Kedua", kind: "text", placeholder: "Resepsi" },
      { key: "hide_cover_photo", label: "Sembunyikan Cameo Foto di Cover", kind: "boolean" },
      { key: "cover_photo_position", label: "Posisi Fokus Foto Cover", kind: "text", placeholder: "50% 25%" },
      { key: "story_photo_position", label: "Posisi Fokus Foto Cerita", kind: "text", placeholder: "50% 30%" },
      { key: "featured_gallery_position", label: "Posisi Fokus Galeri Utama", kind: "text", placeholder: "50% 20%" },
      OPENING_VIDEO_FIELD,
    ],
  },

  netflix: {
    slug: "netflix",
    displayName: "Netflix",
    category: "spesial",
    engineFamily: "cinematic-series",
    mediaSlots: {
      cover: true,
      profile: true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 10 },
      music: { enabled: true, defaultPath: "/media/elegant/Bergema Selamanya.mp4" },
      openingVideo: { supported: false, defaultPath: null, allowCustomOverride: false },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: false,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: false,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: true,
    },
    overrideFields: [],
  },

  "mustard-black": {
    slug: "mustard-black",
    displayName: "Mustard Black",
    category: "minimalis",
    engineFamily: "editorial-dark",
    mediaSlots: {
      cover: true,
      profile: true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "/media/elegant/Bergema Selamanya.mp4" },
      openingVideo: { supported: false, defaultPath: null, allowCustomOverride: false },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: true,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: true,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: true,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      {
        key: "couple_order",
        label: "Urutan Kartu Mempelai",
        kind: "select",
        options: [
          { value: "groom-first", label: "Pria Dulu" },
          { value: "bride-first", label: "Wanita Dulu" },
        ],
      },
      {
        key: "gallery_layout",
        label: "Layout Galeri",
        kind: "select",
        options: [
          { value: "default", label: "Editorial Default" },
          { value: "portrait-grid", label: "Portrait Grid 2 Kolom" },
        ],
      },
      { key: "instagram_live_url", label: "Link Instagram Live", kind: "url", placeholder: "https://instagram.com/..." },
      { key: "youtube_live_url", label: "Link YouTube Live", kind: "url", placeholder: "https://youtube.com/..." },
    ],
  },

  "java-vibes": {
    slug: "java-vibes",
    displayName: "Java Vibes",
    category: "spesial",
    engineFamily: "cultural-special",
    mediaSlots: {
      cover: true,
      profile: true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "/media/java-vibes/gending-jawa.mp3" },
      openingVideo: {
        supported: true,
        defaultPath: "/media/java-vibes/opening-web-720p.mp4",
        allowCustomOverride: true,
      },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: false,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: true,
      customEventLabels: true,
      coupleOrderSwitch: false,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [...INSTAGRAM_FIELDS, ...DUAL_VENUE_FIELDS, OPENING_VIDEO_FIELD],
  },

  "sunda-vibes": {
    ...makeAnimatedVideoCapability(
      "sunda-vibes",
      "Sunda Vibes",
      "spesial",
      "cultural-special",
      "/media/sunda-vibes/Opening Sunda Vibes v4.1 - Web 720p.mp4",
      "/media/sunda-vibes/audio.mp3",
    ),
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: true,
      photoFocalPositions: false,
      hideCoverPhotoOption: true,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      {
        key: "name_order",
        label: "Urutan Nama Mempelai",
        kind: "select",
        options: [
          { value: "bride-first", label: "Wanita & Pria" },
          { value: "groom-first", label: "Pria & Wanita" },
        ],
      },
      {
        key: "animation_pace",
        label: "Kecepatan Animasi",
        kind: "select",
        options: [
          { value: "default", label: "Standar" },
          { value: "ultra-slow", label: "Sangat Pelan (Sinematik 3 Detik)" },
        ],
      },
      { key: "reception_maps_url", label: "Link Google Maps Resepsi", kind: "url", placeholder: "https://maps.app.goo.gl/..." },
      { key: "hide_cover_photo", label: "Sembunyikan Foto di Sampul", kind: "boolean" },
      { key: "borderless_couple_photos", label: "Avatar / Foto Mempelai Tanpa Bingkai", kind: "boolean" },
      { key: "hide_gallery", label: "Sembunyikan Bagian Galeri", kind: "boolean" },
      { key: "hide_dresscode", label: "Sembunyikan Kartu Dresscode", kind: "boolean" },
      { key: "hide_live_stream", label: "Sembunyikan Siaran Langsung YouTube", kind: "boolean" },
      { key: "youtube_live_url", label: "Link YouTube Live (Opsional)", kind: "url", placeholder: "https://youtube.com/..." },
      { key: "closing_prayer", label: "Doa Khusus Penutup (Opsional)", kind: "text" },
      { key: "closing_families", label: "Keluarga Yang Turut Mengundang (Opsional)", kind: "text" },
      OPENING_VIDEO_FIELD,
    ],
  },

  "royal-maroon": makeAnimatedVideoCapability(
    "royal-maroon",
    "Royal Maroon",
    "animasi",
    "animated-video",
    "/media/royal-maroon/Royal Maroon - Web 720p Compressed.mp4",
    "/media/java-vibes/gending-jawa.mp3",
  ),

  "blush-rose": {
    slug: "blush-rose",
    displayName: "Pinky Bloom",
    category: "minimalis",
    engineFamily: "classic-floral",
    mediaSlots: {
      cover: true,
      profile: true,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: true,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "/media/sunda-vibes/audio.mp3" },
      openingVideo: { supported: false, defaultPath: null, allowCustomOverride: false },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: false,
      shippingGiftAddress: false,
      coupleInstagram: false,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: false,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [],
  },

  "adventure-wedding-pixel": {
    slug: "adventure-wedding-pixel",
    displayName: "Adventure Wedding Pixel",
    category: "interactive",
    engineFamily: "interactive-pixel",
    mediaSlots: {
      cover: true,
      profile: false,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: false,
      gallery: { enabled: true, recommendedMin: 3, recommendedMax: 10 },
      music: { enabled: true, defaultPath: "/media/adventure-wedding-pixel/gasmask-love.mp3" },
      openingVideo: { supported: false, defaultPath: null, allowCustomOverride: false },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: false,
      shippingGiftAddress: false,
      coupleInstagram: false,
      dualEventVenues: false,
      customEventLabels: false,
      coupleOrderSwitch: false,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: true,
      storyAsEpisodes: false,
    },
    overrideFields: [],
  },

  "champagne-ivory": makePreweddingCapability("champagne-ivory", "Champagne Ivory"),
  "dusty-rose": makePreweddingCapability("dusty-rose", "Dusty Rose"),
  "sage-botanical": makePreweddingCapability("sage-botanical", "Sage Botanical"),
  "terracotta-warmth": makePreweddingCapability("terracotta-warmth", "Terracotta Warmth"),

  "jade-pavilion": makeAnimatedVideoCapability(
    "jade-pavilion",
    "Jade Pavilion",
    "animasi",
    "animated-video",
    "/media/jade-pavilion/opening-web-720p.mp4",
    "/media/elegant/Bergema Selamanya.mp4",
  ),

  "majestic-minang": makeAnimatedVideoCapability(
    "majestic-minang",
    "Majestic Minang",
    "spesial",
    "cultural-special",
    "/media/majestic-minang/opening-web-720p.mp4",
    "/media/majestic-minang/minang-baralek-gadang.mp3",
    { hasProfile: false },
  ),

  "royale-bugis": {
    slug: "royale-bugis",
    displayName: "Royale Bugis",
    category: "spesial",
    engineFamily: "cultural-special",
    mediaSlots: {
      cover: true,
      profile: false,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: false,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: {
        enabled: true,
        defaultPath: "r2://templates/royale-bugis/audio/indo-logo-royal-bugis-0a022bbc.mp3",
      },
      openingVideo: {
        supported: true,
        defaultPath: "r2://templates/royale-bugis/video/opening-web-720p-a432ca08.mp4",
        allowCustomOverride: true,
      },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: true,
      customEventLabels: true,
      coupleOrderSwitch: false,
      photoFocalPositions: true,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      ...DUAL_VENUE_FIELDS,
      { key: "reception_label", label: "Label Acara Kedua", kind: "text", placeholder: "Resepsi Pernikahan" },
      { key: "cover_photo_position", label: "Posisi Fokus Foto Desktop Showcase", kind: "text", placeholder: "50% 35%" },
      OPENING_VIDEO_FIELD,
    ],
  },

  "ivory-mosque": {
    slug: "ivory-mosque",
    displayName: "Ivory Mosque",
    category: "spesial",
    engineFamily: "cultural-special",
    mediaSlots: {
      cover: true,
      profile: false,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: false,
      gallery: { enabled: true, recommendedMin: 4, recommendedMax: 12 },
      music: { enabled: true, defaultPath: "r2://templates/ivory-mosque/audio/wedding-nasheed-ivory-mosque-ffbb47b8.mp3" },
      openingVideo: {
        supported: true,
        defaultPath: "r2://templates/ivory-mosque/video/opening-web-720p-0bde0e5b.mp4",
        allowCustomOverride: true,
      },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: true,
      customEventLabels: true,
      coupleOrderSwitch: true,
      photoFocalPositions: true,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      ...DUAL_VENUE_FIELDS,
      { key: "reception_label", label: "Label Acara Kedua", kind: "text", placeholder: "Resepsi Pernikahan" },
      {
        key: "name_order",
        label: "Urutan Nama Mempelai",
        kind: "select",
        options: [
          { value: "bride-first", label: "Wanita & Pria" },
          { value: "groom-first", label: "Pria & Wanita" },
        ],
      },
      { key: "hide_gallery", label: "Sembunyikan Bagian Galeri", kind: "boolean" },
      { key: "cover_photo_position", label: "Posisi Fokus Foto Desktop Showcase", kind: "text", placeholder: "50% 35%" },
      OPENING_VIDEO_FIELD,
    ],
  },

  "ivory-mosque-tanpa-foto": {
    slug: "ivory-mosque-tanpa-foto",
    displayName: "Ivory Mosque (Tanpa Foto)",
    category: "spesial",
    engineFamily: "cultural-special",
    mediaSlots: {
      cover: true,
      profile: false,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: false,
      gallery: { enabled: false, recommendedMin: 0, recommendedMax: 0 },
      music: { enabled: true, defaultPath: "r2://templates/ivory-mosque/audio/wedding-nasheed-ivory-mosque-ffbb47b8.mp3" },
      openingVideo: {
        supported: true,
        defaultPath: "r2://templates/ivory-mosque/video/opening-web-720p-0bde0e5b.mp4",
        allowCustomOverride: true,
      },
    },
    sections: {
      couple: true,
      quote: true,
      story: true,
      events: true,
      gallery: false,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: true,
      coupleInstagram: true,
      dualEventVenues: true,
      customEventLabels: true,
      coupleOrderSwitch: true,
      photoFocalPositions: false,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: false,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      ...INSTAGRAM_FIELDS,
      ...DUAL_VENUE_FIELDS,
      { key: "reception_label", label: "Label Acara Kedua", kind: "text", placeholder: "Resepsi Pernikahan" },
      {
        key: "name_order",
        label: "Urutan Nama Mempelai",
        kind: "select",
        options: [
          { value: "bride-first", label: "Wanita & Pria" },
          { value: "groom-first", label: "Pria & Wanita" },
        ],
      },
      OPENING_VIDEO_FIELD,
    ],
  },
};

/**
 * Private custom client template variants (excluded from the 17-item public sales catalog,
 * but natively recognized by the Adaptive Editor and Canva-like Visual Photo Editor).
 */
export const CUSTOM_TEMPLATE_VARIANT_CAPABILITIES: Record<string, TemplateCapability> = {
  "majestic-minang-slide": {
    slug: "majestic-minang-slide",
    displayName: "Majestic Minang (Slide Edition)",
    category: "spesial",
    engineFamily: "cultural-special",
    isCustomVariant: true,
    publicCatalogListed: false,
    baseTemplateSlug: "majestic-minang",
    mediaSlots: {
      cover: true,
      profile: false,
      bridePhoto: true,
      groomPhoto: true,
      storyImage: false,
      gallery: { enabled: true, recommendedMin: 5, recommendedMax: 20 },
      music: { enabled: true, defaultPath: "/media/majestic-minang/minang-baralek-gadang.mp3" },
      openingVideo: {
        supported: true,
        defaultPath: "/media/majestic-minang/opening-web-720p.mp4",
        allowCustomOverride: true,
      },
    },
    sections: {
      couple: true,
      quote: true,
      story: false,
      events: true,
      gallery: true,
      gift: true,
      rsvp: true,
      closing: true,
      vendors: false,
      liveStream: false,
    },
    features: {
      multiBankAccounts: true,
      shippingGiftAddress: false,
      coupleInstagram: true,
      dualEventVenues: true,
      customEventLabels: true,
      coupleOrderSwitch: false,
      photoFocalPositions: true,
      hideCoverPhotoOption: false,
      portraitNamesOnlyOption: false,
      galleryLayoutVariants: true,
      interactivePixelWorld: false,
      storyAsEpisodes: false,
    },
    overrideFields: [
      { key: "monogram_initials", label: "Inisial Monogram (2 Huruf)", kind: "text", placeholder: "DF" },
      { key: "cover_date_summary", label: "Ringkasan Tanggal Cover", kind: "text", placeholder: "25 - 26 Desember 2026" },
      { key: "robots_noindex", label: "Sembunyikan dari Mesin Pencari (noindex)", kind: "boolean" },
      ...INSTAGRAM_FIELDS,
      ...DUAL_VENUE_FIELDS,
      { key: "akad_date_label", label: "Label Tanggal Akad", kind: "text" },
      { key: "reception_date_label", label: "Label Tanggal Resepsi", kind: "text" },
      { key: "cover_photo_position", label: "Titik Fokus Foto Desktop Showcase", kind: "text", placeholder: "50% 24%" },
      { key: "bride_photo_position", label: "Titik Fokus Foto Mempelai Wanita", kind: "text", placeholder: "50% 18%" },
      { key: "groom_photo_position", label: "Titik Fokus Foto Mempelai Pria", kind: "text", placeholder: "50% 18%" },
      OPENING_VIDEO_FIELD,
    ],
  },
};

export const REGISTERED_TEMPLATE_SLUGS = Object.keys(TEMPLATE_CAPABILITIES);
export const CUSTOM_VARIANT_TEMPLATE_SLUGS = Object.keys(CUSTOM_TEMPLATE_VARIANT_CAPABILITIES);

export function getTemplateCapabilities(slug: string): TemplateCapability {
  return (
    TEMPLATE_CAPABILITIES[slug] ??
    CUSTOM_TEMPLATE_VARIANT_CAPABILITIES[slug] ??
    TEMPLATE_CAPABILITIES["greeny-flowers"]
  );
}

export function resolveEffectiveTemplateCapabilities(
  templateSlug: string,
  themeOverrides?: Record<string, unknown> | null,
): TemplateCapability {
  const rawVariant =
    typeof themeOverrides?.template_variant === "string"
      ? themeOverrides.template_variant
      : typeof themeOverrides?.custom_template_variant === "string"
        ? themeOverrides.custom_template_variant
        : "";
  const variant = rawVariant.trim();
  if (variant && CUSTOM_TEMPLATE_VARIANT_CAPABILITIES[variant]) {
    return CUSTOM_TEMPLATE_VARIANT_CAPABILITIES[variant];
  }
  return getTemplateCapabilities(templateSlug);
}

export function listTemplateCapabilities(options?: { includeCustomVariants?: boolean }): TemplateCapability[] {
  const base = Object.values(TEMPLATE_CAPABILITIES);
  return options?.includeCustomVariants
    ? [...base, ...Object.values(CUSTOM_TEMPLATE_VARIANT_CAPABILITIES)]
    : base;
}

export function getSupportedMediaSlots(
  slug: string,
  themeOverrides?: Record<string, unknown> | null,
): MediaSlotId[] {
  const cap = resolveEffectiveTemplateCapabilities(slug, themeOverrides);
  const slots: MediaSlotId[] = [];
  if (cap.mediaSlots.cover) slots.push("cover");
  if (cap.mediaSlots.profile) slots.push("profile");
  if (cap.mediaSlots.bridePhoto) slots.push("bride_photo");
  if (cap.mediaSlots.groomPhoto) slots.push("groom_photo");
  if (cap.mediaSlots.storyImage) slots.push("story_image");
  if (cap.mediaSlots.gallery.enabled) slots.push("gallery");
  if (cap.mediaSlots.music.enabled) slots.push("music");
  if (cap.mediaSlots.openingVideo.supported) slots.push("opening_video");
  return slots;
}
