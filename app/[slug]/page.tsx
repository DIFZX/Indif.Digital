import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExpiredInvitationView } from "@/components/expired-invitation-view";
import { InvitationView } from "@/components/invitation-view";
import { InvitationViewTracker } from "@/components/invitation-view-tracker";
import { formatCoupleNames } from "@/lib/invitation-display";
import { getGreetings, getPublicInvitationLookup } from "@/lib/invitations";
import { resolveMediaUrl } from "@/lib/media";
import type { Invitation } from "@/lib/types";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ to?: string | string[]; preview?: string | string[] }>;
};

function pickOgImage(invitation: Invitation) {
  const overrides = (invitation.theme_overrides ?? {}) as Record<string, unknown>;
  const rawOg = typeof overrides.og_image_path === "string" ? overrides.og_image_path.trim() : "";
  const rawCoverOverride =
    typeof overrides.cover_photo_path === "string" ? overrides.cover_photo_path.trim() : "";
  const rawCover =
    invitation.cover_path && !invitation.cover_path.includes("01-sky-backdrop")
      ? invitation.cover_path.trim()
      : "";

  const resolved =
    resolveMediaUrl(rawOg) || resolveMediaUrl(rawCoverOverride) || resolveMediaUrl(rawCover);
  if (!resolved) return null;

  const isDedicatedSquareJpg = Boolean(rawOg) && /\.jpe?g(\?|$)/i.test(resolved);
  return {
    url: resolved,
    ...(isDedicatedSquareJpg
      ? { width: 1080, height: 1080, type: "image/jpeg" as const }
      : {}),
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const lookup = await getPublicInvitationLookup(slug);
  if (lookup.status === "not_found") return { title: "Undangan tidak ditemukan" };
  if (lookup.status === "expired") {
    return {
      title: `${lookup.coupleNames} - Masa Tayang Berakhir`,
      robots: { index: false, follow: false },
    };
  }

  const invitation = lookup.invitation;
  const coupleNames = formatCoupleNames(invitation);
  const shareTitle = `The Wedding of ${coupleNames}`;
  const ogImage = pickOgImage(invitation);

  return {
    metadataBase: new URL("https://inv.indifdigital.my.id"),
    title: shareTitle,
    description: invitation.opening_text,
    formatDetection: {
      telephone: false,
      email: false,
      address: false,
    },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: "InDif Digital",
      title: shareTitle,
      description: invitation.opening_text,
      url: `/${invitation.slug}`,
      ...(ogImage
        ? {
            images: [
              {
                ...ogImage,
                alt: shareTitle,
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: shareTitle,
      description: invitation.opening_text,
      ...(ogImage ? { images: [ogImage.url] } : {}),
    },
    ...(invitation.theme_overrides?.robots_noindex
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

export default async function InvitationPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const lookup = await getPublicInvitationLookup(slug);
  if (lookup.status === "not_found") notFound();

  if (lookup.status === "expired") {
    return (
      <ExpiredInvitationView
        coupleNames={lookup.coupleNames}
        eventDate={lookup.eventDate}
        slug={lookup.slug}
      />
    );
  }

  const invitation = lookup.invitation;
  const greetings = await getGreetings(invitation.id);
  const rawGuestName = Array.isArray(query.to) ? query.to[0] : query.to;
  const guestName = rawGuestName?.trim().slice(0, 80) || null;
  const preview = (Array.isArray(query.preview) ? query.preview[0] : query.preview) === "1";
  return (
    <>
      {!preview && <InvitationViewTracker invitationId={invitation.id} />}
      <InvitationView invitation={invitation} greetings={greetings} guestName={guestName} initiallyOpened={preview} />
    </>
  );
}
