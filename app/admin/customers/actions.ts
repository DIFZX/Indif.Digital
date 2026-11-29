"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { REGISTERED_TEMPLATE_SLUGS } from "@/lib/template-capabilities";

export type CustomerActionState = {
  success?: boolean;
  message?: string;
  error?: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const customerPayloadSchema = z.object({
  fullName: z.string().trim().min(2, "Nama pelanggan minimal 2 karakter.").max(120),
  whatsappPhone: z
    .string()
    .trim()
    .regex(/^[0-9+() -]{8,24}$/, "Masukkan nomor WhatsApp yang valid (8-24 digit)."),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), "Format email tidak valid."),
  notes: z.string().trim().max(2000).optional().default(""),
  orderDate: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^\d{4}-\d{2}-\d{2}$/.test(val), "Format tanggal pemesanan tidak valid."),
  workStatus: z
    .enum(["new", "in_progress", "review", "published", "completed", "cancelled"])
    .optional()
    .default("new"),
  orderedTemplateSlug: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || REGISTERED_TEMPLATE_SLUGS.includes(val), "Template pilihan tidak terdaftar."),
  packageTier: z
    .enum(["3_months", "6_months", "12_months", "lifetime", "custom"])
    .optional()
    .default("12_months"),
  paymentStatus: z
    .enum(["unpaid", "dp", "paid", "refunded"])
    .optional()
    .default("unpaid"),
});

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export async function saveCustomer(
  _prevState: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return { error: "Sesi admin telah berakhir. Silakan login kembali." };
  }
  if (auth.status === "forbidden") {
    return { error: "Akses ditolak. Hanya akun Owner yang dapat mengelola data pelanggan." };
  }

  const rawId = String(formData.get("customerId") ?? "").trim();
  if (rawId && !UUID_PATTERN.test(rawId)) {
    return { error: "ID pelanggan tidak valid." };
  }

  const parsed = customerPayloadSchema.safeParse({
    fullName: formData.get("fullName"),
    whatsappPhone: formData.get("whatsappPhone"),
    email: formData.get("email") ?? "",
    notes: formData.get("notes") ?? "",
    orderDate: String(formData.get("orderDate") ?? "").trim() || undefined,
    workStatus: String(formData.get("workStatus") ?? "").trim() || "new",
    orderedTemplateSlug: String(formData.get("orderedTemplateSlug") ?? "").trim() || undefined,
    packageTier: String(formData.get("packageTier") ?? "").trim() || "12_months",
    paymentStatus: String(formData.get("paymentStatus") ?? "").trim() || "unpaid",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Periksa kembali data pelanggan." };
  }

  const { supabase, profile } = auth.admin;
  const basicPayload = {
    full_name: parsed.data.fullName,
    whatsapp_phone: normalizeWhatsapp(parsed.data.whatsappPhone),
    email: parsed.data.email || null,
    notes: parsed.data.notes,
  };
  const extendedPayload = {
    ...basicPayload,
    order_date: parsed.data.orderDate || new Date().toISOString().slice(0, 10),
    work_status: parsed.data.workStatus,
    ordered_template_slug: parsed.data.orderedTemplateSlug || null,
    package_tier: parsed.data.packageTier,
    payment_status: parsed.data.paymentStatus,
  };

  if (rawId) {
    let { data, error } = await supabase
      .from("customers")
      .update(extendedPayload)
      .eq("id", rawId)
      .select("id")
      .maybeSingle();

    if (error && String(error.message ?? "").includes("order_date")) {
      const fallback = await supabase
        .from("customers")
        .update(basicPayload)
        .eq("id", rawId)
        .select("id")
        .maybeSingle();
      data = fallback.data;
      error = fallback.error;
    }

    if (error || !data) {
      return { error: "Perubahan pelanggan belum berhasil disimpan." };
    }

    await recordAdminAudit(supabase, {
      actorId: profile.id,
      actorRole: profile.role,
      action: "update_customer",
      entityType: "customer",
      entityId: rawId,
      metadata: {
        username: profile.username,
        full_name: extendedPayload.full_name,
        work_status: extendedPayload.work_status,
        payment_status: extendedPayload.payment_status,
      },
    });

    revalidatePath("/admin/customers");
    revalidatePath("/admin");
    return { success: true, message: "Data pelanggan berhasil diperbarui." };
  }

  let { data, error } = await supabase
    .from("customers")
    .insert({ ...extendedPayload, created_by: profile.id })
    .select("id")
    .single();

  if (error && String(error.message ?? "").includes("order_date")) {
    const fallback = await supabase
      .from("customers")
      .insert({ ...basicPayload, created_by: profile.id })
      .select("id")
      .single();
    data = fallback.data;
    error = fallback.error;
  }

  if (error || !data) {
    return { error: "Pelanggan baru belum berhasil disimpan." };
  }

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "create_customer",
    entityType: "customer",
    entityId: data.id,
    metadata: {
      username: profile.username,
      full_name: extendedPayload.full_name,
      payment_status: extendedPayload.payment_status,
    },
  });

  revalidatePath("/admin/customers");
  revalidatePath("/admin");
  return { success: true, message: "Pelanggan baru berhasil ditambahkan." };
}

export async function deleteCustomer(
  _prevState: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return { error: "Sesi admin telah berakhir. Silakan login kembali." };
  }
  if (auth.status === "forbidden") {
    return { error: "Akses ditolak. Hanya akun Owner yang dapat menghapus data pelanggan." };
  }

  const customerId = String(formData.get("customerId") ?? "").trim();
  if (!UUID_PATTERN.test(customerId)) {
    return { error: "ID pelanggan tidak valid." };
  }

  const { supabase, profile } = auth.admin;
  const { data, error } = await supabase
    .from("customers")
    .delete()
    .eq("id", customerId)
    .select("id, full_name")
    .maybeSingle();

  if (error || !data) {
    return { error: "Pelanggan belum berhasil dihapus." };
  }

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "delete_customer",
    entityType: "customer",
    entityId: customerId,
    metadata: { username: profile.username, full_name: data.full_name },
  });

  revalidatePath("/admin/customers");
  revalidatePath("/admin");
  return { success: true, message: `Pelanggan "${data.full_name}" berhasil dihapus.` };
}
