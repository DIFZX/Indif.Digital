import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExpiredInvitationView } from "@/components/expired-invitation-view";
import { InvitationView } from "@/components/invitation-view";
import { InvitationViewTracker } from "@/components/invitation-view-tracker";
import { formatCoupleNames } from "@/lib/invitation-display";
import { getGreetings, getPublicInvitationLookup } from "@/lib/invitations";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ to?: string | string[]; preview?: string | string[] }>;
};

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

  return {
    title: formatCoupleNames(lookup.invitation),
    description: lookup.invitation.opening_text,
    formatDetection: {
      telephone: false,
      email: false,
      address: false,
    },
    ...(lookup.invitation.theme_overrides?.robots_noindex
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
