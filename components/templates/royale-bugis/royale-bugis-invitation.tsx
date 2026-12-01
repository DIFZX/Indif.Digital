"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { resolveMediaUrl } from "@/lib/media";
import type { Greeting, Invitation } from "@/lib/types";
import { Reveal } from "@/components/reveal";
import { ROYALE_BUGIS_R2, rbAsset } from "./assets";
import { royaleBugisBodyFont, royaleBugisDisplayFont } from "./fonts";
import { BugisIcon, BugisSaorajaFrame, BugisTimpaCrest, type BugisIconName } from "./royale-bugis-icons";
import styles from "./royale-bugis.module.css";

// Exact second in BugisRoyalOpening.mp4 when the cream Bugis Royal Arch Frame settles cleanly
const HERO_CONTENT_REVEAL_SECONDS = 7.6;
const GREETINGS_PER_PAGE = 5;

type NavItem = { id: string; label: string; icon: BugisIconName };

type Props = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
};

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

function buildCalendarUrl(invitation: Invitation) {
  const start = (invitation.event_date || "2026-12-12").replaceAll("-", "");
  const endDate = new Date(`${invitation.event_date || "2026-12-12"}T12:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);
  const end = endDate.toISOString().slice(0, 10).replaceAll("-", "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Pernikahan ${invitation.bride_short_name} & ${invitation.groom_short_name}`,
    dates: `${start}/${end}`,
    details: invitation.opening_text || "Undangan Pernikahan Adat Bugis Makassar",
    location: `${invitation.venue_name}, ${invitation.venue_address}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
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

export function RoyaleBugisInvitationView({
  invitation,
  greetings: initialGreetings,
  guestName,
  initiallyOpened = false,
}: Props) {
  const [opened, setOpened] = useState(initiallyOpened);
  const [heroRevealed, setHeroRevealed] = useState(initiallyOpened);
  const [playing, setPlaying] = useState(false);
  const [autoScrolling, setAutoScrolling] = useState(false);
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

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const coupleNames = `${invitation.bride_short_name} & ${invitation.groom_short_name}`;
  const coverPath = resolveMediaUrl(invitation.cover_path) || "/media/sunda-vibes/1.jpg";
  const bridePhotoPath = resolveMediaUrl(invitation.bride_photo_path) || "/media/sunda-vibes/The Bride.jpg";
  const groomPhotoPath = resolveMediaUrl(invitation.groom_photo_path) || "/media/sunda-vibes/The Groom.jpg";

  const rawGallery =
    invitation.gallery_paths && invitation.gallery_paths.length > 0
      ? invitation.gallery_paths.map((path) => resolveMediaUrl(path)).filter(Boolean)
      : [];
  const galleryPaths =
    rawGallery.length > 0
      ? rawGallery
      : [
          "/media/sunda-vibes/1.jpg",
          "/media/sunda-vibes/2.jpg",
          "/media/sunda-vibes/3.jpg",
          "/media/sunda-vibes/4.jpg",
          "/media/sunda-vibes/5.jpg",
        ];

  const rawMusic = resolveMediaUrl(invitation.music_path);
  const musicPath =
    !rawMusic || rawMusic.includes("Bergema Selamanya")
      ? resolveMediaUrl(ROYALE_BUGIS_R2.defaultMusic)
      : rawMusic;

  const customOpeningVideo =
    typeof invitation.theme_overrides?.opening_video_path === "string"
      ? invitation.theme_overrides.opening_video_path.trim()
      : "";
  const openingVideoUrl = resolveMediaUrl(customOpeningVideo || ROYALE_BUGIS_R2.openingVideo);

  const theme = { ...invitation.template.theme, ...invitation.theme_overrides };
  const themeStyle = {
    "--rb-emerald": theme.primary || "#0c3728",
    "--rb-gold": theme.accent || "#c59638",
    "--rb-parchment": theme.background || "#faf2e1",
    "--rb-sky-bg": `url("${rbAsset("skyBackdrop")}")`,
    "--rb-silk-cream": `url("${rbAsset("silkCreamTile")}")`,
    "--rb-silk-emerald": `url("${rbAsset("silkEmeraldTile")}")`,
    "--rb-arch-mask": `url("${rbAsset("portraitArchMask")}")`,
  } as CSSProperties;

  const ready = opened && heroRevealed;
  const longDate = formatLongDate(invitation.event_date);
  const numericDate = formatNumericDate(invitation.event_date);
  const calendarUrl = buildCalendarUrl(invitation);

  const coverPhotoPosition =
    typeof invitation.theme_overrides?.cover_photo_position === "string"
      ? invitation.theme_overrides.cover_photo_position
      : undefined;
  const brideInstagram = normalizeInstagram(invitation.theme_overrides?.bride_instagram);
  const groomInstagram = normalizeInstagram(invitation.theme_overrides?.groom_instagram);

  // Adaptive events with dual venue & custom label support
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
          label: receptionLabel,
          time: invitation.reception_time.trim(),
          venue: receptionVenueName,
          address: receptionVenueAddress,
          mapsUrl: receptionMapsUrl,
        }
      : null,
  ].filter(Boolean) as Array<{
    id: string;
    label: string;
    time: string;
    venue: string;
    address: string;
    mapsUrl: string | null;
  }>;

  // Adaptive multi-bank Wedding Gift + optional shipping address
  const hideGift = Boolean(
    invitation.theme_overrides?.hide_gift_section || invitation.theme_overrides?.hide_gift,
  );
  const giftAccounts = (() => {
    if (hideGift) return [];
    const rawAccounts = invitation.gift_info?.accounts;
    if (Array.isArray(rawAccounts) && rawAccounts.length > 0) {
      return rawAccounts
        .filter((acc) => acc?.account_number)
        .map((acc, index) => ({
          key: `${acc.bank || "bank"}-${acc.account_number}-${index}`,
          bank: acc.bank || "Transfer Bank",
          account_number: acc.account_number || "",
          account_name: acc.account_name || "",
        }));
    }
    if (invitation.gift_info?.account_number) {
      return [
        {
          key: `${invitation.gift_info.bank || "bank"}-${invitation.gift_info.account_number}-0`,
          bank: invitation.gift_info.bank || "Transfer Bank",
          account_number: invitation.gift_info.account_number,
          account_name: invitation.gift_info.account_name || "",
        },
      ];
    }
    return [];
  })();
  const shippingAddress = !hideGift ? invitation.gift_info?.shipping_address?.trim() || "" : "";
  const recipientName = !hideGift ? invitation.gift_info?.recipient_name?.trim() || "" : "";
  const showGiftSection = giftAccounts.length > 0 || Boolean(shippingAddress);
  const showGallerySection = galleryPaths.length > 0;

  // Compute navigation links strictly for rendered sections
  const visibleNavItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      { id: "pembuka", label: "Sampul", icon: "home" },
      { id: "mempelai", label: "Mempelai", icon: "couple" },
      { id: "acara", label: "Acara", icon: "calendar" },
    ];
    if (showGallerySection) items.push({ id: "galeri", label: "Galeri", icon: "gallery" });
    if (showGiftSection) items.push({ id: "hadiah", label: "Hadiah", icon: "gift" });
    items.push({ id: "ucapan", label: "RSVP", icon: "wishes" });
    return items;
  }, [showGallerySection, showGiftSection]);

  // Lock page scroll while cover is closed or opening video plays before arch settles
  useEffect(() => {
    if (ready) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [ready]);

  // Enforce iOS Safari inline muted playback attributes directly on the DOM node
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "true");
  }, []);

  // Sync couple name reveal inside cream arch at 7.6s and freeze cleanly on final frame
  useEffect(() => {
    const video = videoRef.current;
    if (!opened || !video) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (initiallyOpened || prefersReducedMotion) {
      const seekToFinalFrame = () => {
        if (Number.isFinite(video.duration) && video.duration > 0.1) {
          video.currentTime = Math.max(0, video.duration - 0.05);
        }
        video.pause();
        setHeroRevealed(true);
      };
      if (video.readyState >= 1) seekToFinalFrame();
      else video.addEventListener("loadedmetadata", seekToFinalFrame, { once: true });
      return () => {
        video.removeEventListener("loadedmetadata", seekToFinalFrame);
      };
    }

    let frameId: number | undefined;
    let fallbackTimer: number | undefined;

    const reveal = () => setHeroRevealed(true);
    const checkTime = () => {
      if (video.currentTime >= HERO_CONTENT_REVEAL_SECONDS) reveal();
    };
    const handleEnded = () => {
      reveal();
      video.pause();
    };
    const handleCanPlay = () => {
      if (video.paused && !video.ended) {
        video.muted = true;
        video.play().catch(() => {});
      }
    };
    const watchFrame = () => {
      checkTime();
      if (video.currentTime < HERO_CONTENT_REVEAL_SECONDS && video.requestVideoFrameCallback) {
        frameId = video.requestVideoFrameCallback(watchFrame);
      }
    };

    video.addEventListener("timeupdate", checkTime);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("error", reveal);
    video.addEventListener("canplay", handleCanPlay);
    watchFrame();

    fallbackTimer = window.setTimeout(reveal, 11500);

    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(reveal, 0);
    } else if (video.paused && !video.ended) {
      video.muted = true;
      video.play().catch(() => {});
    }

    return () => {
      window.clearTimeout(fallbackTimer);
      video.removeEventListener("timeupdate", checkTime);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("error", reveal);
      video.removeEventListener("canplay", handleCanPlay);
      if (frameId !== undefined && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(frameId);
      }
    };
  }, [opened, initiallyOpened]);

  // Countdown timer
  useEffect(() => {
    const timeMatch = (invitation.ceremony_time || "08.00").match(/(\d{1,2})[.:](\d{2})/);
    const hour = timeMatch && Number(timeMatch[1]) < 24 ? timeMatch[1].padStart(2, "0") : "08";
    const minute = timeMatch && Number(timeMatch[2]) < 60 ? timeMatch[2] : "00";
    const target = new Date(`${invitation.event_date || "2026-12-12"}T${hour}:${minute}:00+07:00`).getTime();

    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      setCountdown([
        Math.floor(diff / 86400000),
        Math.floor(diff / 3600000) % 24,
        Math.floor(diff / 60000) % 60,
        Math.floor(diff / 1000) % 60,
      ]);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [invitation.event_date, invitation.ceremony_time]);

  // Active nav highlight
  useEffect(() => {
    if (!ready) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        }
      },
      { rootMargin: "-15% 0px -55% 0px", threshold: 0 },
    );

    visibleNavItems.forEach(({ id }) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, [ready, visibleNavItems]);

  // Escape & arrow navigation in lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxIndex(null);
      else if (event.key === "ArrowLeft") {
        setLightboxIndex((prev) => (prev === null ? null : (prev - 1 + galleryPaths.length) % galleryPaths.length));
      } else if (event.key === "ArrowRight") {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % galleryPaths.length));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, galleryPaths.length]);

  // Smooth downward auto-scroll
  useEffect(() => {
    if (!autoScrolling || !ready) return;

    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;
    const speedPxPerSec = 42;
    const stopAutoScroll = () => setAutoScrolling(false);

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      carry += speedPxPerSec * dt;
      const wholePx = Math.floor(carry);
      if (wholePx >= 1) {
        carry -= wholePx;
        window.scrollBy(0, wholePx);
      }
      const reachedBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (reachedBottom) {
        setAutoScrolling(false);
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    window.addEventListener("wheel", stopAutoScroll, { passive: true });
    window.addEventListener("touchstart", stopAutoScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("wheel", stopAutoScroll);
      window.removeEventListener("touchstart", stopAutoScroll);
    };
  }, [autoScrolling, ready]);

  async function handleOpenInvitation() {
    if (opened) return;
    setOpened(true);
    window.scrollTo({ top: 0, behavior: "instant" });

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const video = videoRef.current;
    if (video && !prefersReducedMotion) {
      video.defaultMuted = true;
      video.muted = true;
      video.playsInline = true;
      if (video.readyState >= 1) {
        try {
          video.currentTime = 0;
        } catch {
          // ignore early seek error on iOS
        }
      }
      video.play().catch(() => {
        video.addEventListener(
          "canplay",
          () => {
            video.muted = true;
            video.play().catch(() => setHeroRevealed(true));
          },
          { once: true },
        );
      });
    } else if (prefersReducedMotion) {
      setHeroRevealed(true);
    }

    if (audioRef.current) {
      try {
        audioRef.current.currentTime = 0;
        await audioRef.current.play();
      } catch {
        setPlaying(false);
      }
    }
  }

  async function toggleMusic() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setPlaying(false);
    }
  }

  async function handleCopyText(key: string, value: string) {
    if (!value) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const helper = document.createElement("textarea");
        helper.value = value;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand("copy");
        document.body.removeChild(helper);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2400);
    }
  }

  async function handleRsvpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmedName = rsvpName.trim();
    if (trimmedName.length < 2) {
      setStatusMessage({
        type: "error",
        text: "Mohon isi nama lengkap minimal 2 karakter terlebih dahulu.",
      });
      return;
    }

    setSubmitting(true);
    setStatusMessage(null);

    try {
      const response = await fetch("/api/guest-response", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId: invitation.id,
          guestName: trimmedName,
          attendance: rsvpAttendance,
          guestCount: rsvpAttendance === "not_attending" ? 1 : rsvpGuestCount,
          message: rsvpMessage.trim(),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!data || typeof data.message !== "string") {
        throw new Error("Respons server belum dapat dibaca. Silakan coba lagi.");
      }
      if (!response.ok) {
        throw new Error(data.message || "Ucapan belum berhasil dikirim. Silakan coba lagi.");
      }
      if (data.greeting) {
        setGreetings((current) => [data.greeting, ...current.filter((item) => item.id !== data.greeting.id)]);
        setGreetingsPage(1);
      }
      setStatusMessage({ type: "success", text: data.message });
      if (response.status !== 207) {
        setRsvpMessage("");
      }
    } catch (error) {
      setStatusMessage({
        type: "error",
        text:
          error instanceof TypeError
            ? "Koneksi terputus. Silakan coba lagi."
            : error instanceof Error
              ? error.message
              : "Ucapan belum berhasil dikirim. Silakan coba lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const totalGreetingPages = Math.max(1, Math.ceil(greetings.length / GREETINGS_PER_PAGE));
  const currentGreetingsPage = Math.min(greetingsPage, totalGreetingPages);
  const paginatedGreetings = greetings.slice(
    (currentGreetingsPage - 1) * GREETINGS_PER_PAGE,
    currentGreetingsPage * GREETINGS_PER_PAGE,
  );

  return (
    <div
      className={`${styles.root} ${royaleBugisDisplayFont.variable} ${royaleBugisBodyFont.variable}`}
      style={themeStyle}
      data-template-slug="royale-bugis"
    >
      {/* GRAND ROYAL BUGIS SAORAJA COVER DIORAMA (PURE TYPOGRAPHY ARCH, ZERO PHOTO) */}
      <div
        className={`${styles.cover} ${opened ? styles.coverHidden : ""}`}
        role="dialog"
        aria-modal={!opened}
        aria-label={`Undangan Pernikahan ${coupleNames}`}
        aria-hidden={opened}
        inert={opened}
      >
        <Image src={rbAsset("openingCurtain")} alt="" width={768} height={1376} className={styles.coverCurtain} priority fetchPriority="high" aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("woodlandLeft")} alt="" width={501} height={627} className={styles.coverWoodlandLeft} priority aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("woodlandRight")} alt="" width={536} height={630} className={styles.coverWoodlandRight} priority aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("phinisiShip")} alt="" width={1024} height={730} className={styles.coverPhinisi} priority aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("payungLeft")} alt="" width={710} height={941} className={styles.coverPayungLeft} priority aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("payungRight")} alt="" width={735} height={952} className={styles.coverPayungRight} priority aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("bolaUgiPalace")} alt="" width={1121} height={827} className={styles.coverPalace} priority aria-hidden="true" data-photo-exclude="true" />
        <Image src={rbAsset("floralBottomHero")} alt="" width={1376} height={644} className={styles.coverFloralBottom} priority aria-hidden="true" data-photo-exclude="true" />

        <div className={styles.coverFrameWrap}>
          <Image
            src={rbAsset("royalArchFrame")}
            alt=""
            width={960}
            height={1400}
            className={styles.coverFrameBg}
            priority
            fetchPriority="high"
            aria-hidden="true"
            data-photo-exclude="true"
          />
          <div className={styles.coverFrameInner}>
            <BugisTimpaCrest tone="dark" compact />
            <p className={styles.coverSubtitle}>The Wedding of</p>
            <h1 className={styles.coverNames}>
              <span>{invitation.bride_short_name}</span>
              <span className={styles.coverAmp}>&amp;</span>
              <span>{invitation.groom_short_name}</span>
            </h1>
            <p className={styles.coverDate}>{longDate}</p>

            <div className={styles.guestLine}>
              <span className={styles.guestLabel}>Kepada Yth. Bapak/Ibu/Saudara/i</span>
              <strong className={styles.guestName}>{guestName || "Tamu Undangan"}</strong>
            </div>

            <button
              type="button"
              className={styles.openButton}
              onClick={handleOpenInvitation}
            >
              Buka Undangan
            </button>
          </div>
        </div>
      </div>

      {/* BACKGROUND AUDIO (INDO LOGO BUGIS MAKASSAR WEDDING MUSIC ON R2) */}
      {musicPath && (
        <audio
          ref={audioRef}
          src={musicPath}
          loop
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setPlaying(false)}
        />
      )}

      {/* MAIN INVITATION STAGE */}
      <div ref={stageRef} className={styles.stage} tabIndex={-1} aria-hidden={!opened}>
        <div className={styles.layout}>
          {/* Desktop Sticky Photo Showcase (Mode A cover slot) */}
          <aside className={styles.desktopShowcase} aria-label={`Foto ${coupleNames}`}>
            <Image
              src={coverPath}
              alt={`Pernikahan ${coupleNames}`}
              fill
              priority
              sizes="(min-width: 901px) 62vw, 1px"
              className={styles.showcasePhoto}
              style={coverPhotoPosition ? { objectPosition: coverPhotoPosition } : undefined}
              data-photo-slot="cover"
            />
            <div className={styles.showcaseShade} aria-hidden="true" />
            <div className={styles.showcaseContent}>
              <BugisTimpaCrest tone="light" compact />
              <p className={styles.showcaseSubtitle}>The Wedding of</p>
              <h2 className={styles.showcaseTitle}>{coupleNames}</h2>
              <p className={styles.showcaseDate}>{longDate}</p>
            </div>
            <small className={styles.showcaseBrand}>{BRAND.name} · Royale Bugis</small>
          </aside>

          {/* Portrait Unified Sunlit Sengkang Tapestry Panel */}
          <main className={styles.panel}>
            {/* 1. CINEMATIC BUGIS OPENING VIDEO HERO (PURE TYPOGRAPHY ARCH, ZERO PHOTO) */}
            <section className={styles.hero} id="pembuka" aria-label="Pembuka Undangan">
              <Image
                src={rbAsset("frameAkhir")}
                alt=""
                fill
                sizes="(max-width: 900px) 100vw, 480px"
                className={styles.heroPosterFallback}
                priority
                fetchPriority="high"
                aria-hidden="true"
                data-photo-exclude="true"
              />
              <video
                ref={videoRef}
                className={styles.heroVideo}
                src={openingVideoUrl}
                poster={rbAsset("frameAkhir")}
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                controlsList="nodownload noplaybackrate"
                tabIndex={-1}
                aria-hidden="true"
              />
              <div
                className={`${styles.heroOverlay} ${heroRevealed ? styles.heroOverlayVisible : ""}`}
                aria-hidden={!heroRevealed}
              >
                <BugisTimpaCrest tone="dark" compact />
                <p className={styles.heroSubtitle}>The Wedding of</p>
                <h2 className={styles.heroTitle}>
                  <span>{invitation.bride_short_name}</span>
                  <span className={styles.heroAmp}>&amp;</span>
                  <span>{invitation.groom_short_name}</span>
                </h2>
                <span className={styles.heroRule} aria-hidden="true" />
                <p className={styles.heroDate}>{numericDate}</p>
                <a className={styles.scrollCue} href="#kutipan" aria-label="Gulir ke bawah ke bagian kutipan">
                  <span className={styles.scrollCueLabel}>Gulir ke bawah</span>
                  <span className={styles.scrollCueArrow} aria-hidden="true">
                    <svg width="16" height="20" viewBox="0 0 18 22" fill="none">
                      <path
                        d="M9 2v16M3.5 12.5 9 18l5.5-5.5"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </a>
              </div>
              <div className={styles.heroBottomBlend} aria-hidden="true" />
            </section>

            {/* 2. ROYAL SCRIPTURE PLAQUE, SAORAJA PANORAMA & GILDED COUNTDOWN */}
            <section className={`${styles.section} ${styles.quoteSection}`} id="kutipan">
              <Image src={rbAsset("sengkangTopValance")} alt="" width={768} height={605} className={styles.bgValanceTop} aria-hidden="true" data-photo-exclude="true" />
              <Image src={rbAsset("melatiLeft")} alt="" width={386} height={1342} className={styles.bgMelatiLeft} aria-hidden="true" data-photo-exclude="true" />
              <Image src={rbAsset("melatiRight")} alt="" width={386} height={1342} className={styles.bgMelatiRight} aria-hidden="true" data-photo-exclude="true" />

              <div className={styles.sectionContent}>
                {invitation.quote_text && (
                  <Reveal>
                    <div className={styles.quotePlaqueAnchor}>
                      <BugisSaorajaFrame variant="plaque">
                        <BugisTimpaCrest tone="dark" compact />
                        <p className={styles.editorialKicker}>Doa &amp; Harapan</p>
                        <blockquote className={styles.blockquote}>
                          <p className={styles.quoteText}>&ldquo;{invitation.quote_text}&rdquo;</p>
                          {invitation.quote_source && (
                            <cite className={styles.quoteSource}>{invitation.quote_source}</cite>
                          )}
                        </blockquote>
                      </BugisSaorajaFrame>
                    </div>
                  </Reveal>
                )}

                <Reveal delay={80}>
                  <div className={styles.courtyardPanorama} aria-hidden="true">
                    <Image src={rbAsset("courtyardGarden")} alt="" width={1200} height={896} className={styles.courtyardSteps} data-photo-exclude="true" />
                    <Image src={rbAsset("payungLeft")} alt="" width={710} height={941} className={styles.courtyardPayungLeft} data-photo-exclude="true" />
                    <Image src={rbAsset("payungRight")} alt="" width={735} height={952} className={styles.courtyardPayungRight} data-photo-exclude="true" />
                    <Image src={rbAsset("bolaUgiPalace")} alt="" width={1121} height={827} className={styles.courtyardPalace} data-photo-exclude="true" />
                  </div>
                </Reveal>

                <Reveal delay={120}>
                  <div className={styles.countdownSection}>
                    <p className={styles.editorialKicker}>Menuju Hari Bahagia</p>
                    <div className={styles.countdownGrid} aria-label="Hitung mundur hari pernikahan">
                      {["Hari", "Jam", "Menit", "Detik"].map((label, index) => (
                        <div key={label} className={styles.countdownTile}>
                          <span className={styles.countdownTileNotch} aria-hidden="true" />
                          <strong className={styles.countdownValue}>
                            {String(countdown[index]).padStart(2, "0")}
                          </strong>
                          <span className={styles.countdownLabel}>{label}</span>
                        </div>
                      ))}
                    </div>
                    <a
                      href={calendarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.royalEmeraldBtn}
                    >
                      <BugisIcon name="calendar" size={16} />
                      <span>Simpan ke Google Calendar</span>
                    </a>
                  </div>
                </Reveal>
              </div>
            </section>

            {/* 3. MEMPELAI WITH HOLLOW TIMPA LAJA ARCHES & SCULPTED ROYAL CARTOUCHES */}
            <section className={`${styles.section} ${styles.coupleSection}`} id="mempelai">
              <Image src={rbAsset("woodlandLeft")} alt="" width={501} height={627} className={styles.bgWoodlandLeft} aria-hidden="true" data-photo-exclude="true" />
              <Image src={rbAsset("woodlandRight")} alt="" width={536} height={630} className={styles.bgWoodlandRight} aria-hidden="true" data-photo-exclude="true" />
              <Image src={rbAsset("goldenCempakaTree")} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" data-photo-exclude="true" />

              <div className={styles.sectionContent}>
                <Reveal>
                  <BugisSaorajaFrame variant="cartouche" className={styles.coupleIntroCartouche}>
                    <p className={styles.arabicBismillah} aria-hidden="true">
                      بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                    </p>
                    <h2 className={styles.salamHeading}>Assalamu&apos;alaikum Wr. Wb.</h2>
                    <p className={styles.lead}>{invitation.opening_text}</p>
                  </BugisSaorajaFrame>
                </Reveal>

                <div className={styles.coupleStack}>
                  {/* Bride */}
                  <Reveal>
                    <article className={styles.personEntry} data-role="bride">
                      <div className={styles.archPortraitWrap}>
                        <div className={styles.archPortraitOuter}>
                          <div className={styles.archPortraitMask}>
                            <Image
                              src={bridePhotoPath}
                              alt={invitation.bride_name}
                              fill
                              sizes="268px"
                              className={styles.archPortraitPhoto}
                              data-photo-slot="bride_photo"
                            />
                          </div>
                          <Image
                            src={rbAsset("portraitArchCutout")}
                            alt=""
                            width={960}
                            height={1400}
                            className={styles.archPortraitFrameOverlay}
                            aria-hidden="true"
                            data-photo-exclude="true"
                          />
                        </div>
                      </div>
                      <BugisSaorajaFrame variant="cartouche" className={styles.personCartouche}>
                        <p className={styles.personRole}>Mempelai Wanita</p>
                        <h3 className={styles.personName}>{invitation.bride_name}</h3>
                        <p className={styles.personParents}>{invitation.bride_parents}</p>
                        {brideInstagram && (
                          <a
                            href={brideInstagram.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.personInstagram}
                          >
                            <BugisIcon name="instagram" size={14} />
                            <span>{brideInstagram.label}</span>
                          </a>
                        )}
                      </BugisSaorajaFrame>
                    </article>
                  </Reveal>

                  <div className={styles.coupleAmpRule} aria-hidden="true">
                    <span className={styles.coupleAmpLine} />
                    <span className={styles.coupleAmpMedallion}>&amp;</span>
                    <span className={styles.coupleAmpLine} />
                  </div>

                  {/* Groom */}
                  <Reveal>
                    <article className={styles.personEntry} data-role="groom">
                      <div className={styles.archPortraitWrap}>
                        <div className={styles.archPortraitOuter}>
                          <div className={styles.archPortraitMask}>
                            <Image
                              src={groomPhotoPath}
                              alt={invitation.groom_name}
                              fill
                              sizes="268px"
                              className={styles.archPortraitPhoto}
                              data-photo-slot="groom_photo"
                            />
                          </div>
                          <Image
                            src={rbAsset("portraitArchCutout")}
                            alt=""
                            width={960}
                            height={1400}
                            className={styles.archPortraitFrameOverlay}
                            aria-hidden="true"
                            data-photo-exclude="true"
                          />
                        </div>
                      </div>
                      <BugisSaorajaFrame variant="cartouche" className={styles.personCartouche}>
                        <p className={styles.personRole}>Mempelai Pria</p>
                        <h3 className={styles.personName}>{invitation.groom_name}</h3>
                        <p className={styles.personParents}>{invitation.groom_parents}</p>
                        {groomInstagram && (
                          <a
                            href={groomInstagram.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.personInstagram}
                          >
                            <BugisIcon name="instagram" size={14} />
                            <span>{groomInstagram.label}</span>
                          </a>
                        )}
                      </BugisSaorajaFrame>
                    </article>
                  </Reveal>
                </div>
              </div>
            </section>

            {/* 4. RANGKAIAN ACARA (TWIN FLORAL-FREE ROYAL CEREMONIAL CARDS) */}
            <section className={`${styles.section} ${styles.eventsSection}`} id="acara">
              <Image
                src={rbAsset("bolaUgiPalace")}
                alt=""
                width={1121}
                height={827}
                className={styles.eventPalaceWatermark}
                aria-hidden="true"
                data-photo-exclude="true"
              />

              <div className={styles.sectionContent}>
                <Reveal>
                  <header className={styles.sectionHeader}>
                    <BugisTimpaCrest tone="dark" />
                    <p className={styles.editorialKicker}>Jadwal Prosesi</p>
                    <h2 className={styles.heading}>Rangkaian Acara</h2>
                    <p className={styles.eventDateHeadline}>{longDate}</p>
                  </header>
                </Reveal>

                <div className={styles.eventList}>
                  {events.map((evt) => (
                    <Reveal key={evt.id}>
                      <BugisSaorajaFrame variant="ceremony" className={styles.eventCard}>
                        <span className={styles.eventSealRibbon}>{evt.label}</span>
                        <p className={styles.eventCardDate}>{longDate}</p>
                        <p className={styles.eventTime}>Pukul {evt.time}</p>
                        <div className={styles.goldDiamondDivider} aria-hidden="true">
                          <span className={styles.goldLineFade} />
                          <span className={styles.goldTinyDiamond} />
                          <span className={styles.goldLineFade} />
                        </div>
                        <p className={styles.venueName}>{evt.venue}</p>
                        <p className={styles.venueAddress}>{evt.address}</p>
                        {evt.mapsUrl && (
                          <a
                            href={evt.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.royalEmeraldBtn}
                          >
                            <BugisIcon name="map" size={16} />
                            <span>Buka Google Maps</span>
                          </a>
                        )}
                      </BugisSaorajaFrame>
                    </Reveal>
                  ))}
                </div>
              </div>
            </section>

            {/* 5. KISAH KAMI (PHINISI VOYAGE + LUMINOUS MILESTONE CARDS, ZERO PHOTO) */}
            {invitation.story.length > 0 && (
              <section className={`${styles.section} ${styles.storySection}`} id="kisah">
                <div className={styles.sectionContent}>
                  <Reveal>
                    <div className={styles.storyPhinisiWrap} aria-hidden="true">
                      <Image
                        src={rbAsset("phinisiShip")}
                        alt=""
                        width={1024}
                        height={730}
                        className={styles.storyPhinisiImg}
                        data-photo-exclude="true"
                      />
                    </div>
                    <header className={styles.sectionHeader}>
                      <BugisTimpaCrest tone="dark" compact />
                      <p className={styles.editorialKicker}>Perjalanan Cinta</p>
                      <h2 className={styles.heading}>Kisah Kami</h2>
                    </header>
                  </Reveal>

                  <ol className={styles.timeline}>
                    {invitation.story.map((item) => (
                      <li key={`${item.year}-${item.title}`} className={styles.timelineItem}>
                        <span className={styles.timelineNode} aria-hidden="true" />
                        <div className={styles.timelineCard}>
                          <span className={styles.timelineYear}>{item.year}</span>
                          <h3 className={styles.timelineTitle}>{item.title}</h3>
                          <p className={styles.timelineText}>{item.text}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            )}

            {/* 6. GALERI FOTO (DOUBLE-GILDED HEIRLOOM CAMEO FRAMES) */}
            {showGallerySection && (
              <section className={`${styles.section} ${styles.gallerySection}`} id="galeri">
                <Image src={rbAsset("floralSideLeft")} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" data-photo-exclude="true" />
                <Image src={rbAsset("floralSideRight")} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" data-photo-exclude="true" />

                <div className={styles.sectionContent}>
                  <Reveal>
                    <header className={styles.sectionHeader}>
                      <BugisTimpaCrest tone="dark" />
                      <p className={styles.editorialKicker}>Potret Kebahagiaan</p>
                      <h2 className={styles.heading}>Galeri Foto</h2>
                      <p className={styles.lead}>
                        Kumpulan kenangan hangat yang menjadi saksi perjalanan menuju hari bahagia kami.
                      </p>
                    </header>
                  </Reveal>

                  <div className={styles.galleryGrid}>
                    {galleryPaths.map((src, idx) => (
                      <button
                        key={`${src}-${idx}`}
                        type="button"
                        className={`${styles.galleryFrameBtn} ${idx === 0 ? styles.galleryFrameFeatured : ""}`}
                        onClick={() => setLightboxIndex(idx)}
                        aria-label={`Lihat foto galeri ${idx + 1} dari ${galleryPaths.length}`}
                      >
                        <span className={styles.galleryImageBox}>
                          <Image
                            src={src}
                            alt={`Momen ${coupleNames} ${idx + 1}`}
                            fill
                            sizes={idx === 0 ? "(max-width: 900px) 92vw, 430px" : "(max-width: 900px) 45vw, 210px"}
                            className={styles.galleryImg}
                          />
                        </span>
                        <span className={styles.galleryGoldOverlay} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* 7. AMPLOP DIGITAL (FLORAL-FREE + CROWN JEWEL EMERALD PRIVILEGE CARD) */}
            {showGiftSection && (
              <section className={`${styles.section} ${styles.giftSection}`} id="hadiah">
                <div className={styles.sectionContent}>
                  <Reveal>
                    <header className={styles.sectionHeader}>
                      <BugisTimpaCrest tone="dark" />
                      <p className={styles.editorialKicker}>Tanda Kasih</p>
                      <h2 className={styles.heading}>Amplop Digital</h2>
                      <p className={styles.lead}>
                        Doa restu Bapak/Ibu/Saudara/i merupakan karunia terindah bagi kami. Jika berkenan memberikan tanda kasih, dapat disampaikan melalui:
                      </p>
                    </header>
                  </Reveal>

                  <div className={styles.giftStack}>
                    {giftAccounts.map((acc) => (
                      <Reveal key={acc.key}>
                        <BugisSaorajaFrame variant="emerald-privilege" className={styles.bankFrame}>
                          <div className={styles.bankCardHeader}>
                            <span className={styles.bankName}>{acc.bank}</span>
                            <span className={styles.bankType}>Transfer Bank</span>
                          </div>
                          <strong className={styles.bankNumber}>{acc.account_number}</strong>
                          {acc.account_name && (
                            <p className={styles.bankHolder}>a.n. {acc.account_name}</p>
                          )}
                          <button
                            type="button"
                            className={styles.goldMetallicBtn}
                            onClick={() => handleCopyText(acc.key, acc.account_number)}
                          >
                            <BugisIcon name={copiedKey === acc.key ? "check" : "copy"} size={16} />
                            <span>
                              {copiedKey === acc.key ? "Nomor Rekening Tersalin" : "Salin Nomor Rekening"}
                            </span>
                          </button>
                        </BugisSaorajaFrame>
                      </Reveal>
                    ))}

                    {shippingAddress && (
                      <Reveal>
                        <BugisSaorajaFrame variant="ceremony" className={styles.shippingCard}>
                          <div className={styles.shippingHeader}>
                            <BugisIcon name="package" size={16} />
                            <span>Pengiriman Kado Fisik</span>
                          </div>
                          {recipientName && <h3 className={styles.shippingTitle}>{recipientName}</h3>}
                          <p className={styles.shippingAddress}>{shippingAddress}</p>
                          <button
                            type="button"
                            className={styles.royalEmeraldBtn}
                            onClick={() => handleCopyText("shipping-address", shippingAddress)}
                          >
                            <BugisIcon name={copiedKey === "shipping-address" ? "check" : "copy"} size={16} />
                            <span>
                              {copiedKey === "shipping-address" ? "Alamat Tersalin" : "Salin Alamat Kado"}
                            </span>
                          </button>
                        </BugisSaorajaFrame>
                      </Reveal>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* 8. RSVP & BUKU TAMU (FLORAL-FREE ROYAL FILIGREE FORM CARD + SATIN WISH CARDS) */}
            <section className={`${styles.section} ${styles.rsvpSection}`} id="ucapan">
              <div className={styles.sectionContent}>
                <Reveal>
                  <header className={styles.sectionHeader}>
                    <BugisTimpaCrest tone="dark" />
                    <p className={styles.editorialKicker}>Konfirmasi &amp; Doa</p>
                    <h2 className={styles.heading}>RSVP &amp; Buku Tamu</h2>
                    <p className={styles.lead}>
                      Konfirmasikan kehadiran serta tuliskan ucapan dan doa restu terbaik untuk kedua mempelai.
                    </p>
                  </header>
                </Reveal>

                <BugisSaorajaFrame variant="ceremony" className={styles.rsvpCard}>
                  <form onSubmit={handleRsvpSubmit} className={styles.rsvpForm} noValidate>
                    <label className={styles.fieldLabel} htmlFor="bugis-guest-name">
                      <span>Nama Lengkap</span>
                      <input
                        id="bugis-guest-name"
                        name="guestName"
                        type="text"
                        className={styles.input}
                        value={rsvpName}
                        onChange={(e) => setRsvpName(e.target.value)}
                        minLength={2}
                        maxLength={80}
                        required
                        placeholder="Masukkan nama lengkap Anda"
                      />
                    </label>

                    <div className={styles.fieldGroup}>
                      <span className={styles.fieldLabelText} id="bugis-attendance-label">
                        Konfirmasi Kehadiran
                      </span>
                      <div className={styles.attendanceToggle} role="group" aria-labelledby="bugis-attendance-label">
                        <button
                          type="button"
                          className={`${styles.attendanceBtn} ${rsvpAttendance === "attending" ? styles.attendanceBtnActive : ""}`}
                          aria-pressed={rsvpAttendance === "attending"}
                          onClick={() => setRsvpAttendance("attending")}
                        >
                          InsyaAllah Hadir
                        </button>
                        <button
                          type="button"
                          className={`${styles.attendanceBtn} ${rsvpAttendance === "not_attending" ? styles.attendanceBtnActive : ""}`}
                          aria-pressed={rsvpAttendance === "not_attending"}
                          onClick={() => setRsvpAttendance("not_attending")}
                        >
                          Belum Bisa Hadir
                        </button>
                      </div>
                    </div>

                    <label className={styles.fieldLabel} htmlFor="bugis-guest-count">
                      <span>Jumlah Tamu</span>
                      <input
                        id="bugis-guest-count"
                        name="guestCount"
                        type="number"
                        className={styles.input}
                        min={1}
                        max={10}
                        value={rsvpGuestCount}
                        onChange={(e) => setRsvpGuestCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                        disabled={rsvpAttendance === "not_attending"}
                        required
                      />
                    </label>

                    <label className={styles.fieldLabel} htmlFor="bugis-message">
                      <span>Ucapan &amp; Doa Restu</span>
                      <textarea
                        id="bugis-message"
                        name="message"
                        className={styles.textarea}
                        value={rsvpMessage}
                        onChange={(e) => setRsvpMessage(e.target.value)}
                        maxLength={500}
                        placeholder="Tuliskan doa terbaik untuk kedua mempelai..."
                      />
                    </label>

                    <button type="submit" className={styles.submitButton} disabled={submitting}>
                      {submitting ? "Mengirim ucapan..." : "Kirim Ucapan & RSVP"}
                    </button>

                    {statusMessage && (
                      <p
                        role="status"
                        aria-live="polite"
                        className={`${styles.formStatus} ${
                          statusMessage.type === "error"
                            ? styles.formStatusError
                            : styles.formStatusSuccess
                        }`}
                      >
                        {statusMessage.text}
                      </p>
                    )}
                  </form>
                </BugisSaorajaFrame>

                <div className={styles.greetingsWrap} aria-label="Daftar ucapan tamu">
                  <p className={styles.greetingsCount}>{greetings.length} Ucapan &amp; Doa</p>

                  {greetings.length === 0 ? (
                    <div className={styles.emptyWishCard}>
                      Jadilah yang pertama menuliskan ucapan dan doa restu.
                    </div>
                  ) : (
                    <ul className={styles.greetingsList}>
                      {paginatedGreetings.map((item) => (
                        <li
                          key={item.id}
                          className={`${styles.wishCard} ${item.attendance && item.attendance !== "attending" ? styles.wishCardAbsent : ""}`}
                        >
                          <div className={styles.greetingTop}>
                            <strong className={styles.greetingAuthor}>{item.guest_name}</strong>
                            {item.attendance && (
                              <span
                                className={`${styles.attendanceTag} ${
                                  item.attendance !== "attending" ? styles.attendanceTagAbsent : ""
                                }`}
                              >
                                {item.attendance === "attending" ? "Hadir" : "Berhalangan"}
                              </span>
                            )}
                          </div>
                          {item.message && <p className={styles.greetingMessage}>{item.message}</p>}
                          <time className={styles.greetingDate} dateTime={item.created_at}>
                            {new Intl.DateTimeFormat("id-ID", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                              timeZone: "Asia/Jakarta",
                            }).format(new Date(item.created_at))}
                          </time>
                        </li>
                      ))}
                    </ul>
                  )}

                  {totalGreetingPages > 1 && (
                    <nav className={styles.paginationRow} aria-label="Navigasi halaman ucapan">
                      <button
                        type="button"
                        className={styles.pageBtn}
                        disabled={currentGreetingsPage <= 1}
                        onClick={() => setGreetingsPage((p) => Math.max(1, p - 1))}
                        aria-label="Halaman ucapan sebelumnya"
                      >
                        <BugisIcon name="chevronLeft" size={16} />
                      </button>
                      {Array.from({ length: totalGreetingPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          className={`${styles.pageBtn} ${pageNum === currentGreetingsPage ? styles.pageBtnActive : ""}`}
                          onClick={() => setGreetingsPage(pageNum)}
                          aria-current={pageNum === currentGreetingsPage ? "page" : undefined}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={styles.pageBtn}
                        disabled={currentGreetingsPage >= totalGreetingPages}
                        onClick={() => setGreetingsPage((p) => Math.min(totalGreetingPages, p + 1))}
                        aria-label="Halaman ucapan berikutnya"
                      >
                        <BugisIcon name="chevronRight" size={16} />
                      </button>
                    </nav>
                  )}
                </div>
              </div>
            </section>

            {/* 9. PENUTUP (ROYAL ARCHED CLOSING PLAQUE + PHINISI + WATERCOLOR FLORAL CUSHION) */}
            <footer className={styles.footer} id="penutup">
              <Image src={rbAsset("woodlandLeft")} alt="" width={501} height={627} className={styles.bgWoodlandLeft} aria-hidden="true" data-photo-exclude="true" />
              <Image src={rbAsset("woodlandRight")} alt="" width={536} height={630} className={styles.bgWoodlandRight} aria-hidden="true" data-photo-exclude="true" />

              <div className={styles.footerInner}>
                <Reveal>
                  <BugisSaorajaFrame variant="plaque" className={styles.closingPlaque}>
                    <BugisTimpaCrest tone="dark" compact />
                    <p className={styles.footerClosingText}>{invitation.closing_text}</p>
                    {invitation.closing_greeting && (
                      <p className={styles.footerGreeting}>{invitation.closing_greeting}</p>
                    )}

                    <div className={styles.footerMonogram} aria-hidden="true">
                      <span className={styles.monogramSeal}>
                        {invitation.bride_short_name.charAt(0)} &amp; {invitation.groom_short_name.charAt(0)}
                      </span>
                    </div>

                    <h2 className={styles.footerCouple}>{coupleNames}</h2>
                  </BugisSaorajaFrame>

                  <Image
                    src={rbAsset("phinisiShip")}
                    alt=""
                    width={1024}
                    height={730}
                    className={styles.footerPhinisi}
                    aria-hidden="true"
                    data-photo-exclude="true"
                  />

                  <div className={styles.footerBrand}>
                    <span>Digital Invitation by</span>
                    <Image
                      src={BRAND.logoPath}
                      alt={BRAND.name}
                      width={220}
                      height={80}
                      className={styles.footerBrandImg}
                      data-photo-exclude="true"
                    />
                  </div>
                </Reveal>
              </div>

              <Image
                src={rbAsset("floralBottomCushion")}
                alt=""
                width={1376}
                height={605}
                className={styles.footerBottomFloral}
                aria-hidden="true"
                data-photo-exclude="true"
              />
            </footer>
          </main>
        </div>
      </div>

      {/* COMPACT EMERALD-GOLD CORNER UTILITY CONTROLS & SINGLE BOTTOM DOCK */}
      {ready && (
        <>
          <div className={styles.utilityControls}>
            {musicPath && (
              <button
                type="button"
                className={`${styles.utilityIconBtn} ${playing ? styles.utilityIconBtnActive : ""}`}
                onClick={toggleMusic}
                aria-label={playing ? "Matikan musik latar" : "Putar musik latar"}
                aria-pressed={playing}
                title={playing ? "Musik aktif" : "Putar musik"}
              >
                <BugisIcon name={playing ? "music" : "muted"} size={18} />
                {playing && <span className={styles.utilityActiveDot} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              className={`${styles.utilityIconBtn} ${autoScrolling ? styles.utilityIconBtnActive : ""}`}
              onClick={() => setAutoScrolling((prev) => !prev)}
              aria-label={autoScrolling ? "Hentikan gulir otomatis" : "Aktifkan gulir otomatis"}
              aria-pressed={autoScrolling}
              title={autoScrolling ? "Hentikan gulir otomatis" : "Gulir otomatis"}
            >
              <BugisIcon name={autoScrolling ? "pause" : "arrowDown"} size={18} />
              {autoScrolling && <span className={styles.utilityActiveDot} aria-hidden="true" />}
            </button>
          </div>

          <nav className={styles.bottomNav} aria-label="Navigasi undangan">
            {visibleNavItems.map(({ id, label, icon }) => (
              <a
                key={id}
                href={`#${id}`}
                className={`${styles.navItem} ${activeSection === id ? styles.navItemActive : ""}`}
                aria-current={activeSection === id ? "location" : undefined}
              >
                <BugisIcon name={icon} size={17} />
                <span>{label}</span>
              </a>
            ))}
          </nav>
        </>
      )}

      {/* ACCESSIBLE GALLERY LIGHTBOX */}
      {lightboxIndex !== null && galleryPaths[lightboxIndex] && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto galeri"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={() => setLightboxIndex(null)}
            aria-label="Tutup pratinjau foto"
          >
            <BugisIcon name="close" size={20} />
          </button>
          {galleryPaths.length > 1 && (
            <>
              <button
                type="button"
                className={`${styles.lightboxNavBtn} ${styles.lightboxPrev}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex - 1 + galleryPaths.length) % galleryPaths.length);
                }}
                aria-label="Foto sebelumnya"
              >
                <BugisIcon name="chevronLeft" size={20} />
              </button>
              <button
                type="button"
                className={`${styles.lightboxNavBtn} ${styles.lightboxNext}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % galleryPaths.length);
                }}
                aria-label="Foto berikutnya"
              >
                <BugisIcon name="chevronRight" size={20} />
              </button>
            </>
          )}
          <div className={styles.lightboxInner} onClick={(e) => e.stopPropagation()}>
            <Image
              src={galleryPaths[lightboxIndex]}
              alt={`Momen ${coupleNames} ${lightboxIndex + 1}`}
              fill
              sizes="94vw"
              style={{ objectFit: "contain" }}
              data-photo-exclude="true"
            />
          </div>
          <span className={styles.lightboxCounter}>
            {lightboxIndex + 1} / {galleryPaths.length}
          </span>
        </div>
      )}
    </div>
  );
}
