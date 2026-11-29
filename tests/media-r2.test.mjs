import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const ROOT = process.cwd();
const R2_BASE = "https://assets.indifdigital.my.id";
const nodeRequire = createRequire(import.meta.url);

// Load TypeScript modules via ts.transpileModule (matching tests/sales-cms.test.mjs)
const moduleCache = new Map();
function loadTsModule(relPath) {
  const absPath = path.resolve(ROOT, relPath);
  if (moduleCache.has(absPath)) return moduleCache.get(absPath).exports;
  if (absPath.endsWith(".json")) {
    const data = JSON.parse(fs.readFileSync(absPath, "utf8"));
    const mod = { exports: { default: data, ...data } };
    moduleCache.set(absPath, mod);
    return mod.exports;
  }
  const source = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: absPath,
  });
  const mod = { exports: {} };
  moduleCache.set(absPath, mod);
  const localRequire = (spec) => {
    if (spec.startsWith("@/")) {
      const target = path.resolve(ROOT, spec.slice(2));
      return loadTsModule(fs.existsSync(target) ? target : `${target}.ts`);
    }
    if (spec.startsWith(".")) {
      const base = path.resolve(path.dirname(absPath), spec);
      if (fs.existsSync(base) && fs.statSync(base).isFile()) return loadTsModule(base);
      if (fs.existsSync(`${base}.ts`)) return loadTsModule(`${base}.ts`);
    }
    return nodeRequire(spec);
  };
  vm.runInNewContext(outputText, {
    exports: mod.exports,
    module: mod,
    require: localRequire,
    process,
    Buffer,
    URL,
    console,
  }, { filename: absPath });
  return mod.exports;
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "r2-media-manifest.json"), "utf8"));
const { PROTECTED_LOCAL_EXACT_PATHS, PROTECTED_LOCAL_PREFIXES, isProtectedLocalPath } = loadTsModule("lib/media/manifest.ts");
const { resolveMediaUrl, isRemoteMediaUrl } = loadTsModule("lib/media/resolver.ts");
const { buildClientMediaKey, buildTemplateMediaKey, assertSafeObjectKey } = loadTsModule("lib/media/r2.ts");

test("active production client invitations ALWAYS stay local even when R2 is enabled", () => {
  const productionClientPaths = [
    "/media/client/Nisa & Catur/sampul new.jpeg",
    "/media/client/Nisa & Catur/The PanasDalam Bank (Remastered 2018) - Dulu Kita Masih Remaja (Offical Video Audio).mp3",
    "/media/invitations/james-dan-dina/IMG_0737.webp",
    "/media/invitations/james-dan-dina/thank-god-i-found-you.mp3",
    "/media/invitations/sari-dan-andi/sampul.jpeg",
    "/media/invitations/sari-dan-andi/opening-video.webm",
    "/media/invitations/sari-dan-andi/opening-video.mp4",
    "/media/invitations/putri-dan-al/galeri-01-sampul.webp",
    "/media/invitations/putri-dan-al/mempelai-wanita.webp",
    "/media/invitations/putri-dan-al/musik-lagu-pernikahan-kita.mp3",
  ];

  for (const localPath of productionClientPaths) {
    assert.equal(isProtectedLocalPath(localPath), true, `Must be protected: ${localPath}`);
    assert.equal(resolveMediaUrl(localPath, R2_BASE), localPath, `Must never rewrite to R2: ${localPath}`);
    assert.equal(isRemoteMediaUrl(resolveMediaUrl(localPath, R2_BASE)), false);
  }
});

