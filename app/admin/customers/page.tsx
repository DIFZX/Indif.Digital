import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { AdminIcon } from "../admin-icons";
import { AdminShell } from "../admin-shell";
import { CustomerManager, type CustomerWithCount } from "./customer-manager";
import styles from "../workspace.module.css";

export const metadata: Metadata = {
  title: `Manajemen Pelanggan | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const { supabase, profile } = await requireOwner();

  const [customersRes, invitationsRes] = await Promise.all([
    supabase
      .from("customers")
      .select("id, full_name, whatsapp_phone, email, notes, created_at, updated_at")
      .order("created_at", { ascending: false }),
    supabase.from("invitations").select("id, customer_id"),
  ]);

  const migrationPending = Boolean(customersRes.error);
  const counts = new Map<string, number>();
  for (const inv of invitationsRes.data ?? []) {
    if (inv.customer_id) {
      counts.set(inv.customer_id, (counts.get(inv.customer_id) ?? 0) + 1);
    }
  }

  const customers: CustomerWithCount[] = (customersRes.data ?? []).map((row) => ({
    ...row,
    invitationCount: counts.get(row.id) ?? 0,
  }));

  return (
    <AdminShell activeNav="customers" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Workspace / Owner</p>
          <h1>Manajemen Pelanggan</h1>
          <p className={styles.pageSubtitle}>
            Kelola data pemesan, kontak WhatsApp serah terima, dan keterhubungan undangan setiap klien secara terisolasi.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>{customers.length} pelanggan terdaftar</span>
        </div>
      </header>

      {migrationPending && (
        <div className={styles.infoBanner}>
          <AdminIcon name="alert" />
          <div>
            <strong>Tabel pelanggan menunggu aktivasi migrasi Fase 1.</strong> Seluruh validasi &amp; RLS sudah teruji
            di lingkungan lokal dan akan langsung aktif setelah migrasi database disetujui.
          </div>
        </div>
      )}

      <CustomerManager customers={customers} migrationPending={migrationPending} />
    </AdminShell>
  );
}
