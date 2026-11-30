import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InvitationView } from "@/components/invitation-view";
import { PhotoEditorRuntime } from "@/components/photo-editor/photo-editor-runtime";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { isInvitationRecordLocked } from "@/lib/invitation-rules";
import { resolveInvitationDraftMediaForPreview } from "@/lib/media/preview-resolver";
import { verifyPhotoEditorSessionToken } from "@/lib/photo-editor-session";
import { createClient } from "@/lib/supabase/server";
import type { Greeting, Invitation } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pratinjau Privat Undangan | InDif Digital",
  robots: { index: false, follow: false, nocache: true },
};

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    to?: string | string[];
    opened?: string | string[];
    mode?: string | string[];
    revision?: string | string[];
    token?: string | string[];
    photoEdit?: string | string[];
    peToken?: string | string[];
  }>;
};

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

function isPreviewTokenStillValid(
  rowToken: unknown,
  rowExpiresAt: unknown,
  candidateToken: string,
): boolean {
  if (typeof rowToken !== "string" || rowToken !== candidateToken) return false;
  if (typeof rowExpiresAt !== "string") return false;
  return Date.parse(rowExpiresAt) > Date.now();
}

export default async function AdminInvitationPrivatePreviewPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const query = await searchParams;
  const previewToken = firstParam(query.token).trim();

  const ownerAuth = await getOwnerAdmin();
  let supabase = ownerAuth.status === "ok" ? ownerAuth.admin.supabase : null;

  if (!supabase) {
    if (!previewToken || !UUID_PATTERN.test(previewToken)) {
      if (ownerAuth.status === "forbidden") {
        redirect("/admin?denied=owner");
      }
      redirect("/admin/login");
    }
    supabase = await createClient();
  }

  const { data: row, error } = await supabase
    .from("invitations")
    .select("*, template:templates(id, slug, name, theme)")
    .eq("id", id)
    .maybeSingle();

  if (error || !row || !row.template) {
    notFound();
  }

  // If accessed via expiring preview token rather than Owner session, enforce token + server clock expiry
  if (ownerAuth.status !== "ok") {
    if (!isPreviewTokenStillValid(row.preview_token, row.preview_token_expires_at, previewToken)) {
      notFound();
    }
  }

  const tpl = Array.isArray(row.template) ? row.template[0] : row.template;
  let mergedRow: Record<string, unknown> = {
    ...row,
    template: tpl,
  };

  const mode = firstParam(query.mode) || "draft";
  const revNum = Number.parseInt(firstParam(query.revision), 10);

  if (Number.isFinite(revNum) && revNum >= 1 && ownerAuth.status === "ok") {
    const { data: revRow } = await supabase
      .from("invitation_revisions")
      .select("snapshot")
      .eq("invitation_id", id)
      .eq("revision_number", revNum)
      .maybeSingle();

    if (revRow?.snapshot && typeof revRow.snapshot === "object") {
      mergedRow = {
        ...mergedRow,
        ...(revRow.snapshot as Record<string, unknown>),
      };
    }
  } else if (
    mode !== "published" &&
    row.working_draft &&
    typeof row.working_draft === "object" &&
    !Array.isArray(row.working_draft)
  ) {
    mergedRow = {
      ...mergedRow,
      ...(row.working_draft as Record<string, unknown>),
    };
  }

  const candidateInvitation = mergedRow as unknown as Invitation;
  const resolvedForPreview = await resolveInvitationDraftMediaForPreview(candidateInvitation, {
    expiresInSeconds: 180,
  });

  const { data: greetingRows } = await supabase
    .from("greetings")
    .select("id, guest_name, message, attendance, created_at")
    .eq("invitation_id", id)
    .eq("is_approved", true)
    .order("created_at", { ascending: false })
    .limit(20);

  const guestName = firstParam(query.to).trim().slice(0, 80) || "Tamu Undangan";
  const initiallyOpened = firstParam(query.opened) === "1";

  // Interactive Photo Editor overlay is ONLY authorized when:
  // 1) Server-authenticated Owner session (`ownerAuth.status === "ok"`, never token-only preview or Sales)
  // 2) Invitation is NOT one of the 5 protected legacy production invitations
  // 3) Viewing working draft (`mode !== "published"` and not a historical revision snapshot)
  // 4) Cryptographic server-minted `peToken` matches `(id, ownerId)` and has not expired
  const rawPeToken = firstParam(query.peToken).trim();
  const canMountInteractivePhotoEditor =
    ownerAuth.status === "ok" &&
    !isInvitationRecordLocked(row) &&
    firstParam(query.photoEdit) === "1" &&
    mode !== "published" &&
    !Number.isFinite(revNum) &&
    verifyPhotoEditorSessionToken(rawPeToken, id, ownerAuth.admin.profile.id);

  // Note: <InvitationViewTracker /> is intentionally NEVER mounted here so private
  // previews never increment production visitor statistics.
  // The interactive Canva-like <PhotoEditorRuntime /> is ONLY imported and mounted on
  // this Owner-authenticated private preview route, never inside public guest pages.
  if (canMountInteractivePhotoEditor) {
    return (
      <PhotoEditorRuntime
        invitation={resolvedForPreview}
        editorBridge={{ invitationId: id, sessionToken: rawPeToken }}
      >
        <InvitationView
          invitation={resolvedForPreview}
          greetings={(greetingRows ?? []) as Greeting[]}
          guestName={guestName}
          initiallyOpened={initiallyOpened}
          suppressPhotoApplier
        />
      </PhotoEditorRuntime>
    );
  }

  return (
    <InvitationView
      invitation={resolvedForPreview}
      greetings={(greetingRows ?? []) as Greeting[]}
      guestName={guestName}
      initiallyOpened={initiallyOpened}
    />
  );
}
