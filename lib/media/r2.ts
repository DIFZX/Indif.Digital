import crypto from "node:crypto";
import path from "node:path";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2ServerConfig, type R2ServerConfig } from "./config";

export type ClientMediaKind = "photos" | "audio" | "video";

export type UploadMediaInput = {
  key: string;
  body: Buffer | Uint8Array;
  contentType: string;
  cacheControl?: string;
  metadata?: Record<string, string>;
  skipIfSameSha256?: boolean;
};

export type UploadMediaResult = {
  key: string;
  publicUrl: string;
  r2Uri: string;
  bytes: number;
  sha256: string;
  contentType: string;
  skipped: boolean;
  etag: string | null;
};

const ALLOWED_MIME_TYPES = new Set([
  "image/webp",
  "image/jpeg",
  "image/png",
  "image/avif",
  "image/svg+xml",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/mp4",
  "audio/ogg",
  "font/woff2",
  "font/ttf",
]);

const DEFAULT_IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let cachedClient: { key: string; client: S3Client } | null = null;

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("lib/media/r2.ts hanya boleh dijalankan di sisi server.");
  }
}

export function createR2Client(config: R2ServerConfig = getR2ServerConfig()): S3Client {
  assertServerOnly();
  const cacheKey = `${config.accountId}:${config.accessKeyId}:${config.bucketName}`;
  if (cachedClient && cachedClient.key === cacheKey) {
    return cachedClient.client;
  }

  const client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  cachedClient = { key: cacheKey, client };
  return client;
}

export function sanitizeSlug(slug: string): string {
  const cleaned = slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(cleaned) || cleaned.length > 80) {
    throw new Error(`Slug tidak valid untuk object key R2: "${slug}"`);
  }
  return cleaned;
}

export function sanitizeFilename(filename: string, versionTag?: string): string {
  const rawExt = path.extname(filename);
  const ext = rawExt.toLowerCase();
  const base = path.basename(filename, rawExt);
  const cleanBase = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  const safeBase = cleanBase || "asset";
  const suffix = versionTag ? `-${versionTag.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12)}` : "";
  return `${safeBase}${suffix}${ext}`;
}

export function assertSafeObjectKey(key: string): string {
  const normalized = key.trim().replace(/^\/+/, "");
  if (!normalized || normalized.split("/").some((part) => part === ".." || part === "." || part === "")) {
    throw new Error(`Object key R2 tidak valid: "${key}"`);
  }
  return normalized;
}

/**
 * Builds an isolated, cache-busting object key for future client invitations:
 * `clients/<customer-slug>/<photos|audio|video>/<filename>-<shortHash>.<ext>`
 */
export function buildClientMediaKey(
  customerSlug: string,
  kind: ClientMediaKind,
  filename: string,
  versionTag?: string,
): string {
  const safeSlug = sanitizeSlug(customerSlug);
  const safeFile = sanitizeFilename(filename, versionTag);
  return assertSafeObjectKey(`clients/${safeSlug}/${kind}/${safeFile}`);
}

/**
 * Builds an organized object key for new templates:
 * `templates/<template-slug>/<subdir>/<filename>`
 */
export function buildTemplateMediaKey(
  templateSlug: string,
  filename: string,
  subdir?: string,
  versionTag?: string,
): string {
  const safeSlug = sanitizeSlug(templateSlug);
  const safeFile = sanitizeFilename(filename, versionTag);
  if (!subdir) return assertSafeObjectKey(`templates/${safeSlug}/${safeFile}`);
  const safeSubdir = subdir
    .split("/")
    .filter(Boolean)
    .map((segment) => sanitizeSlug(segment))
    .join("/");
  return assertSafeObjectKey(`templates/${safeSlug}/${safeSubdir}/${safeFile}`);
}

