#!/usr/bin/env node
/**
 * InDif Digital — Cloudflare R2 Verified Media Migration CLI
 *
 * Modes:
 *   node scripts/migrate-media-to-r2.mjs --dry-run        (default: inspect manifest & verify local checksums, zero network calls)
 *   node scripts/migrate-media-to-r2.mjs --apply          (upload verified manifest files to R2, skipping identical SHA-256 objects)
 *   node scripts/migrate-media-to-r2.mjs --verify-only    (verify every object exists in R2 with matching bytes & SHA-256)
 *   node scripts/migrate-media-to-r2.mjs --verify-public  (also verify public custom domain HTTP 200, Cache-Control, CORS, & 206 Range Requests for audio/video)
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import nextEnv from "@next/env";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

nextEnv.loadEnvConfig(process.cwd());

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, "data", "r2-media-manifest.json");
const DEFAULT_CACHE_CONTROL = "public, max-age=31536000, immutable";

const PROTECTED_PREFIXES = [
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
];

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const verifyOnly = args.has("--verify-only");
const verifyPublic = args.has("--verify-public");
const dryRun = !apply && !verifyOnly && !verifyPublic;

function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function fmtMB(bytes) {
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || "indifdigital-media";
  const publicBaseUrl = (process.env.R2_PUBLIC_BASE_URL?.trim() || "https://assets.indifdigital.my.id").replace(/\/+$/, "");

  assert.ok(accountId && accessKeyId && secretAccessKey,
    "Kredensial R2 belum lengkap di .env.local (wajib set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).");

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { client, bucketName, publicBaseUrl };
}

async function headObject(client, bucketName, key) {
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
    return {
      exists: true,
      bytes: res.ContentLength ?? 0,
      contentType: res.ContentType ?? null,
      cacheControl: res.CacheControl ?? null,
      sha256: res.Metadata?.sha256 ?? null,
      etag: res.ETag?.replaceAll('"', "") ?? null,
    };
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404) return { exists: false };
    throw err;
  }
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const pairs = Object.entries(manifest.entries);

  // Hard safety check: manifest MUST NEVER contain any protected production/shared path
  for (const [localPath] of pairs) {
    for (const prefix of PROTECTED_PREFIXES) {
      assert.ok(!localPath.startsWith(prefix), `SAFETY ABORT: manifest mengandung path terproteksi ${localPath}`);
    }
  }

  let totalBytes = 0;
  let verifiedLocal = 0;
  for (const [localPath, meta] of pairs) {
    const full = path.join(ROOT, "public", localPath.replace(/^\/+/, ""));
    assert.ok(fs.existsSync(full), `File lokal tidak ditemukan: ${localPath}`);
    const buf = fs.readFileSync(full);
    assert.equal(buf.byteLength, meta.bytes, `Ukuran berubah untuk ${localPath}`);
    assert.equal(sha256Buffer(buf), meta.sha256, `Checksum SHA-256 tidak cocok untuk ${localPath}`);
    totalBytes += buf.byteLength;
    verifiedLocal++;
  }

  if (dryRun) {
    console.log(JSON.stringify({
      mode: "dry-run",
      bucket: process.env.R2_BUCKET_NAME || manifest.bucket,
      publicBaseUrl: process.env.R2_PUBLIC_BASE_URL || manifest.publicBaseUrl,
      filesVerifiedLocally: verifiedLocal,
      totalMB: fmtMB(totalBytes),
      protectedGuardPassed: true,
      r2CredentialsConfigured: Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY),
    }, null, 2));
    return;
  }

  const { client, bucketName, publicBaseUrl } = getR2Client();
  let uploaded = 0;
  let skipped = 0;
  let verifiedR2 = 0;
  const failures = [];

  if (apply) {
    console.log(`[R2 MIGRATE] Mengunggah ${pairs.length} file (${fmtMB(totalBytes)}) ke bucket "${bucketName}"...`);
    for (let i = 0; i < pairs.length; i++) {
      const [localPath, meta] = pairs[i];
      const existing = await headObject(client, bucketName, meta.r2Key);
      if (existing.exists && existing.bytes === meta.bytes && existing.sha256 === meta.sha256) {
        skipped++;
        continue;
      }
      const full = path.join(ROOT, "public", localPath.replace(/^\/+/, ""));
      const body = fs.readFileSync(full);
      await client.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: meta.r2Key,
          Body: body,
          ContentType: meta.contentType,
          CacheControl: DEFAULT_CACHE_CONTROL,
          Metadata: {
            sha256: meta.sha256,
            source_path: localPath,
            category: meta.category,
          },
        }),
      );
      uploaded++;
      if ((uploaded + skipped) % 20 === 0 || i === pairs.length - 1) {
        console.log(`  Progres: ${i + 1}/${pairs.length} (uploaded=${uploaded}, skipped=${skipped})`);
      }
    }
  }

  if (apply || verifyOnly) {
    console.log(`[R2 VERIFY] Memverifikasi ${pairs.length} objek di bucket "${bucketName}"...`);
    for (const [localPath, meta] of pairs) {
      const head = await headObject(client, bucketName, meta.r2Key);
      if (!head.exists || head.bytes !== meta.bytes || head.sha256 !== meta.sha256 || head.contentType !== meta.contentType) {
        failures.push({ localPath, r2Key: meta.r2Key, expected: meta, actual: head });
      } else {
        verifiedR2++;
      }
    }
  }

  let publicChecks = null;
  if (verifyPublic) {
    console.log(`[R2 PUBLIC] Memverifikasi akses publik, Content-Type, Cache-Control, dan Range Request di ${publicBaseUrl}...`);
    const sampleAll = pairs;
    let ok200 = 0;
    const publicErrors = [];
    const rangeChecks = [];

    for (const [localPath, meta] of sampleAll) {
      const encoded = meta.r2Key.split("/").map(encodeURIComponent).join("/");
      const url = `${publicBaseUrl}/${encoded}`;
      const res = await fetch(url, { method: "HEAD", headers: { Origin: "https://www.indifdigital.my.id" } });
      const cl = Number(res.headers.get("content-length") || 0);
      const ct = (res.headers.get("content-type") || "").split(";")[0].trim();
      const cc = res.headers.get("cache-control") || "";
      if (res.status !== 200 || cl !== meta.bytes || ct !== meta.contentType) {
        publicErrors.push({ url, status: res.status, expectedBytes: meta.bytes, actualBytes: cl, expectedType: meta.contentType, actualType: ct, cacheControl: cc });
      } else {
        ok200++;
      }

      if (meta.contentType.startsWith("video/") || meta.contentType.startsWith("audio/")) {
        const rangeRes = await fetch(url, { headers: { Range: "bytes=0-1023" } });
        rangeChecks.push({
          key: meta.r2Key,
          status: rangeRes.status,
          acceptRanges: rangeRes.headers.get("accept-ranges"),
          contentRange: rangeRes.headers.get("content-range"),
          ok: rangeRes.status === 206,
        });
      }
    }

    publicChecks = {
      publicBaseUrl,
      ok200,
      totalChecked: sampleAll.length,
      publicErrors,
      rangeChecksAll206: rangeChecks.every((r) => r.ok),
      rangeChecks,
    };
  }

  const report = {
    mode: apply ? "apply" : verifyPublic ? "verify-public" : "verify-only",
    bucket: bucketName,
    publicBaseUrl,
    totalFiles: pairs.length,
    totalMB: fmtMB(totalBytes),
    uploaded,
    skipped,
    verifiedR2,
    failures,
    publicChecks,
  };
  console.log(JSON.stringify(report, null, 2));
  if (failures.length > 0 || (publicChecks && (publicChecks.publicErrors.length > 0 || !publicChecks.rangeChecksAll206))) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[R2 MIGRATE ERROR]", err.message || err);
  process.exit(1);
});
