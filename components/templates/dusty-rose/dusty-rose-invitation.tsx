import { formatCoupleNames } from "@/lib/invitation-display";
import { resolveMediaUrl } from "@/lib/media";
import type { Greeting, Invitation } from "@/lib/types";
import { PreweddingClientApp } from "../prewedding/prewedding-client-app";
import styles from "../prewedding/prewedding.module.css";

type Props = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
};

function calendarUrl(invitation: Invitation) {
  const start = invitation.event_date.replaceAll("-", "");
  const endDate = new Date(`${invitation.event_date}T12:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);
  const end = endDate.toISOString().slice(0, 10).replaceAll("-", "");
  const venueName = invitation.venue_name?.trim() || "";
  const venueAddress = invitation.venue_address?.trim() || "";
  const location =
    venueName && venueAddress && venueName.toLowerCase() !== venueAddress.toLowerCase()
      ? `${venueName}, ${venueAddress}`
      : venueName || venueAddress;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Pernikahan ${formatCoupleNames(invitation)}`,
    dates: `${start}/${end}`,
    details: invitation.opening_text,
    location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function DustyRoseInvitationView({
  invitation,
  greetings,
  guestName,
  initiallyOpened = false,
}: Props) {
  const coupleNames = formatCoupleNames(invitation);

  const coverPath = resolveMediaUrl(invitation.cover_path) || "/media/mustard-black/1.jpg";
  const profilePath = resolveMediaUrl(invitation.profile_path) || "/media/mustard-black/2.jpg";
  const groomPhotoPath = resolveMediaUrl(invitation.groom_photo_path) || "/media/mustard-black/The Groom.jpg";
  const bridePhotoPath = resolveMediaUrl(invitation.bride_photo_path) || "/media/mustard-black/The Bride.jpg";
  const storyImagePath = resolveMediaUrl(invitation.story_image_path) || coverPath;

  const hideGallery = Boolean(invitation.theme_overrides?.hide_gallery);
  const isDemoInvitation = invitation.slug === "dusty-rose";
  const galleryPaths = hideGallery
    ? []
    : invitation.gallery_paths && invitation.gallery_paths.length > 0
      ? invitation.gallery_paths.map((path) => resolveMediaUrl(path))
      : isDemoInvitation
        ? [
            "/media/mustard-black/1.jpg",
            "/media/mustard-black/2.jpg",
            "/media/mustard-black/3.jpg",
            "/media/mustard-black/4.jpg",
            "/media/mustard-black/5.jpg",
          ]
        : [];

  const musicPath = resolveMediaUrl(invitation.music_path) || "/media/elegant/Bergema Selamanya.mp4";

  return (
    <PreweddingClientApp
      themeClass={styles.themeDustyRose}
      dividerIcon="❀"
      flowerPath="/media/prewedding/dusty-rose/dusty-rose-flower-v2.webp"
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
      calendarUrl={calendarUrl(invitation)}
    />
  );
}
