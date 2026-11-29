import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { AdminIcon } from "../admin-icons";
import { AdminShell } from "../admin-shell";
import styles from "../workspace.module.css";

export const metadata: Metadata = {
  title: `Audit Log Aktivitas Admin | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type AuditLogRow = {
  id: number;
  actor_id: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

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

export default async function AdminAuditPage() {
  const { supabase, profile } = await requireOwner();

  const { data, error } = await supabase
    .from("admin_audit_logs")
    .select("id, actor_id, actor_role, action, entity_type, entity_id, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  const logs: AuditLogRow[] = error ? [] : ((data ?? []) as AuditLogRow[]);

  return (
    <AdminShell activeNav="audit" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Infrastruktur / Keamanan</p>
          <h1>Audit Log Aktivitas Admin</h1>
          <p className={styles.pageSubtitle}>
            Catatan permanen (append-only) seluruh tindakan akun Owner (Difa &amp; queentan) dan sistem. Tidak dapat diubah atau dihapus lewat aplikasi.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>{logs.length} entri terbaru</span>
        </div>
      </header>

      {error && (
        <div className={styles.infoBanner}>
          <AdminIcon name="alert" />
          <div>
            <strong>Tabel audit log menunggu aktivasi migrasi Fase 1.</strong> Setelah migrasi disetujui, seluruh
            aktivitas login, pelanggan, undangan, media R2, dan rotasi KEY akan tercatat otomatis di sini.
          </div>
        </div>
      )}

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>Riwayat Aktivitas</h2>
            <p>Menampilkan 50 kejadian keamanan &amp; operasional terbaru.</p>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className={styles.emptyBox}>
            <AdminIcon name="shield" />
            <h3>Belum ada catatan audit</h3>
            <p>Aktivitas Owner dan sistem akan langsung tampil otomatis di halaman ini.</p>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Waktu (WIB)</th>
                  <th>Aktor</th>
                  <th>Aksi</th>
                  <th>Entitas</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((entry) => {
                  const actorName =
                    entry.metadata && typeof entry.metadata.username === "string"
                      ? entry.metadata.username
                      : entry.actor_id?.slice(0, 8) ?? "system";
                  return (
                    <tr key={entry.id}>
                      <td>
                        <time dateTime={entry.created_at}>{formatDateJakarta(entry.created_at)}</time>
                      </td>
                      <td>
                        <span className={styles.cellTitle}>{actorName}</span>
                        <span
                          className={styles.badge}
                          data-tone={entry.actor_role === "owner" ? "success" : "info"}
                          style={{ marginTop: 4 }}
                        >
                          {entry.actor_role}
                        </span>
                      </td>
                      <td>
                        <code>{entry.action}</code>
                      </td>
                      <td>
                        <span className={styles.cellTitle}>{entry.entity_type}</span>
                        {entry.entity_id && <span className={styles.cellSub}>{entry.entity_id}</span>}
                      </td>
                      <td>
                        <span className={styles.cellSub}>
                          {entry.metadata ? JSON.stringify(entry.metadata) : "—"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
