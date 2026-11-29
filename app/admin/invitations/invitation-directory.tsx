"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  getTemplateCapabilities,
  listTemplateCapabilities,
} from "@/lib/template-capabilities";
import {
  CATALOG_DEMO_SLUGS,
  getInvitationExpiryState,
  PLAN_TIER_LABELS,
} from "@/lib/invitation-rules";
import type { InvitationLifecycleStage, PlanTier } from "@/lib/types";
import { AdminIcon } from "../admin-icons";
import styles from "../workspace.module.css";

export type DirectoryInvitationRow = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  lifecycle_stage: InvitationLifecycleStage;
  bride_short_name: string;
  groom_short_name: string;
  event_date: string;
  venue_name: string;
  template_slug: string;
  template_name: string;
  is_legacy_protected: boolean;
  plan_tier: PlanTier;
  expires_at: string | null;
  has_working_draft: boolean;
  current_revision: number;
};

type FilterKey =
  | "all"
  | "published"
  | "draft"
  | "unpublished"
  | "legacy"
  | "demo"
  | "expired"
  | "archived";

const DEMO_SET = new Set<string>(CATALOG_DEMO_SLUGS);
const ALL_TEMPLATES = listTemplateCapabilities();

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${iso}T12:00:00+07:00`));
  } catch {
    return iso;
  }
}

function getCapabilityTags(templateSlug: string): string[] {
  const cap = getTemplateCapabilities(templateSlug);
  const tags: string[] = [];
  if (cap.features.interactivePixelWorld) tags.push("Pixel Game");
  if (cap.mediaSlots.openingVideo.supported) tags.push("Video Opening");
  if (cap.features.multiBankAccounts) tags.push("Multi-Rekening");
  if (cap.features.dualEventVenues) tags.push("2 Lokasi");
  if (cap.sections.liveStream) tags.push("Live Stream");
  if (cap.features.coupleInstagram) tags.push("Instagram");
  if (cap.features.storyAsEpisodes) tags.push("Episode");
  return tags.slice(0, 3);
}

export function InvitationDirectory({
  invitations,
  initialFilter = "all",
  initialTemplate = "all",
}: {
  invitations: DirectoryInvitationRow[];
  initialFilter?: FilterKey;
  initialTemplate?: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [templateFilter, setTemplateFilter] = useState<string>(initialTemplate);
  const [search, setSearch] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [archivingItem, setArchivingItem] = useState<DirectoryInvitationRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const query = search.trim().toLowerCase();

  const counts = {
    all: invitations.length,
    published: invitations.filter((i) => i.lifecycle_stage === "published" && !DEMO_SET.has(i.slug)).length,
    draft: invitations.filter((i) => i.lifecycle_stage === "draft").length,
    unpublished: invitations.filter((i) => i.lifecycle_stage === "unpublished").length,
    legacy: invitations.filter((i) => i.is_legacy_protected).length,
    demo: invitations.filter((i) => DEMO_SET.has(i.slug)).length,
    expired: invitations.filter((i) => getInvitationExpiryState(i.expires_at) === "expired").length,
    archived: invitations.filter((i) => i.lifecycle_stage === "archived").length,
  };

  const filtered = invitations.filter((item) => {
    const isDemo = DEMO_SET.has(item.slug);
    const expiryState = getInvitationExpiryState(item.expires_at);

    if (filter === "published" && (item.lifecycle_stage !== "published" || isDemo)) return false;
    if (filter === "draft" && item.lifecycle_stage !== "draft") return false;
    if (filter === "unpublished" && item.lifecycle_stage !== "unpublished") return false;
    if (filter === "legacy" && !item.is_legacy_protected) return false;
    if (filter === "demo" && !isDemo) return false;
    if (filter === "expired" && expiryState !== "expired") return false;
    if (filter === "archived" && item.lifecycle_stage !== "archived") return false;

    if (templateFilter !== "all" && item.template_slug !== templateFilter) return false;

    if (!query) return true;
    return (
      item.slug.toLowerCase().includes(query) ||
      `${item.bride_short_name} & ${item.groom_short_name}`.toLowerCase().includes(query) ||
      item.template_name.toLowerCase().includes(query) ||
      item.venue_name.toLowerCase().includes(query)
    );
  });

  async function copyInvitationLink(slug: string) {
    const origin =
      typeof window !== "undefined" && window.location.hostname === "localhost"
        ? window.location.origin
        : "https://inv.indifdigital.my.id";
    const url = `${origin}/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setCopiedSlug(null);
    }
  }

  async function handleConfirmArchive(item: DirectoryInvitationRow) {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await fetch(`/admin/api/invitations/${item.id}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "archive" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error ?? "Gagal mengarsipkan undangan.");
      }
      setArchivingItem(null);
      setFeedback({
        type: "success",
        text: `Undangan "${item.bride_short_name} & ${item.groom_short_name}" diarsipkan. Data RSVP dan media tetap tersimpan.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mengarsipkan undangan.",
      });
    } finally {
      setBusyId(null);
    }
  }

  const filterOptions: { key: FilterKey; label: string; count: number }[] = [
    { key: "all", label: "Semua", count: counts.all },
    { key: "published", label: "Klien Aktif", count: counts.published },
    { key: "draft", label: "Draft", count: counts.draft },
    { key: "unpublished", label: "Unpublished", count: counts.unpublished },
    { key: "legacy", label: "Production Lama", count: counts.legacy },
    { key: "demo", label: "Demo Katalog", count: counts.demo },
    { key: "expired", label: "Kedaluwarsa", count: counts.expired },
    { key: "archived", label: "Diarsipkan", count: counts.archived },
  ];

  return (
    <section aria-label="Direktori undangan">
      <div className={styles.toolbar}>
        <label className={styles.searchInputWrap}>
          <AdminIcon name="search" />
          <input
            type="search"
            aria-label="Cari undangan"
            placeholder="Cari mempelai, slug, template, atau venue..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}>
          <span className={styles.cellSub}>Template:</span>
          <select
            aria-label="Filter berdasarkan template"
            value={templateFilter}
            onChange={(e) => setTemplateFilter(e.target.value)}
            style={{
              minHeight: 42,
              borderRadius: 10,
              padding: "0 12px",
              border: "1px solid #d4ddd7",
              background: "#fff",
              color: "#1c2620",
              cursor: "pointer",
            }}
          >
            <option value="all">Semua 17 Template</option>
            {ALL_TEMPLATES.map((tpl) => (
              <option key={tpl.slug} value={tpl.slug}>
                {tpl.displayName}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.filterPills} role="group" aria-label="Filter status undangan" style={{ marginBottom: 16 }}>
        {filterOptions.map((opt) => (
          <button
            key={opt.key}
            type="button"
            className={styles.filterPill}
            aria-pressed={filter === opt.key}
            onClick={() => setFilter(opt.key)}
          >
            {opt.label} ({opt.count})
          </button>
        ))}
      </div>

      {feedback && (
        <div className={feedback.type === "success" ? styles.successBanner : styles.errorBanner} role="status">
          <AdminIcon name={feedback.type === "success" ? "check" : "alert"} />
          <span>{feedback.text}</span>
        </div>
      )}

      {archivingItem && (
        <div className={styles.warnBanner} role="alert" style={{ marginBottom: 16 }}>
          <AdminIcon name="alert" />
          <div style={{ flex: 1 }}>
            <strong>
              Arsipkan undangan &ldquo;{archivingItem.bride_short_name} &amp; {archivingItem.groom_short_name}&rdquo; (/{archivingItem.slug})?
            </strong>
            <div>
              Halaman publik akan dinonaktifkan, sedangkan seluruh data RSVP, ucapan tamu, dan objek media R2 tetap utuh.
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={busyId === archivingItem.id}
                onClick={() => setArchivingItem(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.dangerBtn}
                disabled={busyId === archivingItem.id}
                onClick={() => handleConfirmArchive(archivingItem)}
              >
                {busyId === archivingItem.id ? "Mengarsipkan..." : "Ya, Arsipkan Undangan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className={styles.emptyBox}>
          <AdminIcon name="mail" />
          <h3>Tidak ada undangan pada filter ini</h3>
          <p>Ubah filter status, filter template, atau buat undangan pelanggan baru dari tombol di kanan atas.</p>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Mempelai &amp; Slug</th>
                <th>Template &amp; Kapabilitas</th>
                <th>Tanggal Acara</th>
                <th>Status &amp; Masa Aktif</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const isLegacy = item.is_legacy_protected;
                const isDemo = DEMO_SET.has(item.slug);
                const canEditDynamic = !isLegacy && !isDemo;
                const expiry = getInvitationExpiryState(item.expires_at);
                const capTags = getCapabilityTags(item.template_slug);

                return (
                  <tr key={item.id}>
                    <td>
                      <span className={styles.cellTitle}>
                        {item.bride_short_name} &amp; {item.groom_short_name}
                      </span>
                      <span className={styles.cellSub}>/{item.slug} · v{item.current_revision}</span>
                    </td>
                    <td>
                      <span className={styles.cellTitle}>{item.template_name}</span>
                      <div className={styles.capChips}>
                        {capTags.map((tag) => (
                          <span key={tag} className={styles.capChip}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={styles.cellTitle}>{formatDate(item.event_date)}</span>
                      <span className={styles.cellSub}>{item.venue_name}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {isLegacy ? (
                          <span className={styles.badge} data-tone="locked">
                            <AdminIcon name="lock" /> Production Lama
                          </span>
                        ) : isDemo ? (
                          <span className={styles.badge} data-tone="info">
                            Demo Katalog
                          </span>
                        ) : item.lifecycle_stage === "published" ? (
                          <span className={styles.badge} data-tone="success">
                            Published
                          </span>
                        ) : item.lifecycle_stage === "unpublished" ? (
                          <span className={styles.badge} data-tone="warning">
                            Unpublished
                          </span>
                        ) : item.lifecycle_stage === "draft" ? (
                          <span className={styles.badge} data-tone="warning">
                            Draft
                          </span>
                        ) : (
                          <span className={styles.badge}>Archived</span>
                        )}

                        {item.has_working_draft && (
                          <span className={styles.badge} data-tone="info">
                            Ada Draft Revisi
                          </span>
                        )}
                        {expiry === "expired" && (
                          <span className={styles.badge} data-tone="danger">
                            Kedaluwarsa
                          </span>
                        )}
                        {expiry === "expiring_soon" && (
                          <span className={styles.badge} data-tone="warning">
                            Segera Berakhir
                          </span>
                        )}
                      </div>
                      <span className={styles.cellSub}>
                        Paket: {PLAN_TIER_LABELS[item.plan_tier] ?? "1 Tahun"}
                      </span>
                    </td>
                    <td>
                      <div className={styles.rowActions}>
                        {canEditDynamic && (
                          <Link href={`/admin/invitations/${item.id}`} className={styles.primaryBtn}>
                            <AdminIcon name="edit" />
                            <span>Edit</span>
                          </Link>
                        )}
                        <a
                          href={
                            canEditDynamic
                              ? `/admin/invitations/${item.id}/preview`
                              : `/${item.slug}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.secondaryBtn}
                        >
                          <AdminIcon name="external" />
                          <span>{canEditDynamic ? "Preview" : "Buka"}</span>
                        </a>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          onClick={() => copyInvitationLink(item.slug)}
                        >
                          <AdminIcon name={copiedSlug === item.slug ? "check" : "copy"} />
                          <span>{copiedSlug === item.slug ? "Tersalin" : "Salin Link"}</span>
                        </button>
                        {canEditDynamic && (
                          <>
                            <Link
                              href={`/admin/invitations/${item.id}?tab=rsvp`}
                              className={styles.ghostBtn}
                            >
                              <AdminIcon name="message" />
                              <span>Dashboard RSVP</span>
                            </Link>
                            {item.lifecycle_stage !== "archived" && (
                              <button
                                type="button"
                                className={styles.ghostBtn}
                                aria-label={`Arsipkan ${item.slug}`}
                                onClick={() => setArchivingItem(item)}
                              >
                                <AdminIcon name="archive" />
                                <span>Arsip</span>
                              </button>
                            )}
                          </>
                        )}
                        {isLegacy && (
                          <span className={styles.cellSub} style={{ marginTop: 0 }}>
                            {item.slug === "putri-dan-al" ? "Siap Konversi Dinamis" : "Read-Only Permanen"}
                          </span>
                        )}
                        {isLegacy && item.slug === "putri-dan-al" && (
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              setFeedback(null);
                              try {
                                const res = await fetch("/admin/api/invitations/migrate-putri-dan-al", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "simulate_convert",
                                    confirmSlug: "putri-dan-al",
                                    useR2SandboxUpload: true,
                                  }),
                                });
                                const data = await res.json();
                                if (!res.ok) throw new Error(data.error ?? "Konversi Putri & AL gagal.");
                                setFeedback({
                                  type: "success",
                                  text: "Putri & AL berhasil dikonversi ke mode dinamis (Revisi #1 baseline lokal tersimpan). Klik Edit untuk membuka Visual Editor.",
                                });
                                router.refresh();
                              } catch (err) {
                                setFeedback({
                                  type: "error",
                                  text: err instanceof Error ? err.message : "Konversi gagal.",
                                });
                              } finally {
                                setBusyId(null);
                              }
                            }}
                          >
                            <span>{busyId === item.id ? "Mengonversi..." : "Konversi Dinamis (Sandbox)"}</span>
                          </button>
                        )}
                        {!isLegacy && item.slug === "putri-dan-al" && (
                          <button
                            type="button"
                            className={styles.ghostBtn}
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              setFeedback(null);
                              try {
                                const res = await fetch("/admin/api/invitations/migrate-putri-dan-al", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "rollback_legacy" }),
                                });
                                const data = await res.json();
                                if (!res.ok) throw new Error(data.error ?? "Rollback ke legacy gagal.");
                                setFeedback({
                                  type: "success",
                                  text: "Putri & AL dikembalikan ke mode Legacy Read-Only dengan media lokal asli (Revisi #1).",
                                });
                                router.refresh();
                              } catch (err) {
                                setFeedback({
                                  type: "error",
                                  text: err instanceof Error ? err.message : "Rollback gagal.",
                                });
                              } finally {
                                setBusyId(null);
                              }
                            }}
                          >
                            <span>Rollback Legacy</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
