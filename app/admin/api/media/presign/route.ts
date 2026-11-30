import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import {
  consumeAdminActionRateLimit,
  sanitizeServerErrorMessage,
  verifySameOriginAdminRequest,
} from "@/lib/admin-security";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import { createPrivateDraftPresignedPutUrl } from "@/lib/media/r2";
import { isValidMediaSlot, validateTenantMediaSlug, validateUploadMetadata } from "@/lib/media/validation";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const presignSchema = z.object({
  invitationId: z.string().regex(UUID_PATTERN),
  slot: z.string().refine(isValidMediaSlot),
  kind: z.enum(["photos", "audio", "video"]),
  filename: z.string().trim().min(3).max(160),
  contentType: z.string().trim().min(3).max(120),
  sizeBytes: z.coerce.number().int().positive(),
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
    return NextResponse.json({ error: "Akses ditolak. Hanya role Owner yang dapat mengunggah media." }, { status: 403, headers: NO_STORE });
  }

  const rl = consumeAdminActionRateLimit(`media-presign:${auth.admin.profile.id}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan upload dalam 1 menit. Tunggu sebentar." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const parsed = presignSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload permintaan upload tidak valid." }, { status: 400, headers: NO_STORE });
  }

  const { invitationId, slot, kind, filename, contentType, sizeBytes } = parsed.data;
  const metaCheck = validateUploadMetadata({ kind, slot, filename, contentType, sizeBytes });
  if (!metaCheck.valid) {
    return NextResponse.json({ error: metaCheck.reason }, { status: 400, headers: NO_STORE });
  }

  const { supabase } = auth.admin;
  const { data: invitation, error: invErr } = await supabase
    .from("invitations")
    .select("id, slug, is_legacy_protected")
    .eq("id", invitationId)
    .maybeSingle();

  if (invErr || !invitation) {
    return NextResponse.json({ error: "Undangan target tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }

  if (isInvitationRecordLocked(invitation)) {
    return NextResponse.json(
      { error: "Undangan production lama terkunci permanen dan tidak menerima upload R2." },
      { status: 403, headers: NO_STORE },
    );
  }

  const allowConvertedPutriAl = invitation.slug === "putri-dan-al" && !invitation.is_legacy_protected;
  const slugCheck = validateTenantMediaSlug(invitation.slug, {
    allowTestPrefix: true,
    allowConvertedPutriAl,
  });
  if (!slugCheck.valid) {
    return NextResponse.json({ error: slugCheck.reason }, { status: 403, headers: NO_STORE });
  }

  try {
    const presigned = await createPrivateDraftPresignedPutUrl({
      tenantSlug: slugCheck.normalized,
      slot,
      kind,
      filename,
      contentType,
      sizeBytes,
      expiresInSeconds: 120,
      allowTestPrefix: true,
      allowConvertedPutriAl,
    });

    return NextResponse.json(
      {
        invitationId: invitation.id,
        tenantSlug: slugCheck.normalized,
        slot,
        kind,
        bucket: presigned.bucket,
        key: presigned.key,
        uploadUrl: presigned.uploadUrl,
        expiresIn: presigned.expiresIn,
        headers: presigned.headers,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (err) {
    const message = sanitizeServerErrorMessage(err, "Gagal menyiapkan URL upload privat R2.");
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
