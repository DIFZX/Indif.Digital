import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { consumeAdminActionRateLimit, verifySameOriginAdminRequest } from "@/lib/admin-security";
import {
  executeInvitationLifecycleAction,
  type LifecycleActionInput,
} from "@/lib/invitation-cms-service";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const lifecycleBodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("unpublish") }),
  z.object({ action: z.literal("archive") }),
  z.object({ action: z.literal("discard_working_draft") }),
  z.object({
    action: z.literal("extend_expiry"),
    planTier: z.enum(["3_months", "6_months", "12_months", "lifetime", "custom"]),
    customExpiresAt: z.string().trim().optional().nullable(),
  }),
  z.object({
    action: z.literal("rollback_revision"),
    targetRevisionNumber: z.number().int().min(1),
    expectedCurrentRevision: z.number().int().min(0),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal("rotate_key"),
    confirmRotate: z.boolean(),
  }),
  z.object({
    action: z.literal("save_share_message"),
    shareMessageTemplate: z.string().max(6000),
  }),
]);

export async function POST(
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
  const rl = consumeAdminActionRateLimit(`life-inv:${auth.admin.profile.id}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan aksi lifecycle. Coba lagi sebentar." },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  const body = await request.json().catch(() => null);
  const parsed = lifecycleBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Aksi lifecycle tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const result = await executeInvitationLifecycleAction(
    supabase,
    { id: profile.id, username: profile.username, role: profile.role },
    id,
    parsed.data as LifecycleActionInput,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  const slug = typeof result.data.slug === "string" ? result.data.slug : null;
  if (slug) {
    revalidatePath(`/${slug}`);
    revalidatePath(`/${slug}/dashboard`, "layout");
  }
  revalidatePath(`/admin/invitations/${id}`);
  revalidatePath(`/admin/invitations/${id}/preview`);
  revalidatePath("/admin/invitations");
  revalidatePath("/admin");

  return NextResponse.json(result.data, { status: 200, headers: NO_STORE_HEADERS });
}
