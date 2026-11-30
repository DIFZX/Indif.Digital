import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { consumeAdminActionRateLimit, verifySameOriginAdminRequest } from "@/lib/admin-security";
import { ALL_CONTRACT_SLUGS } from "@/lib/template-contract";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2, "Nama pelanggan minimal 2 karakter.").max(120),
  whatsappPhone: z
    .string()
    .trim()
    .regex(/^[0-9+() -]{8,24}$/, "Masukkan nomor WhatsApp yang valid (8-24 digit)."),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default("")
    .refine((val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), "Format email tidak valid."),
  notes: z.string().trim().max(2000).optional().default(""),
  orderDate: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^\d{4}-\d{2}-\d{2}$/.test(val), "Tanggal pemesanan tidak valid."),
  orderedTemplateSlug: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || ALL_CONTRACT_SLUGS.includes(val), "Template tidak terdaftar."),
  packageTier: z
    .enum(["3_months", "6_months", "12_months", "lifetime", "custom"])
    .optional()
    .default("12_months"),
  paymentStatus: z.enum(["unpaid", "dp", "paid", "refunded"]).optional().default("unpaid"),
});

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export async function GET(request: Request) {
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

  const { supabase, profile } = auth.admin;
  let { data, error } = await supabase
    .from("customers")
    .select(
      "id, full_name, whatsapp_phone, email, notes, order_date, work_status, ordered_template_slug, package_tier, payment_status, created_at, updated_at",
    )
    .order("created_at", { ascending: false });

  if (error && String(error.message ?? "").includes("order_date")) {
    const fallback = await supabase
      .from("customers")
      .select("id, full_name, whatsapp_phone, email, notes, created_at, updated_at")
      .order("created_at", { ascending: false });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) {
    return NextResponse.json(
      {
        actor: { username: profile.username, role: profile.role },
        customers: [],
        migrationPending: true,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      actor: { username: profile.username, role: profile.role },
      customers: data ?? [],
      migrationPending: false,
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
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

  const rl = consumeAdminActionRateLimit(`create-cust:${auth.admin.profile.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan penyimpanan pelanggan. Tunggu sebentar." },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pelanggan belum valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const fullInsert = {
    full_name: parsed.data.fullName,
    whatsapp_phone: normalizeWhatsapp(parsed.data.whatsappPhone),
    email: parsed.data.email || null,
    notes: parsed.data.notes,
    order_date: parsed.data.orderDate || new Date().toISOString().slice(0, 10),
    work_status: "new",
    ordered_template_slug: parsed.data.orderedTemplateSlug || null,
    package_tier: parsed.data.packageTier,
    payment_status: parsed.data.paymentStatus,
    created_by: profile.id,
  };

  let { data, error } = await supabase
    .from("customers")
    .insert(fullInsert)
    .select(
      "id, full_name, whatsapp_phone, email, notes, order_date, work_status, ordered_template_slug, package_tier, payment_status, created_at",
    )
    .single();

  if (error && String(error.message ?? "").includes("order_date")) {
    const basic = await supabase
      .from("customers")
      .insert({
        full_name: fullInsert.full_name,
        whatsapp_phone: fullInsert.whatsapp_phone,
        email: fullInsert.email,
        notes: fullInsert.notes,
        created_by: profile.id,
      })
      .select("id, full_name, whatsapp_phone, email, notes, created_at")
      .single();
    data = basic.data as typeof data;
    error = basic.error;
  }

  if (error || !data) {
    return NextResponse.json(
      { error: "Gagal menyimpan pelanggan baru. Silakan coba kembali." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "create_customer",
    entityType: "customer",
    entityId: data.id,
    metadata: { username: profile.username, full_name: data.full_name, source: "wizard" },
  });

  return NextResponse.json({ customer: data }, { status: 201, headers: NO_STORE_HEADERS });
}
