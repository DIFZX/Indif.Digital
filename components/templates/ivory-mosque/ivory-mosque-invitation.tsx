"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { formatCoupleNames, getCeremonyStartsAt } from "@/lib/invitation-display";
import { resolveMediaUrl } from "@/lib/media";
import type { Greeting, Invitation } from "@/lib/types";
import { IVORY_MOSQUE_R2, imAsset, imNoPhotoAsset } from "./assets";
import { ivoryMosqueBodyFont, ivoryMosqueDisplayFont } from "./fonts";
import {
  ArchCrownFinial,
  IslamicOrnamentDivider,
  IvoryMosqueIcon,
  type IvoryMosqueIconName,
} from "./ivory-mosque-icons";
import styles from "./ivory-mosque.module.css";

// Exact second in Opening.mp4 (15s) when the golden ivory medallion settles solid in the center
const HERO_CONTENT_REVEAL_SECONDS = 11.2;
const HERO_VIDEO_UNLOCK_FALLBACK_MS = 16500;
const GREETINGS_PER_PAGE = 5;

type Props = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
  noPhotoMode?: boolean;
};

type NavItem = { id: string; label: string; icon: IvoryMosqueIconName };

function formatLongDate(value: string) {
  try {
    const formatted = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${value}T12:00:00+07:00`));
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return "Sabtu, 12 Desember 2026";
  }
}

function formatNumericDate(value: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    })
      .format(new Date(`${value}T12:00:00+07:00`))
      .replaceAll("/", " · ");
  } catch {
    return "12 · 12 · 2026";
  }
}

function normalizeInstagram(handle: unknown): { label: string; url: string } | null {
  if (typeof handle !== "string") return null;
  const cleaned = handle.trim().replace(/^@+/, "");
  if (!cleaned) return null;
  return {
    label: `@${cleaned}`,
    url: `https://instagram.com/${encodeURIComponent(cleaned)}`,
  };
}

