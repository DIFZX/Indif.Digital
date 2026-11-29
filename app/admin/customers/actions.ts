"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";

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
    .regex(/^[0-9+() -]{8,24}$/, "Masukkan nomor WhatsApp yang valid (8–24 digit)."),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), "Format email tidak valid."),
  notes: z.string().trim().max(2000).optional().default(""),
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
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Periksa kembali data pelanggan." };
  }

  const { supabase, profile } = auth.admin;
  const payload = {
    full_name: parsed.data.fullName,
    whatsapp_phone: normalizeWhatsapp(parsed.data.whatsappPhone),
    email: parsed.data.email || null,
    notes: parsed.data.notes,
  };

  if (rawId) {
    const { data, error } = await supabase
      .from("customers")
      .update(payload)
      .eq("id", rawId)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return { error: "Perubahan pelanggan belum berhasil disimpan. Pastikan migrasi Fase 1 sudah aktif." };
    }

    await recordAdminAudit(supabase, {
      actorId: profile.id,
      actorRole: profile.role,
      action: "update_customer",
      entityType: "customer",
      entityId: rawId,
      metadata: { username: profile.username, full_name: payload.full_name },
    });

    revalidatePath("/admin/customers");
    revalidatePath("/admin");
    return { success: true, message: "Data pelanggan berhasil diperbarui." };
  }

  const { data, error } = await supabase
    .from("customers")
    .insert({ ...payload, created_by: profile.id })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "Pelanggan baru belum berhasil disimpan. Pastikan migrasi Fase 1 sudah aktif." };
  }

  await recordAdminAudit(supabase, {
    actorId: profile.id,
    actorRole: profile.role,
    action: "create_customer",
    entityType: "customer",
    entityId: data.id,
    metadata: { username: profile.username, full_name: payload.full_name },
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
