import {
  isLegacyProtectedSlug,
  isPermanentLegacySlug,
  isReservedNewInvitationSlug,
} from "@/lib/invitation-rules";
import type { MediaSlotId } from "@/lib/template-capabilities";

export type ManagedMediaKind = "photos" | "audio" | "video";

export const MEDIA_SLOT_TO_KIND: Record<MediaSlotId, ManagedMediaKind> = {
  cover: "photos",
  profile: "photos",
  bride_photo: "photos",
  groom_photo: "photos",
  story_image: "photos",
  gallery: "photos",
  music: "audio",
  opening_video: "video",
};

export const MEDIA_LIMITS: Record<
  ManagedMediaKind,
  {
    maxBytes: number;
    label: string;
    allowedMimes: readonly string[];
    allowedExtensions: readonly string[];
  }
> = {
  photos: {
    maxBytes: 5 * 1024 * 1024, // 5 MB
    label: "Foto",
    allowedMimes: ["image/webp", "image/jpeg", "image/png"],
    allowedExtensions: [".webp", ".jpg", ".jpeg", ".png"],
  },
  audio: {
    maxBytes: 10 * 1024 * 1024, // 10 MB
    label: "Musik",
    allowedMimes: ["audio/mpeg", "audio/mp4", "audio/ogg"],
    allowedExtensions: [".mp3", ".m4a", ".ogg"],
  },
  video: {
    maxBytes: 25 * 1024 * 1024, // 25 MB
    label: "Video",
    allowedMimes: ["video/mp4"],
    allowedExtensions: [".mp4"],
  },
};

