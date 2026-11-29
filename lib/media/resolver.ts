import { DEFAULT_R2_PUBLIC_BASE_URL, getR2PublicBaseUrl } from "./config";
import { getR2ManifestEntry, isProtectedLocalPath } from "./manifest";

const R2_URI_SCHEME = "r2://";
const R2_PATH_PREFIX = "/r2/";

function sanitizeObjectKey(rawKey: string): string {
  const trimmed = rawKey.trim().replace(/^\/+/, "");
  if (!trimmed || trimmed.split("/").some((segment) => segment === ".." || segment === ".")) {
    throw new Error(`Object key R2 tidak valid: ${rawKey}`);
  }
  return trimmed;
}

function buildPublicObjectUrl(baseUrl: string, objectKey: string): string {
  const encodedKey = objectKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${baseUrl.replace(/\/+$/, "")}/${encodedKey}`;
}

export function isExternalUrl(value: string): boolean {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value);
}

export function isRemoteMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Resolves a media path deterministically while enforcing production protection:
 * 1. Explicit R2 URIs (`r2://<key>` or `/r2/<key>`) for future clients/templates -> Cloudflare R2 public URL.
 * 2. Valid external URLs (`https://...`, `data:`, `blob:`) -> returned as-is.
 * 3. `PROTECTED_PRODUCTION`, `SHARED_PROTECTED`, and `UNKNOWN` local paths -> ALWAYS kept local (`/media/...`).
 * 4. Verified manifest assets (`MIGRATABLE_TEMPLATE` / `MIGRATABLE_GENERAL`) -> Cloudflare R2 when configured,
 *    or automatic local `/media/...` fallback when R2 is disabled (instant rollback).
 */
export function resolveMediaUrl(path: string, baseUrlOverride?: string | null): string;
export function resolveMediaUrl(path: null | undefined, baseUrlOverride?: string | null): null;
export function resolveMediaUrl(path: string | null | undefined, baseUrlOverride?: string | null): string | null;
export function resolveMediaUrl(
  path: string | null | undefined,
  baseUrlOverride?: string | null,
): string | null {
  if (!path) return null;

  const trimmedPath = path.trim();
  if (!trimmedPath) return "";

  const activeBaseUrl = baseUrlOverride !== undefined ? baseUrlOverride : getR2PublicBaseUrl();

  // 1. Future R2-native object keys (`r2://clients/...` or `/r2/clients/...`)
  if (trimmedPath.toLowerCase().startsWith(R2_URI_SCHEME)) {
    const key = sanitizeObjectKey(trimmedPath.slice(R2_URI_SCHEME.length));
    return buildPublicObjectUrl(activeBaseUrl || DEFAULT_R2_PUBLIC_BASE_URL, key);
  }
  if (trimmedPath.startsWith(R2_PATH_PREFIX)) {
    const key = sanitizeObjectKey(trimmedPath.slice(R2_PATH_PREFIX.length));
    return buildPublicObjectUrl(activeBaseUrl || DEFAULT_R2_PUBLIC_BASE_URL, key);
  }

  // 2. External URLs already valid
  if (isExternalUrl(trimmedPath)) {
    return trimmedPath;
  }

  const localPath = trimmedPath.startsWith("/") ? trimmedPath : `/${trimmedPath}`;

  // 3. Hard guard: active production client media & shared production dependencies ALWAYS stay local
  if (isProtectedLocalPath(localPath)) {
    return localPath;
  }

  // 4. Only rewrite paths explicitly registered in the verified R2 migration manifest
  if (!activeBaseUrl) {
    return localPath;
  }

  const entry = getR2ManifestEntry(localPath);
  if (!entry) {
    return localPath;
  }

  return buildPublicObjectUrl(activeBaseUrl, entry.r2Key);
}
