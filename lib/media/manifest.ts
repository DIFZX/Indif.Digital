import rawManifest from "../../data/r2-media-manifest.json" with { type: "json" };

export type MediaAssetCategory =
  | "PROTECTED_PRODUCTION"
  | "SHARED_PROTECTED"
  | "MIGRATABLE_TEMPLATE"
  | "MIGRATABLE_GENERAL"
  | "FUTURE_R2_ONLY"
  | "UNKNOWN";

export type R2ManifestEntry = {
  r2Key: string;
  category: "MIGRATABLE_TEMPLATE" | "MIGRATABLE_GENERAL";
  contentType: string;
  bytes: number;
  sha256: string;
};

type RawR2Manifest = {
  version: number;
  generatedAt: string;
  bucket: string;
  publicBaseUrl: string;
  totalFiles: number;
  totalBytes: number;
  entries: Record<string, R2ManifestEntry>;
};

export const R2_MEDIA_MANIFEST = rawManifest as RawR2Manifest;

/**
 * Hard-protected local path prefixes for active production client invitations,
 * shared template dependencies used by active production clients, and legacy assets.
 *
 * Assets matching any of these prefixes MUST NEVER be rewritten to R2 by resolveMediaUrl().
 */
export const PROTECTED_LOCAL_PREFIXES = [
  "/media/client/",
  "/media/invitations/james-dan-dina/",
  "/media/invitations/sari-dan-andi/",
  "/media/invitations/putri-dan-al/",
  "/media/invitations/intan-dan-difa/",
  "/media/brand/",
  "/media/blue-garden-v2/",
  "/media/java-vibes/",
  "/media/mustard-black/",
  "/media/elegant/",
] as const;

/**
 * Locked production customer slugs and Cloudflare R2 prefixes that MUST NEVER
 * be overwritten, deleted, or modified without explicit owner approval.
 */
export const PROTECTED_PRODUCTION_CLIENT_SLUGS = [
  "nisa-dan-catur",
  "james-dan-dina",
  "sari-dan-andi",
  "putri-dan-al",
  "tania-dan-idil",
] as const;

export const PROTECTED_R2_CLIENT_PREFIXES = [
  "clients/tania-dan-idil/",
] as const;

export function isProtectedR2Key(r2Key: string): boolean {
  const normalized = r2Key.replace(/^r2:\/\//, "").replace(/^\/+/, "");
  return PROTECTED_R2_CLIENT_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/**
 * Specific shared fallback files inside otherwise migratable template folders
 * that are referenced by active production client template components (e.g. blue-garden-v2).
 */
export const PROTECTED_LOCAL_EXACT_PATHS = new Set<string>([
  "/media/sunda-vibes/1.jpg",
  "/media/sunda-vibes/2.jpg",
  "/media/sunda-vibes/3.jpg",
  "/media/sunda-vibes/4.jpg",
  "/media/sunda-vibes/5.jpg",
  "/media/sunda-vibes/The Bride.jpg",
  "/media/sunda-vibes/The Groom.jpg",
]);

export function isProtectedLocalPath(localPath: string): boolean {
  const normalized = localPath.startsWith("/") ? localPath : `/${localPath}`;
  if (PROTECTED_LOCAL_EXACT_PATHS.has(normalized)) return true;
  return PROTECTED_LOCAL_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function getR2ManifestEntry(localPath: string): R2ManifestEntry | null {
  const normalized = localPath.startsWith("/") ? localPath : `/${localPath}`;
  if (isProtectedLocalPath(normalized)) return null;
  return R2_MEDIA_MANIFEST.entries[normalized] ?? null;
}

export function getR2ManifestStats() {
  return {
    totalFiles: R2_MEDIA_MANIFEST.totalFiles,
    totalBytes: R2_MEDIA_MANIFEST.totalBytes,
    bucket: R2_MEDIA_MANIFEST.bucket,
    publicBaseUrl: R2_MEDIA_MANIFEST.publicBaseUrl,
  };
}
