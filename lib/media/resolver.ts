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

const SAFE_EXTERNAL_URL_PATTERN = /^(?:https?:\/\/|blob:|data:image\/(?:png|jpe?g|webp|gif|avif);base64,)/i;
const UNSAFE_SCHEME_PATTERN = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

export function isExternalUrl(value: string): boolean {
  return SAFE_EXTERNAL_URL_PATTERN.test(value.trim());
}

export function isRemoteMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Resolves a media path deterministically while enforcing production protection:
 * 1. Explicit public R2 URIs (`r2://clients/...`, `r2://templates/...`, `r2://catalog/...`) -> Cloudflare R2 public URL.
 *    Private `r2://drafts/...` URIs are NEVER mapped to public CDN URLs.
 * 2. Safe external URLs (`https://...`, `http://...`, `blob:`, raster `data:image/*`) -> returned as-is;
 *    dangerous schemes (`javascript:`, `vbscript:`, `data:text/html`, `data:image/svg+xml`) are rejected.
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
    if (key.toLowerCase().startsWith("drafts/")) return "";
    return buildPublicObjectUrl(activeBaseUrl || DEFAULT_R2_PUBLIC_BASE_URL, key);
  }
  if (trimmedPath.startsWith(R2_PATH_PREFIX)) {
    const key = sanitizeObjectKey(trimmedPath.slice(R2_PATH_PREFIX.length));
    if (key.toLowerCase().startsWith("drafts/")) return "";
    return buildPublicObjectUrl(activeBaseUrl || DEFAULT_R2_PUBLIC_BASE_URL, key);
  }

  // 2. External URLs: only safe schemes allowed; reject javascript:/data:text/html/protocol-relative URLs
  if (isExternalUrl(trimmedPath)) {
    return trimmedPath;
  }
  if (UNSAFE_SCHEME_PATTERN.test(trimmedPath)) {
    return "";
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
