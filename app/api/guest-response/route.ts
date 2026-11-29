import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase";

const schema = z.object({
  invitationId: z.guid(),
  guestName: z.string().trim().min(2).max(80),
  attendance: z.enum(["attending", "not_attending"]),
  guestCount: z.coerce.number().int().min(1).max(10),
  message: z.string().trim().max(500).optional().default(""),
});

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ message: "Permintaan lintas situs ditolak." }, { status: 403 });
  }
  const referer = request.headers.get("referer") ?? "";
  if (/\/admin(\/|$)/i.test(referer)) {
    return NextResponse.json(
      { message: "Mode pratinjau admin tidak mencatat RSVP atau ucapan ke database." },
      { status: 403 },
    );
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4_096) {
    return NextResponse.json({ message: "Data yang dikirim terlalu besar." }, { status: 413 });
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ message: "Format data tidak didukung." }, { status: 415 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Data yang dikirim belum valid." }, { status: 400 });

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json({ message: "Mode demo aktif. Hubungkan Supabase untuk menyimpan respons." }, { status: 503 });
  }

  const { invitationId, guestName, attendance, guestCount, message } = parsed.data;

  // Check if invitation exists, is published, and has not expired on server clock
  let { data: inv, error: invError } = await supabase
    .from("invitations")
    .select("id, status, expires_at")
    .eq("id", invitationId)
    .maybeSingle();

  if (invError && String(invError.message ?? "").includes("expires_at")) {
    const fallback = await supabase
      .from("invitations")
      .select("id, status")
      .eq("id", invitationId)
      .maybeSingle();
    inv = fallback.data ? { ...fallback.data, expires_at: null } : null;
  }

  if (!inv || (inv.status && inv.status !== "published")) {
    return NextResponse.json({ message: "Undangan tidak ditemukan atau sudah tidak aktif." }, { status: 404 });
  }
  if (inv.expires_at && Number.isFinite(Date.parse(inv.expires_at)) && Date.parse(inv.expires_at) <= Date.now()) {
    return NextResponse.json({ message: "Masa aktif undangan ini telah berakhir." }, { status: 410 });
  }

  const { error: rsvpError } = await supabase.from("rsvps").insert({
    invitation_id: invitationId,
    guest_name: guestName,
    attendance,
    guest_count: attendance === "attending" ? guestCount : 0,
  });

  if (rsvpError) return NextResponse.json({ message: "RSVP belum berhasil disimpan." }, { status: 500 });

  let greeting = null;
  if (message) {
    const { data, error: greetingError } = await supabase
      .from("greetings")
      .insert({
        invitation_id: invitationId,
        guest_name: guestName,
        message,
        attendance,
        is_approved: true,
      })
      .select("id, guest_name, message, attendance, created_at")
      .single();
    if (greetingError) return NextResponse.json({ message: "RSVP tersimpan, tetapi ucapan belum berhasil disimpan." }, { status: 207 });
    greeting = data;
  }

  return NextResponse.json({
    message: message
      ? "Terima kasih, respons dan ucapan Anda sudah tersimpan."
      : "Terima kasih, respons Anda sudah tersimpan.",
    greeting,
  }, { status: 201 });
}