test("SHARED_PROTECTED and UNKNOWN/legacy assets ALWAYS stay local when R2 is enabled", () => {
  const sharedAndUnknownPaths = [
    "/media/blue-garden-v2/opening-web-720p.mp4",
    "/media/blue-garden-v2/web/arch-frame-mask.webp",
    "/media/java-vibes/decor/opening-video.mp4",
    "/media/java-vibes/gending-jawa.mp3",
    "/media/mustard-black/1.jpg",
    "/media/elegant/decor/flower-bride-right-v1.webp",
    "/media/elegant/Bergema Selamanya.mp4",
    "/media/brand/indif-digital-logo-v1.png",
    "/media/sunda-vibes/1.jpg",
    "/media/sunda-vibes/The Bride.jpg",
    "/media/invitations/intan-dan-difa/gallery/gallery-01-v1.png",
    "/media/royal-maroon/fonts/monogram.woff2",
    "/media/blush-rose/soft-wave.svg",
  ];

  for (const localPath of sharedAndUnknownPaths) {
    assert.equal(resolveMediaUrl(localPath, R2_BASE), localPath, `Must stay local: ${localPath}`);
  }
});

test("every manifest entry is non-protected, exists locally with exact SHA-256, resolves to R2, and rolls back cleanly", () => {
  const entries = Object.entries(manifest.entries);
  assert.equal(entries.length, 121, "Manifest must contain the exact 121 verified migratable files");

  const seenKeys = new Set();
  for (const [localPath, meta] of entries) {
    assert.equal(isProtectedLocalPath(localPath), false, `Manifest must not include protected path: ${localPath}`);
    for (const prefix of PROTECTED_LOCAL_PREFIXES) {
      assert.ok(!localPath.startsWith(prefix), `Protected prefix leak: ${localPath}`);
    }
    assert.ok(!PROTECTED_LOCAL_EXACT_PATHS.has(localPath), `Protected exact path leak: ${localPath}`);
    assert.ok(!seenKeys.has(meta.r2Key), `Duplicate R2 key: ${meta.r2Key}`);
    seenKeys.add(meta.r2Key);

    // Verify file on disk & checksum
    const diskPath = path.join(ROOT, "public", localPath.replace(/^\/+/, ""));
    assert.ok(fs.existsSync(diskPath), `Missing local file: ${localPath}`);
    const buf = fs.readFileSync(diskPath);
    assert.equal(buf.byteLength, meta.bytes);
    const hash = crypto.createHash("sha256").update(buf).digest("hex");
    assert.equal(hash, meta.sha256);

    // R2 enabled -> resolves to custom R2 domain
    const r2Url = resolveMediaUrl(localPath, R2_BASE);
    assert.equal(r2Url, `${R2_BASE}/${meta.r2Key}`);
    assert.equal(isRemoteMediaUrl(r2Url), true);

    // Rollback (baseUrl = null) -> falls back instantly to local path
    assert.equal(resolveMediaUrl(localPath, null), localPath);
  }
});

test("future R2 URIs (clients & templates) and external URLs resolve safely and block path traversal", () => {
  assert.equal(
    resolveMediaUrl("r2://clients/budi-dan-ani/photos/sampul-a1b2c3d4.webp", R2_BASE),
    `${R2_BASE}/clients/budi-dan-ani/photos/sampul-a1b2c3d4.webp`,
  );
  assert.equal(
    resolveMediaUrl("/r2/templates/lotus-ivory/opening-v1.mp4", R2_BASE),
    `${R2_BASE}/templates/lotus-ivory/opening-v1.mp4`,
  );
  assert.equal(
    resolveMediaUrl("https://cdn.example.com/photo.webp", R2_BASE),
    "https://cdn.example.com/photo.webp",
  );
  assert.throws(() => resolveMediaUrl("r2://clients/../secret.txt", R2_BASE));
  assert.throws(() => assertSafeObjectKey("../outside/file.webp"));
});

test("tenant-isolated R2 object key builders enforce clean slugs and cache-busting filenames", () => {
  assert.equal(
    buildClientMediaKey("Budi-dan-Ani", "photos", "Foto Sampul 01.WEBP", "ab12cd34"),
    "clients/budi-dan-ani/photos/foto-sampul-01-ab12cd34.webp",
  );
  assert.equal(
    buildTemplateMediaKey("lotus-ivory", "Opening Video 720p.mp4", "video", "v1"),
    "templates/lotus-ivory/video/opening-video-720p-v1.mp4",
  );
  assert.throws(() => buildClientMediaKey("../hack", "photos", "a.webp"));
  assert.throws(() => buildClientMediaKey("nisa & catur", "photos", "a.webp"));
});
