import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { REGISTERED_TEMPLATE_SLUGS } from "@/lib/template-capabilities";
import { AdminIcon } from "../../admin-icons";
import { AdminShell } from "../../admin-shell";
import { NewInvitationWizard } from "./new-invitation-wizard";
import styles from "../../workspace.module.css";

export const metadata: Metadata = {
  title: `Buat Undangan Baru | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminNewInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string; template?: string }>;
}) {
  const { supabase, profile } = await requireOwner();
  const query = await searchParams;

  const [customersRes, templatesRes] = await Promise.all([
    supabase
      .from("customers")
      .select("id, full_name, whatsapp_phone, ordered_template_slug, package_tier")
      .order("created_at", { ascending: false }),
    supabase
      .from("templates")
      .select("id, slug, name, is_active, catalog_status"),
  ]);

  return (
    <AdminShell activeNav="invitations" username={profile.username} role={profile.role}>
      <nav aria-label="Breadcrumb" style={{ marginBottom: 12, fontSize: "0.84rem" }}>
        <Link href="/admin/invitations" className={styles.panelLink}>
          Direktori Undangan
        </Link>
        <span style={{ margin: "0 8px", color: "#68786e" }}>/</span>
        <strong>Buat Undangan Baru</strong>
      </nav>

      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Workspace / Pembuatan Undangan</p>
          <h1>Buat Undangan Dinamis Baru</h1>
          <p className={styles.pageSubtitle}>
            Pilih pelanggan, tentukan dari {REGISTERED_TEMPLATE_SLUGS.length} template InDif Digital, dan kunci custom slug unik sebelum masuk ke Visual Editor.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/admin/invitations" className={styles.secondaryBtn}>
            <span>Kembali ke Direktori</span>
          </Link>
        </div>
      </header>

      <NewInvitationWizard
        initialCustomers={customersRes.data ?? []}
        dbTemplates={templatesRes.data ?? []}
        preselectedCustomerId={query.customerId ?? ""}
        preselectedTemplateSlug={query.template ?? ""}
      />
    </AdminShell>
  );
}