const EXTENSION_MIME_MAP: Record<string, readonly string[]> = {
  ".webp": ["image/webp"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".mp3": ["audio/mpeg"],
  ".m4a": ["audio/mp4"],
  ".ogg": ["audio/ogg"],
  ".mp4": ["video/mp4"],
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidMediaSlot(value: unknown): value is MediaSlotId {
  return typeof value === "string" && value in MEDIA_SLOT_TO_KIND;
}

export function getExtensionLower(filename: string): string {
  const idx = filename.lastIndexOf(".");
  if (idx <= 0 || idx === filename.length - 1) return "";
  return filename.slice(idx).toLowerCase();
}

export function validateTenantMediaSlug(
  slug: string,
  options?: { allowTestPrefix?: boolean; allowConvertedPutriAl?: boolean },
): { valid: boolean; normalized: string; reason?: string } {
  const normalized = slug.trim().toLowerCase();
  if (!normalized || normalized.length < 3 || normalized.length > 80 || !SLUG_PATTERN.test(normalized)) {
    return { valid: false, normalized, reason: "Slug pelanggan tidak valid untuk namespace media R2." };
  }
  if (isPermanentLegacySlug(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Undangan production lama ini terkunci permanen dan tidak boleh dimodifikasi medianya.",
    };
  }
  if (normalized === "putri-dan-al" && options?.allowConvertedPutriAl) {
    return { valid: true, normalized };
  }
  if (isLegacyProtectedSlug(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Undangan production lama terkunci permanen dan tidak boleh dimodifikasi medianya.",
    };
  }
  if (options?.allowTestPrefix && normalized.startsWith("qa-test-")) {
    return { valid: true, normalized };
  }
  if (isReservedNewInvitationSlug(normalized)) {
    return { valid: false, normalized, reason: "Slug ini dicadangkan oleh sistem atau demo katalog." };
  }
  return { valid: true, normalized };
}

export function validateUploadMetadata(input: {
  kind: ManagedMediaKind;
  slot: MediaSlotId;
  filename: string;
  contentType: string;
  sizeBytes: number;
}): { valid: boolean; reason?: string } {
  if (MEDIA_SLOT_TO_KIND[input.slot] !== input.kind) {
    return { valid: false, reason: `Slot "${input.slot}" tidak sesuai dengan tipe media "${input.kind}".` };
  }

  const rule = MEDIA_LIMITS[input.kind];
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { valid: false, reason: "Ukuran file tidak valid atau kosong." };
  }
  if (input.sizeBytes > rule.maxBytes) {
    const maxMb = Math.round(rule.maxBytes / (1024 * 1024));
    return {
      valid: false,
      reason: `Ukuran ${rule.label.toLowerCase()} melebihi batas maksimal ${maxMb} MB.`,
    };
  }

  const ext = getExtensionLower(input.filename.trim());
  if (!ext || !rule.allowedExtensions.includes(ext)) {
    return {
      valid: false,
      reason: `Ekstensi file tidak diizinkan untuk ${rule.label.toLowerCase()}. Gunakan: ${rule.allowedExtensions.join(", ")}.`,
    };
  }

  const mime = input.contentType.trim().toLowerCase();
  if (!rule.allowedMimes.includes(mime)) {
    return {
      valid: false,
      reason: `MIME type "${mime}" tidak diizinkan untuk ${rule.label.toLowerCase()}.`,
    };
  }

  const expectedMimes = EXTENSION_MIME_MAP[ext] ?? [];
  if (!expectedMimes.includes(mime)) {
    return {
      valid: false,
      reason: `Ekstensi "${ext}" tidak cocok dengan MIME type "${mime}".`,
    };
  }

  return { valid: true };
}

/**
 * Inspects actual binary file header bytes (magic numbers) to prevent spoofed
 * extensions / MIME types (e.g. HTML, SVG, or script renamed to .webp/.mp4).
 */
export function validateMagicBytes(
  header: Uint8Array,
  expectedMime: string,
): { valid: boolean; detected?: string; reason?: string } {
  const mime = expectedMime.trim().toLowerCase();
  if (header.length < 4) {
    return { valid: false, reason: "Isi file terlalu kecil atau rusak." };
  }

  // Reject HTML / XML / SVG signatures outright
  const asciiPrefix = new TextDecoder("latin1").decode(header.slice(0, Math.min(32, header.length))).trimStart().toLowerCase();
  if (asciiPrefix.startsWith("<svg") || asciiPrefix.startsWith("<?xml") || asciiPrefix.startsWith("<!doctype") || asciiPrefix.startsWith("<html")) {
    return { valid: false, detected: "markup/svg", reason: "Konten SVG/HTML/XML tidak diizinkan." };
  }

  if (mime === "image/webp") {
    const isWebp =
      header.length >= 12 &&
      header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 && // RIFF
      header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50; // WEBP
    return isWebp
      ? { valid: true, detected: "image/webp" }
      : { valid: false, reason: "Signature biner file bukan gambar WebP yang valid." };
  }

  if (mime === "image/jpeg") {
    const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    return isJpeg
      ? { valid: true, detected: "image/jpeg" }
      : { valid: false, reason: "Signature biner file bukan gambar JPEG yang valid." };
  }

  if (mime === "image/png") {
    const isPng =
      header.length >= 8 &&
      header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47 &&
      header[4] === 0x0d && header[5] === 0x0a && header[6] === 0x1a && header[7] === 0x0a;
    return isPng
      ? { valid: true, detected: "image/png" }
      : { valid: false, reason: "Signature biner file bukan gambar PNG yang valid." };
  }

  if (mime === "audio/mpeg") {
    const isId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33; // ID3
    const isMpegFrame = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
    return isId3 || isMpegFrame
      ? { valid: true, detected: "audio/mpeg" }
      : { valid: false, reason: "Signature biner file bukan audio MP3 yang valid." };
  }

  if (mime === "audio/ogg") {
    const isOgg =
      header[0] === 0x4f && header[1] === 0x67 && header[2] === 0x67 && header[3] === 0x53; // OggS
    return isOgg
      ? { valid: true, detected: "audio/ogg" }
      : { valid: false, reason: "Signature biner file bukan audio OGG yang valid." };
  }

  if (mime === "video/mp4" || mime === "audio/mp4") {
    const isFtyp =
      header.length >= 8 &&
      header[4] === 0x66 && header[5] === 0x74 && header[6] === 0x79 && header[7] === 0x70; // ftyp
    return isFtyp
      ? { valid: true, detected: mime }
      : { valid: false, reason: "Signature biner file bukan container MP4/M4A (ISO BMFF) yang valid." };
  }

  return { valid: false, reason: `Validasi biner tidak mendukung MIME "${mime}".` };
}

export function extractMediaUrisFromRecord(record: Record<string, unknown> | null | undefined): Set<string> {
  const uris = new Set<string>();
  if (!record || typeof record !== "object") return uris;

  const singleFields = [
    "cover_path",
    "profile_path",
    "bride_photo_path",
    "groom_photo_path",
    "story_image_path",
    "music_path",
  ];
  for (const field of singleFields) {
    const val = record[field];
    if (typeof val === "string" && val.trim()) uris.add(val.trim());
  }

  if (Array.isArray(record.gallery_paths)) {
    for (const item of record.gallery_paths) {
      if (typeof item === "string" && item.trim()) uris.add(item.trim());
    }
  }

  const overrides = record.theme_overrides;
  if (overrides && typeof overrides === "object") {
    for (const key of [
      "opening_video_path",
      "opening_video_mp4",
      "opening_video_webm",
      "opening_poster_path",
      "save_date_photo",
      "og_image_path",
      "closing_photo_path",
      "cover_photo_path",
    ]) {
      const val = (overrides as Record<string, unknown>)[key];
      if (typeof val === "string" && val.trim()) uris.add(val.trim());
    }
    const salamPhotos = (overrides as Record<string, unknown>).salam_photo_paths;
    if (Array.isArray(salamPhotos)) {
      for (const item of salamPhotos) {
        if (typeof item === "string" && item.trim()) uris.add(item.trim());
      }
    }
    const bankLogos = (overrides as Record<string, unknown>).bank_logos;
    if (bankLogos && typeof bankLogos === "object" && !Array.isArray(bankLogos)) {
      for (const item of Object.values(bankLogos as Record<string, unknown>)) {
        if (typeof item === "string" && item.trim()) uris.add(item.trim());
      }
    }
    const gallerySets = (overrides as Record<string, unknown>).gallery_sets;
    if (gallerySets && typeof gallerySets === "object" && !Array.isArray(gallerySets)) {
      for (const setItems of Object.values(gallerySets as Record<string, unknown>)) {
        if (Array.isArray(setItems)) {
          for (const item of setItems) {
            if (typeof item === "string" && item.trim()) uris.add(item.trim());
          }
        }
      }
    }
  }

  const workingDraft = record.working_draft;
  if (workingDraft && typeof workingDraft === "object" && !Array.isArray(workingDraft)) {
    for (const nested of extractMediaUrisFromRecord(workingDraft as Record<string, unknown>)) {
      uris.add(nested);
    }
  }

  return uris;
}

/**
 * Checks whether an R2 key (in `r2://<key>` or raw `<key>` form) is currently
 * referenced by an active invitation OR any stored revision rollback snapshot.
 */
export function findMediaAssetReferences(params: {
  r2Key: string;
  invitationRow: Record<string, unknown> | null;
  revisionSnapshots: Array<{ revision_number: number; snapshot: Record<string, unknown> }>;
}): {
  referencedByActiveInvitation: boolean;
  referencedByRevisions: number[];
  canDelete: boolean;
} {
  const targetUri = params.r2Key.startsWith("r2://") ? params.r2Key : `r2://${params.r2Key}`;
  const activeUris = extractMediaUrisFromRecord(params.invitationRow);
  const referencedByActiveInvitation = activeUris.has(targetUri) || activeUris.has(params.r2Key);

  const referencedByRevisions: number[] = [];
  for (const rev of params.revisionSnapshots) {
    const snapUris = extractMediaUrisFromRecord(rev.snapshot);
    if (snapUris.has(targetUri) || snapUris.has(params.r2Key)) {
      referencedByRevisions.push(rev.revision_number);
    }
  }

  return {
    referencedByActiveInvitation,
    referencedByRevisions,
    canDelete: !referencedByActiveInvitation && referencedByRevisions.length === 0,
  };
}
