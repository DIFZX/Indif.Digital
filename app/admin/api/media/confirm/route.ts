import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { consumeAdminActionRateLimit, verifySameOriginAdminRequest } from "@/lib/admin-security";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import { DEFAULT_R2_PRIVATE_BUCKET_NAME } from "@/lib/media/config";
import { inspectAndVerifyPrivateDraft } from "@/lib/media/r2";
import { isValidMediaSlot, MEDIA_LIMITS, MEDIA_SLOT_TO_KIND } from "@/lib/media/validation";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const confirmSchema = z.object({
  invitationId: z.string().regex(UUID_PATTERN),
  slot: z.string().refine(isValidMediaSlot),
  kind: z.enum(["photos", "audio", "video"]),
  key: z.string().trim().min(10).max(512),
  contentType: z.string().trim().min(3).max(120),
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
    return NextResponse.json({ error: "Akses ditolak. Hanya role Owner yang dapat mengonfirmasi media." }, { status: 403, headers: NO_STORE });
  }

  const rl = consumeAdminActionRateLimit(`media-confirm:${auth.admin.profile.id}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan verifikasi upload. Tunggu sebentar." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Data konfirmasi upload tidak valid." }, { status: 400, headers: NO_STORE });
  }

  const { invitationId, slot, kind, key, contentType } = parsed.data;
  if (MEDIA_SLOT_TO_KIND[slot] !== kind) {
    return NextResponse.json({ error: "Slot media tidak cocok dengan kategori file." }, { status: 400, headers: NO_STORE });
  }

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

  const verified = await inspectAndVerifyPrivateDraft({
    key,
    requiredTenantSlug: invitation.slug,
    expectedContentType: contentType,
    maxBytes: MEDIA_LIMITS[kind].maxBytes,
    allowTestPrefix: true,
    allowConvertedPutriAl: invitation.slug === "putri-dan-al" && !invitation.is_legacy_protected,
  });

  if (!verified.valid) {
    return NextResponse.json(
      { error: verified.reason, cleanedUp: verified.cleanedUp },
      { status: 422, headers: NO_STORE },
    );
  }

  const { data: asset, error: insertErr } = await supabase
    .from("invitation_media_assets")
    .insert({
      invitation_id: invitation.id,
      slot,
      kind,
      visibility: "private",
      r2_bucket: DEFAULT_R2_PRIVATE_BUCKET_NAME,
      r2_key: key,
      content_type: verified.contentType,
      size_bytes: verified.bytes,
      sha256: verified.sha256,
      status: "draft",
      uploaded_by: profile.id,
    })
    .select("id, invitation_id, slot, kind, visibility, r2_bucket, r2_key, content_type, size_bytes, sha256, status, created_at, updated_at")
    .single();

  if (insertErr || !asset) {
    return NextResponse.json(
      { error: "File terverifikasi di R2 privat, tetapi gagal dicatat ke database." },
      { status: 500, headers: NO_STORE },
    );
  }

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "upload_draft_media",
    entityType: "media",
    entityId: asset.id,
    metadata: {
      username: profile.username,
      slug: invitation.slug,
      slot,
      kind,
      bucket: DEFAULT_R2_PRIVATE_BUCKET_NAME,
      bytes: verified.bytes,
    },
  });

  return NextResponse.json({ asset }, { status: 201, headers: NO_STORE });
}
