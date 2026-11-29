const LOCAL_MEDIA_PREFIX = "/media/";
const R2_URI_PREFIX = "r2://";
const DEFAULT_R2_PUBLIC_BASE_URL = "https://assets.indifdigital.my.id";

function getMediaBaseUrl() {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim();
  if (!configuredBaseUrl) return null;

  const parsedBaseUrl = new URL(configuredBaseUrl);
  if (parsedBaseUrl.protocol !== "https:" && parsedBaseUrl.protocol !== "http:") {
    throw new Error("NEXT_PUBLIC_MEDIA_BASE_URL harus menggunakan http:// atau https://");
  }

  parsedBaseUrl.search = "";
  parsedBaseUrl.hash = "";
  return parsedBaseUrl.toString().replace(/\/+$/, "");
}

function getR2PublicBaseUrl() {
  const configured =
    process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL?.trim() ||
    process.env.R2_PUBLIC_BASE_URL?.trim() ||
    DEFAULT_R2_PUBLIC_BASE_URL;
  return configured.replace(/\/+$/, "");
}

const MEDIA_BASE_URL = getMediaBaseUrl();
const R2_PUBLIC_BASE_URL = getR2PublicBaseUrl();

export function resolveMediaUrl(path: string): string;
export function resolveMediaUrl(path: null | undefined): null;
export function resolveMediaUrl(path: string | null | undefined): string | null;
export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;

  const trimmedPath = path.trim();
  if (!trimmedPath) return "";

  // Resolve canonical r2:// URIs to public Cloudflare R2 CDN
  if (trimmedPath.startsWith(R2_URI_PREFIX)) {
    const objectKey = trimmedPath.slice(R2_URI_PREFIX.length).replace(/^\/+/, "");
    if (!objectKey || objectKey.includes("..")) return "";
    return `${R2_PUBLIC_BASE_URL}/${objectKey}`;
  }

  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(trimmedPath)) {
    return trimmedPath;
  }

  const localPath = trimmedPath.startsWith("/") ? trimmedPath : `/${trimmedPath}`;
  if (!localPath.startsWith(LOCAL_MEDIA_PREFIX) || !MEDIA_BASE_URL) {
    return localPath;
  }

  return new URL(localPath.slice(1), `${MEDIA_BASE_URL}/`).toString();
}
