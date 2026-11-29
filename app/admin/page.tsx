import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { requireAdmin } from "@/lib/admin-auth";
import { isTemplateCategory } from "@/lib/catalog-settings";
import {
  getInvitationExpiryState,
  isLegacyProtectedSlug,
  LEGACY_PROTECTED_SLUGS,
} from "@/lib/invitation-rules";
import { getR2ManifestStats } from "@/lib/media/manifest";
import { AdminIcon } from "./admin-icons";
import { AdminShell } from "./admin-shell";
import { AdminCatalogView } from "./catalog-view";
import styles from "./workspace.module.css";

export const metadata: Metadata = {
  title: `Admin Dashboard | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatDateJakarta(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; category?: string; denied?: string }>;
}) {
  const admin = await requireAdmin();
  const query = await searchParams;
  const archived = query.view === "archived";
  const category = isTemplateCategory(query.category) ? query.category : "all";

  // Akun Sales tetap masuk langsung ke CMS Katalog Template (seluruh fitur lama 100% utuh).
  if (admin.profile.role !== "owner") {
    return (
      <AdminCatalogView
        admin={admin}
        archived={archived}
        category={category}
        basePath="/admin"
        deniedOwner={query.denied === "owner"}
      />
    );
  }

  const { supabase, profile } = admin;
  const [templatesRes, invitationsRes, customersRes, auditRes, storageRes] = await Promise.all([
    supabase.from("templates").select("id, slug, is_active, catalog_status"),
    supabase
      .from("invitations")
      .select("id, slug, status, bride_short_name, groom_short_name, expires_at, is_legacy_protected")
      .order("created_at", { ascending: false }),
    supabase.from("customers").select("id", { count: "exact", head: true }),
    supabase
      .from("admin_audit_logs")
      .select("id, actor_role, action, entity_type, entity_id, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.rpc("get_r2_storage_summary"),
  ]);

  const templates = templatesRes.data ?? [];
  const invitations = invitationsRes.data ?? [];
  const activeTemplates = templates.filter((t) => t.is_active);
  const availableTemplates = activeTemplates.filter((t) => t.catalog_status === "available").length;
  const maintenanceTemplates = activeTemplates.filter((t) => t.catalog_status === "maintenance").length;

  const publishedInvitations = invitations.filter((inv) => inv.status === "published");
  const legacyInvitations = invitations.filter(
    (inv) => inv.is_legacy_protected || isLegacyProtectedSlug(inv.slug),
  );
  const draftInvitations = invitations.filter((inv) => inv.status === "draft");
  const expiringSoonCount = publishedInvitations.filter(
    (inv) => getInvitationExpiryState(inv.expires_at) === "expiring_soon",
  ).length;

  const customerCount = customersRes.error ? null : (customersRes.count ?? 0);
  const migrationPending = Boolean(customersRes.error || auditRes.error);

  const manifestStats = getR2ManifestStats();
  const dynamicR2Bytes = Array.isArray(storageRes.data)
    ? storageRes.data.reduce(
        (sum: number, row: { total_bytes?: number }) => sum + Number(row.total_bytes ?? 0),
        0,
      )
    : 0;
  const totalR2Bytes = manifestStats.totalBytes + dynamicR2Bytes;
  const auditLogs = auditRes.error ? [] : (auditRes.data ?? []);

  const todayLabel = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  return (
    <AdminShell activeNav="overview" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Workspace / Owner Overview</p>
          <h1>Halo, {profile.username}</h1>
          <p className={styles.pageSubtitle}>
            Pusat kendali InDif Digital untuk memantau katalog, pelanggan, undangan dinamis, storage R2, dan audit aktivitas.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>Multi-Owner Aktif · {todayLabel}</span>
          <Link href="/admin/customers" className={styles.primaryBtn}>
            <AdminIcon name="plus" />
            <span>Tambah Pelanggan</span>
          </Link>
        </div>
      </header>

      {migrationPending && (
        <div className={styles.infoBanner}>
          <AdminIcon name="alert" />
          <div>
            <strong>Mode Persiapan Lokal:</strong> Migrasi skema Fase 1 belum diterapkan ke database aktif. Modul
            Katalog dan Daftar Undangan tetap berjalan normal, sedangkan tabel Pelanggan, Storage R2 Dinamis, dan Audit
            Log akan aktif penuh begitu migrasi disetujui.
          </div>
        </div>
      )}

      <section className={styles.kpiGrid} aria-label="Ringkasan utama dashboard">
        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="mail" />
          </span>
          <div>
            <small>Undangan Terbit</small>
            <strong>{publishedInvitations.length}</strong>
            <span className={styles.kpiHint}>
              {legacyInvitations.length} production lama · {draftInvitations.length} draft
            </span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="users" />
          </span>
          <div>
            <small>Total Pelanggan</small>
            <strong>{customerCount === null ? "—" : customerCount}</strong>
            <span className={styles.kpiHint}>
              {expiringSoonCount > 0
                ? `${expiringSoonCount} undangan segera berakhir`
                : "Isolasi data per pelanggan aktif"}
            </span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="grid" />
          </span>
          <div>
            <small>Template Siap Dipesan</small>
            <strong>
              {availableTemplates}/{activeTemplates.length}
            </strong>
            <span className={styles.kpiHint}>{maintenanceTemplates} sedang maintenance</span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="hardDrive" />
          </span>
          <div>
            <small>Storage Cloudflare R2</small>
            <strong>{formatBytes(totalR2Bytes)}</strong>
            <span className={styles.kpiHint}>2 bucket · publik &amp; draft privat</span>
          </div>
        </article>
      </section>

      <div className={styles.twoCol}>
        <section className={styles.panel} aria-labelledby="quick-actions-title">
          <div className={styles.panelHeader}>
            <div>
              <h2 id="quick-actions-title">Aksi Cepat Owner</h2>
              <p>Akses langsung ke modul operasional yang paling sering digunakan.</p>
            </div>
          </div>
          <div className={styles.quickGrid}>
            <Link href="/admin/customers" className={styles.quickCard}>
              <AdminIcon name="users" />
              <div>
                <strong>Manajemen Pelanggan</strong>
                <span>Data pemesan &amp; kontak WhatsApp</span>
              </div>
            </Link>
            <Link href="/admin/invitations" className={styles.quickCard}>
              <AdminIcon name="mail" />
              <div>
                <strong>Direktori Undangan</strong>
                <span>Pantau status, slug &amp; 4 klien lama</span>
              </div>
            </Link>
            <Link href="/admin/catalog" className={styles.quickCard}>
              <AdminIcon name="grid" />
              <div>
                <strong>Katalog Template</strong>
                <span>Harga, promo &amp; mode maintenance</span>
              </div>
            </Link>
            <Link href="/admin/storage" className={styles.quickCard}>
              <AdminIcon name="hardDrive" />
              <div>
                <strong>Monitoring Storage R2</strong>
                <span>Bucket publik vs bucket draft privat</span>
              </div>
            </Link>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="legacy-protection-title">
          <div className={styles.panelHeader}>
            <div>
              <h2 id="legacy-protection-title">Proteksi 4 Undangan Production Lama</h2>
              <p>Terkunci permanen (read-only) — media lokal, RSVP, dan KEY tidak diubah.</p>
            </div>
            <Link href="/admin/invitations?filter=legacy" className={styles.panelLink}>
              Lihat semua <AdminIcon name="arrowRight" />
            </Link>
          </div>
          <div className={styles.protectedList}>
            {LEGACY_PROTECTED_SLUGS.map((slug) => {
              const record = legacyInvitations.find((item) => item.slug === slug);
              return (
                <div key={slug} className={styles.protectedRow}>
                  <div className={styles.protectedInfo}>
                    <strong>
                      {record ? `${record.bride_short_name} & ${record.groom_short_name}` : slug}
                    </strong>
                    <small>/{slug} · Media lokal terproteksi</small>
                  </div>
                  <span className={styles.badge} data-tone="locked">
                    <AdminIcon name="lock" /> Terkunci
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className={styles.panel} aria-labelledby="recent-audit-title">
        <div className={styles.panelHeader}>
          <div>
            <h2 id="recent-audit-title">Aktivitas Admin Terbaru</h2>
            <p>Rekam jejak permanen (append-only) seluruh tindakan akun Owner dan Sales.</p>
          </div>
          <Link href="/admin/audit" className={styles.panelLink}>
            Buka Audit Log <AdminIcon name="arrowRight" />
          </Link>
        </div>

        {auditLogs.length === 0 ? (
          <div className={styles.emptyBox}>
            <AdminIcon name="shield" />
            <h3>Belum ada aktivitas tercatat</h3>
            <p>
              Setiap login, perubahan pelanggan, pengelolaan undangan, dan rotasi KEY akan muncul otomatis di sini.
            </p>
          </div>
        ) : (
          <div className={styles.auditList}>
            {auditLogs.map((log) => (
              <div key={log.id} className={styles.auditItem}>
                <div>
                  <strong>
                    {log.action} · <span>{log.entity_type}</span>
                  </strong>
                  <small>
                    Role: {log.actor_role}
                    {log.metadata && typeof log.metadata === "object" && "username" in log.metadata
                      ? ` (${String(log.metadata.username)})`
                      : ""}
                    {log.entity_id ? ` · ID: ${log.entity_id}` : ""}
                  </small>
                </div>
                <time className={styles.auditTime} dateTime={log.created_at}>
                  {formatDateJakarta(log.created_at)}
                </time>
              </div>
            ))}
          </div>
        )}
      </section>
    </AdminShell>
  );
}
