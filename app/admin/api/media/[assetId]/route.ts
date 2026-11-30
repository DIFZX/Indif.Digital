import { NextResponse } from "next/server";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import {
  consumeAdminActionRateLimit,
  sanitizeServerErrorMessage,
  verifySameOriginAdminRequest,
} from "@/lib/admin-security";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import { deleteMediaObjectFromBucket } from "@/lib/media/r2";
import { findMediaAssetReferences } from "@/lib/media/validation";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function DELETE(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  const originCheck = verifySameOriginAdminRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403, headers: NO_STORE });
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json({ error: "Autentikasi admin diperlukan." }, { status: 401, headers: NO_STORE });
  }
  if (auth.status === "forbidden") {
    return NextResponse.json({ error: "Akses ditolak. Akun Sales tidak dapat menghapus media." }, { status: 403, headers: NO_STORE });
  }

  const rl = consumeAdminActionRateLimit(`media-del:${auth.admin.profile.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan penghapusan media. Tunggu sebentar." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const { assetId } = await context.params;
  if (!UUID_PATTERN.test(assetId)) {
    return NextResponse.json({ error: "ID aset media tidak valid." }, { status: 400, headers: NO_STORE });
  }

  const { supabase, profile } = auth.admin;
  const { data: asset, error: assetErr } = await supabase
    .from("invitation_media_assets")
    .select("id, invitation_id, visibility, r2_bucket, r2_key, status")
    .eq("id", assetId)
    .maybeSingle();

  if (assetErr || !asset || asset.status === "deleted") {
    return NextResponse.json({ error: "Aset media tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }

  const { data: invitation } = await supabase
    .from("invitations")
    .select(
      "id, slug, status, is_legacy_protected, cover_path, profile_path, bride_photo_path, groom_photo_path, story_image_path, music_path, gallery_paths, theme_overrides, working_draft",
    )
    .eq("id", asset.invitation_id)
    .maybeSingle();

  if (!invitation) {
    return NextResponse.json({ error: "Undangan pemilik media tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }

  if (isInvitationRecordLocked(invitation)) {
    return NextResponse.json(
      { error: "Media undangan production lama terkunci permanen dan tidak boleh dihapus." },
      { status: 403, headers: NO_STORE },
    );
  }

  const { data: revisions } = await supabase
    .from("invitation_revisions")
    .select("revision_number, snapshot")
    .eq("invitation_id", invitation.id);

  const refs = findMediaAssetReferences({
    r2Key: asset.r2_key,
    invitationRow: invitation as unknown as Record<string, unknown>,
    revisionSnapshots: (revisions ?? []) as Array<{
      revision_number: number;
      snapshot: Record<string, unknown>;
    }>,
  });

  if (!refs.canDelete) {
    return NextResponse.json(
      {
        error: refs.referencedByActiveInvitation
          ? "Media tidak dapat dihapus karena masih digunakan oleh undangan aktif."
          : `Media tidak dapat dihapus karena masih direferensikan oleh riwayat revisi rollback (#${refs.referencedByRevisions.join(", #")}).`,
        referencedByActiveInvitation: refs.referencedByActiveInvitation,
        referencedByRevisions: refs.referencedByRevisions,
      },
      { status: 409, headers: NO_STORE },
    );
  }

  const requiredPrefix =
    asset.visibility === "private" ? `drafts/${invitation.slug}` : `clients/${invitation.slug}`;

  try {
    await deleteMediaObjectFromBucket({
      bucket: asset.r2_bucket,
      key: asset.r2_key,
      requiredPrefix,
    });
  } catch (err) {
    const message = sanitizeServerErrorMessage(err, "Gagal menghapus objek di Cloudflare R2.");
    return NextResponse.json({ error: message }, { status: 502, headers: NO_STORE });
  }

  await supabase
    .from("invitation_media_assets")
    .update({ status: "deleted" })
    .eq("id", asset.id);

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "delete_media_asset",
    entityType: "media",
    entityId: asset.id,
    metadata: {
      username: profile.username,
      slug: invitation.slug,
      bucket: asset.r2_bucket,
      visibility: asset.visibility,
    },
  });

  return NextResponse.json({ deleted: true, assetId: asset.id }, { status: 200, headers: NO_STORE });
}
