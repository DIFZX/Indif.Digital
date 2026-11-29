import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_R2_BUCKET_NAME, getR2ServerConfig } from "@/lib/media/config";
import {
  createR2Client,
  promotePrivateAssetToPublic,
} from "@/lib/media/r2";
import { MEDIA_LIMITS, type ManagedMediaKind } from "@/lib/media/validation";
import type { MediaSlotId } from "@/lib/template-capabilities";
import type { CmsOwnerActor, CmsServiceResult } from "@/lib/invitation-cms-service";
import { isPermanentLegacySlug } from "@/lib/invitation-rules";

export const PUTRI_DAN_AL_ID = "1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72";
export const PUTRI_DAN_AL_SLUG = "putri-dan-al";
export const PUTRI_DAN_AL_SANDBOX_PREFIX_SLUG = "qa-test-putri-dan-al";

/**
 * Latest verified production baseline for Putri & AL (synced from production commit `63935e6`).
 * Guarantees future Dynamic CMS cutover and rollback snapshots NEVER revert the revised
 * parent lines back to stale sibling-count wording ("3 bersaudara" / "8 bersaudara").
 */
export const PUTRI_DAN_AL_PRODUCTION_BASELINE = {
  syncedFromCommit: "63935e6",
  syncedAt: "2026-11-29",
  invitationId: PUTRI_DAN_AL_ID,
  slug: PUTRI_DAN_AL_SLUG,
  templateSlug: "blue-garden-v2",
  brideName: "Putri Maharani Febriyansyah",
  brideParents: "Putri pertama dari Bapak Rizal Febriyansyah & Ibu Meta Agustina",
  groomName: "Hikmah Al Amanah",
  groomParents: "Putra ketiga dari Alm. Bapak Rosidin & Ibu Neng Wartikah",
  forbiddenStaleParentTokens: ["3 bersaudara", "8 bersaudara"] as const,
  exclusiveLocalFileCount: 10,
  exclusiveLocalTotalBytes: 5024136,
} as const;

