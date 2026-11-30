import { resolveMediaUrl } from "@/lib/media";
import type { GiftAccount, Invitation } from "@/lib/types";

export type SlideId =
  | "opening"
  | "salam"
  | "quotes"
  | "couple"
  | "akad"
  | "resepsi"
  | "maps"
  | "rsvp"
  | "gift"
  | "gallery-1"
  | "gallery-2"
  | "gallery-3"
  | "thanks";

export type SlideDefinition = {
  id: SlideId;
  index: number;
  label: string;
  navLabel: string;
  surface: "opening" | "maroon" | "cream";
};

export const MAJESTIC_MINANG_SLIDES: readonly SlideDefinition[] = [
  { id: "opening", index: 0, label: "Opening", navLabel: "Opening", surface: "opening" },
  { id: "salam", index: 1, label: "Salam Pembuka", navLabel: "Salam", surface: "cream" },
  { id: "quotes", index: 2, label: "Quotes", navLabel: "Quotes", surface: "maroon" },
  { id: "couple", index: 3, label: "Mempelai", navLabel: "Mempelai", surface: "cream" },
  { id: "akad", index: 4, label: "Akad Nikah", navLabel: "Akad", surface: "maroon" },
  { id: "resepsi", index: 5, label: "Resepsi Pernikahan", navLabel: "Resepsi", surface: "cream" },
  { id: "maps", index: 6, label: "Lokasi & Maps", navLabel: "Maps", surface: "maroon" },
  { id: "rsvp", index: 7, label: "RSVP & Ucapan", navLabel: "RSVP", surface: "cream" },
  { id: "gift", index: 8, label: "Tanda Kasih", navLabel: "Gift", surface: "maroon" },
  { id: "gallery-1", index: 9, label: "Galeri", navLabel: "Galeri", surface: "cream" },
  { id: "gallery-2", index: 10, label: "Galeri", navLabel: "Galeri", surface: "maroon" },
  { id: "gallery-3", index: 11, label: "Galeri", navLabel: "Galeri", surface: "cream" },
  { id: "thanks", index: 12, label: "Penutup", navLabel: "Thanks", surface: "maroon" },
] as const;

export type SlideEventDetail = {
  id: "akad" | "resepsi";
  title: string;
  dateIso: string;
  dateLabel: string;
  timeLabel: string;
  venueName: string;
  venueAddress: string;
  mapsUrl: string | null;
  mapsIsOfficialPin: boolean;
  startsAtIso: string;
  endsAtIso: string;
};

export type SlideGalleryPhoto = {
  src: string;
  alt: string;
  setId: string;
  orientation: "portrait" | "landscape" | "square";
  focalPosition: string;
  fit?: "cover" | "contain";
  zoom?: number;
  globalIndex: number;
};

export type SlideGallerySet = {
  id: string;
  label: string;
  photos: SlideGalleryPhoto[];
};

export type MajesticMinangSlideConfig = {
  monogram: {
    first: string;
    second: string;
    pair: string;
  };
  coupleNames: string;
  coverDateSummary: string;
  openingVideoPath: string;
  coverPhoto: {
    src: string;
    focalPosition: string;
  };
  salam: {
    greetingHeading: string;
    bodyText: string;
    triptychPhotos: { src: string; focalPosition: string; alt: string }[];
  };
  quotes: {
    text: string;
    source: string;
  };
  couple: {
    bride: {
      roleLabel: string;
      name: string;
      shortName: string;
      parents: string;
      photoSrc: string;
      focalPosition: string;
      instagram: string | null;
    };
    groom: {
      roleLabel: string;
      name: string;
      shortName: string;
      parents: string;
      photoSrc: string;
      focalPosition: string;
      instagram: string | null;
    };
  };
  akad: SlideEventDetail;
  resepsi: SlideEventDetail;
  gift: {
    title: string;
    description: string;
    accounts: Required<GiftAccount>[];
    bankLogos: Record<string, string>;
  };
  gallerySets: SlideGallerySet[];
  allGalleryPhotos: SlideGalleryPhoto[];
  musicPath: string | null;
  musicCredit: string | null;
  closingText: string;
  closingGreeting: string;
};

/**
 * Capability metadata kept ready for future integration into Admin Dashboard
 * `lib/template-capabilities.ts` and Canva-like Visual Photo Editor.
 */
