export const DEFAULT_R2_BUCKET_NAME = "indifdigital-media";
export const DEFAULT_R2_PRIVATE_BUCKET_NAME = "indifdigital-media-private";
export const DEFAULT_R2_PUBLIC_BASE_URL = "https://assets.indifdigital.my.id";

export type R2ServerConfig = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  privateBucketName: string;
  publicBaseUrl: string;
  endpoint: string;
};

function normalizeBaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("R2_PUBLIC_BASE_URL harus menggunakan http:// atau https://");
  }

  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\/+$/, "");
}

/**
 * Returns the public (non-secret) Cloudflare R2 base URL if enabled.
 * Returns null when R2 media routing is disabled (e.g. local fallback / rollback).
 */
export function getR2PublicBaseUrl(): string | null {
  if (process.env.NEXT_PUBLIC_MEDIA_R2_DISABLED === "true" || process.env.MEDIA_R2_DISABLED === "true") {
    return null;
  }

  return normalizeBaseUrl(
    process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL ||
      process.env.R2_PUBLIC_BASE_URL ||
      process.env.NEXT_PUBLIC_MEDIA_BASE_URL,
  );
}

/**
 * Server-only Cloudflare R2 credentials & endpoint configuration.
 * Never call from browser/client components.
 */
export function getR2ServerConfig(): R2ServerConfig {
  if (typeof window !== "undefined") {
    throw new Error("getR2ServerConfig() hanya boleh dipanggil di sisi server.");
  }

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || DEFAULT_R2_BUCKET_NAME;
  const privateBucketName =
    process.env.R2_PRIVATE_BUCKET_NAME?.trim() || DEFAULT_R2_PRIVATE_BUCKET_NAME;
  const publicBaseUrl =
    normalizeBaseUrl(process.env.R2_PUBLIC_BASE_URL) || DEFAULT_R2_PUBLIC_BASE_URL;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Konfigurasi server Cloudflare R2 belum lengkap (wajib set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY di environment server).",
    );
  }

  // Production ALWAYS enforces the official Cloudflare R2 account endpoint.
  // Local loopback R2_ENDPOINT overrides are strictly restricted to non-production sandboxes.
  const rawEndpointOverride = process.env.R2_ENDPOINT?.trim();
  const safeSandboxEndpoint =
    process.env.NODE_ENV !== "production" &&
    rawEndpointOverride &&
    /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(rawEndpointOverride)
      ? rawEndpointOverride.replace(/\/+$/, "")
      : null;

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    privateBucketName,
    publicBaseUrl,
    endpoint: safeSandboxEndpoint ?? `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

export function isR2ServerConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim(),
  );
}
