import { z } from "zod";
import type { CSSProperties } from "react";

export const MAX_PHOTO_TRANSFORM_ENTRIES = 64;
export const MAX_PHOTO_TRANSFORMS_JSON_BYTES = 32_768;

const FORBIDDEN_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const NAMED_PHOTO_SLOT_IDS = [
  "cover",
  "profile",
  "salam_0",
  "salam_1",
  "salam_2",
  "save_date",
  "bride_photo",
  "groom_photo",
  "story_image",
  "closing_photo",
] as const;

export type NamedPhotoSlotId = (typeof NAMED_PHOTO_SLOT_IDS)[number];

const finiteNumber = (min: number, max: number, label: string) =>
  z
    .number({ error: `${label} wajib berupa angka valid.` })
    .refine((val) => Number.isFinite(val), { message: `${label} tidak boleh NaN atau Infinity.` })
    .min(min, { message: `${label} minimal ${min}.` })
    .max(max, { message: `${label} maksimal ${max}.` });

export const photoCropSchema = z
  .object({
    top: finiteNumber(0, 45, "Crop atas"),
    right: finiteNumber(0, 45, "Crop kanan"),
    bottom: finiteNumber(0, 45, "Crop bawah"),
    left: finiteNumber(0, 45, "Crop kiri"),
  })
  .strict()
  .refine((crop) => crop.top + crop.bottom <= 80, {
    message: "Total crop atas dan bawah tidak boleh melebihi 80%.",
  })
  .refine((crop) => crop.left + crop.right <= 80, {
    message: "Total crop kiri dan kanan tidak boleh melebihi 80%.",
  });

export const photoTransformEntrySchema = z
  .object({
    x: finiteNumber(-100, 100, "Posisi horizontal (X)").default(0),
    y: finiteNumber(-100, 100, "Posisi vertikal (Y)").default(0),
    scale: finiteNumber(0.2, 4, "Skala foto").default(1),
    rotation: finiteNumber(-180, 180, "Rotasi foto").default(0),
    fit: z.enum(["cover", "contain"], { error: "Mode fit wajib cover atau contain." }).default("cover"),
    lockAspectRatio: z.boolean().default(true),
    focalX: finiteNumber(0, 100, "Titik fokus X").default(50),
    focalY: finiteNumber(0, 100, "Titik fokus Y").default(50),
    crop: photoCropSchema.optional(),
    frameScale: finiteNumber(0.75, 1.25, "Skala bingkai").optional(),
    frameOffsetX: finiteNumber(-20, 20, "Posisi bingkai X").optional(),
    frameOffsetY: finiteNumber(-20, 20, "Posisi bingkai Y").optional(),
  })
  .strict();

export type PhotoCropInsets = z.infer<typeof photoCropSchema>;
export type PhotoTransformEntry = z.infer<typeof photoTransformEntrySchema>;
export type PhotoTransformsMap = Record<string, PhotoTransformEntry>;

export const DEFAULT_PHOTO_CROP: PhotoCropInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export const DEFAULT_PHOTO_TRANSFORM: Required<PhotoTransformEntry> = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  fit: "cover",
  lockAspectRatio: true,
  focalX: 50,
  focalY: 50,
  crop: { ...DEFAULT_PHOTO_CROP },
  frameScale: 1,
  frameOffsetX: 0,
  frameOffsetY: 0,
};

