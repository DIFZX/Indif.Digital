import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { scanOrCleanupDraftOrphans } from "@/lib/invitation-cms-service";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const cleanupBodySchema = z.object({
  tenantSlug: z.string().trim().max(80).optional(),
  minAgeMinutes: z.number().int().min(0).max(43200).optional(),
  dryRun: z.boolean().optional().default(true),
  confirmDelete: z.boolean().optional().default(false),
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

  const body = await request.json().catch(() => ({}));
  const parsed = cleanupBodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parameter pemindaian orphan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const result = await scanOrCleanupDraftOrphans(
    supabase,
    { id: profile.id, username: profile.username, role: profile.role },
    parsed.data,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(result.data, { status: 200, headers: NO_STORE_HEADERS });
}