export function assertPutriDanAlLatestRevisionPreserved(row: {
  bride_parents?: string | null;
  groom_parents?: string | null;
}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const bride = (row.bride_parents ?? "").trim();
  const groom = (row.groom_parents ?? "").trim();
  if (bride !== PUTRI_DAN_AL_PRODUCTION_BASELINE.brideParents) {
    errors.push(`bride_parents menyimpang dari revisi production terbaru: "${bride}"`);
  }
  if (groom !== PUTRI_DAN_AL_PRODUCTION_BASELINE.groomParents) {
    errors.push(`groom_parents menyimpang dari revisi production terbaru: "${groom}"`);
  }
  for (const forbidden of PUTRI_DAN_AL_PRODUCTION_BASELINE.forbiddenStaleParentTokens) {
    if (bride.toLowerCase().includes(forbidden) || groom.toLowerCase().includes(forbidden)) {
      errors.push(`Teks lama "${forbidden}" terdeteksi kembali pada data orang tua Putri & AL.`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export type PutriAlExclusiveFileSpec = {
  filename: string;
  localPath: string;
  bytes: number;
  sha256: string;
  contentType: string;
  kind: ManagedMediaKind;
  primarySlot: MediaSlotId;
};

/**
 * Exact verified baseline of the 10 exclusive files in `public/media/invitations/putri-dan-al/`.
 * None of these 10 files are referenced by any other invitation or catalog template.
 * All 10 local files remain untouched on disk and outside `.vercelignore` for instant rollback.
 */
export const PUTRI_DAN_AL_EXCLUSIVE_FILES: readonly PutriAlExclusiveFileSpec[] = [
  {
    filename: "galeri-01-sampul.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-01-sampul.webp",
    bytes: 81366,
    sha256: "1f5db635abcb7ee2dab0fcae5616e0a8edea6faaa3fd81550f0ddc3a7fd9f361",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "cover",
  },
  {
    filename: "galeri-02.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-02.webp",
    bytes: 91192,
    sha256: "1619f3f3d4f4043f52ddefda5c6cbefb2414fa3b6762fe7e553bcf73cd15bb6c",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "gallery",
  },
  {
    filename: "galeri-03.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-03.webp",
    bytes: 108742,
    sha256: "169662b873c68f505d6d155e4832d63bb69c225017d9a179304f3d165c536626",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "gallery",
  },
  {
    filename: "galeri-04.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-04.webp",
    bytes: 46046,
    sha256: "77462d95b5bb8c64e7e2d9bae522d345b325096488e38402043341ebabf894f5",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "gallery",
  },
  {
    filename: "galeri-05.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-05.webp",
    bytes: 57546,
    sha256: "857e528188917f541afd4ddd487275021f842c2a45f9dd9c12ed2c45857d87ff",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "gallery",
  },
  {
    filename: "galeri-06.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-06.webp",
    bytes: 35192,
    sha256: "b3336c96d812aa31ff3ce9f213715b09c8516f2b4bf7da0febde7d69ae71e715",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "gallery",
  },
  {
    filename: "galeri-07-kisah.webp",
    localPath: "/media/invitations/putri-dan-al/galeri-07-kisah.webp",
    bytes: 45076,
    sha256: "7262ebb9e93d16026f1aef5f5458588634f5132cba442127f3613a6029ad3729",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "story_image",
  },
  {
    filename: "mempelai-pria.webp",
    localPath: "/media/invitations/putri-dan-al/mempelai-pria.webp",
    bytes: 39880,
    sha256: "c05a7a4a1bc8b802bcb43bbf78b82f7f609127672376d3dcec4ca909bf40ebc7",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "groom_photo",
  },
  {
    filename: "mempelai-wanita.webp",
    localPath: "/media/invitations/putri-dan-al/mempelai-wanita.webp",
    bytes: 40404,
    sha256: "10fc70e362d2592d7177633cb65c333fe18ea9b5a2d7757bd943f0ce5196ba76",
    contentType: "image/webp",
    kind: "photos",
    primarySlot: "bride_photo",
  },
  {
    filename: "musik-lagu-pernikahan-kita.mp3",
    localPath: "/media/invitations/putri-dan-al/musik-lagu-pernikahan-kita.mp3",
    bytes: 4478894,
    sha256: "a8f59399f8f022d872be7f56d146a36f04aabad52c0c99589d460f50b5e82192",
    contentType: "audio/mpeg",
    kind: "audio",
    primarySlot: "music",
  },
] as const;

/**
 * Shared Blue Garden V2 template assets used by both Putri & AL and the Blue Garden V2 template.
 * These MUST stay untouched locally and are never modified or deleted during Putri & AL migration.
 */
export const PUTRI_DAN_AL_SHARED_TEMPLATE_DEPENDENCIES = [
  "/media/blue-garden-v2/opening-web-720p.mp4",
  "/media/blue-garden-v2/web/01-sky-backdrop.webp",
  "/media/blue-garden-v2/web/03-hanging-wisteria-top.webp",
  "/media/blue-garden-v2/web/04-woodland-left.webp",
  "/media/blue-garden-v2/web/05-woodland-right.webp",
  "/media/blue-garden-v2/web/06-garden-pavilion.webp",
  "/media/blue-garden-v2/web/08-bluebird-left.webp",
  "/media/blue-garden-v2/web/09-bluebird-right.webp",
  "/media/blue-garden-v2/web/10-floral-bottom-hero.webp",
  "/media/blue-garden-v2/web/14-blue-garden-arch-frame.webp",
  "/media/blue-garden-v2/web/15-blue-garden-frame-akhir.webp",
] as const;

export function verifyPutriDanAlLocalFiles(repoRoot = process.cwd()): {
  ok: boolean;
  verifiedCount: number;
  totalBytes: number;
  mismatches: string[];
} {
  const mismatches: string[] = [];
  let totalBytes = 0;

  for (const spec of PUTRI_DAN_AL_EXCLUSIVE_FILES) {
    const abs = path.join(repoRoot, "public", spec.localPath.replace(/^\/+/, ""));
    if (!fs.existsSync(abs)) {
      mismatches.push(`File hilang: ${spec.localPath}`);
      continue;
    }
    const buf = fs.readFileSync(abs);
    const sha = crypto.createHash("sha256").update(buf).digest("hex");
    if (buf.byteLength !== spec.bytes || sha !== spec.sha256) {
      mismatches.push(
        `Checksum berubah pada ${spec.localPath}: expected ${spec.sha256.slice(0, 12)}, got ${sha.slice(0, 12)}`,
      );
    } else {
      totalBytes += buf.byteLength;
    }
  }

  for (const sharedPath of PUTRI_DAN_AL_SHARED_TEMPLATE_DEPENDENCIES) {
    const abs = path.join(repoRoot, "public", sharedPath.replace(/^\/+/, ""));
    if (!fs.existsSync(abs)) {
      mismatches.push(`Shared dependency hilang: ${sharedPath}`);
    }
  }

  return {
    ok: mismatches.length === 0,
    verifiedCount: PUTRI_DAN_AL_EXCLUSIVE_FILES.length - mismatches.length,
    totalBytes,
    mismatches,
  };
}

export function buildPutriDanAlMediaPatchFromUriMap(
  uriByLocalPath: Record<string, string>,
): Record<string, unknown> {
  const req = (localPath: string) => {
    const mapped = uriByLocalPath[localPath];
    if (!mapped) throw new Error(`URI R2 belum tersedia untuk ${localPath}`);
    return mapped;
  };

  return {
    cover_path: req("/media/invitations/putri-dan-al/galeri-01-sampul.webp"),
    profile_path: req("/media/invitations/putri-dan-al/galeri-01-sampul.webp"),
    bride_photo_path: req("/media/invitations/putri-dan-al/mempelai-wanita.webp"),
    groom_photo_path: req("/media/invitations/putri-dan-al/mempelai-pria.webp"),
    story_image_path: req("/media/invitations/putri-dan-al/galeri-07-kisah.webp"),
    gallery_paths: [
      req("/media/invitations/putri-dan-al/galeri-01-sampul.webp"),
      req("/media/invitations/putri-dan-al/galeri-02.webp"),
      req("/media/invitations/putri-dan-al/galeri-03.webp"),
      req("/media/invitations/putri-dan-al/galeri-04.webp"),
      req("/media/invitations/putri-dan-al/galeri-05.webp"),
      req("/media/invitations/putri-dan-al/galeri-06.webp"),
      req("/media/invitations/putri-dan-al/galeri-07-kisah.webp"),
    ],
    music_path: req("/media/invitations/putri-dan-al/musik-lagu-pernikahan-kita.mp3"),
  };
}

/**
 * Stages all 10 exclusive Putri & AL files into `indifdigital-media-private` first,
 * verifies SHA-256 + magic bytes, and promotes to `indifdigital-media` under the
 * target namespace (`qa-test-putri-dan-al` for isolated Fase 4 simulation, or
 * `putri-dan-al` ONLY when production cutover is explicitly authorized later).
 * Local files in `public/media/invitations/putri-dan-al/` are NEVER modified or deleted.
 */
export async function stageAndPromotePutriDanAlMediaToR2(options: {
  mode: "sandbox_test" | "production_cutover";
  repoRoot?: string;
}): Promise<{
  targetSlug: string;
  stagedPrivateKeys: string[];
  promotedPublicObjects: Array<{
    localPath: string;
    publicKey: string;
    r2Uri: string;
    publicUrl: string;
    bytes: number;
    sha256: string;
    kind: ManagedMediaKind;
    slot: MediaSlotId;
    contentType: string;
  }>;
  r2MediaPatch: Record<string, unknown>;
}> {
  const localAudit = verifyPutriDanAlLocalFiles(options.repoRoot);
  if (!localAudit.ok) {
    throw new Error(`Audit file lokal Putri & AL gagal: ${localAudit.mismatches.join("; ")}`);
  }

  const targetSlug =
    options.mode === "sandbox_test" ? PUTRI_DAN_AL_SANDBOX_PREFIX_SLUG : PUTRI_DAN_AL_SLUG;

  const cfg = getR2ServerConfig();
  const client = createR2Client(cfg);

  const stagedPrivateKeys: string[] = [];
  const promotedPublicObjects: Array<{
    localPath: string;
    publicKey: string;
    r2Uri: string;
    publicUrl: string;
    bytes: number;
    sha256: string;
    kind: ManagedMediaKind;
    slot: MediaSlotId;
    contentType: string;
  }> = [];
  const uriByLocalPath: Record<string, string> = {};

  for (const spec of PUTRI_DAN_AL_EXCLUSIVE_FILES) {
    const abs = path.join(options.repoRoot ?? process.cwd(), "public", spec.localPath.replace(/^\/+/, ""));
    const body = fs.readFileSync(abs);
    const baseName = spec.filename.replace(/\.[^.]+$/, "");
    const ext = path.extname(spec.filename).toLowerCase();
    const privateKey = `drafts/${targetSlug}/${spec.kind}/${baseName}-${spec.sha256.slice(0, 8)}${ext}`;

    await client.send(
      new PutObjectCommand({
        Bucket: cfg.privateBucketName,
        Key: privateKey,
        Body: body,
        ContentType: spec.contentType,
        Metadata: {
          sha256: spec.sha256,
          source: "putri-dan-al-migration",
        },
      }),
    );
    stagedPrivateKeys.push(privateKey);

    const promoted = await promotePrivateAssetToPublic(
      {
        privateKey,
        customerSlug: targetSlug,
        kind: spec.kind,
        expectedContentType: spec.contentType,
        maxBytes: MEDIA_LIMITS[spec.kind].maxBytes,
        expectedSha256: spec.sha256,
        expectedBytes: spec.bytes,
        allowTestPrefix: options.mode === "sandbox_test",
        allowConvertedPutriAl: options.mode === "production_cutover",
      },
      cfg,
    );

    uriByLocalPath[spec.localPath] = promoted.r2Uri;
    promotedPublicObjects.push({
      localPath: spec.localPath,
      publicKey: promoted.publicKey,
      r2Uri: promoted.r2Uri,
      publicUrl: promoted.publicUrl,
      bytes: promoted.bytes,
      sha256: promoted.sha256,
      kind: spec.kind,
      slot: spec.primarySlot,
      contentType: promoted.contentType,
    });
  }

  return {
    targetSlug,
    stagedPrivateKeys,
    promotedPublicObjects,
    r2MediaPatch: buildPutriDanAlMediaPatchFromUriMap(uriByLocalPath),
  };
}

export async function executePutriDanAlConversion(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  input: {
    confirmSlug: string;
    r2MediaPatch: Record<string, unknown> | null;
    promotedObjects?: Array<{
      publicKey: string;
      bytes: number;
      sha256: string;
      kind: ManagedMediaKind;
      slot: MediaSlotId;
      contentType: string;
    }>;
    migrationNote?: string;
  },
): Promise<CmsServiceResult<Record<string, unknown>>> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang diizinkan mengonversi Putri & AL." };
  }

  const normalized = input.confirmSlug.trim().toLowerCase();
  if (isPermanentLegacySlug(normalized)) {
    return {
      ok: false,
      status: 403,
      error: `DITOLAK: Pelanggan legacy "${normalized}" terkunci permanen dan dilarang keras dimigrasikan.`,
      code: "PERMANENT_LEGACY_LOCKED",
    };
  }
  if (normalized !== PUTRI_DAN_AL_SLUG) {
    return {
      ok: false,
      status: 403,
      error: `DITOLAK: Mekanisme migrasi ini dikhususkan hanya untuk "putri-dan-al" (bukan "${normalized}").`,
      code: "INVALID_MIGRATION_TARGET",
    };
  }

  const { data, error } = await supabase.rpc("convert_putri_dan_al_to_dynamic", {
    confirm_slug: PUTRI_DAN_AL_SLUG,
    r2_media_patch: input.r2MediaPatch,
    migration_note:
      input.migrationNote || "Konversi terencana Putri & AL ke Dynamic Invitation CMS (Revisi #1 menyimpan media lokal asli)",
  });

  if (error || !data) {
    return {
      ok: false,
      status: 500,
      error: error?.message ?? "Gagal mengeksekusi konversi database Putri & AL.",
    };
  }

  const convObj = data as { id: string; slug: string; current_revision: number };

  if (input.promotedObjects && input.promotedObjects.length > 0) {
    for (const obj of input.promotedObjects) {
      const { data: existing } = await supabase
        .from("invitation_media_assets")
        .select("id")
        .eq("r2_key", obj.publicKey)
        .maybeSingle();
      if (!existing) {
        await supabase.from("invitation_media_assets").insert({
          invitation_id: convObj.id,
          slot: obj.slot,
          kind: obj.kind,
          visibility: "public",
          r2_bucket: DEFAULT_R2_BUCKET_NAME,
          r2_key: obj.publicKey,
          content_type: obj.contentType,
          size_bytes: obj.bytes,
          sha256: obj.sha256,
          status: "published",
          uploaded_by: actor.id,
        });
      }
    }
  }

  return { ok: true, status: 200, data: convObj as unknown as Record<string, unknown> };
}

export async function executePutriDanAlRollbackToLegacy(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
): Promise<CmsServiceResult<Record<string, unknown>>> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang diizinkan menjalankan rollback Putri & AL." };
  }

  const { data, error } = await supabase.rpc("rollback_putri_dan_al_to_legacy");
  if (error || !data) {
    return {
      ok: false,
      status: 500,
      error: error?.message ?? "Gagal mengembalikan Putri & AL ke mode legacy.",
    };
  }

  return { ok: true, status: 200, data: data as Record<string, unknown> };
}
