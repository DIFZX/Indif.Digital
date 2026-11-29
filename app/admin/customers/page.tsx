import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { AdminIcon } from "../admin-icons";
import { AdminShell } from "../admin-shell";
import {
  CustomerManager,
  type CustomerInvitationSummary,
  type CustomerWithCount,
} from "./customer-manager";
import styles from "../workspace.module.css";

export const metadata: Metadata = {
  title: `Manajemen Pelanggan | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const { supabase, profile } = await requireOwner();

  let customersRes = await supabase
    .from("customers")
    .select(
      "id, full_name, whatsapp_phone, email, notes, order_date, work_status, ordered_template_slug, package_tier, payment_status, created_at, updated_at",
    )
    .order("created_at", { ascending: false });

  if (customersRes.error && String(customersRes.error.message ?? "").includes("order_date")) {
    const basicRes = await supabase
      .from("customers")
      .select("id, full_name, whatsapp_phone, email, notes, created_at, updated_at")
      .order("created_at", { ascending: false });
    customersRes = basicRes as typeof customersRes;
  }

  const invitationsRes = await supabase
    .from("invitations")
    .select(
      "id, slug, status, bride_short_name, groom_short_name, customer_id, template:templates(slug, name)",
    )
    .order("created_at", { ascending: false });

  const migrationPending = Boolean(customersRes.error);
  const invByCustomer = new Map<string, CustomerInvitationSummary[]>();

  for (const inv of invitationsRes.data ?? []) {
    if (!inv.customer_id) continue;
    const tpl = Array.isArray(inv.template) ? inv.template[0] : inv.template;
    const list = invByCustomer.get(inv.customer_id) ?? [];
    list.push({
      id: inv.id,
      slug: inv.slug,
      status: inv.status as "draft" | "published" | "archived",
      coupleLabel: `${inv.bride_short_name} & ${inv.groom_short_name}`,
      templateName: tpl?.name ?? tpl?.slug ?? "Template",
    });
    invByCustomer.set(inv.customer_id, list);
  }

  const customers: CustomerWithCount[] = (customersRes.data ?? []).map((row) => {
    const linkedInvitations = invByCustomer.get(row.id) ?? [];
    return {
      ...row,
      invitationCount: linkedInvitations.length,
      linkedInvitations,
    };
  });

  return (
    <AdminShell activeNav="customers" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Workspace / Pelanggan</p>
          <h1>Manajemen Pelanggan</h1>
          <p className={styles.pageSubtitle}>
            Kelola data pemesan, status pengerjaan, status pembayaran, komunikasi WhatsApp, serta daftar undangan milik setiap klien.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>{customers.length} pelanggan terdaftar</span>
          <Link href="/admin/invitations/new" className={styles.secondaryBtn}>
            <AdminIcon name="plus" />
            <span>Buat Undangan Baru</span>
          </Link>
        </div>
      </header>

      {migrationPending && (
        <div className={styles.infoBanner}>
          <AdminIcon name="alert" />
          <div>
            <strong>Tabel pelanggan menunggu aktivasi migrasi lokal.</strong> Seluruh validasi dan RLS akan langsung aktif setelah migrasi dijalankan.
          </div>
        </div>
      )}

      <CustomerManager customers={customers} migrationPending={migrationPending} />
    </AdminShell>
  );
}
