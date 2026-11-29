import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { createDynamicInvitationDraft } from "@/lib/invitation-cms-service";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const createSchema = z.object({
  customerId: z.string().trim().optional().nullable(),
  templateSlug: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(3).max(80),
  brideName: z.string().trim().min(2).max(160),
  brideShortName: z.string().trim().min(1).max(60),
  groomName: z.string().trim().min(2).max(160),
  groomShortName: z.string().trim().min(1).max(60),
  eventDate: z.string().trim().optional(),
  planTier: z.enum(["3_months", "6_months", "12_months", "lifetime", "custom"]).optional(),
});

export async function POST(request: Request) {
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

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pembuatan undangan belum valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const result = await createDynamicInvitationDraft(
    supabase,
    { id: profile.id, username: profile.username, role: profile.role },
    parsed.data,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  revalidatePath("/admin/invitations");
  revalidatePath("/admin/customers");
  revalidatePath("/admin");

  return NextResponse.json(result.data, { status: 201, headers: NO_STORE_HEADERS });
}
