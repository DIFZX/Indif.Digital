import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { publishDynamicInvitation } from "@/lib/invitation-cms-service";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const publishBodySchema = z.object({
  expectedRevision: z.number().int().min(0),
  confirmPublish: z.boolean(),
  changeNote: z.string().trim().max(300).optional(),
  patch: z.record(z.string(), z.unknown()).optional(),
  shareMessageTemplate: z.string().max(6000).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json(
      { error: "Permintaan lintas situs ditolak." },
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
  const body = await request.json().catch(() => null);
  const parsed = publishBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Payload publikasi tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const result = await publishDynamicInvitation(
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

  revalidatePath(`/${result.data.slug}`);
  revalidatePath(`/${result.data.slug}/dashboard`, "layout");
  revalidatePath(`/admin/invitations/${id}`);
  revalidatePath(`/admin/invitations/${id}/preview`);
  revalidatePath("/admin/invitations");
  revalidatePath("/admin/storage");
  revalidatePath("/admin");

  return NextResponse.json(result.data, { status: 200, headers: NO_STORE_HEADERS });
}
