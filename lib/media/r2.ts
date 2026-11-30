import crypto from "node:crypto";
import path from "node:path";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2ServerConfig, type R2ServerConfig } from "./config";
import {
  validateMagicBytes,
  validateTenantMediaSlug,
  validateUploadMetadata,
  type ManagedMediaKind,
} from "./validation";
import type { MediaSlotId } from "@/lib/template-capabilities";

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
  const cacheKey = `${config.accountId}:${config.accessKeyId}:${config.bucketName}:${config.endpoint}`;
  if (cachedClient && cachedClient.key === cacheKey) {
    return cachedClient.client;
  }

  const isLocalSandboxEndpoint =
    process.env.NODE_ENV !== "production" &&
    /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(config.endpoint);

  const client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: isLocalSandboxEndpoint,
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

/**
 * Builds an isolated draft key strictly inside `indifdigital-media-private`:
 * `drafts/<tenant-slug>/<photos|audio|video>/<clean-name>-<rand8>.<ext>`
 */
export function buildPrivateDraftMediaKey(
  tenantSlug: string,
  kind: ManagedMediaKind,
  filename: string,
  versionTag?: string,
  options?: { allowTestPrefix?: boolean; allowConvertedPutriAl?: boolean },
): string {
  const check = validateTenantMediaSlug(tenantSlug, options);
  if (!check.valid) {
    throw new Error(check.reason ?? "Slug pelanggan tidak valid.");
  }
  const tag = versionTag ?? crypto.randomBytes(4).toString("hex");
  const safeFile = sanitizeFilename(filename, tag);
  return assertSafeObjectKey(`drafts/${check.normalized}/${kind}/${safeFile}`);
}

/**
 * Generates a short-lived presigned PUT URL strictly targeting the PRIVATE draft bucket
 * (`indifdigital-media-private`) with locked Content-Type, Content-Length, and no-store cache headers.
 */
export async function createPrivateDraftPresignedPutUrl(
  params: {
    tenantSlug: string;
    slot: MediaSlotId;
    kind: ManagedMediaKind;
    filename: string;
    contentType: string;
    sizeBytes: number;
    expiresInSeconds?: number;
    allowTestPrefix?: boolean;
    allowConvertedPutriAl?: boolean;
  },
  config: R2ServerConfig = getR2ServerConfig(),
) {
  assertServerOnly();
  const metaCheck = validateUploadMetadata({
    kind: params.kind,
    slot: params.slot,
    filename: params.filename,
    contentType: params.contentType,
    sizeBytes: params.sizeBytes,
  });
  if (!metaCheck.valid) {
    throw new Error(metaCheck.reason ?? "Metadata file upload tidak valid.");
  }

  const key = buildPrivateDraftMediaKey(
    params.tenantSlug,
    params.kind,
    params.filename,
    undefined,
    { allowTestPrefix: params.allowTestPrefix, allowConvertedPutriAl: params.allowConvertedPutriAl },
  );

  const client = createR2Client(config);
  // Keep browser presigned PUT headers minimal (`Content-Type` only) so strict R2
  // CORS policies allowing `Content-Type` pass preflight (`204`) cleanly.
  // Private no-store caching is enforced on signed preview GET responses (`ResponseCacheControl`).
  const command = new PutObjectCommand({
    Bucket: config.privateBucketName,
    Key: key,
    ContentType: params.contentType,
    ContentLength: params.sizeBytes,
  });

  const expiresIn = Math.min(Math.max(60, params.expiresInSeconds ?? 120), 600);
  const uploadUrl = await getSignedUrl(client, command, { expiresIn });

  return {
    bucket: config.privateBucketName,
    key,
    r2Uri: `r2://${key}`,
    uploadUrl,
    expiresIn,
    headers: {
      "Content-Type": params.contentType,
    },
  };
}

/**
 * Generates a short-lived signed GET URL strictly for private draft preview in
 * `indifdigital-media-private`, enforcing tenant prefix isolation.
 * NEVER log the returned URL.
 */
