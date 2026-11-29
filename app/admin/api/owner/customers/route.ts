import { NextResponse } from "next/server";
import { getOwnerAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/**
 * Owner-only API Route Handler placed strictly under `/admin/api/**` so the
 * admin session cookie (`path: "/admin"`, `sameSite: "strict"`) never leaks
 * outside `/admin/*`.
 */
export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json(
      { error: "Permintaan lintas situs ditolak." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Autentikasi admin diperlukan." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      { error: "Akses ditolak. Endpoint ini khusus role Owner." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { supabase, profile } = auth.admin;
  const { data, error } = await supabase
    .from("customers")
    .select("id, full_name, whatsapp_phone, email, notes, created_at, updated_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      {
        actor: { username: profile.username, role: profile.role },
        customers: [],
        migrationPending: true,
      },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return NextResponse.json(
    {
      actor: { username: profile.username, role: profile.role },
      customers: data ?? [],
      migrationPending: false,
    },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
}