function buildCalendarUrl(invitation: Invitation) {
  const start = (invitation.event_date || "2026-12-12").replaceAll("-", "");
  const endDate = new Date(`${invitation.event_date || "2026-12-12"}T12:00:00Z`);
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
    details: invitation.opening_text || "Undangan Pernikahan",
    location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function IvoryMosqueInvitationView({
  invitation,
  greetings: initialGreetings,
  guestName,
  initiallyOpened = false,
  noPhotoMode = false,
}: Props) {
  const [opened, setOpened] = useState(initiallyOpened);
  const [heroRevealed, setHeroRevealed] = useState(initiallyOpened);
  const [videoFinished, setVideoFinished] = useState(initiallyOpened);
  const [playing, setPlaying] = useState(false);
  const [activeSection, setActiveSection] = useState("pembuka");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [countdown, setCountdown] = useState([0, 0, 0, 0]);

  // RSVP & Guestbook state
  const [greetings, setGreetings] = useState<Greeting[]>(initialGreetings);
  const [greetingsPage, setGreetingsPage] = useState(1);
  const [rsvpName, setRsvpName] = useState(guestName || "");
  const [rsvpAttendance, setRsvpAttendance] = useState<"attending" | "not_attending">("attending");
  const [rsvpGuestCount, setRsvpGuestCount] = useState(1);
  const [rsvpMessage, setRsvpMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);

  const isDemoInvitation =
    invitation.slug === "ivory-mosque" || invitation.slug === "ivory-mosque-tanpa-foto";
  const isGroomFirst = invitation.theme_overrides?.name_order === "groom-first";
  const firstShortName = isGroomFirst ? invitation.groom_short_name : invitation.bride_short_name;
  const secondShortName = isGroomFirst ? invitation.bride_short_name : invitation.groom_short_name;
  const coupleNames = `${firstShortName} & ${secondShortName}`;
  const displayGuestName = guestName || "Tamu Undangan";

  const isLegacyDemoPhotoPath = (raw: string | null | undefined) =>
    !raw || /^\/media\/(mustard-black|sunda-vibes|elegant)\//i.test(raw.trim());

  const coverPath: string = noPhotoMode
    ? isLegacyDemoPhotoPath(invitation.cover_path)
      ? imNoPhotoAsset("desktopSanctuary")
      : resolveMediaUrl(invitation.cover_path) || imNoPhotoAsset("desktopSanctuary")
    : resolveMediaUrl(invitation.cover_path) || "/media/sunda-vibes/1.jpg";
  const bridePhotoPath: string = noPhotoMode
    ? isLegacyDemoPhotoPath(invitation.bride_photo_path)
      ? imNoPhotoAsset("avatarBride")
      : resolveMediaUrl(invitation.bride_photo_path) || imNoPhotoAsset("avatarBride")
    : resolveMediaUrl(invitation.bride_photo_path) || "/media/sunda-vibes/The Bride.jpg";
  const groomPhotoPath: string = noPhotoMode
    ? isLegacyDemoPhotoPath(invitation.groom_photo_path)
      ? imNoPhotoAsset("avatarGroom")
      : resolveMediaUrl(invitation.groom_photo_path) || imNoPhotoAsset("avatarGroom")
    : resolveMediaUrl(invitation.groom_photo_path) || "/media/sunda-vibes/The Groom.jpg";

  const hideGallery = noPhotoMode || Boolean(invitation.theme_overrides?.hide_gallery);
  const galleryPaths = useMemo(() => {
    if (hideGallery) return [];
    const configured = (invitation.gallery_paths ?? [])
      .map((path) => resolveMediaUrl(path))
      .filter(Boolean);
    if (configured.length > 0) return configured;
    return isDemoInvitation
      ? [
          resolveMediaUrl("/media/sunda-vibes/1.jpg"),
          resolveMediaUrl("/media/sunda-vibes/2.jpg"),
          resolveMediaUrl("/media/sunda-vibes/3.jpg"),
          resolveMediaUrl("/media/sunda-vibes/4.jpg"),
          resolveMediaUrl("/media/sunda-vibes/5.jpg"),
        ]
      : [];
  }, [hideGallery, invitation.gallery_paths, isDemoInvitation]);

  const musicPath =
    resolveMediaUrl(invitation.music_path) || resolveMediaUrl(IVORY_MOSQUE_R2.defaultMusic);

  const customOpeningVideo =
    typeof invitation.theme_overrides?.opening_video_path === "string"
      ? invitation.theme_overrides.opening_video_path.trim()
      : "";
  const openingVideoUrl = resolveMediaUrl(customOpeningVideo || IVORY_MOSQUE_R2.openingVideo);
  const coverPhotoPosition =
    typeof invitation.theme_overrides?.cover_photo_position === "string"
      ? invitation.theme_overrides.cover_photo_position
      : undefined;

  const theme = { ...invitation.template.theme, ...invitation.theme_overrides };
  const themeStyle = {
    "--im-ink": theme.primary || "#2c4039",
    "--im-gold": theme.accent || "#b89246",
    "--im-ivory": theme.background || "#fbf8f1",
    "--im-dawn-bg": `url("${imAsset("dawnSkyBackdrop")}")`,
  } as CSSProperties;

  const longDate = formatLongDate(invitation.event_date);
  const numericDate = formatNumericDate(invitation.event_date);
  const calendarUrl = buildCalendarUrl(invitation);
  const ceremonyStartsAt = getCeremonyStartsAt(invitation);

  const brideInstagram = normalizeInstagram(invitation.theme_overrides?.bride_instagram);
  const groomInstagram = normalizeInstagram(invitation.theme_overrides?.groom_instagram);

  const people = useMemo(() => {
    const bride = {
      slot: "bride_photo" as const,
      role: "The Bride",
      name: invitation.bride_name,
      parents: invitation.bride_parents,
      photo: bridePhotoPath,
      instagram: brideInstagram,
      floral: imAsset("portraitFloralCorner"),
    };
    const groom = {
      slot: "groom_photo" as const,
      role: "The Groom",
      name: invitation.groom_name,
      parents: invitation.groom_parents,
      photo: groomPhotoPath,
      instagram: groomInstagram,
      floral: imAsset("portraitFloralCorner"),
    };
    return isGroomFirst ? [groom, bride] : [bride, groom];
  }, [
    brideInstagram,
    bridePhotoPath,
    groomInstagram,
    groomPhotoPath,
    invitation.bride_name,
    invitation.bride_parents,
    invitation.groom_name,
    invitation.groom_parents,
    isGroomFirst,
  ]);

  // Adaptive dual-venue events
  const ceremonyLabel =
    typeof invitation.theme_overrides?.ceremony_label === "string" &&
    invitation.theme_overrides.ceremony_label.trim()
      ? invitation.theme_overrides.ceremony_label.trim()
      : "Akad Nikah";
  const receptionLabel =
    typeof invitation.theme_overrides?.reception_label === "string" &&
    invitation.theme_overrides.reception_label.trim()
      ? invitation.theme_overrides.reception_label.trim()
      : "Resepsi Pernikahan";

  const receptionVenueName =
    typeof invitation.theme_overrides?.reception_venue_name === "string" &&
    invitation.theme_overrides.reception_venue_name.trim()
      ? invitation.theme_overrides.reception_venue_name.trim()
      : invitation.venue_name;
  const receptionVenueAddress =
    typeof invitation.theme_overrides?.reception_venue_address === "string" &&
    invitation.theme_overrides.reception_venue_address.trim()
      ? invitation.theme_overrides.reception_venue_address.trim()
      : invitation.venue_address;
  const receptionMapsUrl =
    typeof invitation.theme_overrides?.reception_maps_url === "string" &&
    invitation.theme_overrides.reception_maps_url.trim()
      ? invitation.theme_overrides.reception_maps_url.trim()
      : invitation.maps_url;

  const events = [
    invitation.ceremony_time?.trim()
      ? {
          id: "ceremony",
          badge: "Prosesi Sakral",
          label: ceremonyLabel,
          time: invitation.ceremony_time.trim(),
          venue: invitation.venue_name,
          address: invitation.venue_address,
          mapsUrl: invitation.maps_url,
        }
      : null,
    invitation.reception_time?.trim()
      ? {
          id: "reception",
          badge: "Walimatul 'Ursy",
          label: receptionLabel,
          time: invitation.reception_time.trim(),
          venue: receptionVenueName,
          address: receptionVenueAddress,
          mapsUrl: receptionMapsUrl,
        }
      : null,
  ].filter(Boolean) as Array<{
    id: string;
    badge: string;
    label: string;
    time: string;
    venue: string;
    address: string;
    mapsUrl: string | null;
  }>;

  // Adaptive multi-bank Wedding Gift
  const hideGift = Boolean(
    invitation.theme_overrides?.hide_gift_section || invitation.theme_overrides?.hide_gift,
  );
  const giftAccounts = useMemo(() => {
    if (hideGift) return [];
    const rawAccounts = invitation.gift_info?.accounts;
    if (Array.isArray(rawAccounts) && rawAccounts.length > 0) {
      return rawAccounts
        .filter((acc) => acc?.account_number)
        .map((acc, idx) => ({
          key: `gift-${idx}`,
          bank: acc.bank || "Transfer Bank",
          account_number: acc.account_number || "",
          account_name: acc.account_name || "",
        }));
    }
    if (invitation.gift_info?.account_number) {
      return [
        {
          key: "gift-0",
          bank: invitation.gift_info.bank || "Transfer Bank",
          account_number: invitation.gift_info.account_number,
          account_name: invitation.gift_info.account_name || "",
        },
      ];
    }
    return [];
  }, [hideGift, invitation.gift_info]);

  const giftShippingAddress = hideGift
    ? ""
    : invitation.gift_info?.shipping_address !== undefined
      ? invitation.gift_info.shipping_address.trim()
      : isDemoInvitation
        ? invitation.venue_address
        : "";

  const hasStory = Boolean(invitation.story && invitation.story.length > 0);
  const hasGallery = galleryPaths.length > 0;
  const hasGift = !hideGift && (giftAccounts.length > 0 || Boolean(giftShippingAddress));
  const scrollUnlocked = opened && videoFinished;

  const visibleNavItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      { id: "pembuka", label: "Sampul", icon: "pembuka" },
      { id: "mempelai", label: "Mempelai", icon: "mempelai" },
      { id: "acara", label: "Acara", icon: "acara" },
    ];
    if (hasStory) items.push({ id: "cerita", label: "Kisah", icon: "cerita" });
    if (hasGallery) items.push({ id: "galeri", label: "Galeri", icon: "galeri" });
    if (hasGift) items.push({ id: "hadiah", label: "Hadiah", icon: "hadiah" });
    items.push({ id: "ucapan", label: "RSVP", icon: "ucapan" });
    return items;
  }, [hasStory, hasGallery, hasGift]);

  // Width-gated mobile hero height lock (prevents mobile URL-bar scroll zoom glitch)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let lastWidth = window.innerWidth;
    const applyHeight = () => {
      el.style.setProperty("--im-hero-height", `${window.innerHeight}px`);
    };
    applyHeight();
    const onResize = () => {
      if (Math.abs(window.innerWidth - lastWidth) > 2) {
        lastWidth = window.innerWidth;
        applyHeight();
      }
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Lock page scroll before opening AND while opening video is playing (Majestic Minang style)
  useEffect(() => {
    const locked = !opened || !videoFinished;
    if (locked) {
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } else {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
    }
    return () => {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
    };
  }, [opened, videoFinished]);

  // Fallback timer to guarantee scroll unlocks even if video autoplay is restricted on low-power mode
  useEffect(() => {
    if (!opened || videoFinished) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const immediateTimer = window.setTimeout(() => {
        setHeroRevealed(true);
        setVideoFinished(true);
      }, 0);
      return () => window.clearTimeout(immediateTimer);
    }
    const revealTimer = window.setTimeout(() => setHeroRevealed(true), (HERO_CONTENT_REVEAL_SECONDS + 0.5) * 1000);
    const unlockTimer = window.setTimeout(() => {
      setHeroRevealed(true);
      setVideoFinished(true);
    }, HERO_VIDEO_UNLOCK_FALLBACK_MS);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(unlockTimer);
    };
  }, [opened, videoFinished]);

  // Countdown timer synced with getCeremonyStartsAt (supports WIB/WITA/WIT)
  useEffect(() => {
    const tick = () => {
      const target = new Date(ceremonyStartsAt).getTime();
      const diff = Math.max(0, target - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setCountdown([days, hours, minutes, seconds]);
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [ceremonyStartsAt]);

  // Ultra-slow cinematic IntersectionObserver for all reveal elements
  useEffect(() => {
    if (!opened || !rootRef.current) return;
    const targets = Array.from(
      rootRef.current.querySelectorAll(
        `.${styles.imReveal}, .${styles.imRevealLeft}, .${styles.imRevealRight}, .${styles.imRevealScale}`,
      ),
    );
    if (targets.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      targets.forEach((node) => node.classList.add(styles.imInView));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add(styles.imInView);
          }
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -6% 0px" },
    );
    targets.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [opened, hasStory, hasGallery, hasGift]);

  // Scrollspy for bottom nav
  useEffect(() => {
    if (!scrollUnlocked) return;
    const ids = visibleNavItems.map((item) => item.id);
    const onScroll = () => {
      const y = window.scrollY + 200;
      for (const id of ids) {
        const sec = document.getElementById(id);
        if (sec && y >= sec.offsetTop && y < sec.offsetTop + sec.offsetHeight) {
          setActiveSection(id);
          break;
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [scrollUnlocked, visibleNavItems]);

  // Lightbox keyboard focus trap
  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    lightboxCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxIndex(null);
      if (event.key === "ArrowRight") {
        setLightboxIndex((curr) => (curr === null ? 0 : (curr + 1) % galleryPaths.length));
      }
      if (event.key === "ArrowLeft") {
        setLightboxIndex((curr) =>
          curr === null ? 0 : (curr - 1 + galleryPaths.length) % galleryPaths.length,
        );
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prevFocus?.focus();
    };
  }, [lightboxIndex, galleryPaths.length]);

  function openInvitation() {
    setOpened(true);
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      video
        .play()
        .catch(() => {
          setHeroRevealed(true);
          setVideoFinished(true);
        });
    } else {
      setHeroRevealed(true);
      setVideoFinished(true);
    }

    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  }

  function toggleMusic() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  }

  function scrollToSection(id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function copyValue(text: string, key: string) {
    const mark = () => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2400);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(mark).catch(() => {});
    }
  }

  async function handleSubmitRsvp(event: FormEvent) {
    event.preventDefault();
    if (!rsvpName.trim()) return;
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/guest-response", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId: invitation.id,
          guestName: rsvpName.trim(),
          attendance: rsvpAttendance,
          guestCount: rsvpAttendance === "attending" ? rsvpGuestCount : 1,
          message: rsvpMessage.trim(),
        }),
      });
      const payload = (await response.json()) as { message?: string; greeting?: Greeting | null };
      if (!response.ok || response.status === 207) {
        setStatusMessage({
          type: "error",
          text: payload.message || "Respons belum tersimpan. Silakan coba lagi.",
        });
        return;
      }
      if (payload.greeting) {
        const saved = payload.greeting;
        setGreetings((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
        setGreetingsPage(1);
      }
      setStatusMessage({
        type: "success",
        text: payload.message || "Terima kasih, konfirmasi kehadiran & doa restu Anda sudah tersimpan.",
      });
      setRsvpMessage("");
    } catch {
      setStatusMessage({
        type: "error",
        text: "Koneksi terputus. Periksa internet Anda, lalu coba lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(greetings.length / GREETINGS_PER_PAGE));
  const paginatedGreetings = greetings.slice(
    (greetingsPage - 1) * GREETINGS_PER_PAGE,
    greetingsPage * GREETINGS_PER_PAGE,
  );

  return (
    <div
      ref={rootRef}
      className={`${styles.root} ${ivoryMosqueDisplayFont.variable} ${ivoryMosqueBodyFont.variable}`}
      style={themeStyle}
    >
      {musicPath && <audio ref={audioRef} src={musicPath} loop preload="auto" />}

      <div className={styles.desktopShell}>
        {/* LEFT COLUMN: STICKY DESKTOP SHOWCASE */}
        <aside className={styles.desktopShowcase} aria-label="Visual undangan">
          <div className={styles.desktopShowcasePhotoWrap}>
            <Image
              src={coverPath}
              alt={coupleNames}
              fill
              priority
              sizes="65vw"
              data-photo-slot="cover"
              className={styles.desktopShowcasePhoto}
              style={coverPhotoPosition ? { objectPosition: coverPhotoPosition } : undefined}
            />
          </div>
          <div className={styles.desktopShowcaseVeil} aria-hidden="true" />
          <Image
            src={imAsset("carvedArchPortal")}
            alt=""
            fill
            sizes="65vw"
            data-photo-exclude="true"
            aria-hidden="true"
            className={styles.desktopShowcaseArch}
          />
          {noPhotoMode && (
            <div className={styles.desktopShowcaseAvatars} aria-hidden="true">
              <div className={styles.desktopShowcaseAvatarItem}>
                <Image
                  src={bridePhotoPath}
                  alt=""
                  fill
                  sizes="220px"
                  data-photo-exclude="true"
                  className={styles.desktopShowcaseAvatarImg}
                />
              </div>
              <div className={styles.desktopShowcaseAvatarItem}>
                <Image
                  src={groomPhotoPath}
                  alt=""
                  fill
                  sizes="220px"
                  data-photo-exclude="true"
                  className={styles.desktopShowcaseAvatarImg}
                />
              </div>
            </div>
          )}
          <span className={styles.desktopShowcaseBrand}>{BRAND.name} · Digital Invitation</span>
          <div className={styles.desktopShowcaseCopy}>
            <p className={styles.desktopShowcaseBismillah}>بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p>
            <p className={styles.desktopShowcaseKicker}>The Wedding of</p>
            <h2 className={styles.desktopShowcaseTitle}>
              {firstShortName}
              <span>&amp;</span>
              {secondShortName}
            </h2>
            <p className={styles.desktopShowcaseDate}>{longDate}</p>
          </div>
        </aside>

        {/* RIGHT COLUMN: MOBILE LUXURY SANCTUARY */}
        <div className={styles.mobileColumn}>
          {/* COVER SCREEN MODAL */}
          <div
            className={`${styles.coverModal} ${opened ? styles.coverModalOpened : ""}`}
            aria-hidden={opened}
          >
            <Image
              src={imAsset("dawnSkyBackdrop")}
              alt=""
              fill
              priority
              sizes="(max-width: 959px) 100vw, 460px"
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverSkyLayer}
            />
            <Image
              src={imAsset("mistyArcadeBackdrop")}
              alt=""
              width={900}
              height={580}
              priority
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverArcadeLayer}
            />
            <Image
              src={imAsset("grandMosque")}
              alt=""
              width={900}
              height={580}
              priority
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverMosqueLayer}
            />
            <Image
              src={imAsset("carvedArchPortal")}
              alt=""
              fill
              priority
              sizes="(max-width: 959px) 100vw, 460px"
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverPortalLayer}
            />
            <Image
              src={imAsset("doveLeft")}
              alt=""
              width={180}
              height={180}
              priority
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverDoveLeft}
            />
            <Image
              src={imAsset("doveRight")}
              alt=""
              width={180}
              height={180}
              priority
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverDoveRight}
            />
            <Image
              src={imAsset("floralBottomHero")}
              alt=""
              width={960}
              height={420}
              priority
              data-photo-exclude="true"
              aria-hidden="true"
              className={styles.coverFloralBottom}
            />

            <div className={styles.coverMedallionWrap}>
              <Image
                src={imAsset("islamicMedallionFrame")}
                alt=""
                fill
                priority
                sizes="360px"
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.coverMedallionBg}
              />
              <div className={styles.coverMedallionInner}>
                <p className={styles.coverBismillah}>بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p>
                <span className={styles.coverKicker}>The Wedding of</span>
                <h1 className={styles.coverNames}>
                  {firstShortName}
                  <span className={styles.coverAmp}>&amp;</span>
                  {secondShortName}
                </h1>
                <p className={styles.coverDate}>{longDate}</p>

                <div className={styles.coverGuestBox}>
                  <p className={styles.coverGuestLabel}>Kepada Yth. Bapak/Ibu/Saudara/i</p>
                  <p className={styles.coverGuestName}>{displayGuestName}</p>
                </div>

                <button type="button" className={styles.openBtn} onClick={openInvitation}>
                  <IvoryMosqueIcon name="envelope" size={15} />
                  <span>Buka Undangan</span>
                </button>
              </div>
            </div>
          </div>

          {/* MAIN SCROLLABLE EXPERIENCE */}
          <main className={styles.mainContent}>
            {/* 1. HERO OPENING VIDEO STAGE */}
            <section className={styles.heroStage} id="pembuka">
              <Image
                src={imAsset("frameAkhir")}
                alt=""
                fill
                priority
                sizes="(max-width: 959px) 100vw, 460px"
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.heroStillBackdrop}
              />
              {!initiallyOpened && (
                <video
                  ref={videoRef}
                  src={openingVideoUrl}
                  poster={imAsset("frameAkhir")}
                  muted
                  playsInline
                  preload="auto"
                  className={styles.heroVideo}
                  onTimeUpdate={(event) => {
                    const t = event.currentTarget.currentTime;
                    if (!heroRevealed && t >= HERO_CONTENT_REVEAL_SECONDS) {
                      setHeroRevealed(true);
                    }
                    if (!videoFinished && t >= 14.55) {
                      setVideoFinished(true);
                    }
                  }}
                  onEnded={() => {
                    setHeroRevealed(true);
                    setVideoFinished(true);
                  }}
                  onError={() => {
                    setHeroRevealed(true);
                    setVideoFinished(true);
                  }}
                />
              )}

              <div
                className={`${styles.heroMedallionOverlay} ${
                  heroRevealed ? styles.heroMedallionOverlayVisible : ""
                }`}
              >
                <p className={styles.heroBismillah}>بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p>
                <span className={styles.heroKicker}>The Wedding of</span>
                <h1 className={styles.heroNames}>
                  {firstShortName}
                  <span className={styles.heroAmp}>&amp;</span>
                  {secondShortName}
                </h1>
                <span className={styles.heroDateLine}>{numericDate}</span>

                <button
                  type="button"
                  onClick={() => scrollToSection("doa")}
                  className={`${styles.heroScrollCue} ${
                    scrollUnlocked ? styles.heroScrollCueVisible : ""
                  }`}
                  aria-label="Gulir ke bawah"
                >
                  <span className={styles.heroScrollText}>Gulir ke bawah</span>
                  <span className={styles.heroScrollArrow} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 5v14M6 13l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </button>
              </div>
            </section>

            {/* 2. AYAT SUCI & DOA PEMBUKA */}
            <section className={`${styles.section} ${styles.bgSanctuaryDawn} ${styles.doaSection}`} id="doa">
              <Image
                src={imAsset("mistyArcadeBackdrop")}
                alt=""
                width={900}
                height={580}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secArcadeOverlayTop}
              />
              <Image
                src={imAsset("arabesqueMandalaLace")}
                alt=""
                width={420}
                height={420}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secMandalaHalo}
              />
              <div className={styles.sectionInner}>
                <div className={`${styles.imRevealScale} ${styles.quoteCard}`}>
                  <Image
                    src={imAsset("quoteFloralCorner")}
                    alt=""
                    width={180}
                    height={186}
                    data-photo-exclude="true"
                    aria-hidden="true"
                    className={styles.quoteCornerFloral}
                  />
                  <p className={styles.quoteBismillah}>بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p>
                  <p className={styles.quoteText}>
                    &ldquo;
                    {invitation.quote_text ||
                      "Dan di antara tanda-tanda (kebesaran)-Nya ialah Dia menciptakan pasangan-pasangan untukmu dari jenismu sendiri, agar kamu cenderung dan merasa tenteram kepadanya, dan Dia menjadikan di antaramu rasa kasih dan sayang."}
                    &rdquo;
                  </p>
                  <span className={styles.quoteSource}>
                    {invitation.quote_source || "QS. Ar-Rum : 21"}
                  </span>
                </div>

                <div className={`${styles.imReveal} ${styles.imD2} ${styles.salamIntro}`}>
                  <h2 className={styles.salamTitle}>Assalamu&apos;alaikum Wr. Wb.</h2>
                  <p className={styles.salamBody}>
                    {invitation.opening_text ||
                      "Maha Suci Allah yang telah menciptakan makhluk-Nya berpasang-pasangan. Dengan memohon rahmat dan ridho-Nya, kami bermaksud mengundang Bapak/Ibu/Saudara/i untuk menghadiri pernikahan kami."}
                  </p>
                </div>
              </div>
            </section>

            {/* 3. MEMPELAI (PURE PEARL-WHITE LUXURY ARCH BORDERS + LAYERED ARCHITECTURAL BG) */}
            <section className={`${styles.section} ${styles.bgArcadeMarble} ${styles.mempelaiSection}`} id="mempelai">
              <Image
                src={imAsset("mistyArcadeBackdrop")}
                alt=""
                width={900}
                height={580}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secArcadeOverlayTop}
              />
              <Image
                src={imAsset("grandMosque")}
                alt=""
                width={900}
                height={580}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secArcadeOverlayBottom}
              />
              <div className={styles.sectionInner}>
                <div className={`${styles.imReveal} ${styles.sectionHeader}`}>
                  <span className={styles.sectionEyebrow}>Mempelai</span>
                  <h2 className={styles.sectionTitle}>
                    {isGroomFirst ? "Groom & Bride" : "Bride & Groom"}
                  </h2>
                  <IslamicOrnamentDivider />
                </div>

                <div className={styles.coupleStack}>
                  {people.map((person, index) => (
                    <div key={person.slot}>
                      {index > 0 && (
                        <div className={`${styles.imReveal} ${styles.coupleAmpDivider}`} aria-hidden="true">
                          <span className={styles.coupleAmpLine} />
                          <span className={styles.coupleAmpGlyph}>&amp;</span>
                          <span className={styles.coupleAmpLine} />
                        </div>
                      )}
                      <article
                        className={`${index === 0 ? styles.imRevealLeft : styles.imRevealRight} ${styles.imD1} ${styles.personCard}`}
                      >
                        {noPhotoMode ? (
                          <div className={styles.avatarStage}>
                            <Image
                              src={imAsset("arabesqueMandalaLace")}
                              alt=""
                              width={300}
                              height={300}
                              data-photo-exclude="true"
                              aria-hidden="true"
                              className={styles.avatarMandala}
                            />
                            <div className={styles.avatarImgWrap}>
                              {person.slot === "bride_photo" ? (
                                <Image
                                  src={person.photo}
                                  alt={person.name}
                                  fill
                                  sizes="210px"
                                  data-photo-slot="bride_photo"
                                  className={styles.avatarImg}
                                />
                              ) : (
                                <Image
                                  src={person.photo}
                                  alt={person.name}
                                  fill
                                  sizes="210px"
                                  data-photo-slot="groom_photo"
                                  className={styles.avatarImg}
                                />
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className={styles.portraitStage}>
                            <Image
                              src={imAsset("arabesqueMandalaLace")}
                              alt=""
                              width={300}
                              height={300}
                              data-photo-exclude="true"
                              aria-hidden="true"
                              className={styles.portraitMandala}
                            />
                            <ArchCrownFinial className={styles.portraitCrownFinial} />
                            <div className={styles.portraitFrameOuter}>
                              <div className={styles.portraitPhotoSlot}>
                                {person.slot === "bride_photo" ? (
                                  <Image
                                    src={person.photo}
                                    alt={person.name}
                                    fill
                                    sizes="190px"
                                    data-photo-slot="bride_photo"
                                    className={styles.portraitImg}
                                  />
                                ) : (
                                  <Image
                                    src={person.photo}
                                    alt={person.name}
                                    fill
                                    sizes="190px"
                                    data-photo-slot="groom_photo"
                                    className={styles.portraitImg}
                                  />
                                )}
                              </div>
                              <Image
                                src={person.floral}
                                alt=""
                                width={180}
                                height={185}
                                data-photo-exclude="true"
                                aria-hidden="true"
                                className={styles.portraitCornerFloral}
                              />
                            </div>
                          </div>
                        )}

                        <span className={styles.personRolePill}>{person.role}</span>
                        <h3 className={styles.personName}>{person.name}</h3>
                        <p className={styles.personParents}>{person.parents}</p>
                        {person.instagram && (
                          <a
                            href={person.instagram.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.instagramLink}
                          >
                            <IvoryMosqueIcon name="instagram" size={14} />
                            <span>{person.instagram.label}</span>
                          </a>
                        )}
                      </article>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 4. RANGKAIAN ACARA & COUNTDOWN (MOSQUE COURTYARD + FOUNTAIN BACKDROP, CLEAN CARDS) */}
            <section className={`${styles.section} ${styles.bgCourtyardMosque}`} id="acara">
              <Image
                src={imAsset("grandMosque")}
                alt=""
                width={900}
                height={580}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secMosqueSilhouette}
              />
              <Image
                src={imAsset("paradiseFountainGarden")}
                alt=""
                width={960}
                height={680}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secFountainBase}
              />
              <div className={styles.sectionInner}>
                <div className={`${styles.imReveal} ${styles.sectionHeader}`}>
                  <span className={styles.sectionEyebrow}>Save The Date</span>
                  <h2 className={styles.sectionTitle}>Rangkaian Acara</h2>
                  <IslamicOrnamentDivider />
                  <p className={styles.sectionSubtitle}>
                    Dengan memohon rahmat dan ridho Allah SWT, kami mengundang kehadiran Anda pada hari bahagia kami.
                  </p>
                </div>

                <div className={`${styles.imRevealScale} ${styles.imD1} ${styles.countdownPanel}`}>
                  <p className={styles.countdownCaption}>Menuju Hari Bahagia</p>
                  <div className={styles.countdownGrid}>
                    {[
                      { value: countdown[0], label: "Hari" },
                      { value: String(countdown[1]).padStart(2, "0"), label: "Jam" },
                      { value: String(countdown[2]).padStart(2, "0"), label: "Menit" },
                      { value: String(countdown[3]).padStart(2, "0"), label: "Detik" },
                    ].map((cell) => (
                      <div key={cell.label} className={styles.countdownCell}>
                        <span className={styles.countdownNum}>{cell.value}</span>
                        <span className={styles.countdownLabel}>{cell.label}</span>
                      </div>
                    ))}
                  </div>
                  <a
                    href={calendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.calendarBtn}
                  >
                    <IvoryMosqueIcon name="calendar" size={15} />
                    <span>Simpan ke Kalender</span>
                  </a>
                </div>

                <div className={styles.eventsList}>
                  {events.map((ev, index) => {
                    const showAddress =
                      Boolean(ev.address?.trim()) &&
                      ev.address.trim().toLowerCase() !== (ev.venue?.trim() || "").toLowerCase();
                    return (
                      <article
                        key={ev.id}
                        className={`${index % 2 === 0 ? styles.imRevealLeft : styles.imRevealRight} ${styles.imD2} ${styles.eventCard}`}
                      >
                        <span className={styles.eventBadge}>{ev.badge}</span>
                        <h3 className={styles.eventTitle}>{ev.label}</h3>
                        <p className={styles.eventDate}>{longDate}</p>
                        <p className={styles.eventTime}>
                          <IvoryMosqueIcon name="clock" size={15} />
                          <span>Pukul {ev.time}</span>
                        </p>
                        <div className={styles.eventVenueDivider} aria-hidden="true" />
                        <h4 className={styles.eventVenueName}>{ev.venue}</h4>
                        {showAddress && <p className={styles.eventVenueAddress}>{ev.address}</p>}
                        {ev.mapsUrl && (
                          <a
                            href={ev.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.mapsBtn}
                          >
                            <IvoryMosqueIcon name="pin" size={15} />
                            <span>Lihat Google Maps</span>
                          </a>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 5. KISAH CINTA (LOVE STORY) */}
            {hasStory && (
              <section className={`${styles.section} ${styles.bgArcadeMarble}`} id="cerita">
                <Image
                  src={imAsset("mistyArcadeBackdrop")}
                  alt=""
                  width={900}
                  height={580}
                  data-photo-exclude="true"
                  aria-hidden="true"
                  className={styles.secArcadeOverlayTop}
                />
                <div className={styles.sectionInner}>
                  <div className={`${styles.imReveal} ${styles.sectionHeader}`}>
                    <span className={styles.sectionEyebrow}>Perjalanan Cinta</span>
                    <h2 className={styles.sectionTitle}>Love Story</h2>
                    <IslamicOrnamentDivider />
                  </div>

                  <div className={styles.storyTimeline}>
                    {invitation.story.map((item, idx) => (
                      <article
                        key={`${item.year}-${idx}`}
                        className={`${styles.imReveal} ${idx === 0 ? styles.imD1 : idx === 1 ? styles.imD2 : styles.imD3} ${styles.storyCard}`}
                      >
                        <span className={styles.storyNode} aria-hidden="true" />
                        <p className={styles.storyYear}>{item.year}</p>
                        <h3 className={styles.storyTitle}>{item.title}</h3>
                        <p className={styles.storyText}>{item.text}</p>
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* 6. GALERI MOMEN */}
            {hasGallery && (
              <section className={`${styles.section} ${styles.bgSanctuaryDawn}`} id="galeri">
                <Image
                  src={imAsset("arabesqueMandalaLace")}
                  alt=""
                  width={420}
                  height={420}
                  data-photo-exclude="true"
                  aria-hidden="true"
                  className={styles.secMandalaHalo}
                />
                <div className={styles.sectionInner}>
                  <div className={`${styles.imReveal} ${styles.sectionHeader}`}>
                    <span className={styles.sectionEyebrow}>Momen Bahagia</span>
                    <h2 className={styles.sectionTitle}>Our Gallery</h2>
                    <IslamicOrnamentDivider />
                  </div>

                  <div className={styles.galleryGrid}>
                    {galleryPaths.map((path, idx) => (
                      <button
                        key={`${path}-${idx}`}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className={`${styles.imRevealScale} ${idx === 0 ? styles.imD1 : styles.imD2} ${styles.galleryCardBtn} ${
                          idx === 0 ? styles.galleryCardFeatured : ""
                        }`}
                        aria-label={`Lihat foto galeri ${idx + 1}`}
                      >
                        <div className={styles.galleryPhotoInner}>
                          <Image
                            src={path}
                            alt={`Foto galeri ${coupleNames} ${idx + 1}`}
                            fill
                            sizes={idx === 0 ? "(max-width: 959px) 92vw, 420px" : "(max-width: 959px) 46vw, 210px"}
                            className={styles.galleryImg}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {lightboxIndex !== null && (
                  <div
                    className={styles.lightboxOverlay}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Pratinjau foto galeri"
                    onClick={() => setLightboxIndex(null)}
                  >
                    <button
                      ref={lightboxCloseRef}
                      type="button"
                      className={styles.lightboxClose}
                      onClick={() => setLightboxIndex(null)}
                      aria-label="Tutup foto"
                    >
                      ✕
                    </button>
                    <div
                      className={styles.lightboxImageBox}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Image
                        src={galleryPaths[lightboxIndex]}
                        alt={`Foto ${lightboxIndex + 1}`}
                        fill
                        sizes="90vw"
                        style={{ objectFit: "contain" }}
                      />
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 7. TANDA KASIH / WEDDING GIFT (CLEAN CARDS — ZERO FLOWERS!) */}
            {hasGift && (
              <section className={`${styles.section} ${styles.bgArcadeMarble}`} id="hadiah">
                <Image
                  src={imAsset("mistyArcadeBackdrop")}
                  alt=""
                  width={900}
                  height={580}
                  data-photo-exclude="true"
                  aria-hidden="true"
                  className={styles.secArcadeOverlayTop}
                />
                <div className={styles.sectionInner}>
                  <div className={`${styles.imReveal} ${styles.sectionHeader}`}>
                    <span className={styles.sectionEyebrow}>Tanda Kasih</span>
                    <h2 className={styles.sectionTitle}>Wedding Gift</h2>
                    <IslamicOrnamentDivider />
                    <p className={styles.sectionSubtitle}>
                      Doa restu Anda merupakan karunia terindah bagi kami. Bagi yang berkenan memberikan tanda kasih:
                    </p>
                  </div>

                  <div className={styles.giftStack}>
                    {giftAccounts.map((acc, idx) => {
                      const isCopied = copiedKey === acc.key;
                      return (
                        <article
                          key={acc.key}
                          className={`${styles.imReveal} ${idx === 0 ? styles.imD1 : styles.imD2} ${styles.giftCard}`}
                        >
                          <span className={styles.giftBankBadge}>{acc.bank}</span>
                          <p className={styles.giftNumber}>{acc.account_number}</p>
                          <p className={styles.giftHolder}>a.n. {acc.account_name}</p>
                          <button
                            type="button"
                            onClick={() => copyValue(acc.account_number, acc.key)}
                            className={`${styles.copyBtn} ${isCopied ? styles.copyBtnDone : ""}`}
                          >
                            <IvoryMosqueIcon name={isCopied ? "check" : "copy"} size={14} />
                            <span>{isCopied ? "Nomor Tersalin" : "Salin Nomor Rekening"}</span>
                          </button>
                        </article>
                      );
                    })}

                    {giftShippingAddress && (
                      <article className={`${styles.imReveal} ${styles.imD2} ${styles.giftShippingCard}`}>
                        <h3 className={styles.giftShippingTitle}>Kirim Kado Fisik</h3>
                        <p className={styles.giftShippingAddress}>{giftShippingAddress}</p>
                        <button
                          type="button"
                          onClick={() => copyValue(giftShippingAddress, "shipping")}
                          className={`${styles.copyBtn} ${copiedKey === "shipping" ? styles.copyBtnDone : ""}`}
                        >
                          <IvoryMosqueIcon name={copiedKey === "shipping" ? "check" : "copy"} size={14} />
                          <span>{copiedKey === "shipping" ? "Alamat Tersalin" : "Salin Alamat"}</span>
                        </button>
                      </article>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* 8. RSVP & BUKU UCAPAN (CLEAN FORM — ZERO FLOWERS!) */}
            <section className={`${styles.section} ${styles.bgSanctuaryDawn}`} id="ucapan">
              <Image
                src={imAsset("arabesqueMandalaLace")}
                alt=""
                width={420}
                height={420}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.secMandalaHalo}
              />
              <div className={styles.sectionInner}>
                <div className={`${styles.imReveal} ${styles.sectionHeader}`}>
                  <span className={styles.sectionEyebrow}>Konfirmasi &amp; Doa</span>
                  <h2 className={styles.sectionTitle}>RSVP &amp; Ucapan</h2>
                  <IslamicOrnamentDivider />
                  <p className={styles.sectionSubtitle}>
                    Sampaikan konfirmasi kehadiran serta doa terbaik Anda untuk kedua mempelai.
                  </p>
                </div>

                <form className={`${styles.imReveal} ${styles.imD1} ${styles.rsvpCard}`} onSubmit={handleSubmitRsvp}>
                  {statusMessage && (
                    <div
                      role="status"
                      className={
                        statusMessage.type === "success" ? styles.statusSuccess : styles.statusError
                      }
                    >
                      {statusMessage.text}
                    </div>
                  )}

                  <div className={styles.formGroup}>
                    <label htmlFor="im-rsvp-name" className={styles.formLabel}>
                      Nama Lengkap *
                    </label>
                    <input
                      id="im-rsvp-name"
                      type="text"
                      className={styles.formControl}
                      placeholder="Tuliskan nama Anda"
                      value={rsvpName}
                      onChange={(event) => setRsvpName(event.target.value)}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="im-rsvp-attendance" className={styles.formLabel}>
                      Konfirmasi Kehadiran *
                    </label>
                    <select
                      id="im-rsvp-attendance"
                      className={styles.formControl}
                      value={rsvpAttendance}
                      onChange={(event) =>
                        setRsvpAttendance(event.target.value as "attending" | "not_attending")
                      }
                    >
                      <option value="attending">Insya Allah Hadir</option>
                      <option value="not_attending">Maaf, Berhalangan Hadir</option>
                    </select>
                  </div>

                  {rsvpAttendance === "attending" && (
                    <div className={styles.formGroup}>
                      <label htmlFor="im-rsvp-count" className={styles.formLabel}>
                        Jumlah Tamu
                      </label>
                      <select
                        id="im-rsvp-count"
                        className={styles.formControl}
                        value={rsvpGuestCount}
                        onChange={(event) => setRsvpGuestCount(Number(event.target.value))}
                      >
                        <option value={1}>1 Orang</option>
                        <option value={2}>2 Orang</option>
                        <option value={3}>3 Orang</option>
                        <option value={4}>4 Orang</option>
                      </select>
                    </div>
                  )}

                  <div className={styles.formGroup}>
                    <label htmlFor="im-rsvp-message" className={styles.formLabel}>
                      Ucapan &amp; Doa Restu
                    </label>
                    <textarea
                      id="im-rsvp-message"
                      className={`${styles.formControl} ${styles.formTextarea}`}
                      placeholder="Tuliskan doa dan ucapan hangat untuk kedua mempelai..."
                      value={rsvpMessage}
                      onChange={(event) => setRsvpMessage(event.target.value)}
                    />
                  </div>

                  <button type="submit" className={styles.submitBtn} disabled={submitting}>
                    {submitting ? "Mengirim Konfirmasi..." : "Kirim Konfirmasi & Ucapan"}
                  </button>
                </form>

                {paginatedGreetings.length > 0 && (
                  <>
                    <div className={styles.wishesList}>
                      {paginatedGreetings.map((item) => (
                        <article key={item.id} className={styles.wishItem}>
                          <div className={styles.wishTop}>
                            <span className={styles.wishAuthor}>{item.guest_name}</span>
                            <span
                              className={
                                item.attendance === "attending"
                                  ? styles.wishBadgeYes
                                  : styles.wishBadgeNo
                              }
                            >
                              {item.attendance === "attending" ? "Hadir" : "Berhalangan"}
                            </span>
                          </div>
                          <p className={styles.wishMessage}>{item.message}</p>
                          <span className={styles.wishDate}>
                            {new Date(item.created_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </article>
                      ))}
                    </div>

                    {totalPages > 1 && (
                      <div className={styles.wishesPagination}>
                        <button
                          type="button"
                          className={styles.pageBtn}
                          disabled={greetingsPage <= 1}
                          onClick={() => setGreetingsPage((p) => Math.max(1, p - 1))}
                        >
                          Sebelumnya
                        </button>
                        <span className={styles.pageCounter}>
                          {greetingsPage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          className={styles.pageBtn}
                          disabled={greetingsPage >= totalPages}
                          onClick={() => setGreetingsPage((p) => Math.min(totalPages, p + 1))}
                        >
                          Berikutnya
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* 9. PENUTUP SANCTUARY + OFFICIAL INDIF LOGO & IG/TIKTOK */}
            <footer className={styles.closingSection}>
              <Image
                src={imAsset("doveLeft")}
                alt=""
                width={150}
                height={150}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.closingDoveLeft}
              />
              <Image
                src={imAsset("doveRight")}
                alt=""
                width={150}
                height={150}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.closingDoveRight}
              />
              <Image
                src={imAsset("grandMosque")}
                alt=""
                width={900}
                height={580}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.closingMosqueBg}
              />
              <Image
                src={imAsset("paradiseFountainGarden")}
                alt=""
                width={960}
                height={680}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.closingFountainBg}
              />
              <Image
                src={imAsset("floralBottomBack")}
                alt=""
                width={960}
                height={420}
                data-photo-exclude="true"
                aria-hidden="true"
                className={styles.closingFloralBottom}
              />

              <div className={`${styles.imReveal} ${styles.closingInner}`}>
                <p className={styles.closingDoa}>
                  {invitation.closing_text ||
                    "Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu kepada kedua mempelai."}
                </p>
                <p className={styles.closingSalam}>
                  {(() => {
                    const raw = (invitation.closing_greeting || "").trim();
                    if (!raw) return "Wassalamu'alaikum Warahmatullahi Wabarakatuh";
                    const lower = raw.toLowerCase();
                    if (
                      lower.includes(firstShortName.toLowerCase()) &&
                      lower.includes(secondShortName.toLowerCase())
                    ) {
                      const stripped = raw
                        .replace(new RegExp(`,?\\s*${firstShortName}\\s*&\\s*${secondShortName}.*$`, "i"), "")
                        .replace(new RegExp(`,?\\s*${secondShortName}\\s*&\\s*${firstShortName}.*$`, "i"), "")
                        .trim();
                      return stripped || "Kami yang berbahagia,";
                    }
                    return raw;
                  })()}
                </p>
                <h2 className={styles.closingCouple}>{coupleNames}</h2>

                <div className={styles.brandBox}>
                  <span className={styles.brandLabel}>Dibuat oleh</span>
                  <a
                    href={BRAND.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.brandLogoLink}
                    aria-label={BRAND.name}
                  >
                    <Image
                      src={BRAND.logoPath}
                      alt={BRAND.name}
                      width={380}
                      height={140}
                      sizes="140px"
                      data-photo-exclude="true"
                      className={styles.brandLogoImg}
                    />
                  </a>
                  <div className={styles.brandSocials}>
                    <a
                      href={BRAND.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.brandSocialBtn}
                      title="Instagram InDif Digital"
                      aria-label="Instagram InDif Digital"
                    >
                      <IvoryMosqueIcon name="instagram" size={16} />
                    </a>
                    <a
                      href={BRAND.tiktokUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.brandSocialBtn}
                      title="TikTok InDif Digital"
                      aria-label="TikTok InDif Digital"
                    >
                      <IvoryMosqueIcon name="tiktok" size={16} />
                    </a>
                  </div>
                </div>
              </div>
            </footer>
          </main>

          {/* FLOATING CONTROLS */}
          {opened && musicPath && (
            <button
              type="button"
              onClick={toggleMusic}
              className={styles.audioBtn}
              aria-label={playing ? "Matikan musik latar" : "Nyalakan musik latar"}
              aria-pressed={playing}
            >
              <IvoryMosqueIcon name={playing ? "music" : "music-off"} size={15} />
              <span>Musik {playing ? "On" : "Off"}</span>
              <span
                className={`${styles.audioDot} ${playing ? styles.audioDotActive : ""}`}
                aria-hidden="true"
              />
            </button>
          )}

          {scrollUnlocked && (
            <nav className={styles.bottomNav} aria-label="Navigasi Undangan">
              {visibleNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`${styles.navItem} ${
                    activeSection === item.id ? styles.navItemActive : ""
                  }`}
                  aria-current={activeSection === item.id ? "location" : undefined}
                >
                  <IvoryMosqueIcon name={item.icon} size={17} />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

export function IvoryMosqueTanpaFotoInvitationView(props: Omit<Props, "noPhotoMode">) {
  return <IvoryMosqueInvitationView {...props} noPhotoMode />;
}