const SLOT_KEY_REGEX = /^(?:[a-z0-9_-]{1,48}|gallery::[a-z0-9._/#%-]{3,180})$/i;

export function isValidPhotoSlotKey(slotKey: string): boolean {
  if (!slotKey || FORBIDDEN_PROTO_KEYS.has(slotKey)) return false;
  if (slotKey.includes("..") || slotKey.includes("\\") || /\s/.test(slotKey)) return false;
  return SLOT_KEY_REGEX.test(slotKey);
}

/**
 * Extracts a canonical, tenant-agnostic asset token from raw `r2://...` URIs,
 * `/api/admin/draft-media?key=...` proxy URLs, public R2 CDN URLs, or `/media/...` paths.
 * Ensures gallery item identity stays identical across reordering AND draft->public R2 promotion.
 */
export function extractCanonicalAssetToken(rawUriOrUrl: string): string {
  const trimmed = String(rawUriOrUrl ?? "").trim();
  if (!trimmed) return "";

  let candidate = trimmed;

  if (candidate.includes("/_next/image")) {
    try {
      const parsed = new URL(candidate, "http://localhost");
      const innerUrl = parsed.searchParams.get("url");
      if (innerUrl) {
        return extractCanonicalAssetToken(innerUrl);
      }
    } catch {
      // Keep raw string fallback
    }
  }

  if (candidate.includes("/api/admin/draft-media")) {
    try {
      const parsed = new URL(candidate, "http://localhost");
      const keyParam = parsed.searchParams.get("key");
      if (keyParam) candidate = keyParam;
    } catch {
      // Keep raw string fallback
    }
  } else if (/^https?:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      candidate = parsed.pathname.replace(/^\/+/, "");
    } catch {
      // Keep raw string fallback
    }
  } else if (candidate.startsWith("r2://")) {
    candidate = candidate.slice("r2://".length).replace(/^\/+/, "");
  } else if (candidate.startsWith("/")) {
    candidate = `local/${candidate.replace(/^\/+/, "")}`;
  }

  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // Ignore malformed URI escape
  }

  candidate = candidate.split("?")[0]?.split("#")[0] ?? candidate;

  // Strip `drafts/<slug>/` or `clients/<slug>/` so draft promotion preserves exact identity
  const tenantMatch = candidate.match(/^(?:drafts|clients)\/[^/]+\/(.+)$/i);
  if (tenantMatch && tenantMatch[1]) {
    candidate = tenantMatch[1];
  } else {
    const tplMatch = candidate.match(/^templates\/([^/]+\/.+)$/i);
    if (tplMatch && tplMatch[1]) {
      candidate = `tpl/${tplMatch[1]}`;
    }
  }

  return candidate
    .toLowerCase()
    .replace(/[^a-z0-9._/-]/g, "-")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .slice(0, 150);
}

export function buildStableGallerySlotId(rawUriOrUrl: string, duplicateOccurrence = 0): string {
  const token = extractCanonicalAssetToken(rawUriOrUrl) || "empty";
  return duplicateOccurrence > 0 ? `gallery::${token}#${duplicateOccurrence + 1}` : `gallery::${token}`;
}

export function buildStableGallerySlotIdsForList(uris: readonly string[]): string[] {
  const counts = new Map<string, number>();
  return uris.map((uri) => {
    const token = extractCanonicalAssetToken(uri) || "empty";
    const seen = counts.get(token) ?? 0;
    counts.set(token, seen + 1);
    return buildStableGallerySlotId(uri, seen);
  });
}

