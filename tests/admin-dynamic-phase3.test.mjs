import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const difaId = "10000000-0000-4000-8000-000000000001";
const queentanId = "10000000-0000-4000-8000-000000000002";
const invId = "30000000-0000-4000-8000-000000000001";
const otherInvId = "30000000-0000-4000-8000-000000000002";
const assetId = "40000000-0000-4000-8000-000000000001";

async function loadTs(file, replacements = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const testModule = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (name) => (name in replacements ? replacements[name] : require(name)),
    testModule,
    testModule.exports,
  );
  return testModule.exports;
}

async function loadValidation() {
  const rules = await loadTs("lib/invitation-rules.ts", { "@/lib/types": {}, "@/lib/template-status": {} });
  return loadTs("lib/media/validation.ts", {
    "@/lib/invitation-rules": rules,
    "@/lib/template-capabilities": {},
  });
}

test("Magic-byte validation accepts real WebP/JPEG/PNG/MP3/MP4/OGG and rejects spoofed SVG/HTML/EXE", async () => {
  const v = await loadValidation();

  // Valid signatures
  const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const mp3Id3 = Uint8Array.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
  const mp3Sync = Uint8Array.from([0xff, 0xfb, 0x90, 0x64]);
  const mp4 = Uint8Array.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  const ogg = Uint8Array.from([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]);

  assert.equal(v.validateMagicBytes(webp, "image/webp").valid, true);
  assert.equal(v.validateMagicBytes(jpeg, "image/jpeg").valid, true);
  assert.equal(v.validateMagicBytes(png, "image/png").valid, true);
  assert.equal(v.validateMagicBytes(mp3Id3, "audio/mpeg").valid, true);
  assert.equal(v.validateMagicBytes(mp3Sync, "audio/mpeg").valid, true);
  assert.equal(v.validateMagicBytes(mp4, "video/mp4").valid, true);
  assert.equal(v.validateMagicBytes(ogg, "audio/ogg").valid, true);

  // Spoofed/dangerous payloads disguised as image/video/audio MUST fail
  const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const htmlBytes = new TextEncoder().encode("<!DOCTYPE html><html><script>alert(1)</script></html>");
  const exeBytes = Uint8Array.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);

  assert.equal(v.validateMagicBytes(svgBytes, "image/webp").valid, false);
  assert.equal(v.validateMagicBytes(htmlBytes, "image/jpeg").valid, false);
  assert.equal(v.validateMagicBytes(exeBytes, "video/mp4").valid, false);
  assert.equal(v.validateMagicBytes(webp, "image/png").valid, false);
});

test("Metadata validation enforces size limits, extension-MIME match, and blocks legacy client slugs", async () => {
  const v = await loadValidation();

  assert.equal(
    v.validateUploadMetadata({
      kind: "photos",
      slot: "cover",
      filename: "hero.webp",
      contentType: "image/webp",
      sizeBytes: 1_200_000,
    }).valid,
    true,
  );
  // Over 5MB photo rejected
  assert.equal(
    v.validateUploadMetadata({
      kind: "photos",
      slot: "cover",
      filename: "huge.webp",
      contentType: "image/webp",
      sizeBytes: 6 * 1024 * 1024,
    }).valid,
    false,
  );
  // SVG rejected
  assert.equal(
    v.validateUploadMetadata({
      kind: "photos",
      slot: "cover",
      filename: "xss.svg",
      contentType: "image/svg+xml",
      sizeBytes: 1024,
    }).valid,
    false,
  );
  // Extension/MIME mismatch rejected
  assert.equal(
    v.validateUploadMetadata({
      kind: "photos",
      slot: "cover",
      filename: "fake.png",
      contentType: "image/webp",
      sizeBytes: 10_000,
    }).valid,
    false,
  );
  // Slot/kind mismatch rejected
  assert.equal(
    v.validateUploadMetadata({
      kind: "video",
      slot: "cover",
      filename: "clip.mp4",
      contentType: "video/mp4",
      sizeBytes: 100_000,
    }).valid,
    false,
  );

  // Legacy client slugs blocked
  for (const legacy of ["nisa-dan-catur", "james-dan-dina", "sari-dan-andi", "putri-dan-al"]) {
    assert.equal(v.validateTenantMediaSlug(legacy).valid, false, legacy);
  }
  assert.equal(v.validateTenantMediaSlug("qa-test-phase3", { allowTestPrefix: true }).valid, true);
});

