import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { sanitizeServerErrorMessage, verifySameOriginAdminRequest } from "@/lib/admin-security";
import { DEFAULT_R2_BUCKET_NAME, DEFAULT_R2_PRIVATE_BUCKET_NAME } from "@/lib/media/config";
import { createPrivatePreviewSignedGetUrl, getPublicUrlForKey } from "@/lib/media/r2";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const previewSchema = z.object({
  assetId: z.string().regex(UUID_PATTERN),
  invitationId: z.string().regex(UUID_PATTERN),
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
    return NextResponse.json({ error: "Akses ditolak. Akun Sales tidak memiliki izin preview media privat." }, { status: 403, headers: NO_STORE });
  }

  const parsed = previewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Parameter preview tidak valid." }, { status: 400, headers: NO_STORE });
  }

  const { assetId, invitationId } = parsed.data;
  const { supabase } = auth.admin;

  const { data: asset, error: assetErr } = await supabase
    .from("invitation_media_assets")
    .select("id, invitation_id, visibility, r2_bucket, r2_key, content_type, status")
    .eq("id", assetId)
    .maybeSingle();

  if (assetErr || !asset || asset.status === "deleted") {
    return NextResponse.json({ error: "Aset media tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }

  // Strict cross-tenant isolation check
  if (asset.invitation_id !== invitationId) {
    return NextResponse.json(
      { error: "Akses ditolak: aset media tidak dimiliki oleh undangan ini." },
      { status: 403, headers: NO_STORE },
    );
  }

  const { data: invitation } = await supabase
    .from("invitations")
    .select("id, slug, is_legacy_protected")
    .eq("id", invitationId)
    .maybeSingle();

  if (!invitation) {
    return NextResponse.json({ error: "Undangan terkait tidak ditemukan." }, { status: 404, headers: NO_STORE });
  }

  try {
    if (asset.visibility === "public" && asset.r2_bucket === DEFAULT_R2_BUCKET_NAME) {
      return NextResponse.json(
        {
          assetId: asset.id,
          visibility: "public",
          contentType: asset.content_type,
          previewUrl: getPublicUrlForKey(asset.r2_key),
          expiresIn: null,
        },
        { status: 200, headers: NO_STORE },
      );
    }

    if (asset.r2_bucket !== DEFAULT_R2_PRIVATE_BUCKET_NAME) {
      return NextResponse.json({ error: "Konfigurasi bucket aset tidak valid." }, { status: 400, headers: NO_STORE });
    }

    const signed = await createPrivatePreviewSignedGetUrl({
      key: asset.r2_key,
      requiredTenantSlug: invitation.slug,
      expiresInSeconds: 120,
      allowTestPrefix: true,
      allowConvertedPutriAl: invitation.slug === "putri-dan-al" && !invitation.is_legacy_protected,
    });

    return NextResponse.json(
      {
        assetId: asset.id,
        visibility: "private",
        contentType: asset.content_type,
        previewUrl: signed.signedUrl,
        expiresIn: signed.expiresIn,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (err) {
    const message = sanitizeServerErrorMessage(err, "Gagal membuat signed preview URL.");
    return NextResponse.json({ error: message }, { status: 403, headers: NO_STORE });
  }
}
