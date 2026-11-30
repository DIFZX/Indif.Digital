import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import {
  consumeAdminActionRateLimit,
  sanitizeServerErrorMessage,
  verifySameOriginAdminRequest,
} from "@/lib/admin-security";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import { DEFAULT_R2_BUCKET_NAME } from "@/lib/media/config";
import { deleteMediaObjectFromBucket, promotePrivateAssetToPublic } from "@/lib/media/r2";
import { MEDIA_LIMITS, type ManagedMediaKind } from "@/lib/media/validation";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const publishSchema = z.object({
  invitationId: z.string().regex(UUID_PATTERN),
  assetIds: z.array(z.string().regex(UUID_PATTERN)).min(1).max(30),
  confirmPublish: z.literal(true),
});

export async function POST(request: Request) {
  const originCheck = verifySameOriginAdminRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403, headers: NO_STORE });
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json({ error: "Autentikasi admin diperlukan." }, { status: 401, headers: NO_STORE });
  }
  if (auth.status === "forbidden") {
    return NextResponse.json({ error: "Akses ditolak. Hanya role Owner yang dapat mempublikasikan media." }, { status: 403, headers: NO_STORE });
  }

  const rl = consumeAdminActionRateLimit(`media-publish:${auth.admin.profile.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan publikasi media. Tunggu sebentar." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const parsed = publishSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Publikasi memerlukan persetujuan eksplisit (confirmPublish: true) dan daftar aset yang valid." },
      { status: 400, headers: NO_STORE },
    );
  }

  const { invitationId, assetIds } = parsed.data;
  const { supabase, profile } = auth.admin;

  const { data: invitation, error: invErr } = await supabase
    .from("invitations")
    .select("id, slug, is_legacy_protected")
    .eq("id", invitationId)
    .maybeSingle();

  if (invErr || !invitation) {
    return NextResponse.json({ error: "Undangan target tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }
  if (isInvitationRecordLocked(invitation)) {
    return NextResponse.json({ error: "Undangan production lama terkunci permanen." }, { status: 403, headers: NO_STORE });
  }

  const { data: draftAssets, error: loadErr } = await supabase
    .from("invitation_media_assets")
    .select("id, invitation_id, slot, kind, visibility, r2_bucket, r2_key, content_type, size_bytes, sha256, status")
    .in("id", assetIds);

  if (loadErr || !draftAssets || draftAssets.length === 0) {
    return NextResponse.json({ error: "Aset draft tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }

  // Enforce strict tenant isolation across all requested assetIds
  const foreignAsset = draftAssets.find((a) => a.invitation_id !== invitationId);
  if (foreignAsset) {
    return NextResponse.json(
      { error: "Publikasi ditolak: terdapat aset milik pelanggan lain." },
      { status: 403, headers: NO_STORE },
    );
  }

  const publishedResults: Array<{
    sourceAssetId: string;
    publicAssetId: string;
    r2Uri: string;
    publicKey: string;
    publicUrl: string;
    alreadyExisted: boolean;
  }> = [];

  for (const draft of draftAssets) {
    if (draft.visibility === "public" && draft.status === "published") {
      publishedResults.push({
        sourceAssetId: draft.id,
        publicAssetId: draft.id,
        r2Uri: `r2://${draft.r2_key}`,
        publicKey: draft.r2_key,
        publicUrl: `https://assets.indifdigital.my.id/${draft.r2_key}`,
        alreadyExisted: true,
      });
      continue;
    }

    const kind = draft.kind as ManagedMediaKind;
    let promoted;
    try {
      promoted = await promotePrivateAssetToPublic({
        privateKey: draft.r2_key,
        customerSlug: invitation.slug,
        kind,
        expectedContentType: draft.content_type,
        maxBytes: MEDIA_LIMITS[kind].maxBytes,
        expectedSha256: draft.sha256,
        expectedBytes: draft.size_bytes,
        allowTestPrefix: true,
        allowConvertedPutriAl: invitation.slug === "putri-dan-al" && !invitation.is_legacy_protected,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error: sanitizeServerErrorMessage(err, "Gagal menyalin media ke bucket publik."),
          recoverable: true,
          publishedSoFar: publishedResults,
        },
        { status: 502, headers: NO_STORE },
      );
    }

    // Idempotent DB registration (upsert-like check by r2_key + invitation_id)
    const { data: existingPublic } = await supabase
      .from("invitation_media_assets")
      .select("id")
      .eq("r2_key", promoted.publicKey)
      .eq("invitation_id", invitation.id)
      .maybeSingle();

    let publicAssetId = existingPublic?.id ?? null;

    if (!publicAssetId) {
      const { data: inserted, error: insertErr } = await supabase
        .from("invitation_media_assets")
        .insert({
          invitation_id: invitation.id,
          slot: draft.slot,
          kind: draft.kind,
          visibility: "public",
          r2_bucket: DEFAULT_R2_BUCKET_NAME,
          r2_key: promoted.publicKey,
          content_type: promoted.contentType,
          size_bytes: promoted.bytes,
          sha256: promoted.sha256,
          status: "published",
          uploaded_by: profile.id,
        })
        .select("id")
        .single();

      if (insertErr || !inserted) {
        // Recoverable rollback: remove newly copied public object if it did not exist before,
        // while keeping the private draft intact for safe retry.
        if (!promoted.alreadyExisted) {
          await deleteMediaObjectFromBucket({
            bucket: DEFAULT_R2_BUCKET_NAME,
            key: promoted.publicKey,
            requiredPrefix: `clients/${invitation.slug}`,
          }).catch(() => {});
        }
        return NextResponse.json(
          {
            error: "Gagal mencatat media publik ke database. Draft privat tetap aman dan publikasi dapat dicoba ulang.",
            recoverable: true,
            publishedSoFar: publishedResults,
          },
          { status: 500, headers: NO_STORE },
        );
      }
      publicAssetId = inserted.id;
    }

    publishedResults.push({
      sourceAssetId: draft.id,
      publicAssetId,
      r2Uri: promoted.r2Uri,
      publicKey: promoted.publicKey,
      publicUrl: promoted.publicUrl,
      alreadyExisted: promoted.alreadyExisted,
    });
  }

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "publish_media_assets",
    entityType: "media",
    entityId: invitation.id,
    metadata: {
      username: profile.username,
      slug: invitation.slug,
      count: publishedResults.length,
    },
  });

  return NextResponse.json({ published: publishedResults }, { status: 200, headers: NO_STORE });
}
