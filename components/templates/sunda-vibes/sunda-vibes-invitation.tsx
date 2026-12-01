import { formatCoupleNames } from "@/lib/invitation-display";
import { resolveMediaUrl } from "@/lib/media";
import type { Greeting, Invitation } from "@/lib/types";
import { localizeSundaInvitation } from "./indonesian-copy";
import { sundaBodyFont, sundaDisplayFont } from "./fonts";
import { SundaVibesClientApp } from "./sunda-vibes-client-app";

type SundaVibesInvitationProps = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
};

function calendarUrl(invitation: Invitation, coupleNames: string) {
  const start = (invitation.event_date || "2026-12-12").replaceAll("-", "");
  const endDate = new Date(`${invitation.event_date || "2026-12-12"}T12:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);
  const end = endDate.toISOString().slice(0, 10).replaceAll("-", "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Pernikahan ${coupleNames}`,
    dates: `${start}/${end}`,
    details: invitation.opening_text || "Acara Pernikahan Sunda Modern",
    location: `${invitation.venue_name}, ${invitation.venue_address}`,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function SundaVibesInvitationView({
  invitation: sourceInvitation,
  greetings,
  guestName,
  initiallyOpened = false,
}: SundaVibesInvitationProps) {
  const invitation = localizeSundaInvitation(sourceInvitation);
  const isSundaDemo = invitation.slug === "sunda-vibes";
  const hideCoverPhoto = Boolean(invitation.theme_overrides?.hide_cover_photo);
  const hideGallery = Boolean(invitation.theme_overrides?.hide_gallery);
  const coupleNames = formatCoupleNames(invitation);

  // Default to demo photos only when needed; never leak demo couple photos when cover/gallery are hidden
  const coverPath = hideCoverPhoto
    ? ""
    : resolveMediaUrl(invitation.cover_path) || "/media/sunda-vibes/1.jpg";
  const profilePath = hideCoverPhoto
    ? ""
    : resolveMediaUrl(invitation.profile_path) || (isSundaDemo ? "/media/sunda-vibes/2.jpg" : "");
  const bridePhotoPath = resolveMediaUrl(invitation.bride_photo_path) || "/media/sunda-vibes/The Bride.jpg";
  const groomPhotoPath = resolveMediaUrl(invitation.groom_photo_path) || "/media/sunda-vibes/The Groom.jpg";
  const storyImagePath = resolveMediaUrl(invitation.story_image_path) || "/media/sunda-vibes/5.jpg";

  const rawGallery =
    !hideGallery && invitation.gallery_paths && invitation.gallery_paths.length > 0
      ? invitation.gallery_paths.map((path) => resolveMediaUrl(path)).filter(Boolean)
      : [];
  const galleryPaths = hideGallery
    ? []
    : rawGallery.length > 0
      ? rawGallery
      : isSundaDemo
        ? [
            "/media/sunda-vibes/1.jpg",
            "/media/sunda-vibes/2.jpg",
            "/media/sunda-vibes/3.jpg",
            "/media/sunda-vibes/4.jpg",
            "/media/sunda-vibes/5.jpg",
            "/media/sunda-vibes/The Bride.jpg",
            "/media/sunda-vibes/The Groom.jpg",
          ]
        : [];

  const musicPath = resolveMediaUrl(invitation.music_path || "/media/sunda-vibes/audio.mp3");

  return (
    <SundaVibesClientApp
      invitation={invitation}
      greetings={greetings}
      guestName={guestName}
      initiallyOpened={initiallyOpened}
      coupleNames={coupleNames}
      coverPath={coverPath}
      profilePath={profilePath}
      bridePhotoPath={bridePhotoPath}
      groomPhotoPath={groomPhotoPath}
      galleryPaths={galleryPaths}
      storyImagePath={storyImagePath}
      musicPath={musicPath}
      calendarUrl={calendarUrl(invitation, coupleNames)}
      themeClassName={[sundaDisplayFont.variable, sundaBodyFont.variable].join(" ")}
    />
  );
}