function roundTransformNumber(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizePhotoTransformEntry(entry: PhotoTransformEntry): PhotoTransformEntry {
  const normalized: PhotoTransformEntry = {
    x: roundTransformNumber(entry.x),
    y: roundTransformNumber(entry.y),
    scale: roundTransformNumber(entry.scale, 4),
    rotation: roundTransformNumber(entry.rotation, 2),
    fit: entry.fit,
    lockAspectRatio: entry.lockAspectRatio,
    focalX: roundTransformNumber(entry.focalX, 2),
    focalY: roundTransformNumber(entry.focalY, 2),
  };

  if (entry.crop) {
    const crop = {
      top: roundTransformNumber(entry.crop.top, 2),
      right: roundTransformNumber(entry.crop.right, 2),
      bottom: roundTransformNumber(entry.crop.bottom, 2),
      left: roundTransformNumber(entry.crop.left, 2),
    };
    if (crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0) {
      normalized.crop = crop;
    }
  }

  if (entry.frameScale !== undefined && Math.abs(entry.frameScale - 1) > 0.0005) {
    normalized.frameScale = roundTransformNumber(entry.frameScale, 4);
  }
  if (entry.frameOffsetX !== undefined && Math.abs(entry.frameOffsetX) > 0.0005) {
    normalized.frameOffsetX = roundTransformNumber(entry.frameOffsetX, 2);
  }
  if (entry.frameOffsetY !== undefined && Math.abs(entry.frameOffsetY) > 0.0005) {
    normalized.frameOffsetY = roundTransformNumber(entry.frameOffsetY, 2);
  }

  return normalized;
}

export function isIdentityPhotoTransform(entry: PhotoTransformEntry | null | undefined): boolean {
  if (!entry) return true;
  const eps = 0.001;
  const hasCrop =
    entry.crop &&
    (entry.crop.top > eps || entry.crop.right > eps || entry.crop.bottom > eps || entry.crop.left > eps);
  const hasFrame =
    (entry.frameScale !== undefined && Math.abs(entry.frameScale - 1) > eps) ||
    (entry.frameOffsetX !== undefined && Math.abs(entry.frameOffsetX) > eps) ||
    (entry.frameOffsetY !== undefined && Math.abs(entry.frameOffsetY) > eps);

  return (
    Math.abs(entry.x) <= eps &&
    Math.abs(entry.y) <= eps &&
    Math.abs(entry.scale - 1) <= eps &&
    Math.abs(entry.rotation) <= eps &&
    entry.fit === "cover" &&
    Math.abs(entry.focalX - 50) <= eps &&
    Math.abs(entry.focalY - 50) <= eps &&
    !hasCrop &&
    !hasFrame
  );
}

export function validatePhotoTransformsPayload(
  raw: unknown,
): { valid: true; transforms: PhotoTransformsMap } | { valid: false; reason: string } {
  if (raw === null || raw === undefined) {
    return { valid: true, transforms: {} };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, reason: "Field photo_transforms wajib berupa objek map slot foto." };
  }

  let serializedLength = 0;
  try {
    serializedLength = JSON.stringify(raw).length;
  } catch {
    return { valid: false, reason: "Payload photo_transforms tidak dapat diserialisasi." };
  }
  if (serializedLength > MAX_PHOTO_TRANSFORMS_JSON_BYTES) {
    return {
      valid: false,
      reason: `Payload photo_transforms melebihi batas ukuran (${MAX_PHOTO_TRANSFORMS_JSON_BYTES} byte).`,
    };
  }

  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_PHOTO_TRANSFORM_ENTRIES) {
    return {
      valid: false,
      reason: `Jumlah slot photo_transforms melebihi batas maksimum (${MAX_PHOTO_TRANSFORM_ENTRIES} foto).`,
    };
  }

  const out: PhotoTransformsMap = {};
  for (const [slotKey, rawEntry] of entries) {
    if (!isValidPhotoSlotKey(slotKey)) {
      return { valid: false, reason: `Identifier slot foto "${slotKey.slice(0, 48)}" tidak valid.` };
    }
    if (rawEntry === null || rawEntry === undefined) continue;
    if (typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
      return { valid: false, reason: `Data transformasi pada slot "${slotKey}" wajib berupa objek.` };
    }

    // Explicitly reject raw NaN / Infinity before coercion or default resolution
    for (const [propName, propVal] of Object.entries(rawEntry as Record<string, unknown>)) {
      if (typeof propVal === "number" && !Number.isFinite(propVal)) {
        return { valid: false, reason: `Nilai "${propName}" pada slot "${slotKey}" tidak boleh NaN atau Infinity.` };
      }
      if (propName === "crop" && propVal && typeof propVal === "object" && !Array.isArray(propVal)) {
        for (const [ck, cv] of Object.entries(propVal as Record<string, unknown>)) {
          if (typeof cv === "number" && !Number.isFinite(cv)) {
            return { valid: false, reason: `Nilai crop "${ck}" pada slot "${slotKey}" tidak boleh NaN atau Infinity.` };
          }
        }
      }
    }

    const parsed = photoTransformEntrySchema.safeParse(rawEntry);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return {
        valid: false,
        reason: `Transformasi foto "${slotKey}" tidak valid: ${firstIssue?.message ?? "nilai di luar batas aman."}`,
      };
    }

    const normalized = normalizePhotoTransformEntry(parsed.data);
    if (!isIdentityPhotoTransform(normalized)) {
      out[slotKey] = normalized;
    }
  }

  return { valid: true, transforms: out };
}

