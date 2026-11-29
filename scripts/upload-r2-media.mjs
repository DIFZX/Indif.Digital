#!/usr/bin/env node
/**
 * InDif Digital — Reusable Cloudflare R2 Uploader for Future Clients & Templates (FUTURE_R2_ONLY)
 *
 * Usage:
 *   node scripts/upload-r2-media.mjs --type client --slug budi-dan-ani --dir "D:\Assets\Budi & Ani" [--apply]
 *   node scripts/upload-r2-media.mjs --type template --slug lotus-ivory --dir "D:\Assets\Lotus Ivory" [--apply]
 *
 * Defaults to --dry-run unless --apply is explicitly passed.
 * Uploads to isolated keys:
 *   - clients/<slug>/<photos|audio|video>/<clean-name>-<hash8>.<ext>
 *   - templates/<slug>/<subdir>/<clean-name>-<hash8>.<ext>
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import nextEnv from "@next/env";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

nextEnv.loadEnvConfig(process.cwd());

const MIME = {
  ".webp": { type: "image/webp", kind: "photos" },
  ".jpg": { type: "image/jpeg", kind: "photos" },
  ".jpeg": { type: "image/jpeg", kind: "photos" },
  ".png": { type: "image/png", kind: "photos" },
  ".avif": { type: "image/avif", kind: "photos" },
  ".mp4": { type: "video/mp4", kind: "video" },
  ".webm": { type: "video/webm", kind: "video" },
  ".mp3": { type: "audio/mpeg", kind: "audio" },
  ".m4a": { type: "audio/mp4", kind: "audio" },
  ".ogg": { type: "audio/ogg", kind: "audio" },
};

const MAX_BYTES_BY_KIND = {
  photos: 2 * 1024 * 1024,
  audio: 6 * 1024 * 1024,
  video: 8 * 1024 * 1024,
};

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null;
}

const type = getArg("--type");
const slug = getArg("--slug")?.trim().toLowerCase();
const dir = getArg("--dir");
const apply = process.argv.includes("--apply");

assert.ok(type === "client" || type === "template", 'Wajib sertakan --type client atau --type template.');
assert.ok(slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug), `Slug tidak valid: "${slug}". Gunakan huruf kecil dan tanda hubung.`);
assert.ok(dir && fs.existsSync(dir), `Folder sumber tidak ditemukan: "${dir}".`);

function walk(rootDir, out = []) {
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function cleanFileName(filename, hash8) {
  const ext = path.extname(filename).toLowerCase();
  const base = path.basename(filename, ext)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "asset";
  return `${base}-${hash8}${ext}`;
}

async function main() {
  const files = walk(dir);
  assert.ok(files.length > 0, "Tidak ada file di dalam folder sumber.");

  const plan = [];
  const violations = [];

  for (const full of files) {
    const ext = path.extname(full).toLowerCase();
    const spec = MIME[ext];
    if (!spec) continue;
    const body = fs.readFileSync(full);
    const sha256 = crypto.createHash("sha256").update(body).digest("hex");
    const hash8 = sha256.slice(0, 8);
    const maxBytes = MAX_BYTES_BY_KIND[spec.kind];
    if (body.byteLength > maxBytes) {
      violations.push({
        file: path.relative(dir, full),
        mb: +(body.byteLength / 1048576).toFixed(2),
        limitMB: +(maxBytes / 1048576).toFixed(2),
        hint: "Optimalkan media dulu dengan scripts/optimize-media.mjs sebelum upload ke R2.",
      });
    }

    const relDir = path.dirname(path.relative(dir, full)).replace(/\\/g, "/");
    const safeName = cleanFileName(path.basename(full), hash8);
    const r2Key =
      type === "client"
        ? `clients/${slug}/${spec.kind}/${safeName}`
        : relDir && relDir !== "."
          ? `templates/${slug}/${relDir.toLowerCase().replace(/[^a-z0-9/-]+/g, "-")}/${safeName}`
          : `templates/${slug}/${safeName}`;

    plan.push({
      source: path.relative(dir, full).replace(/\\/g, "/"),
      full,
      r2Key,
      r2Uri: `r2://${r2Key}`,
      contentType: spec.type,
      bytes: body.byteLength,
      sha256,
    });
  }

  if (violations.length > 0) {
    console.error("[R2 UPLOAD BLOCKED] Ditemukan file melebihi batas ukuran media optimal:");
    console.error(JSON.stringify(violations, null, 2));
    process.exit(1);
  }

  const publicBaseUrl = (process.env.R2_PUBLIC_BASE_URL?.trim() || "https://assets.indifdigital.my.id").replace(/\/+$/, "");

  if (!apply) {
    console.log(JSON.stringify({
      mode: "dry-run",
      type,
      slug,
      filesCount: plan.length,
      totalMB: +(plan.reduce((s, p) => s + p.bytes, 0) / 1048576).toFixed(2),
      items: plan.map((p) => ({
        source: p.source,
        r2Uri: p.r2Uri,
        publicUrl: `${publicBaseUrl}/${p.r2Key}`,
        kb: +(p.bytes / 1024).toFixed(1),
      })),
    }, null, 2));
    return;
  }

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || "indifdigital-media";
  assert.ok(accountId && accessKeyId && secretAccessKey,
    "Kredensial R2 belum lengkap di .env.local (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).");

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  const uploaded = [];
  for (const item of plan) {
    let existsSame = false;
    try {
      const head = await client.send(new HeadObjectCommand({ Bucket: bucketName, Key: item.r2Key }));
      if (head.ContentLength === item.bytes && head.Metadata?.sha256 === item.sha256) {
        existsSame = true;
      }
    } catch (err) {
      if (err?.$metadata?.httpStatusCode !== 404) throw err;
    }

    if (!existsSame) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: item.r2Key,
          Body: fs.readFileSync(item.full),
          ContentType: item.contentType,
          CacheControl: "public, max-age=31536000, immutable",
          Metadata: { sha256: item.sha256, scope: `${type}:${slug}` },
        }),
      );
    }

    uploaded.push({
      source: item.source,
      r2Uri: item.r2Uri,
      publicUrl: `${publicBaseUrl}/${item.r2Key}`,
      skipped: existsSame,
    });
  }

  console.log(JSON.stringify({ mode: "apply", bucket: bucketName, type, slug, uploaded }, null, 2));
}

main().catch((err) => {
  console.error("[R2 UPLOAD ERROR]", err.message || err);
  process.exit(1);
});
