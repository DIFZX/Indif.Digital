import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { requireOwner } from "@/lib/admin-auth";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import { createPrivatePreviewSignedGetUrl } from "@/lib/media/r2";
import { mintPhotoEditorSessionToken } from "@/lib/photo-editor-session";
import type { InvitationMediaAsset } from "@/lib/types";
import { AdminIcon } from "../../admin-icons";
import { AdminShell } from "../../admin-shell";
import { InvitationEditor, type EditorInitialData } from "./invitation-editor";
import styles from "../../workspace.module.css";

export const metadata: Metadata = {
  title: `Visual Editor Undangan | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function AdminInvitationEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const query = await searchParams;
  const { supabase, profile } = await requireOwner();

  const { data: row, error: invError } = await supabase
    .from("invitations")
    .select("*, template:templates(id, slug, name, theme, is_active, catalog_status)")
    .eq("id", id)
    .maybeSingle();

  if (invError || !row) {
    notFound();
  }

  const tpl = Array.isArray(row.template) ? row.template[0] : row.template;

  // Short-circuit BEFORE querying `invitation_dashboard_access` so locked production client
  // KEY tokens are never loaded into memory when opening a Read-Only locked invitation.
  if (isInvitationRecordLocked(row)) {
    return (
      <AdminShell activeNav="invitations" username={profile.username} role={profile.role}>
        <nav aria-label="Breadcrumb" style={{ marginBottom: 12, fontSize: "0.84rem" }}>
          <Link href="/admin/invitations" className={styles.panelLink}>
            Direktori Undangan
          </Link>
          <span style={{ margin: "0 8px", color: "#68786e" }}>/</span>
          <strong>/{row.slug}</strong>
        </nav>

        <div className={styles.infoBanner}>
          <AdminIcon name="lock" />
          <div>
            <strong>Undangan Production Lama Terkunci (Read-Only)</strong>
            <p style={{ margin: "6px 0 0" }}>
              Undangan <code>/{row.slug}</code> ({row.bride_short_name} &amp; {row.groom_short_name}) dilindungi pada
              level aplikasi dan database trigger agar media lokal, RSVP, serta KEY dashboard pelanggan tidak berubah.
            </p>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <Link href="/admin/invitations" className={styles.secondaryBtn}>
                Kembali ke Direktori
              </Link>
              <a
                href={`/${row.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.primaryBtn}
              >
                <AdminIcon name="external" />
                <span>Lihat Halaman Publik</span>
              </a>
            </div>
          </div>
        </div>
      </AdminShell>
    );
  }

  const [templatesRes, customersRes, revRes, mediaRes, accessRes, rsvpRes, greetRes, viewRes, adminsRes] =
    await Promise.all([
      supabase.from("templates").select("id, slug, name, is_active, catalog_status"),
      supabase.from("customers").select("id, full_name, whatsapp_phone"),
      supabase
        .from("invitation_revisions")
        .select("id, revision_number, snapshot, change_note, actor_id, created_at")
        .eq("invitation_id", id)
        .order("revision_number", { ascending: false }),
      supabase
        .from("invitation_media_assets")
        .select("id, invitation_id, slot, kind, visibility, r2_bucket, r2_key, content_type, size_bytes, sha256, status, created_at")
        .eq("invitation_id", id)
        .neq("status", "deleted")
        .order("created_at", { ascending: false }),
      supabase
        .from("invitation_dashboard_access")
        .select("access_token, share_message_template, updated_at")
        .eq("invitation_id", id)
        .maybeSingle(),
      supabase
        .from("rsvps")
        .select("id, guest_name, attendance, guest_count, created_at")
        .eq("invitation_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("greetings")
        .select("id, guest_name, message, attendance, created_at")
        .eq("invitation_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("invitation_views")
        .select("visitor_id", { count: "exact", head: true })
        .eq("invitation_id", id),
      supabase.from("admin_profiles").select("id, username, role"),
    ]);

  const mediaAssets = (mediaRes.data ?? []) as InvitationMediaAsset[];
  const initialPreviewUrls: Record<string, string> = {};
  const allowTestPrefix = String(row.slug).startsWith("qa-test-");
  const allowConvertedPutriAl = row.slug === "putri-dan-al" && row.is_legacy_protected === false;

  await Promise.all(
    mediaAssets
      .filter((a) => a.visibility === "private")
      .slice(0, 24)
      .map(async (asset) => {
        try {
          const { signedUrl } = await createPrivatePreviewSignedGetUrl({
            key: asset.r2_key,
            requiredTenantSlug: row.slug,
            expiresInSeconds: 180,
            allowTestPrefix,
            allowConvertedPutriAl,
          });
          initialPreviewUrls[asset.id] = signedUrl;
        } catch {
          // ignore offline/test environment without R2 creds
        }
      }),
  );

  const actorUsernames: Record<string, string> = {};
  for (const adm of adminsRes.data ?? []) {
    actorUsernames[adm.id] = adm.username;
  }

  const initialData: EditorInitialData = {
    invitation: {
      ...row,
      template: tpl ?? { id: row.template_id, slug: "greeny-flowers", name: "Greeny Flowers", theme: {} },
    },
    templates: templatesRes.data ?? [],
    customers: customersRes.data ?? [],
    revisions: (revRes.data ?? []).map((r) => ({
      ...r,
      actorUsername: r.actor_id ? actorUsernames[r.actor_id] ?? "Owner" : "Owner",
    })),
    mediaAssets,
    initialPreviewUrls,
    dashboardAccess: accessRes.data
      ? {
          accessToken: accessRes.data.access_token,
          shareMessageTemplate: accessRes.data.share_message_template,
        }
      : null,
    rsvps: rsvpRes.data ?? [],
    greetings: greetRes.data ?? [],
    viewCount: viewRes.count ?? 0,
    initialTab: query.tab ?? "couple",
    photoEditorSessionToken: mintPhotoEditorSessionToken({
      invitationId: id,
      ownerId: profile.id,
      expiresInSeconds: 7200,
    }).sessionToken,
  };

  return (
    <AdminShell activeNav="invitations" username={profile.username} role={profile.role}>
      <InvitationEditor initialData={initialData} />
    </AdminShell>
  );
}