export function readPhotoTransformsFromOverrides(
  themeOverrides: Record<string, unknown> | undefined | null,
): PhotoTransformsMap {
  if (!themeOverrides || typeof themeOverrides !== "object") return {};
  const raw = themeOverrides.photo_transforms;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const validated = validatePhotoTransformsPayload(raw);
  return validated.valid ? validated.transforms : {};
}

export function rewritePhotoTransformsOnPublish(
  transforms: PhotoTransformsMap,
  promotedUriMap: ReadonlyMap<string, string>,
): PhotoTransformsMap {
  if (!transforms || Object.keys(transforms).length === 0) return {};
  const remappedKeyMap = new Map<string, string>();
  for (const [draftUri, pubUri] of promotedUriMap.entries()) {
    remappedKeyMap.set(buildStableGallerySlotId(draftUri), buildStableGallerySlotId(pubUri));
  }

  const out: PhotoTransformsMap = {};
  for (const [key, entry] of Object.entries(transforms)) {
    const hashIdx = key.indexOf("#");
    const baseKey = hashIdx >= 0 ? key.slice(0, hashIdx) : key;
    const occSuffix = hashIdx >= 0 ? key.slice(hashIdx) : "";
    const mappedBase = remappedKeyMap.get(baseKey);
    const nextKey = mappedBase ? `${mappedBase}${occSuffix}` : key;
    out[nextKey] = entry;
  }
  return out;
}

export function resolvePhotoImageTransformStyle(
  entry: PhotoTransformEntry | undefined | null,
): CSSProperties | undefined {
  if (!entry || isIdentityPhotoTransform(entry)) return undefined;

  const style: CSSProperties = {
    objectFit: entry.fit,
    objectPosition: `${entry.focalX}% ${entry.focalY}%`,
    transformOrigin: `${entry.focalX}% ${entry.focalY}%`,
    transform: `translate3d(${entry.x}%, ${entry.y}%, 0) scale(${entry.scale}) rotate(${entry.rotation}deg)`,
    willChange: "transform",
  };

  if (
    entry.crop &&
    (entry.crop.top > 0 || entry.crop.right > 0 || entry.crop.bottom > 0 || entry.crop.left > 0)
  ) {
    style.clipPath = `inset(${entry.crop.top}% ${entry.crop.right}% ${entry.crop.bottom}% ${entry.crop.left}%)`;
  }

  return style;
}

export function resolvePhotoFrameTransformStyle(
  entry: PhotoTransformEntry | undefined | null,
  supportsFrameEdit: boolean,
): CSSProperties | undefined {
  if (!supportsFrameEdit || !entry) return undefined;
  const scale = entry.frameScale ?? 1;
  const ox = entry.frameOffsetX ?? 0;
  const oy = entry.frameOffsetY ?? 0;
  if (Math.abs(scale - 1) <= 0.001 && Math.abs(ox) <= 0.001 && Math.abs(oy) <= 0.001) {
    return undefined;
  }
  return {
    transform: `translate3d(${ox}%, ${oy}%, 0) scale(${scale})`,
    transformOrigin: "center center",
  };
}