export async function createPrivatePreviewSignedGetUrl(
  params: {
    key: string;
    requiredTenantSlug: string;
    expiresInSeconds?: number;
    allowTestPrefix?: boolean;
    allowConvertedPutriAl?: boolean;
  },
  config: R2ServerConfig = getR2ServerConfig(),
) {
  assertServerOnly();
  const slugCheck = validateTenantMediaSlug(params.requiredTenantSlug, {
    allowTestPrefix: params.allowTestPrefix,
    allowConvertedPutriAl: params.allowConvertedPutriAl,
  });
  if (!slugCheck.valid) {
    throw new Error(slugCheck.reason ?? "Tenant slug tidak valid.");
  }

  const safeKey = assertSafeObjectKey(params.key);
  const expectedPrefix = `drafts/${slugCheck.normalized}/`;
  if (!safeKey.startsWith(expectedPrefix)) {
    throw new Error("Akses preview ditolak: object key berada di luar isolasi pelanggan.");
  }

  const client = createR2Client(config);
  const expiresIn = Math.min(Math.max(30, params.expiresInSeconds ?? 120), 300);
  const signedUrl = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: config.privateBucketName,
      Key: safeKey,
      ResponseCacheControl: "private, no-store",
    }),
    { expiresIn },
  );

  return {
    signedUrl,
    expiresIn,
  };
}

async function readStreamToBuffer(body: unknown, maxBytes: number): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body.subarray(0, maxBytes);
  if (body instanceof Uint8Array) return Buffer.from(body.subarray(0, maxBytes));
  if (typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray === "function") {
    const arr = await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray();
    return Buffer.from(arr.subarray(0, maxBytes));
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of body as AsyncIterable<Uint8Array>) {
    const buf = Buffer.from(chunk);
    total += buf.byteLength;
    if (total > maxBytes) {
      throw new Error("Ukuran file melebihi batas maksimal saat verifikasi isi.");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/**
 * Verifies an uploaded draft object in `indifdigital-media-private`:
 * 1. Confirms object exists & enforces exact size/MIME bounds via HeadObject.
 * 2. Downloads & verifies binary magic-byte signature + computes exact SHA-256.
 * 3. Automatically deletes the uploaded draft if validation fails so corrupted or spoofed files never persist.
 */
export async function inspectAndVerifyPrivateDraft(
  params: {
    key: string;
    requiredTenantSlug: string;
    expectedContentType: string;
    maxBytes: number;
    allowTestPrefix?: boolean;
    allowConvertedPutriAl?: boolean;
  },
  config: R2ServerConfig = getR2ServerConfig(),
): Promise<
  | { valid: true; bytes: number; contentType: string; sha256: string; etag: string | null }
  | { valid: false; reason: string; cleanedUp: boolean }
> {
  assertServerOnly();
  const slugCheck = validateTenantMediaSlug(params.requiredTenantSlug, {
    allowTestPrefix: params.allowTestPrefix,
    allowConvertedPutriAl: params.allowConvertedPutriAl,
  });
  if (!slugCheck.valid) {
    return { valid: false, reason: slugCheck.reason ?? "Tenant slug tidak valid.", cleanedUp: false };
  }

  const safeKey = assertSafeObjectKey(params.key);
  const expectedPrefix = `drafts/${slugCheck.normalized}/`;
  if (!safeKey.startsWith(expectedPrefix)) {
    return { valid: false, reason: "Object key berada di luar isolasi pelanggan.", cleanedUp: false };
  }

  const client = createR2Client(config);

  const cleanupInvalid = async () => {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: config.privateBucketName, Key: safeKey }));
      return true;
    } catch {
      return false;
    }
  };

  let head;
  try {
    head = await client.send(new HeadObjectCommand({ Bucket: config.privateBucketName, Key: safeKey }));
  } catch {
    return { valid: false, reason: "Objek draft tidak ditemukan di bucket private R2.", cleanedUp: false };
  }

  const bytes = head.ContentLength ?? 0;
  if (bytes <= 0 || bytes > params.maxBytes) {
    const cleanedUp = await cleanupInvalid();
    return { valid: false, reason: "Ukuran file aktual di R2 tidak valid atau melebihi batas.", cleanedUp };
  }

  const actualMime = (head.ContentType ?? "").split(";")[0].trim().toLowerCase();
  const expectedMime = params.expectedContentType.trim().toLowerCase();
  if (actualMime !== expectedMime) {
    const cleanedUp = await cleanupInvalid();
    return {
      valid: false,
      reason: `Content-Type aktual ("${actualMime}") tidak sesuai dengan yang diizinkan ("${expectedMime}").`,
      cleanedUp,
    };
  }

  // Read header bytes for magic-byte inspection + full stream for SHA-256 verification
  const getRes = await client.send(new GetObjectCommand({ Bucket: config.privateBucketName, Key: safeKey }));
  const fullBuffer = await readStreamToBuffer(getRes.Body, params.maxBytes);
  const magic = validateMagicBytes(fullBuffer.subarray(0, 64), expectedMime);
  if (!magic.valid) {
    const cleanedUp = await cleanupInvalid();
    return {
      valid: false,
      reason: magic.reason ?? "Isi biner file tidak cocok dengan tipe media yang diklaim.",
      cleanedUp,
    };
  }

  const sha256 = crypto.createHash("sha256").update(fullBuffer).digest("hex");
  return {
    valid: true,
    bytes: fullBuffer.byteLength,
    contentType: expectedMime,
    sha256,
    etag: head.ETag?.replaceAll('"', "") ?? null,
  };
}

