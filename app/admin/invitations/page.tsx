import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { isLegacyProtectedSlug } from "@/lib/invitation-rules";
import type { PlanTier } from "@/lib/types";
import { AdminIcon } from "../admin-icons";
import { AdminShell } from "../admin-shell";
import { InvitationDirectory, type DirectoryInvitationRow } from "./invitation-directory";
import styles from "../workspace.module.css";

export const metadata: Metadata = {
  title: `Direktori Undangan | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type RawInvitation = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  bride_short_name: string;
  groom_short_name: string;
  event_date: string;
  venue_name: string;
  is_legacy_protected?: boolean;
  plan_tier?: PlanTier;
  expires_at?: string | null;
  template?: { slug?: string; name?: string } | { slug?: string; name?: string }[] | null;
};

export default async function AdminInvitationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { supabase, profile } = await requireOwner();
  const query = await searchParams;

  // Query penuh dengan kolom Fase 1; fallback aman jika Fase 1 SQL belum diterapkan.
  let rows: RawInvitation[] = [];
  const fullRes = await supabase
    .from("invitations")
    .select(
      "id, slug, status, bride_short_name, groom_short_name, event_date, venue_name, is_legacy_protected, plan_tier, expires_at, template:templates(slug, name)",
    )
    .order("created_at", { ascending: false });

  if (!fullRes.error && Array.isArray(fullRes.data)) {
    rows = fullRes.data as unknown as RawInvitation[];
  } else {
    const basicRes = await supabase
      .from("invitations")
      .select(
        "id, slug, status, bride_short_name, groom_short_name, event_date, venue_name, template:templates(slug, name)",
      )
      .order("created_at", { ascending: false });
    rows = (basicRes.data ?? []) as unknown as RawInvitation[];
  }

  const invitations: DirectoryInvitationRow[] = rows.map((row) => {
    const tpl = Array.isArray(row.template) ? row.template[0] : row.template;
    const isLegacy = Boolean(row.is_legacy_protected) || isLegacyProtectedSlug(row.slug);
    return {
      id: row.id,
      slug: row.slug,
      status: row.status,
      bride_short_name: row.bride_short_name,
      groom_short_name: row.groom_short_name,
      event_date: row.event_date,
      venue_name: row.venue_name,
      template_slug: tpl?.slug ?? "greeny-flowers",
      template_name: tpl?.name ?? tpl?.slug ?? "Template",
      is_legacy_protected: isLegacy,
      plan_tier: row.plan_tier ?? (isLegacy ? "lifetime" : "12_months"),
      expires_at: row.expires_at ?? null,
    };
  });

  const allowedFilters = ["all", "published", "draft", "legacy", "demo", "expired", "archived"] as const;
  const initialFilter = allowedFilters.includes(query.filter as (typeof allowedFilters)[number])
    ? (query.filter as (typeof allowedFilters)[number])
    : "all";

  return (
    <AdminShell activeNav="invitations" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Workspace / Owner</p>
          <h1>Direktori Undangan</h1>
          <p className={styles.pageSubtitle}>
            Pantau seluruh undangan klien, demo katalog, masa aktif, kapabilitas template, dan status proteksi 4 undangan production lama.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>{invitations.length} total undangan</span>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled
            title="Visual Editor & Pembuatan Undangan Dinamis hadir di Fase 3–4"
          >
            <AdminIcon name="plus" />
            <span>Buat Undangan (Fase 4)</span>
          </button>
        </div>
      </header>

      <div className={styles.infoBanner}>
        <AdminIcon name="lock" />
        <div>
          <strong>Proteksi Production Lama Aktif:</strong> Keempat undangan klien lama (
          <code>nisa-dan-catur</code>, <code>james-dan-dina</code>, <code>sari-dan-andi</code>,{" "}
          <code>putri-dan-al</code>) terkunci dalam mode <strong>Read-Only</strong> baik di antarmuka maupun di
          level database RLS + trigger.
        </div>
      </div>

      <InvitationDirectory invitations={invitations} initialFilter={initialFilter} />
    </AdminShell>
  );
}
