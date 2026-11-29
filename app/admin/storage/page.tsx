import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import {
  DEFAULT_R2_BUCKET_NAME,
  DEFAULT_R2_PRIVATE_BUCKET_NAME,
  DEFAULT_R2_PUBLIC_BASE_URL,
} from "@/lib/media/config";
import { getR2ManifestStats } from "@/lib/media/manifest";
import { AdminIcon } from "../admin-icons";
import { AdminShell } from "../admin-shell";
import styles from "../workspace.module.css";

export const metadata: Metadata = {
  title: `Monitoring Storage R2 | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type StorageSummaryRow = {
  r2_bucket: string;
  visibility: string;
  status: string;
  kind: string;
  object_count: number;
  total_bytes: number;
};

const R2_FREE_TIER_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB

function formatSize(bytes: number): string {
  if (bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export default async function AdminStoragePage() {
  const { supabase, profile } = await requireOwner();
  const manifestStats = getR2ManifestStats();
  const summaryRes = await supabase.rpc("get_r2_storage_summary");

  const dynamicRows: StorageSummaryRow[] = Array.isArray(summaryRes.data)
    ? (summaryRes.data as StorageSummaryRow[])
    : [];

  const publicDynamicBytes = dynamicRows
    .filter((r) => r.r2_bucket === DEFAULT_R2_BUCKET_NAME)
    .reduce((sum, r) => sum + Number(r.total_bytes ?? 0), 0);
  const publicDynamicCount = dynamicRows
    .filter((r) => r.r2_bucket === DEFAULT_R2_BUCKET_NAME)
    .reduce((sum, r) => sum + Number(r.object_count ?? 0), 0);

  const privateBytes = dynamicRows
    .filter((r) => r.r2_bucket === DEFAULT_R2_PRIVATE_BUCKET_NAME)
    .reduce((sum, r) => sum + Number(r.total_bytes ?? 0), 0);
  const privateCount = dynamicRows
    .filter((r) => r.r2_bucket === DEFAULT_R2_PRIVATE_BUCKET_NAME)
    .reduce((sum, r) => sum + Number(r.object_count ?? 0), 0);

  const totalPublicBytes = manifestStats.totalBytes + publicDynamicBytes;
  const totalCombinedBytes = totalPublicBytes + privateBytes;
  const usagePercent = Math.min(100, (totalCombinedBytes / R2_FREE_TIER_BYTES) * 100);

  return (
    <AdminShell activeNav="storage" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Infrastruktur / Cloudflare R2</p>
          <h1>Monitoring Storage R2</h1>
          <p className={styles.pageSubtitle}>
            Pantau pemakaian dua bucket Cloudflare R2 terpisah: media publik (katalog + klien terbit) dan media draft/privat.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>Arsitektur 2 Bucket Aktif</span>
        </div>
      </header>

      <section className={styles.kpiGrid} aria-label="Ringkasan storage R2">
        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="hardDrive" />
          </span>
          <div>
            <small>Total Terpakai (2 Bucket)</small>
            <strong>{formatSize(totalCombinedBytes)}</strong>
            <span className={styles.kpiHint}>{usagePercent.toFixed(2)}% dari 10 GB Free Tier</span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="layers" />
          </span>
          <div>
            <small>Bucket Publik</small>
            <strong>{formatSize(totalPublicBytes)}</strong>
            <span className={styles.kpiHint}>
              {manifestStats.totalFiles + publicDynamicCount} objek · {DEFAULT_R2_BUCKET_NAME}
            </span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="lock" />
          </span>
          <div>
            <small>Bucket Draft / Privat</small>
            <strong>{formatSize(privateBytes)}</strong>
            <span className={styles.kpiHint}>
              {privateCount} objek · {DEFAULT_R2_PRIVATE_BUCKET_NAME}
            </span>
          </div>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiIcon}>
            <AdminIcon name="shield" />
          </span>
          <div>
            <small>Aset Klien Lama</small>
            <strong>100% Lokal</strong>
            <span className={styles.kpiHint}>4 undangan production tetap terlindungi</span>
          </div>
        </article>
      </section>

      <section className={styles.panel} style={{ marginBottom: 20 }}>
        <div className={styles.panelHeader}>
          <div>
            <h2>Kuota Cloudflare R2 Standard (Gratis 10 GB / Bulan, Egress Rp 0)</h2>
            <p>
              Domain publik: <code>{DEFAULT_R2_PUBLIC_BASE_URL}</code> · Bucket privat tidak terhubung ke domain publik mana pun.
            </p>
          </div>
        </div>
        <div className={styles.storageMeter} role="progressbar" aria-valuenow={Math.round(usagePercent)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${Math.max(1.5, usagePercent)}%` }} />
        </div>
        <small className={styles.cellSub}>
          Terpakai {formatSize(totalCombinedBytes)} dari 10,00 GB kuota gratis Cloudflare R2.
        </small>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>Rincian Objek per Bucket &amp; Kategori</h2>
            <p>
              Aset katalog/demo hasil migrasi Opsi A ditambah seluruh aset pelanggan dinamis (upload langsung dibuka pada Fase 3).
            </p>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Bucket R2</th>
                <th>Akses</th>
                <th>Kategori / Status</th>
                <th>Jumlah Objek</th>
                <th>Ukuran</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <span className={styles.cellTitle}>{DEFAULT_R2_BUCKET_NAME}</span>
                  <span className={styles.cellSub}>Manifest migrasi R2 Opsi A (katalog &amp; demo)</span>
                </td>
                <td>
                  <span className={styles.badge} data-tone="success">
                    Publik CDN
                  </span>
                </td>
                <td>catalog &amp; templates (immutable)</td>
                <td>{manifestStats.totalFiles} objek</td>
                <td>{formatSize(manifestStats.totalBytes)}</td>
              </tr>

              {dynamicRows.map((row) => (
                <tr key={`${row.r2_bucket}-${row.status}-${row.kind}`}>
                  <td>
                    <span className={styles.cellTitle}>{row.r2_bucket}</span>
                  </td>
                  <td>
                    <span
                      className={styles.badge}
                      data-tone={row.visibility === "private" ? "locked" : "success"}
                    >
                      {row.visibility === "private" ? "Privat (Presigned)" : "Publik CDN"}
                    </span>
                  </td>
                  <td>
                    {row.kind} · {row.status}
                  </td>
                  <td>{row.object_count} objek</td>
                  <td>{formatSize(Number(row.total_bytes ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
