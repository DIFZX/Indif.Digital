import {
  demoGreetings,
  demoInvitations,
  javaVibesDemoGreetings,
} from "@/lib/demo";
import { getSupabase } from "@/lib/supabase";
import type { Greeting, GuestRSVP, Invitation } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

const legacyInvitationSelect = `
  id, slug, status, bride_name, bride_short_name, bride_parents, bride_photo_path,
  groom_name, groom_short_name, groom_parents, groom_photo_path, event_date,
  ceremony_time, reception_time, venue_name, venue_address, maps_url,
  opening_text, quote_text, quote_source, story, story_image_path, cover_path, profile_path,
  gallery_paths, music_path, gift_info, theme_overrides, closing_text, closing_greeting,
  template:templates(id, slug, name, theme)
`;

const invitationSelect = `
  id, slug, status, expires_at, bride_name, bride_short_name, bride_parents, bride_photo_path,
  groom_name, groom_short_name, groom_parents, groom_photo_path, event_date,
  ceremony_time, reception_time, venue_name, venue_address, maps_url,
  opening_text, quote_text, quote_source, story, story_image_path, cover_path, profile_path,
  gallery_paths, music_path, gift_info, theme_overrides, closing_text, closing_greeting,
  template:templates(id, slug, name, theme)
`;

export type PublicInvitationLookup =
  | { status: "active"; invitation: Invitation }
  | {
      status: "expired";
      slug: string;
      coupleNames: string;
      eventDate: string;
      expiresAt: string;
    }
  | { status: "not_found" };

function isExpiredServerSide(expiresAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  if (!Number.isFinite(parsed)) return false;
  return parsed <= nowMs;
}

export async function getPublicInvitationLookup(slug: string): Promise<PublicInvitationLookup> {
  const supabase = getSupabase();
  if (!supabase) {
    const demo =
      demoInvitations.find(
        (invitation) =>
          invitation.slug === slug ||
          (slug === "greeny-flowers" && invitation.template?.slug === "greeny-flowers") ||
          (slug === "intan-dan-difa" && invitation.template?.slug === "greeny-flowers"),
      ) ?? null;
    return demo ? { status: "active", invitation: demo } : { status: "not_found" };
  }

  // Support both "greeny-flowers" and legacy "intan-dan-difa"
  const candidateSlugs =
    slug === "greeny-flowers"
      ? ["greeny-flowers", "intan-dan-difa"]
      : slug === "intan-dan-difa"
        ? ["intan-dan-difa", "greeny-flowers"]
        : [slug];

  let record: any = null;
  for (const s of candidateSlugs) {
    let { data, error } = await supabase
      .from("invitations")
      .select(invitationSelect)
      .eq("slug", s)
      .eq("status", "published")
      .single();

    if (error && String(error.message ?? "").includes("expires_at")) {
      const fallback = await supabase
        .from("invitations")
        .select(legacyInvitationSelect)
        .eq("slug", s)
        .eq("status", "published")
        .single();
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (!error && data && data.template) {
      record = data;
      break;
    }
  }

  // Inactive catalogue templates can be hidden by RLS while the published
  // invitation is still readable. Use the known demo instead of rendering a
  // null template relation; custom invitations without a demo stay unavailable.
  if (!record) {
    const demo =
      demoInvitations.find(
        (invitation) =>
          invitation.slug === slug ||
          (slug === "greeny-flowers" && invitation.template?.slug === "greeny-flowers") ||
          (slug === "intan-dan-difa" && invitation.template?.slug === "greeny-flowers"),
      ) ?? null;
    return demo ? { status: "active", invitation: demo } : { status: "not_found" };
  }

  const invitation = record as unknown as Invitation;

  // Server-side expiry check: legacy invitations with expires_at = null remain active forever.
  if (isExpiredServerSide(invitation.expires_at)) {
    const bride = invitation.bride_short_name || invitation.bride_name;
    const groom = invitation.groom_short_name || invitation.groom_name;
    return {
      status: "expired",
      slug: invitation.slug,
      coupleNames: `${bride} & ${groom}`,
      eventDate: invitation.event_date,
      expiresAt: invitation.expires_at!,
    };
  }

  // Catalogue previews use the bundled photos even when their database rows
  // still contain the original sample paths. Customer invitations (e.g. james-dan-dina)
  // MUST keep their genuine photos and never be replaced with demo assets!
  const isCataloguePreview = [
    "greeny-flowers",
    "pink-vibes",
    "blue-garden",
    "intan-dan-difa",
  ].includes(invitation.slug);
  if (!isCataloguePreview) return { status: "active", invitation };

  const preview = demoInvitations.find(
    (demo) =>
      demo.template.slug === invitation.template.slug &&
      ["greeny-flowers", "pink-vibes", "blue-garden"].includes(demo.template.slug),
  );
  if (!preview) return { status: "active", invitation };

  return {
    status: "active",
    invitation: {
      ...invitation,
      cover_path: preview.cover_path,
      profile_path: preview.profile_path,
      bride_photo_path: preview.bride_photo_path,
      groom_photo_path: preview.groom_photo_path,
      story_image_path: preview.story_image_path,
      gallery_paths: preview.gallery_paths,
    },
  };
}

export async function getInvitation(slug: string): Promise<Invitation | null> {
  const lookup = await getPublicInvitationLookup(slug);
  return lookup.status === "active" ? lookup.invitation : null;
}

export async function getGreetings(invitationId: string): Promise<Greeting[]> {
  const isJavaVibes = invitationId === "00000000-0000-0000-0000-000000000106";
  const supabase = getSupabase();
  if (!supabase) {
    if (isJavaVibes) return javaVibesDemoGreetings;
    const isDemo = demoInvitations.some((inv) => inv.id === invitationId);
    return isDemo ? demoGreetings : [];
  }

  const PAGE_SIZE = 1000;
  const allGreetings: Greeting[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("greetings")
      .select("id, guest_name, message, attendance, created_at")
      .eq("invitation_id", invitationId)
      .eq("is_approved", true)
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error || !data || data.length === 0) break;
    allGreetings.push(...(data as Greeting[]));
    if (data.length < PAGE_SIZE) break;
  }

  if (allGreetings.length === 0 && isJavaVibes) {
    return javaVibesDemoGreetings;
  }

  return allGreetings;
}


