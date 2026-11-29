import { isTemplateCategory, type ManagedCatalogTemplate } from "@/lib/catalog-settings";
import { isTemplateStatus } from "@/lib/template-status";
import type { AdminSession } from "@/lib/admin-auth";
import { AdminIcon } from "./admin-icons";
import { AdminShell } from "./admin-shell";
import { TemplateManager } from "./template-manager";
import catalogStyles from "./catalog.module.css";
import styles from "./workspace.module.css";

type CatalogViewProps = {
  admin: AdminSession;
  archived: boolean;
  category: "all" | ReturnType<typeof parseCategory>;
  basePath: string;
  deniedOwner?: boolean;
};

function parseCategory(value?: string) {
  return isTemplateCategory(value) ? value : ("all" as const);
}

export async function AdminCatalogView({
  admin,
  archived,
  category,
  basePath,
  deniedOwner = false,
}: CatalogViewProps) {
  const { supabase, profile } = admin;
  const { data, error } = await supabase
    .from("templates")
    .select(
      "id, slug, name, thumbnail_path, preview_path, is_active, catalog_status, category, price, promo_price, updated_at",
    )
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  const templates: ManagedCatalogTemplate[] = (data ?? []).map((template) => ({
    ...template,
    catalog_status: isTemplateStatus(template.catalog_status) ? template.catalog_status : "maintenance",
    category: isTemplateCategory(template.category) ? template.category : "minimalis",
  }));

  const visible = templates.filter((template) => template.is_active);
  const available = visible.filter((template) => template.catalog_status === "available").length;
  const maintenanceCount = visible.filter((template) => template.catalog_status === "maintenance").length;

  const metrics = [
    { label: "Di katalog", count: visible.length, hint: "Tampil di storefront", icon: "layers" as const },
    { label: "Siap dipesan", count: available, hint: "Status tersedia", icon: "check" as const },
    { label: "Maintenance / Proses", count: visible.length - available, hint: `${maintenanceCount} maintenance`, icon: "clock" as const },
    { label: "Diarsipkan", count: templates.length - visible.length, hint: "Dapat dipulihkan", icon: "archive" as const },
  ];

  return (
    <AdminShell activeNav="catalog" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Penjualan / Katalog Template</p>
          <h1>Manajemen Katalog Template</h1>
          <p className={styles.pageSubtitle}>
            Kelola ketersediaan, status maintenance, harga normal & promo, serta kategori seluruh tema InDif Digital.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>Katalog terhubung</span>
        </div>
      </header>

      {deniedOwner && (
        <div className={styles.warnBanner} role="alert">
          <AdminIcon name="lock" />
          <div>
            <strong>Akses terbatas untuk akun Sales.</strong> Halaman yang Anda tuju hanya dapat diakses oleh akun
            ber-role <strong>Owner</strong>. Anda tetap dapat mengelola seluruh katalog penjualan dari sini.
          </div>
        </div>
      )}

      <div className={styles.infoBanner}>
        <AdminIcon name="shield" />
        <div>
          <strong>Perlindungan Undangan Pelanggan:</strong> Mengubah template ke mode <em>Maintenance</em> atau
          mengarsipkannya hanya membatasi pemesanan baru di storefront dan <strong>tidak pernah memutus</strong> akses
          undangan pelanggan yang sudah terbit.
        </div>
      </div>

      <section className={styles.kpiGrid} aria-label="Ringkasan katalog">
        {metrics.map((metric) => (
          <article key={metric.label} className={styles.kpiCard}>
            <span className={styles.kpiIcon}>
              <AdminIcon name={metric.icon} />
            </span>
            <div>
              <small>{metric.label}</small>
              <strong>{metric.count}</strong>
              <span className={styles.kpiHint}>{metric.hint}</span>
            </div>
          </article>
        ))}
      </section>

      {error ? (
        <p className={catalogStyles.errorNotice} role="alert">
          Katalog gagal dimuat. Periksa koneksi dan pastikan migrasi harga serta kategori sudah diterapkan.
        </p>
      ) : (
        <TemplateManager
          key={`${archived ? "archived" : "catalog"}-${category}-${basePath}`}
          templates={templates}
          archived={archived}
          initialCategory={category}
          basePath={basePath}
        />
      )}
    </AdminShell>
  );
}
