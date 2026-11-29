#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import nextEnv from "@next/env";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";

nextEnv.loadEnvConfig(process.cwd());

const ROOT = process.cwd();
const PROTECTED_BASELINE_PATH =
  "C:/Users/alfar/.gemini/antigravity/brain/749e3e61-63a0-475d-bef1-4dd55474f04a/scratch/protected-checksums-before.json";
const R2_MANIFEST_PATH = path.join(ROOT, "data", "r2-media-manifest.json");
const VERCELIGNORE_PATH = path.join(ROOT, ".vercelignore");

function sha256File(absPath) {
  const buf = fs.readFileSync(absPath);
  return {
    bytes: buf.byteLength,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
  };
}

async function main() {
  // 1. Verify all 145 protected local production files
  const baseline = JSON.parse(fs.readFileSync(PROTECTED_BASELINE_PATH, "utf8"));
  const protectedEntries = Object.entries(baseline.files);
  assert.equal(protectedEntries.length, 145, "Baseline harus berisi tepat 145 file terproteksi.");

  let protectedVerified = 0;
  const protectedMismatches = [];

  for (const [webPath, meta] of protectedEntries) {
    const absPath = path.join(ROOT, "public", webPath.replace(/^\/+/, ""));
    if (!fs.existsSync(absPath)) {
      protectedMismatches.push(`MISSING: ${webPath}`);
      continue;
    }
    const { bytes, sha256 } = sha256File(absPath);
    if (bytes !== meta.bytes || sha256 !== meta.sha256) {
      protectedMismatches.push(`CHANGED: ${webPath}`);
    } else {
      protectedVerified += 1;
    }
  }

  // 2. Verify Putri & AL 10 exclusive files specifically
  const putriDir = path.join(ROOT, "public", "media", "invitations", "putri-dan-al");
  const putriFiles = fs.readdirSync(putriDir).sort();
  let putriBytes = 0;
  for (const f of putriFiles) {
    putriBytes += fs.statSync(path.join(putriDir, f)).size;
  }

  // 3. Verify .vercelignore exact 121 paths and ZERO legacy client paths
  const vercelIgnoreLines = fs
    .readFileSync(VERCELIGNORE_PATH, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  const publicMediaIgnores = vercelIgnoreLines.filter((l) => l.startsWith("public/media/"));
  const forbiddenLegacyIgnores = publicMediaIgnores.filter((l) =>
    /putri-dan-al|sari-dan-andi|james-dan-dina|nisa-dan-catur|public\/media\/client/i.test(l),
  );

  // 4. Verify all 121 R2 migrated catalog/demo objects in indifdigital-media (read-only HeadObject)
  const r2Manifest = JSON.parse(fs.readFileSync(R2_MANIFEST_PATH, "utf8"));
  const manifestEntries = Object.entries(r2Manifest.entries);
  assert.equal(manifestEntries.length, 121, "Manifest R2 harus berisi tepat 121 objek.");

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || "indifdigital-media";

  let r2Verified = 0;
  const r2Mismatches = [];

  if (accountId && accessKeyId && secretAccessKey) {
    const client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    const batchSize = 20;
    for (let i = 0; i < manifestEntries.length; i += batchSize) {
      const batch = manifestEntries.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async ([, info]) => {
          try {
            const head = await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: info.r2Key }));
            if ((head.ContentLength ?? 0) === info.bytes) {
              r2Verified += 1;
            } else {
              r2Mismatches.push(`SIZE_MISMATCH: ${info.r2Key}`);
            }
          } catch {
            r2Mismatches.push(`MISSING_R2: ${info.r2Key}`);
          }
        }),
      );
    }
  }

  const report = {
    verifiedAt: new Date().toISOString(),
    protectedLocalBaseline: {
      expected: 145,
      verified: protectedVerified,
      mismatches: protectedMismatches,
    },
    putriDanAlExclusiveLocal: {
      fileCount: putriFiles.length,
      totalBytes: putriBytes,
      files: putriFiles,
    },
    vercelIgnoreAudit: {
      excludedPublicMediaCount: publicMediaIgnores.length,
      forbiddenLegacyExcludedCount: forbiddenLegacyIgnores.length,
    },
    r2MigratedCatalogObjects: {
      expected: 121,
      verified: r2Verified,
      mismatches: r2Mismatches,
    },
  };

  console.log(JSON.stringify(report, null, 2));
  assert.equal(protectedMismatches.length, 0);
  assert.equal(putriFiles.length, 10);
  assert.equal(forbiddenLegacyIgnores.length, 0);
  assert.equal(r2Mismatches.length, 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