/**
 * Idempotent & recoverable promotion from `indifdigital-media-private` (`drafts/<slug>/...`)
 * to `indifdigital-media` (`clients/<slug>/<kind>/<base>-<sha8>.<ext>`).
 * Preserves the source private draft until the caller confirms DB persistence.
 */
export async function promotePrivateAssetToPublic(
  params: {
    privateKey: string;
    customerSlug: string;
    kind: ManagedMediaKind;
    expectedContentType: string;
    maxBytes: number;
    expectedSha256?: string | null;
    expectedBytes?: number | null;
    allowTestPrefix?: boolean;
    allowConvertedPutriAl?: boolean;
  },
  config: R2ServerConfig = getR2ServerConfig(),
): Promise<{
  publicBucket: string;
  publicKey: string;
  publicUrl: string;
  r2Uri: string;
  bytes: number;
  sha256: string;
  contentType: string;
  alreadyExisted: boolean;
}> {
  assertServerOnly();
  const slugCheck = validateTenantMediaSlug(params.customerSlug, {
    allowTestPrefix: params.allowTestPrefix,
    allowConvertedPutriAl: params.allowConvertedPutriAl,
  });
  if (!slugCheck.valid) {
    throw new Error(slugCheck.reason ?? "Slug pelanggan tidak valid untuk publikasi.");
  }

  const verified = await inspectAndVerifyPrivateDraft(
    {
      key: params.privateKey,
      requiredTenantSlug: slugCheck.normalized,
      expectedContentType: params.expectedContentType,
      maxBytes: params.maxBytes,
      allowTestPrefix: params.allowTestPrefix,
      allowConvertedPutriAl: params.allowConvertedPutriAl,
    },
    config,
  );
  if (!verified.valid) {
    throw new Error(`Publikasi ditolak: verifikasi draft gagal: ${verified.reason}`);
  }

  // Guard terhadap replay/overwrite presigned PUT URL setelah tahap confirm:
  // pastikan SHA-256 & ukuran objek saat publish sama persis dengan hasil validasi awal.
  if (params.expectedSha256 && verified.sha256 !== params.expectedSha256) {
    throw new Error(
      "Publikasi ditolak: isi objek draft berubah setelah validasi awal (SHA-256 mismatch). Silakan unggah ulang file.",
    );
  }
  if (typeof params.expectedBytes === "number" && params.expectedBytes > 0 && verified.bytes !== params.expectedBytes) {
    throw new Error(
      "Publikasi ditolak: ukuran objek draft berubah setelah validasi awal. Silakan unggah ulang file.",
    );
  }

  const safeDraftKey = assertSafeObjectKey(params.privateKey);
  const originalBase = path.basename(safeDraftKey);
  const ext = path.extname(originalBase).toLowerCase();
  const stemWithoutDraftTag = path.basename(originalBase, ext).replace(/-[a-f0-9]{8}$/i, "");
  const publicKey = buildClientMediaKey(
    slugCheck.normalized,
    params.kind,
    `${stemWithoutDraftTag}${ext}`,
    verified.sha256.slice(0, 8),
  );

  const client = createR2Client(config);

  // Idempotency check: if identical object already exists in public bucket, reuse it cleanly
  const existing = await headMediaObject(publicKey, config);
  if (existing.exists && existing.bytes === verified.bytes && existing.sha256 === verified.sha256) {
    return {
      publicBucket: config.bucketName,
      publicKey,
      publicUrl: getPublicUrlForKey(publicKey, config),
      r2Uri: `r2://${publicKey}`,
      bytes: verified.bytes,
      sha256: verified.sha256,
      contentType: verified.contentType,
      alreadyExisted: true,
    };
  }

  const encodedCopySource = `${config.privateBucketName}/${safeDraftKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;

  await client.send(
    new CopyObjectCommand({
      Bucket: config.bucketName,
      Key: publicKey,
      CopySource: encodedCopySource,
      MetadataDirective: "REPLACE",
      ContentType: verified.contentType,
      CacheControl: DEFAULT_IMMUTABLE_CACHE,
      Metadata: {
        sha256: verified.sha256,
        tenant: slugCheck.normalized,
      },
    }),
  );

  // Verify destination integrity after CopyObject
  const copied = await headMediaObject(publicKey, config);
  if (!copied.exists || copied.bytes !== verified.bytes) {
    throw new Error("Verifikasi objek publik setelah salin R2 gagal. Draft privat tetap aman untuk dicoba ulang.");
  }

  return {
    publicBucket: config.bucketName,
    publicKey,
    publicUrl: getPublicUrlForKey(publicKey, config),
    r2Uri: `r2://${publicKey}`,
    bytes: verified.bytes,
    sha256: verified.sha256,
    contentType: verified.contentType,
    alreadyExisted: false,
  };
}