test("Reference guard prevents deleting media used by active invitations or revision rollback snapshots", async () => {
  const v = await loadValidation();

  const activeRef = v.findMediaAssetReferences({
    r2Key: "clients/qa-test-phase3/photos/cover-1234abcd.webp",
    invitationRow: {
      cover_path: "r2://clients/qa-test-phase3/photos/cover-1234abcd.webp",
      gallery_paths: [],
      theme_overrides: {},
    },
    revisionSnapshots: [],
  });
  assert.equal(activeRef.canDelete, false);
  assert.equal(activeRef.referencedByActiveInvitation, true);

  const revisionRef = v.findMediaAssetReferences({
    r2Key: "clients/qa-test-phase3/video/opening-a1b2c3d4.mp4",
    invitationRow: {
      cover_path: "r2://clients/qa-test-phase3/photos/new-cover.webp",
      gallery_paths: [],
      theme_overrides: {},
    },
    revisionSnapshots: [
      {
        revision_number: 2,
        snapshot: {
          theme_overrides: { opening_video_path: "r2://clients/qa-test-phase3/video/opening-a1b2c3d4.mp4" },
        },
      },
    ],
  });
  assert.equal(revisionRef.canDelete, false);
  assert.deepEqual(revisionRef.referencedByRevisions, [2]);

  const unreferenced = v.findMediaAssetReferences({
    r2Key: "drafts/qa-test-phase3/photos/unused-9999ffff.webp",
    invitationRow: {
      cover_path: "r2://clients/qa-test-phase3/photos/new-cover.webp",
      gallery_paths: [],
      theme_overrides: {},
    },
    revisionSnapshots: [{ revision_number: 1, snapshot: { cover_path: "r2://clients/qa-test-phase3/photos/v1.webp" } }],
  });
  assert.equal(unreferenced.canDelete, true);
});

