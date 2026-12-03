import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import type { InvitationLifecycleStage, PlanTier } from "@/lib/types";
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
  lifecycle_stage?: InvitationLifecycleStage;
  bride_short_name: string;
  groom_short_name: string;
  event_date: string;
  venue_name: string;
  is_legacy_protected?: boolean;
  plan_tier?: PlanTier;
  expires_at?: string | null;
  working_draft?: Record<string, unknown> | null;
  current_revision?: number;
  template?: { slug?: string; name?: string } | { slug?: string; name?: string }[] | null;
};

export default async function AdminInvitationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; template?: string }>;
}) {
  const { supabase, profile } = await requireOwner();
  const query = await searchParams;

  let rows: RawInvitation[] = [];
  const phase4Res = await supabase
    .from("invitations")
    .select(
      "id, slug, status, lifecycle_stage, bride_short_name, groom_short_name, event_date, venue_name, is_legacy_protected, plan_tier, expires_at, working_draft, current_revision, template:templates(slug, name)",
    )
    .order("created_at", { ascending: false });

  if (!phase4Res.error && Array.isArray(phase4Res.data)) {
    rows = phase4Res.data as unknown as RawInvitation[];
  } else {
    const phase1Res = await supabase
      .from("invitations")
      .select(
        "id, slug, status, bride_short_name, groom_short_name, event_date, venue_name, is_legacy_protected, plan_tier, expires_at, template:templates(slug, name)",
      )
      .order("created_at", { ascending: false });

    if (!phase1Res.error && Array.isArray(phase1Res.data)) {
      rows = phase1Res.data as unknown as RawInvitation[];
    } else {
      const basicRes = await supabase
        .from("invitations")
        .select(
          "id, slug, status, bride_short_name, groom_short_name, event_date, venue_name, template:templates(slug, name)",
        )
        .order("created_at", { ascending: false });
      rows = (basicRes.data ?? []) as unknown as RawInvitation[];
    }
  }

  const invitations: DirectoryInvitationRow[] = rows.map((row) => {
    const tpl = Array.isArray(row.template) ? row.template[0] : row.template;
    const isLocked = isInvitationRecordLocked(row);
    const stage: InvitationLifecycleStage =
      row.lifecycle_stage ??
      (row.status === "published" ? "published" : row.status === "archived" ? "archived" : "draft");
    return {
      id: row.id,
      slug: row.slug,
      status: row.status,
      lifecycle_stage: stage,
      bride_short_name: row.bride_short_name,
      groom_short_name: row.groom_short_name,
      event_date: row.event_date,
      venue_name: row.venue_name,
      template_slug: tpl?.slug ?? "greeny-flowers",
      template_name: tpl?.name ?? tpl?.slug ?? "Template",
      is_legacy_protected: isLocked,
      plan_tier: row.plan_tier ?? (isLocked ? "lifetime" : "12_months"),
      expires_at: row.expires_at ?? null,
      has_working_draft: Boolean(row.working_draft && Object.keys(row.working_draft).length > 0),
      current_revision: row.current_revision ?? 1,
    };
  });

  const allowedFilters = [
    "all",
    "published",
    "draft",
    "unpublished",
    "legacy",
    "demo",
    "expired",
    "archived",
  ] as const;
  const initialFilter = allowedFilters.includes(query.filter as (typeof allowedFilters)[number])
    ? (query.filter as (typeof allowedFilters)[number])
    : "all";

  return (
    <AdminShell activeNav="invitations" username={profile.username} role={profile.role}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.kicker}>Workspace / Undangan</p>
          <h1>Direktori Undangan</h1>
          <p className={styles.pageSubtitle}>
            Kelola seluruh siklus undangan dinamis: buat baru, edit revisi tanpa deployment, pratinjau privat, kelola RSVP &amp; KEY, serta pantau masa aktif.
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.livePill}>{invitations.length} total undangan</span>
          <Link href="/admin/invitations/new" className={styles.primaryBtn}>
            <AdminIcon name="plus" />
            <span>Buat Undangan Baru</span>
          </Link>
        </div>
      </header>

      <div className={styles.infoBanner}>
        <AdminIcon name="lock" />
        <div>
          <strong>Proteksi Pelanggan Production Aktif:</strong> Enam undangan pelanggan production final (
          <code>sari-dan-andi</code>, <code>james-dan-dina</code>, <code>nisa-dan-catur</code>,{" "}
          <code>tania-dan-idil</code>, <code>angga-dan-asyifa</code>, <code>dina-dan-deden</code>) terkunci permanen dalam mode{" "}
          <strong>Read-Only</strong>. Undangan <code>putri-dan-al</code> tetap terkunci sampai konversi eksplisit disetujui Owner.
        </div>
      </div>

      <InvitationDirectory
        invitations={invitations}
        initialFilter={initialFilter}
        initialTemplate={query.template ?? "all"}
      />
    </AdminShell>
  );
}
