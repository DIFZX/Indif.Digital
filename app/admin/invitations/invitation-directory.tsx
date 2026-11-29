"use client";

import { useState } from "react";
import { getTemplateCapabilities } from "@/lib/template-capabilities";
import {
  CATALOG_DEMO_SLUGS,
  getInvitationExpiryState,
  isLegacyProtectedSlug,
  PLAN_TIER_LABELS,
} from "@/lib/invitation-rules";
import type { PlanTier } from "@/lib/types";
import { AdminIcon } from "../admin-icons";
import styles from "../workspace.module.css";

export type DirectoryInvitationRow = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  bride_short_name: string;
  groom_short_name: string;
  event_date: string;
  venue_name: string;
  template_slug: string;
  template_name: string;
  is_legacy_protected: boolean;
  plan_tier: PlanTier;
  expires_at: string | null;
};

type FilterKey = "all" | "published" | "draft" | "legacy" | "demo" | "expired" | "archived";

const DEMO_SET = new Set<string>(CATALOG_DEMO_SLUGS);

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
}: {
  invitations: DirectoryInvitationRow[];
  initialFilter?: FilterKey;
}) {
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [search, setSearch] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const query = search.trim().toLowerCase();

  const counts = {
    all: invitations.length,
    published: invitations.filter((i) => i.status === "published" && !DEMO_SET.has(i.slug)).length,
    draft: invitations.filter((i) => i.status === "draft").length,
    legacy: invitations.filter((i) => i.is_legacy_protected || isLegacyProtectedSlug(i.slug)).length,
    demo: invitations.filter((i) => DEMO_SET.has(i.slug)).length,
    expired: invitations.filter((i) => getInvitationExpiryState(i.expires_at) === "expired").length,
    archived: invitations.filter((i) => i.status === "archived").length,
  };

  const filtered = invitations.filter((item) => {
    const isLegacy = item.is_legacy_protected || isLegacyProtectedSlug(item.slug);
    const isDemo = DEMO_SET.has(item.slug);
    const expiryState = getInvitationExpiryState(item.expires_at);

    if (filter === "published" && (item.status !== "published" || isDemo)) return false;
    if (filter === "draft" && item.status !== "draft") return false;
    if (filter === "legacy" && !isLegacy) return false;
    if (filter === "demo" && !isDemo) return false;
    if (filter === "expired" && expiryState !== "expired") return false;
    if (filter === "archived" && item.status !== "archived") return false;

    if (!query) return true;
    return (
      item.slug.toLowerCase().includes(query) ||
      `${item.bride_short_name} & ${item.groom_short_name}`.toLowerCase().includes(query) ||
      item.template_name.toLowerCase().includes(query) ||
      item.venue_name.toLowerCase().includes(query)
    );
  });

  async function copyInvitationLink(slug: string) {
    const url = `https://inv.indifdigital.my.id/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setCopiedSlug(null);
    }
  }

  const filterOptions: { key: FilterKey; label: string; count: number }[] = [
    { key: "all", label: "Semua", count: counts.all },
    { key: "legacy", label: "Production Lama", count: counts.legacy },
    { key: "published", label: "Klien Aktif", count: counts.published },
    { key: "draft", label: "Draft", count: counts.draft },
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
        <div className={styles.filterPills} role="group" aria-label="Filter status undangan">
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
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyBox}>
          <AdminIcon name="mail" />
          <h3>Tidak ada undangan pada filter ini</h3>
          <p>Ubah filter atau kata kunci pencarian untuk melihat daftar undangan lainnya.</p>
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
                const isLegacy = item.is_legacy_protected || isLegacyProtectedSlug(item.slug);
                const isDemo = DEMO_SET.has(item.slug);
                const expiry = getInvitationExpiryState(item.expires_at);
                const capTags = getCapabilityTags(item.template_slug);

                return (
                  <tr key={item.id}>
                    <td>
                      <span className={styles.cellTitle}>
                        {item.bride_short_name} &amp; {item.groom_short_name}
                      </span>
                      <span className={styles.cellSub}>/{item.slug}</span>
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
                        ) : item.status === "published" ? (
                          <span className={styles.badge} data-tone="success">
                            Aktif
                          </span>
                        ) : item.status === "draft" ? (
                          <span className={styles.badge} data-tone="warning">
                            Draft
                          </span>
                        ) : (
                          <span className={styles.badge}>Diarsipkan</span>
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
                        <a
                          href={`/${item.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.secondaryBtn}
                        >
                          <AdminIcon name="external" />
                          <span>Buka</span>
                        </a>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          onClick={() => copyInvitationLink(item.slug)}
                        >
                          <AdminIcon name={copiedSlug === item.slug ? "check" : "copy"} />
                          <span>{copiedSlug === item.slug ? "Tersalin" : "Salin URL"}</span>
                        </button>
                        {isLegacy && (
                          <span className={styles.cellSub} style={{ marginTop: 0 }}>
                            Read-only
                          </span>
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