test("All 5 /admin/api/media endpoints enforce Owner-only RBAC, tenant isolation, publish consent, and safe delete", async () => {
  const rules = await loadTs("lib/invitation-rules.ts", { "@/lib/types": {}, "@/lib/template-status": {} });
  const validation = await loadValidation();
  let authState = { status: "unauthenticated" };
  let dbInv = { id: invId, slug: "qa-test-phase3", is_legacy_protected: false, cover_path: "/media/x.webp", gallery_paths: [], theme_overrides: {} };
  let dbAsset = {
    id: assetId,
    invitation_id: invId,
    slot: "cover",
    kind: "photos",
    visibility: "private",
    r2_bucket: "indifdigital-media-private",
    r2_key: "drafts/qa-test-phase3/photos/hero-a1b2c3d4.webp",
    content_type: "image/webp",
    size_bytes: 12000,
    sha256: "a".repeat(64),
    status: "draft",
  };
  let dbRevisions = [];
  let publishInsertShouldFail = false;
  let rollbackDeletedKey = null;

  const mockSupabase = {
    from(table) {
      const filters = {};
      return {
        select() { return this; },
        eq(col, val) { filters[col] = val; return this; },
        in() { return Promise.resolve({ data: [dbAsset], error: null }); },
        insert() {
          return {
            select: () => ({
              single: async () =>
                publishInsertShouldFail
                  ? { data: null, error: { message: "simulated db error" } }
                  : { data: { id: "50000000-0000-4000-8000-000000000001", ...dbAsset }, error: null },
            }),
          };
        },
        update() { return { eq: async () => ({ error: null }) }; },
        async maybeSingle() {
          if (table === "invitations") return { data: dbInv, error: null };
          if (table === "invitation_media_assets") {
            if (filters.r2_key && String(filters.r2_key).startsWith("clients/")) return { data: null, error: null };
            return { data: dbAsset, error: null };
          }
          return { data: null, error: null };
        },
        then(resolve) {
          if (table === "invitation_revisions") resolve({ data: dbRevisions, error: null });
          else resolve({ data: [], error: null });
        },
      };
    },
  };

  const mockR2 = {
    createPrivateDraftPresignedPutUrl: async () => ({
      bucket: "indifdigital-media-private",
      key: dbAsset.r2_key,
      r2Uri: `r2://${dbAsset.r2_key}`,
      uploadUrl: "https://mock.r2.cloudflarestorage.com/presigned-put",
      expiresIn: 300,
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" },
    }),
    inspectAndVerifyPrivateDraft: async () => ({
      valid: true,
      bytes: 12000,
      contentType: "image/webp",
      sha256: "a".repeat(64),
      etag: "etag-1",
    }),
    createPrivatePreviewSignedGetUrl: async () => ({
      signedUrl: "https://mock.r2.cloudflarestorage.com/signed-preview",
      expiresIn: 120,
    }),
    getPublicUrlForKey: (k) => `https://assets.indifdigital.my.id/${k}`,
    promotePrivateAssetToPublic: async () => ({
      publicBucket: "indifdigital-media",
      publicKey: "clients/qa-test-phase3/photos/hero-aaaaaaaa.webp",
      publicUrl: "https://assets.indifdigital.my.id/clients/qa-test-phase3/photos/hero-aaaaaaaa.webp",
      r2Uri: "r2://clients/qa-test-phase3/photos/hero-aaaaaaaa.webp",
      bytes: 12000,
      sha256: "a".repeat(64),
      contentType: "image/webp",
      alreadyExisted: false,
    }),
    deleteMediaObjectFromBucket: async ({ key }) => {
      rollbackDeletedKey = key;
    },
  };

  const security = await loadTs("lib/admin-security.ts", {
    "server-only": {},
    "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
    "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
    "@supabase/supabase-js": { createClient: () => ({}) },
  });
  const commonDeps = {
    "@/lib/admin-auth": { getOwnerAdmin: async () => authState },
    "@/lib/admin-audit": { recordAdminAudit: async () => true },
    "@/lib/admin-security": security,
    "@/lib/invitation-rules": rules,
    "@/lib/media/config": {
      DEFAULT_R2_BUCKET_NAME: "indifdigital-media",
      DEFAULT_R2_PRIVATE_BUCKET_NAME: "indifdigital-media-private",
    },
    "@/lib/media/r2": mockR2,
    "@/lib/media/validation": validation,
  };

  const presignRoute = await loadTs("app/admin/api/media/presign/route.ts", commonDeps);
  const confirmRoute = await loadTs("app/admin/api/media/confirm/route.ts", commonDeps);
  const previewRoute = await loadTs("app/admin/api/media/preview/route.ts", commonDeps);
  const publishRoute = await loadTs("app/admin/api/media/publish/route.ts", commonDeps);
  const deleteRoute = await loadTs("app/admin/api/media/[assetId]/route.ts", commonDeps);

  const jsonReq = (url, body) =>
    new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  // 1. Anonymous (401) & Sales Difa56 (403) blocked on ALL 5 routes
  for (const [state, expectedStatus] of [
    [{ status: "unauthenticated" }, 401],
    [{ status: "forbidden", role: "sales" }, 403],
  ]) {
    authState = state;
    assert.equal((await presignRoute.POST(jsonReq("https://x/admin/api/media/presign", {}))).status, expectedStatus);
    assert.equal((await confirmRoute.POST(jsonReq("https://x/admin/api/media/confirm", {}))).status, expectedStatus);
    assert.equal((await previewRoute.POST(jsonReq("https://x/admin/api/media/preview", {}))).status, expectedStatus);
    assert.equal((await publishRoute.POST(jsonReq("https://x/admin/api/media/publish", {}))).status, expectedStatus);
    assert.equal(
      (await deleteRoute.DELETE(new Request("https://x/admin/api/media/" + assetId, { method: "DELETE" }), { params: Promise.resolve({ assetId }) })).status,
      expectedStatus,
    );
  }

  // 2. Owner (Difa & queentan) tests
  for (const [id, username] of [[difaId, "Difa"], [queentanId, "queentan"]]) {
    authState = { status: "ok", admin: { supabase: mockSupabase, profile: { id, username, role: "owner" } } };
    const presignRes = await presignRoute.POST(
      jsonReq("https://x/admin/api/media/presign", {
        invitationId: invId,
        slot: "cover",
        kind: "photos",
        filename: "hero.webp",
        contentType: "image/webp",
        sizeBytes: 12000,
      }),
    );
    assert.equal(presignRes.status, 200);
    const pBody = await presignRes.json();
    assert.equal(pBody.bucket, "indifdigital-media-private");
  }

  // 3. Cross-tenant preview blocked (403)
  const crossPreview = await previewRoute.POST(
    jsonReq("https://x/admin/api/media/preview", { assetId, invitationId: otherInvId }),
  );
  assert.equal(crossPreview.status, 403);

  // 4. Legacy protected invitation upload blocked (403)
  dbInv = { ...dbInv, slug: "putri-dan-al", is_legacy_protected: true };
  const legacyRes = await presignRoute.POST(
    jsonReq("https://x/admin/api/media/presign", {
      invitationId: invId,
      slot: "cover",
      kind: "photos",
      filename: "hero.webp",
      contentType: "image/webp",
      sizeBytes: 12000,
    }),
  );
  assert.equal(legacyRes.status, 403);
  dbInv = { ...dbInv, slug: "qa-test-phase3", is_legacy_protected: false };

  // 5. Publish without explicit confirmPublish: true rejected (400)
  const noConsent = await publishRoute.POST(
    jsonReq("https://x/admin/api/media/publish", { invitationId: invId, assetIds: [assetId], confirmPublish: false }),
  );
  assert.equal(noConsent.status, 400);

  // 6. Publish DB failure rolls back newly copied public object cleanly (recoverable: true)
  publishInsertShouldFail = true;
  rollbackDeletedKey = null;
  const failedPublish = await publishRoute.POST(
    jsonReq("https://x/admin/api/media/publish", { invitationId: invId, assetIds: [assetId], confirmPublish: true }),
  );
  assert.equal(failedPublish.status, 500);
  const failBody = await failedPublish.json();
  assert.equal(failBody.recoverable, true);
  assert.equal(rollbackDeletedKey, "clients/qa-test-phase3/photos/hero-aaaaaaaa.webp");
  publishInsertShouldFail = false;

  // 7. Delete blocked (409) when referenced by revision rollback snapshot
  dbRevisions = [{ revision_number: 1, snapshot: { cover_path: `r2://${dbAsset.r2_key}` } }];
  const blockedDel = await deleteRoute.DELETE(
    new Request("https://x/admin/api/media/" + assetId, { method: "DELETE" }),
    { params: Promise.resolve({ assetId }) },
  );
  assert.equal(blockedDel.status, 409);
});