export function getPublicUrlForKey(key: string, config: R2ServerConfig = getR2ServerConfig()): string {
  const safeKey = assertSafeObjectKey(key);
  const encoded = safeKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${config.publicBaseUrl}/${encoded}`;
}

export async function headMediaObject(key: string, config: R2ServerConfig = getR2ServerConfig()) {
  assertServerOnly();
  const safeKey = assertSafeObjectKey(key);
  const client = createR2Client(config);
  try {
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: config.bucketName,
        Key: safeKey,
      }),
    );
    return {
      exists: true as const,
      bytes: res.ContentLength ?? 0,
      contentType: res.ContentType ?? null,
      cacheControl: res.CacheControl ?? null,
      etag: res.ETag?.replaceAll('"', "") ?? null,
      sha256: res.Metadata?.sha256 ?? null,
    };
  } catch (error: unknown) {
    const status =
      typeof error === "object" && error !== null && "$metadata" in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;
    if (status === 404) {
      return { exists: false as const };
    }
    throw error;
  }
}

export async function uploadMediaObject(
  input: UploadMediaInput,
  config: R2ServerConfig = getR2ServerConfig(),
): Promise<UploadMediaResult> {
  assertServerOnly();
  const safeKey = assertSafeObjectKey(input.key);
  if (!ALLOWED_MIME_TYPES.has(input.contentType)) {
    throw new Error(`Content-Type tidak diizinkan untuk upload R2: ${input.contentType}`);
  }

  const sha256 = crypto.createHash("sha256").update(input.body).digest("hex");
  const bytes = input.body.byteLength;

  if (input.skipIfSameSha256) {
    const existing = await headMediaObject(safeKey, config);
    if (existing.exists && existing.bytes === bytes && existing.sha256 === sha256) {
      return {
        key: safeKey,
        publicUrl: getPublicUrlForKey(safeKey, config),
        r2Uri: `r2://${safeKey}`,
        bytes,
        sha256,
        contentType: input.contentType,
        skipped: true,
        etag: existing.etag,
      };
    }
  }

  const client = createR2Client(config);
  const res = await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: safeKey,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: input.cacheControl ?? DEFAULT_IMMUTABLE_CACHE,
      Metadata: {
        ...input.metadata,
        sha256,
      },
    }),
  );

  return {
    key: safeKey,
    publicUrl: getPublicUrlForKey(safeKey, config),
    r2Uri: `r2://${safeKey}`,
    bytes,
    sha256,
    contentType: input.contentType,
    skipped: false,
    etag: res.ETag?.replaceAll('"', "") ?? null,
  };
}

/**
 * Deletes an object ONLY if it resides inside the explicitly allowed tenant/scope prefix.
 * Designed for future Admin Dashboard media replacement without cross-customer risk.
 */
export async function deleteMediaObject(
  key: string,
  requiredPrefix: string,
  config: R2ServerConfig = getR2ServerConfig(),
): Promise<void> {
  assertServerOnly();
  const safeKey = assertSafeObjectKey(key);
  const safePrefix = assertSafeObjectKey(requiredPrefix);
  if (!safeKey.startsWith(`${safePrefix}/`)) {
    throw new Error(`Akses hapus ditolak: key "${safeKey}" berada di luar prefix "${safePrefix}/".`);
  }

  const client = createR2Client(config);
  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucketName,
      Key: safeKey,
    }),
  );
}

export async function listMediaObjectsByPrefix(
  prefix: string,
  maxKeys = 100,
  config: R2ServerConfig = getR2ServerConfig(),
) {
  assertServerOnly();
  const safePrefix = assertSafeObjectKey(prefix);
  const client = createR2Client(config);
  const res = await client.send(
    new ListObjectsV2Command({
      Bucket: config.bucketName,
      Prefix: safePrefix,
      MaxKeys: Math.min(Math.max(1, maxKeys), 1000),
    }),
  );
  return (res.Contents ?? []).map((item) => ({
    key: item.Key ?? "",
    bytes: item.Size ?? 0,
    lastModified: item.LastModified?.toISOString() ?? null,
    etag: item.ETag?.replaceAll('"', "") ?? null,
  }));
}

/**
 * Generates a short-lived presigned PUT URL for future Admin Dashboard direct browser-to-R2 uploads.
 * Public invitation rendering NEVER uses signed URLs; only authenticated admin uploads use this.
 */
export async function createPresignedUploadUrl(
  params: {
    customerSlug: string;
    kind: ClientMediaKind;
    filename: string;
    contentType: string;
    expiresInSeconds?: number;
  },
  config: R2ServerConfig = getR2ServerConfig(),
) {
  assertServerOnly();
  if (!ALLOWED_MIME_TYPES.has(params.contentType)) {
    throw new Error(`Content-Type tidak diizinkan untuk upload: ${params.contentType}`);
  }

  const versionTag = crypto.randomBytes(4).toString("hex");
  const key = buildClientMediaKey(params.customerSlug, params.kind, params.filename, versionTag);
  const client = createR2Client(config);
  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    ContentType: params.contentType,
    CacheControl: DEFAULT_IMMUTABLE_CACHE,
  });

  const expiresIn = Math.min(Math.max(60, params.expiresInSeconds ?? 300), 900);
  const uploadUrl = await getSignedUrl(client, command, { expiresIn });

  return {
    key,
    r2Uri: `r2://${key}`,
    publicUrl: getPublicUrlForKey(key, config),
    uploadUrl,
    expiresIn,
    headers: {
      "Content-Type": params.contentType,
      "Cache-Control": DEFAULT_IMMUTABLE_CACHE,
    },
  };
}