export const MAJESTIC_MINANG_SLIDE_CAPABILITIES = {
  slug: "majestic-minang-slide",
  displayName: "Majestic Minang (Slide Edition)",
  navigationMode: "vertical-scroll-snap" as const,
  autoScrollSupported: false,
  slideOrder: MAJESTIC_MINANG_SLIDES.map((s) => s.id),
  supportsOpeningVideo: true,
  supportsOpeningOvalPhoto: true,
  supportsMonogram: true,
  supportsSalamTriptych: true,
  supportsSideBySideCoupleMobile: true,
  supportsDualEventSlides: true,
  supportsDualMaps: true,
  supportsRsvpModal: true,
  supportsMultiBankAccounts: true,
  supportsFixedMultiSlideGallery: true,
  publicCatalogListed: false,
};

function formatIndonesianDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${isoDate}T12:00:00+07:00`));
  } catch {
    return isoDate;
  }
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function buildGoogleCalendarUrl(
  coupleNames: string,
  event: SlideEventDetail,
  detailsText: string,
): string {
  const formatStamp = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const fallbackDay = (event.dateIso || "2026-12-25").replaceAll("-", "");
  const dates =
    event.startsAtIso && event.endsAtIso
      ? `${formatStamp(event.startsAtIso)}/${formatStamp(event.endsAtIso)}`
      : `${fallbackDay}/${fallbackDay}`;

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${event.title} ${coupleNames}`,
    dates,
    details: detailsText,
    location: `${event.venueName}, ${event.venueAddress}`,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function parseMajesticMinangSlideConfig(
  invitation: Invitation,
): MajesticMinangSlideConfig {
  const ov = (invitation.theme_overrides ?? {}) as Record<string, unknown>;
  const brideShort = invitation.bride_short_name?.trim() || "Tania";
  const groomShort = invitation.groom_short_name?.trim() || "Idil";
  const coupleNames = `${brideShort} & ${groomShort}`;

  const customMonogram = asString(ov.monogram_initials);
  const firstInitial = (customMonogram[0] || brideShort[0] || "T").toUpperCase();
  const secondInitial = (customMonogram[1] || groomShort[0] || "I").toUpperCase();

  const coverSrc =
    resolveMediaUrl(asString(ov.cover_photo_path)) ||
    resolveMediaUrl(invitation.cover_path) ||
    "/media/sunda-vibes/1.jpg";
  const bridePhotoSrc =
    resolveMediaUrl(asString(ov.bride_photo_path)) ||
    resolveMediaUrl(invitation.bride_photo_path) ||
    coverSrc;
  const groomPhotoSrc =
    resolveMediaUrl(asString(ov.groom_photo_path)) ||
    resolveMediaUrl(invitation.groom_photo_path) ||
    coverSrc;
  const openingVideoPath =
    resolveMediaUrl(asString(ov.opening_video_path)) ||
    "/media/majestic-minang/opening-web-720p.mp4";

  const resolvedGalleryUrls = (invitation.gallery_paths ?? [])
    .map((p) => resolveMediaUrl(p))
    .filter((p): p is string => Boolean(p));

  const salamOverridePaths = asStringArray(ov.salam_photo_paths)
    .map((p) => resolveMediaUrl(p))
    .filter((p): p is string => Boolean(p));
  const salamSources =
    salamOverridePaths.length > 0
      ? salamOverridePaths.slice(0, 3)
      : [coverSrc];

  const salamPositions = Array.isArray(ov.salam_photo_positions)
    ? ov.salam_photo_positions.map((p) => asString(p, "50% 20%"))
    : ["50% 20%"];

  const rawSets = Array.isArray(ov.gallery_sets) ? ov.gallery_sets : [];
  const parsedSets: SlideGallerySet[] = [];
  let runningGlobalIndex = 0;

  for (const rawSet of rawSets) {
    if (!rawSet || typeof rawSet !== "object") continue;
    const setObj = rawSet as Record<string, unknown>;
    const setId = asString(setObj.id, `set-${parsedSets.length + 1}`);
    const setLabel = asString(setObj.label, `Set ${parsedSets.length + 1}`);
    const rawItems = Array.isArray(setObj.items) ? setObj.items : [];
    const photos: SlideGalleryPhoto[] = [];

    for (const item of rawItems) {
      if (typeof item === "string") {
        const src = resolveMediaUrl(item);
        if (src) {
          photos.push({
            src,
            alt: `Momen ${coupleNames} - ${setLabel}`,
            setId,
            orientation: "portrait",
            focalPosition: "50% 24%",
            globalIndex: runningGlobalIndex++,
          });
        }
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const src = resolveMediaUrl(asString(obj.src));
        if (src) {
          const orient = asString(obj.orientation);
          const rawFit = asString(obj.fit);
          const rawZoom =
            typeof obj.zoom === "number" && Number.isFinite(obj.zoom) && obj.zoom > 0.5 && obj.zoom <= 2.5
              ? obj.zoom
              : undefined;
          photos.push({
            src,
            alt: asString(obj.alt, `Momen ${coupleNames} - ${setLabel}`),
            setId,
            orientation:
              orient === "landscape" || orient === "square" ? orient : "portrait",
            focalPosition: asString(obj.focalPosition, "50% 24%"),
            fit: rawFit === "contain" ? "contain" : "cover",
            ...(rawZoom ? { zoom: rawZoom } : {}),
            globalIndex: runningGlobalIndex++,
          });
        }
      }
    }

    if (photos.length > 0) {
      parsedSets.push({ id: setId, label: setLabel, photos });
    }
  }

  if (parsedSets.length === 0 && resolvedGalleryUrls.length > 0) {
    const chunk = Math.ceil(resolvedGalleryUrls.length / 3);
    for (let s = 0; s < 3; s++) {
      const slice = resolvedGalleryUrls.slice(s * chunk, (s + 1) * chunk);
      if (slice.length > 0) {
        parsedSets.push({
          id: `set-${s + 1}`,
          label: `Set ${s + 1}`,
          photos: slice.map((src, idx) => ({
            src,
            alt: `Momen ${coupleNames} ${s * chunk + idx + 1}`,
            setId: `set-${s + 1}`,
            orientation: "portrait",
            focalPosition: "50% 24%",
            globalIndex: runningGlobalIndex++,
          })),
        });
      }
    }
  }

  const allGalleryPhotos = parsedSets.flatMap((set) => set.photos);

  const akadDateIso = invitation.event_date || "2026-12-25";
  const akadVenueName = invitation.venue_name || "";
  const akadVenueAddress = invitation.venue_address || "";
  const akadMapsOverride = asString(ov.akad_maps_url);

  const akad: SlideEventDetail = {
    id: "akad",
    title: asString(ov.ceremony_label, "Akad Nikah"),
    dateIso: akadDateIso,
    dateLabel: asString(ov.akad_date_label, formatIndonesianDate(akadDateIso)),
    timeLabel: invitation.ceremony_time || "Pukul 08.00 WIB – Selesai",
    venueName: akadVenueName,
    venueAddress: akadVenueAddress,
    mapsUrl: akadMapsOverride || null,
    mapsIsOfficialPin: Boolean(akadMapsOverride),
    startsAtIso: asString(ov.ceremony_starts_at, `${akadDateIso}T08:00:00+07:00`),
    endsAtIso: asString(ov.ceremony_ends_at, `${akadDateIso}T11:00:00+07:00`),
  };

  const resepsiDateIso = asString(ov.reception_date, akadDateIso);
  const resepsiVenueName = asString(ov.reception_venue_name, akadVenueName);
  const resepsiVenueAddress = asString(ov.reception_venue_address, akadVenueAddress);
  const resepsiMapsOverride =
    asString(ov.reception_maps_url) || asString(invitation.maps_url);

  const resepsi: SlideEventDetail = {
    id: "resepsi",
    title: asString(ov.reception_label, "Resepsi Pernikahan"),
    dateIso: resepsiDateIso,
    dateLabel: asString(ov.reception_date_label, formatIndonesianDate(resepsiDateIso)),
    timeLabel: invitation.reception_time || "Pukul 10.00–17.00 WIB",
    venueName: resepsiVenueName,
    venueAddress: resepsiVenueAddress,
    mapsUrl: resepsiMapsOverride || null,
    mapsIsOfficialPin: Boolean(resepsiMapsOverride),
    startsAtIso: asString(ov.reception_starts_at, `${resepsiDateIso}T10:00:00+07:00`),
    endsAtIso: asString(ov.reception_ends_at, `${resepsiDateIso}T17:00:00+07:00`),
  };

  const bankLogos: Record<string, string> = {};
  if (ov.bank_logos && typeof ov.bank_logos === "object" && !Array.isArray(ov.bank_logos)) {
    for (const [bankKey, rawPath] of Object.entries(ov.bank_logos as Record<string, unknown>)) {
      if (typeof rawPath === "string" && rawPath.trim()) {
        const resolved = resolveMediaUrl(rawPath.trim());
        if (resolved) bankLogos[bankKey.trim().toUpperCase()] = resolved;
      }
    }
  }

  const rawAccounts =
    Array.isArray(invitation.gift_info?.accounts) && invitation.gift_info.accounts.length > 0
      ? invitation.gift_info.accounts
      : invitation.gift_info?.account_number
        ? [invitation.gift_info]
        : [];

  const accounts: Required<GiftAccount>[] = rawAccounts
    .filter((a) => Boolean(a?.account_number?.trim()))
    .map((a) => ({
      bank: (a.bank ?? "Bank").trim(),
      account_number: (a.account_number ?? "").trim(),
      account_name: (a.account_name ?? "").trim(),
    }));

  const musicPath =
    resolveMediaUrl(asString(ov.music_path)) ||
    resolveMediaUrl(invitation.music_path);

  return {
    monogram: {
      first: firstInitial,
      second: secondInitial,
      pair: `${firstInitial}${secondInitial}`,
    },
    coupleNames,
    coverDateSummary: asString(ov.cover_date_summary, akad.dateLabel),
    openingVideoPath,
    coverPhoto: {
      src: coverSrc,
      focalPosition: asString(ov.cover_photo_position, "50% 24%"),
    },
    salam: {
      greetingHeading: asString(
        ov.opening_greeting,
        "Assalamu’alaikum Warahmatullahi Wabarakatuh",
      ),
      bodyText:
        invitation.opening_text ||
        "Tanpa mengurangi rasa hormat, kami bermaksud mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara pernikahan kami.",
      triptychPhotos: salamSources.map((src, idx) => ({
        src,
        focalPosition: salamPositions[idx] || "50% 25%",
        alt: `Potret ${coupleNames} ${idx + 1}`,
      })),
    },
    quotes: {
      text:
        invitation.quote_text ||
        "Dan di antara tanda-tanda (kebesaran)-Nya ialah Dia menciptakan pasangan-pasangan untukmu dari jenismu sendiri, agar kamu cenderung dan merasa tenteram kepadanya, dan Dia menjadikan di antaramu rasa kasih dan sayang. Sungguh, pada yang demikian itu benar-benar terdapat tanda-tanda (kebesaran Allah) bagi kaum yang berpikir.",
      source: invitation.quote_source || "QS. Ar-Rum: 21",
    },
    couple: {
      bride: {
        roleLabel: "Mempelai Wanita",
        name: invitation.bride_name || brideShort,
        shortName: brideShort,
        parents: invitation.bride_parents || "",
        photoSrc: bridePhotoSrc,
        focalPosition: asString(ov.bride_photo_position, "50% 18%"),
        instagram: asString(ov.bride_instagram) || null,
      },
      groom: {
        roleLabel: "Mempelai Pria",
        name: invitation.groom_name || groomShort,
        shortName: groomShort,
        parents: invitation.groom_parents || "",
        photoSrc: groomPhotoSrc,
        focalPosition: asString(ov.groom_photo_position, "50% 18%"),
        instagram: asString(ov.groom_instagram) || null,
      },
    },
    akad,
    resepsi,
    gift: {
      title: asString(ov.gift_title, "Tanda Kasih"),
      description: asString(
        ov.gift_description,
        "Terima kasih telah menambah semangat kegembiraan pernikahan kami dengan kehadiran dan hadiah indah Anda.",
      ),
      accounts,
      bankLogos,
    },
    gallerySets: parsedSets,
    allGalleryPhotos,
    musicPath,
    musicCredit: asString(ov.music_credit) || null,
    closingText:
      invitation.closing_text ||
      "Merupakan suatu kebahagiaan dan kehormatan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu kepada kedua mempelai.",
    closingGreeting: invitation.closing_greeting || "Hormat kami yang mengundang,",
  };
}
