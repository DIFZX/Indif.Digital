import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { consumeAdminActionRateLimit, verifySameOriginAdminRequest } from "@/lib/admin-security";
import {
  deleteDynamicInvitationDraft,
  saveDynamicInvitationDraft,
} from "@/lib/invitation-cms-service";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const patchBodySchema = z.object({
  expectedRevision: z.number().int().min(0),
  patch: z.record(z.string(), z.unknown()),
  isAutosave: z.boolean().optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originCheck = verifySameOriginAdminRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Autentikasi admin diperlukan." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      { error: "Akses ditolak. Endpoint ini khusus role Owner." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { error: "ID undangan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const { supabase } = auth.admin;

  const [invRes, revRes, mediaRes, accessRes, rsvpRes, greetRes, viewRes] = await Promise.all([
    supabase
      .from("invitations")
      .select("*, template:templates(id, slug, name, theme, is_active, catalog_status)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("invitation_revisions")
      .select("id, revision_number, snapshot, change_note, actor_id, created_at")
      .eq("invitation_id", id)
      .order("revision_number", { ascending: false }),
    supabase
      .from("invitation_media_assets")
      .select("id, invitation_id, slot, kind, visibility, r2_bucket, r2_key, content_type, size_bytes, sha256, status, created_at")
      .eq("invitation_id", id)
      .neq("status", "deleted")
      .order("created_at", { ascending: false }),
    supabase
      .from("invitation_dashboard_access")
      .select("access_token, share_message_template, updated_at")
      .eq("invitation_id", id)
      .maybeSingle(),
    supabase
      .from("rsvps")
      .select("id, guest_name, attendance, guest_count, created_at")
      .eq("invitation_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("greetings")
      .select("id, guest_name, message, attendance, created_at")
      .eq("invitation_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("invitation_views")
      .select("visitor_id", { count: "exact", head: true })
      .eq("invitation_id", id),
  ]);

  if (invRes.error || !invRes.data) {
    return NextResponse.json(
      { error: "Undangan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const locked = isInvitationRecordLocked(invRes.data);

  return NextResponse.json(
    {
      invitation: invRes.data,
      isLocked: locked,
      revisions: revRes.data ?? [],
      mediaAssets: mediaRes.data ?? [],
      dashboardAccess: locked ? null : (accessRes.data ?? null),
      rsvps: rsvpRes.data ?? [],
      greetings: greetRes.data ?? [],
      viewCount: viewRes.count ?? 0,
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originCheck = verifySameOriginAdminRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Autentikasi admin diperlukan." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      { error: "Akses ditolak. Endpoint ini khusus role Owner." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { error: "ID undangan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const rl = consumeAdminActionRateLimit(`del-inv:${auth.admin.profile.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan penghapusan. Coba lagi sebentar." },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  const { supabase, profile } = auth.admin;
  const result = await deleteDynamicInvitationDraft(
    supabase,
    { id: profile.id, username: profile.username, role: profile.role },
    id,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  revalidatePath("/admin/invitations");
  revalidatePath("/admin");
  return NextResponse.json(result.data, { status: 200, headers: NO_STORE_HEADERS });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originCheck = verifySameOriginAdminRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Autentikasi admin diperlukan." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      { error: "Akses ditolak. Endpoint ini khusus role Owner." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { error: "ID undangan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const rl = consumeAdminActionRateLimit(`patch-inv:${auth.admin.profile.id}`, 180, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan penyimpanan draft. Tunggu sebentar." },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  const body = await request.json().catch(() => null);
  const parsed = patchBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Payload penyimpanan draft tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const result = await saveDynamicInvitationDraft(
    supabase,
    { id: profile.id, username: profile.username, role: profile.role },
    id,
    parsed.data,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  revalidatePath(`/admin/invitations/${id}`);
  revalidatePath(`/admin/invitations/${id}/preview`);
  if (!parsed.data.isAutosave) {
    revalidatePath("/admin/invitations");
  }

  return NextResponse.json(result.data, { status: 200, headers: NO_STORE_HEADERS });
}