type DashboardGreetingRow = {
  id: string;
  guest_name: string;
  message: string | null;
  attendance: GuestRSVP["attendance"] | null;
  created_at: string;
};

type DashboardRSVPRow = {
  id: string;
  guest_name: string;
  attendance: GuestRSVP["attendance"] | null;
  guest_count: number | null;
  created_at: string;
};

type DashboardPayload = {
  greetings: DashboardGreetingRow[];
  rsvps: DashboardRSVPRow[];
  view_count: number;
  share_message_template?: string | null;
};

export async function getInvitationDashboardData(
  invitationId: string,
  dashboardToken: string,
  supabase: SupabaseClient,
): Promise<{ initialRSVPs: GuestRSVP[]; viewCount: number; shareMessageTemplate: string | null } | null> {
  const { data, error } = await supabase.rpc("get_invitation_dashboard_data", {
    target_invitation_id: invitationId,
    dashboard_token: dashboardToken,
  });

  if (error || !data || typeof data !== "object") return null;

  const payload = data as unknown as DashboardPayload;
  const greetings = Array.isArray(payload.greetings) ? payload.greetings : [];
  const rsvps = Array.isArray(payload.rsvps) ? payload.rsvps : [];
  const greetingMap = new Map(
    greetings.map((greeting) => [greeting.guest_name?.trim().toLowerCase(), greeting]),
  );
  const initialRSVPs: GuestRSVP[] = [];
  const processedNames = new Set<string>();

  for (const rsvp of rsvps) {
    const key = rsvp.guest_name?.trim().toLowerCase();
    if (!key) continue;

    processedNames.add(key);
    const matchedGreeting = greetingMap.get(key);
    initialRSVPs.push({
      id: rsvp.id,
      invitation_id: invitationId,
      guest_name: rsvp.guest_name,
      attendance: rsvp.attendance || matchedGreeting?.attendance || "attending",
      guest_count: rsvp.guest_count ?? (rsvp.attendance === "not_attending" ? 0 : 1),
      message: matchedGreeting?.message || "",
      created_at: rsvp.created_at,
    });
  }

  for (const greeting of greetings) {
    const key = greeting.guest_name?.trim().toLowerCase();
    if (!key || processedNames.has(key)) continue;

    initialRSVPs.push({
      id: greeting.id,
      invitation_id: invitationId,
      guest_name: greeting.guest_name,
      attendance:
        greeting.attendance === "not_attending" || greeting.attendance === "unsure"
          ? greeting.attendance
          : "attending",
      guest_count: greeting.attendance === "not_attending" ? 0 : 1,
      message: greeting.message || "",
      created_at: greeting.created_at,
    });
  }

  const parsedViewCount = Number(payload.view_count);
  return {
    initialRSVPs,
    viewCount: Number.isFinite(parsedViewCount) ? parsedViewCount : 0,
    shareMessageTemplate: typeof payload.share_message_template === "string" ? payload.share_message_template : null,
  };
}