/**
 * Deletes an object from a specific R2 bucket (`indifdigital-media` or `indifdigital-media-private`)
 * strictly constrained to a tenant prefix (never touches `catalog/` or `templates/`).
 */
export async function deleteMediaObjectFromBucket(
  params: {
    bucket: string;
    key: string;
    requiredPrefix: string;
  },
  config: R2ServerConfig = getR2ServerConfig(),
): Promise<void> {
  assertServerOnly();
  if (params.bucket !== config.bucketName && params.bucket !== config.privateBucketName) {
    throw new Error("Bucket target penghapusan tidak diizinkan.");
  }
  const safeKey = assertSafeObjectKey(params.key);
  const safePrefix = assertSafeObjectKey(params.requiredPrefix);
  if (safeKey.startsWith("catalog/") || safeKey.startsWith("templates/")) {
    throw new Error("Aset katalog & template tidak boleh dihapus lewat jalur media pelanggan.");
  }
  if (!safeKey.startsWith(`${safePrefix}/`)) {
    throw new Error("Akses hapus ditolak: object key berada di luar isolasi pelanggan.");
  }

  const client = createR2Client(config);
  await client.send(
    new DeleteObjectCommand({
      Bucket: params.bucket,
      Key: safeKey,
    }),
  );
}

/**
 * Lists objects inside `indifdigital-media-private` under `drafts/` (or `drafts/<slug>/`)
 * for safe orphan-cleanup dry-run & verification.
 */
export async function listPrivateDraftObjects(
  prefix = "drafts/",
  maxKeys = 500,
  config: R2ServerConfig = getR2ServerConfig(),
) {
  assertServerOnly();
  const safePrefix = assertSafeObjectKey(prefix);
  if (safePrefix !== "drafts" && !safePrefix.startsWith("drafts/")) {
    throw new Error("Pencarian objek privat hanya diizinkan pada prefix drafts/.");
  }
  const normalizedPrefix = safePrefix === "drafts" ? "drafts/" : safePrefix;
  const client = createR2Client(config);
  const res = await client.send(
    new ListObjectsV2Command({
      Bucket: config.privateBucketName,
      Prefix: normalizedPrefix,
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
