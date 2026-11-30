import { createPrivatePreviewSignedGetUrl } from "./r2";
import type { Invitation } from "@/lib/types";

const DRAFT_R2_PREFIX = "r2://drafts/";
const DRAFT_PATH_PREFIX = "/r2/drafts/";

function extractPrivateDraftKey(rawPath: string | null | undefined): string | null {
  if (!rawPath || typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (trimmed.toLowerCase().startsWith(DRAFT_R2_PREFIX)) {
    return trimmed.slice("r2://".length);
  }
  if (trimmed.startsWith(DRAFT_PATH_PREFIX)) {
    return trimmed.slice("/r2/".length);
  }
  if (trimmed.startsWith("drafts/")) {
    return trimmed;
  }
  return null;
}

/**
 * Server-only helper for Private Live Preview (`/admin/invitations/[id]/preview`).
 * Rewrites any private `r2://drafts/<slug>/...` URIs inside an Invitation snapshot
 * into short-lived signed GET URLs against `indifdigital-media-private` so the real
 * `<InvitationView />` renders draft photos, audio, and video natively WITHOUT ever
 * copying draft objects to the public bucket.
 */
export async function resolveInvitationDraftMediaForPreview(
  invitation: Invitation,
  options?: { expiresInSeconds?: number },
): Promise<Invitation> {
  const tenantSlug = invitation.slug;
  const allowTestPrefix = tenantSlug.startsWith("qa-test-");
  const allowConvertedPutriAl = tenantSlug === "putri-dan-al" && invitation.is_legacy_protected === false;
  const signedCache = new Map<string, string>();

  async function signIfDraft(value: string | null | undefined): Promise<string | null> {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (!trimmed) return "";
    const draftKey = extractPrivateDraftKey(trimmed);
    if (!draftKey) return trimmed;
    const cached = signedCache.get(draftKey);
    if (cached) return cached;
    try {
      const { signedUrl } = await createPrivatePreviewSignedGetUrl({
        key: draftKey,
        requiredTenantSlug: tenantSlug,
        expiresInSeconds: options?.expiresInSeconds ?? 180,
        allowTestPrefix,
        allowConvertedPutriAl,
      });
      signedCache.set(draftKey, signedUrl);
      return signedUrl;
    } catch {
      // If R2 credentials are absent in offline unit tests or key doesn't belong to tenant, do not leak
      return "";
    }
  }

  const [
    coverPath,
    profilePath,
    bridePhotoPath,
    groomPhotoPath,
    storyImagePath,
    musicPath,
    galleryPaths,
  ] = await Promise.all([
    signIfDraft(invitation.cover_path),
    signIfDraft(invitation.profile_path),
    signIfDraft(invitation.bride_photo_path),
    signIfDraft(invitation.groom_photo_path),
    signIfDraft(invitation.story_image_path),
    signIfDraft(invitation.music_path),
    Promise.all((invitation.gallery_paths ?? []).map((item) => signIfDraft(item))),
  ]);

  const nextOverrides: Record<string, unknown> = { ...(invitation.theme_overrides ?? {}) };
  for (const mediaKey of [
    "opening_video_path",
    "opening_video_mp4",
    "opening_video_webm",
    "opening_poster_path",
    "save_date_photo",
    "cover_photo_path",
    "og_image_path",
    "closing_photo_path",
  ]) {
    const rawVal = nextOverrides[mediaKey];
    if (typeof rawVal === "string" && rawVal.trim()) {
      const resolved = await signIfDraft(rawVal);
      if (resolved) nextOverrides[mediaKey] = resolved;
    }
  }
  if (Array.isArray(nextOverrides.salam_photo_paths)) {
    nextOverrides.salam_photo_paths = (
      await Promise.all(
        nextOverrides.salam_photo_paths.map((item) => signIfDraft(typeof item === "string" ? item : "")),
      )
    ).filter((p): p is string => Boolean(p));
  }
  if (
    nextOverrides.gallery_sets &&
    typeof nextOverrides.gallery_sets === "object" &&
    !Array.isArray(nextOverrides.gallery_sets)
  ) {
    const signedSets: Record<string, string[]> = {};
    for (const [setKey, list] of Object.entries(nextOverrides.gallery_sets as Record<string, unknown>)) {
      if (Array.isArray(list)) {
        signedSets[setKey] = (
          await Promise.all(list.map((item) => signIfDraft(typeof item === "string" ? item : "")))
        ).filter((p): p is string => Boolean(p));
      }
    }
    nextOverrides.gallery_sets = signedSets;
  }
  if (
    nextOverrides.bank_logos &&
    typeof nextOverrides.bank_logos === "object" &&
    !Array.isArray(nextOverrides.bank_logos)
  ) {
    const signedLogos: Record<string, string> = {};
    for (const [bank, logoVal] of Object.entries(nextOverrides.bank_logos as Record<string, unknown>)) {
      if (typeof logoVal === "string" && logoVal.trim()) {
        const resolved = await signIfDraft(logoVal);
        if (resolved) signedLogos[bank] = resolved;
      }
    }
    nextOverrides.bank_logos = signedLogos;
  }

  return {
    ...invitation,
    cover_path: coverPath || invitation.cover_path,
    profile_path: profilePath,
    bride_photo_path: bridePhotoPath,
    groom_photo_path: groomPhotoPath,
    story_image_path: storyImagePath,
    music_path: musicPath,
    gallery_paths: galleryPaths.filter((p): p is string => Boolean(p)),
    theme_overrides: nextOverrides as Invitation["theme_overrides"],
  };
}
