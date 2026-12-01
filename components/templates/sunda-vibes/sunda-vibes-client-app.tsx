"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { getCeremonyStartsAt } from "@/lib/invitation-display";
import { resolveMediaUrl } from "@/lib/media";
import type { Greeting, Invitation } from "@/lib/types";
import styles from "./sunda-vibes.module.css";
import { SundaIcon } from "./sunda-icons";

const HERO_CONTENT_REVEAL_SECONDS = 7;
const HERO_SCROLL_UNLOCK_SECONDS = 9.5;
const HERO_SCROLL_UNLOCK_FALLBACK_MS = 12500;

const NAV_ITEMS = [
  { id: "pembuka", label: "Sampul" },
  { id: "mempelai", label: "Mempelai" },
  { id: "acara", label: "Acara" },
  { id: "kisah", label: "Kisah" },
  { id: "galeri", label: "Galeri" },
  { id: "hadiah", label: "Tanda Kasih" },
  { id: "ucapan", label: "Doa & Ucapan" },
] as const;

function normalizeInstagramHandle(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@+/, "").replace(/\/+$/, "");
}

type Props = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
  coupleNames: string;
  coverPath: string;
  profilePath: string;
  bridePhotoPath: string;
  groomPhotoPath: string;
  galleryPaths: string[];
  storyImagePath: string;
  musicPath: string;
  calendarUrl: string;
  themeClassName?: string;
};

function formatEventDate(value: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${value}T12:00:00+07:00`));
  } catch {
    return "Sabtu, 12 Desember 2026";
  }
}

function formatRelativeTime(dateString: string) {
  try {
    const diff = Date.now() - new Date(dateString).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "Baru saja";
    if (minutes < 60) return `${minutes} menit yang lalu`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} jam yang lalu`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} hari yang lalu`;
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(dateString));
  } catch {
    return "";
  }
}

export function SundaVibesClientApp({
  invitation,
  greetings: initialGreetings,
  guestName,
  initiallyOpened = false,
  coupleNames,
  coverPath,
  profilePath,
  bridePhotoPath,
  groomPhotoPath,
  galleryPaths,
  storyImagePath,
  musicPath,
  calendarUrl,
  themeClassName = "",
}: Props) {
  const [opened, setOpened] = useState(initiallyOpened);
  const [isClosingCover, setIsClosingCover] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState("pembuka");
  const [heroContentVisible, setHeroContentVisible] = useState(initiallyOpened);
  const [openingCompleted, setOpeningCompleted] = useState(initiallyOpened);
  const experienceRef = useRef<HTMLDivElement>(null);
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const ready = opened && openingCompleted;

  // Greetings & RSVP state
  const [greetings, setGreetings] = useState<Greeting[]>(initialGreetings);
  const [rsvpName, setRsvpName] = useState(guestName || "");
  const [rsvpAttendance, setRsvpAttendance] = useState<"attending" | "not_attending">("attending");
  const [rsvpGuestCount, setRsvpGuestCount] = useState(1);
  const [rsvpMessage, setRsvpMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const displayGuestName = guestName || "Tamu Undangan";

  const overrides = (invitation.theme_overrides ?? {}) as Record<string, unknown>;
  const isSundaDemo = invitation.slug === "sunda-vibes";
  const isGroomFirst = overrides.name_order === "groom-first";
  const isUltraSlow = overrides.animation_pace === "ultra-slow";
  const hideCoverPhoto = Boolean(overrides.hide_cover_photo);
  const borderlessCouplePhotos = Boolean(overrides.borderless_couple_photos);
  const hideGallery = Boolean(overrides.hide_gallery) || galleryPaths.length === 0;
  const hideDresscode = Boolean(overrides.hide_dresscode);
  const youtubeLiveUrl = typeof overrides.youtube_live_url === "string" ? overrides.youtube_live_url.trim() : "";
  const hideLiveStream = Boolean(overrides.hide_live_stream) || (!isSundaDemo && !youtubeLiveUrl);
  const brideInstagram =
    normalizeInstagramHandle(overrides.bride_instagram) ||
    (isSundaDemo ? `${invitation.bride_short_name.toLowerCase()}maharani` : "");
  const groomInstagram =
    normalizeInstagramHandle(overrides.groom_instagram) ||
    (isSundaDemo ? `${invitation.groom_short_name.toLowerCase()}satria` : "");
  const receptionMapsUrl =
    (typeof overrides.reception_maps_url === "string" && overrides.reception_maps_url.trim()) ||
    invitation.maps_url;
  const closingFamilies =
    typeof overrides.closing_families === "string"
      ? overrides.closing_families.trim()
      : isSundaDemo
        ? "Keluarga Besar Bpk. Bambang Wijaya & Bpk. Hendra Kusuma"
        : "";
  const closingPrayer =
    typeof overrides.closing_prayer === "string" ? overrides.closing_prayer.trim() : "";
  const hideGift = Boolean(overrides.hide_gift_section || overrides.hide_gift);

  const firstShortName = isGroomFirst ? invitation.groom_short_name : invitation.bride_short_name;
  const secondShortName = isGroomFirst ? invitation.bride_short_name : invitation.groom_short_name;

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (item.id === "galeri" && hideGallery) return false;
        if (item.id === "hadiah" && hideGift) return false;
        return true;
      }),
    [hideGallery, hideGift],
  );

  // Lock hero section height on mobile & in-app WebViews so collapsing URL bars
  // during scroll never trigger an abrupt object-fit: cover zoom/jump glitch.
  useEffect(() => {
    const root = experienceRef.current;
    if (!root) return;

    let lockedWidth = 0;
    const syncHeroHeight = () => {
      const isMobileViewport =
        window.innerWidth <= 540 || window.matchMedia("(pointer: coarse)").matches;
      if (!isMobileViewport) {
        root.style.removeProperty("--sv-hero-height");
        lockedWidth = 0;
        return;
      }
      if (Math.abs(window.innerWidth - lockedWidth) > 2) {
        lockedWidth = window.innerWidth;
        root.style.setProperty("--sv-hero-height", `${window.innerHeight}px`);
      }
    };

    syncHeroHeight();
    window.addEventListener("resize", syncHeroHeight, { passive: true });
    window.addEventListener("orientationchange", syncHeroHeight, { passive: true });
    return () => {
      window.removeEventListener("resize", syncHeroHeight);
      window.removeEventListener("orientationchange", syncHeroHeight);
    };
  }, []);

  // Ensure iOS Safari recognizes inline muted attributes directly on the DOM node
  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "true");
  }, []);

  // Follow media time so names emerge at 7s and scroll stays locked until opening video settles (~9.5s-10s).
  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video || !opened) return;

    if (initiallyOpened) {
      const seekToFinalFrame = () => {
        if (Number.isFinite(video.duration) && video.duration > 0.1) {
          video.currentTime = Math.max(0, video.duration - 0.05);
        }
        video.pause();
        setHeroContentVisible(true);
        setOpeningCompleted(true);
      };
      if (video.readyState >= 1) {
        seekToFinalFrame();
      } else {
        video.addEventListener("loadedmetadata", seekToFinalFrame, { once: true });
      }
      return () => {
        video.removeEventListener("loadedmetadata", seekToFinalFrame);
      };
    }

    let frameId: number | undefined;
    const unlockOpening = () => {
      setHeroContentVisible(true);
      setOpeningCompleted(true);
    };
    const checkProgress = () => {
      if (video.currentTime >= HERO_CONTENT_REVEAL_SECONDS) {
        setHeroContentVisible(true);
      }
      if (
        video.ended ||
        video.currentTime >= HERO_SCROLL_UNLOCK_SECONDS ||
        (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime >= video.duration - 0.15)
      ) {
        unlockOpening();
        return true;
      }
      return false;
    };
    const watchPlayback = () => {
      if (checkProgress()) return;
      if (video.requestVideoFrameCallback) {
        frameId = video.requestVideoFrameCallback(watchPlayback);
      }
    };
    const handleEnded = () => {
      unlockOpening();
      video.pause();
    };
    const handleCanPlay = () => {
      if (video.paused && !video.ended) {
        video.muted = true;
        video.play().catch(() => {});
      }
    };

    video.addEventListener("timeupdate", checkProgress);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("error", unlockOpening);
    video.addEventListener("canplay", handleCanPlay);
    watchPlayback();

    // Failsafe timeout so a slow network or blocked autoplay never traps the guest
    let fallbackTimer: number | undefined = window.setTimeout(
      unlockOpening,
      HERO_SCROLL_UNLOCK_FALLBACK_MS,
    );

    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(unlockOpening, 0);
    } else if (video.paused && !video.ended) {
      video.muted = true;
      video.play().catch(() => unlockOpening());
    }

    return () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      video.removeEventListener("timeupdate", checkProgress);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("error", unlockOpening);
      video.removeEventListener("canplay", handleCanPlay);
      if (frameId !== undefined && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(frameId);
      }
    };
  }, [opened, initiallyOpened]);

  function handleHeroTimeUpdate() {
    const video = heroVideoRef.current;
    if (!video) return;
    if (video.currentTime >= HERO_CONTENT_REVEAL_SECONDS) {
      setHeroContentVisible(true);
    }
    if (
      video.ended ||
      video.currentTime >= HERO_SCROLL_UNLOCK_SECONDS ||
      (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime >= video.duration - 0.15)
    ) {
      setOpeningCompleted(true);
    }
  }

  // Restore wishes saved locally across page refreshes
  useEffect(() => {
    const restoreTimer = window.setTimeout(() => {
    try {
      const stored = localStorage.getItem(`sunda_vibes_wishes_${invitation.id}`);
      if (stored) {
        const parsed = JSON.parse(stored) as Greeting[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setGreetings((prev) => {
            const map = new Map<string, Greeting>();
            prev.forEach((g) => map.set(g.id || g.message, g));
            parsed.forEach((g) => {
              if (!map.has(g.id || g.message)) {
                map.set(g.id || g.message, g);
              }
            });
            return Array.from(map.values());
          });
        }
      }
    } catch {}
    }, 0);
    return () => window.clearTimeout(restoreTimer);
  }, [invitation.id]);

  // Live countdown timer
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const startsAt = getCeremonyStartsAt(invitation);
    function calculateCountdown() {
      const target = new Date(startsAt).getTime();
      const now = new Date().getTime();
      const diff = Math.max(0, target - now);

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds });
    }

    calculateCountdown();
    const interval = setInterval(calculateCountdown, 1000);
    return () => clearInterval(interval);
  }, [invitation]);

  // Lock page scroll while cover is closed OR opening video is still playing (like Majestic Minang)
  useEffect(() => {
    if (ready) {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      return;
    }
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });

    const blockWheelOrTouch = (e: Event) => {
      if (opened && !openingCompleted) {
        e.preventDefault();
      }
    };
    window.addEventListener("wheel", blockWheelOrTouch, { passive: false });
    window.addEventListener("touchmove", blockWheelOrTouch, { passive: false });

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener("wheel", blockWheelOrTouch);
      window.removeEventListener("touchmove", blockWheelOrTouch);
    };
  }, [ready, opened, openingCompleted]);

  // ----------------------------------------------------
  // TWO-WAY SCROLL OBSERVER (ANIMATES BOTH DOWN & UP)
  // ----------------------------------------------------
  useEffect(() => {
    if (!opened) return;

    const timer = setTimeout(() => {
      const elements = document.querySelectorAll(
        `.${styles.svReveal}, .${styles.svRevealLeft}, .${styles.svRevealRight}, .${styles.svRevealScale}`
      );
      if (!elements.length) return;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add(styles.svInView);
            } else {
              // Element leaves viewport either scrolling down or up -> reset so it replays!
              entry.target.classList.remove(styles.svInView);
            }
          });
        },
        {
          threshold: isUltraSlow ? 0.06 : 0.12,
          rootMargin: isUltraSlow ? "0px 0px -12px 0px" : "0px 0px -40px 0px",
        }
      );

      elements.forEach((el) => observer.observe(el));

      return () => observer.disconnect();
    }, 120);

    return () => clearTimeout(timer);
  }, [opened, isUltraSlow]);

  // Scrollspy for floating bottom navigation
  useEffect(() => {
    if (!opened) return;
    const sections = visibleNavItems.map((item) => item.id);
    const handleScroll = () => {
      const scrollPos = window.scrollY + 250;
      for (const sectionId of sections) {
        const el = document.getElementById(sectionId);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPos >= top && scrollPos < top + height) {
            setActiveSection(sectionId);
            break;
          }
        }
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [opened, visibleNavItems]);

  function openInvitation() {
    if (opened || isClosingCover) return;

    // Start from the tap gesture for inline playback on mobile browsers.
    if (heroVideoRef.current) {
      heroVideoRef.current.currentTime = 0;
      heroVideoRef.current.play().catch(() => {});
    }

    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current
        .play()
        .then(() => setPlaying(true))
        .catch(() => {});
    }

    setIsClosingCover(true);
    setTimeout(() => {
      setOpened(true);
      setIsClosingCover(false);
    }, isUltraSlow ? 1000 : 400);
  }

  function toggleMusic() {
    if (!audioRef.current) return;
    if (audioRef.current.paused) {
      audioRef.current.play().catch(() => setPlaying(false));
    } else {
      audioRef.current.pause();
    }
  }

  function copyToClipboard(text: string, key: string) {
    const markCopied = () => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    };

    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(markCopied)
        .catch(() => fallbackCopy(text, markCopied));
    } else {
      fallbackCopy(text, markCopied);
    }
  }

  function fallbackCopy(text: string, onSuccess: () => void) {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      onSuccess();
    } catch {
      onSuccess();
    }
  }

  async function handleSubmitRsvp(e: FormEvent) {
    e.preventDefault();
    const cleanName = rsvpName.trim();
    if (cleanName.length < 2) {
      setStatusMessage({
        type: "error",
        text: "Mohon tuliskan nama lengkap minimal 2 karakter.",
      });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);

    const cleanMessage = rsvpMessage.trim();
    const fallbackGreeting: Greeting = {
      id: "greeting-" + Date.now(),
      guest_name: cleanName,
      attendance: rsvpAttendance,
      message:
        cleanMessage ||
        `Selamat menempuh hidup baru, ${coupleNames}. Semoga menjadi keluarga yang penuh ketenangan, cinta, dan kasih sayang!`,
      created_at: new Date().toISOString(),
    };

    try {
      const res = await fetch("/api/guest-response", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId: invitation.id,
          guestName: cleanName,
          attendance: rsvpAttendance,
          guestCount: rsvpGuestCount,
          message: cleanMessage,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.greeting) {
          const greetingToAdd = data.greeting as Greeting;
          setGreetings((prev) => {
            const next = [greetingToAdd, ...prev.filter((g) => g.id !== greetingToAdd.id)];
            try {
              localStorage.setItem(
                `sunda_vibes_wishes_${invitation.id}`,
                JSON.stringify(next.slice(0, 50)),
              );
            } catch {}
            return next;
          });
        }
        setStatusMessage({
          type: "success",
          text:
            typeof data.message === "string" && data.message.trim()
              ? data.message
              : "Terima kasih! Doa restu dan konfirmasi kehadiran Anda telah diterima.",
        });
        setRsvpMessage("");
      } else if (isSundaDemo && res.status === 503) {
        setGreetings((prev) => {
          const next = [fallbackGreeting, ...prev];
          try {
            localStorage.setItem(
              `sunda_vibes_wishes_${invitation.id}`,
              JSON.stringify(next.slice(0, 50)),
            );
          } catch {}
          return next;
        });
        setStatusMessage({
          type: "success",
          text: "Terima kasih! Doa restu Anda telah dicatat pada mode demo.",
        });
        setRsvpMessage("");
      } else {
        setStatusMessage({
          type: "error",
          text:
            typeof data.message === "string" && data.message.trim()
              ? data.message
              : "Maaf, konfirmasi kehadiran belum berhasil dikirim. Silakan coba lagi.",
        });
      }
    } catch {
      if (isSundaDemo) {
        setGreetings((prev) => {
          const next = [fallbackGreeting, ...prev];
          try {
            localStorage.setItem(
              `sunda_vibes_wishes_${invitation.id}`,
              JSON.stringify(next.slice(0, 50)),
            );
          } catch {}
          return next;
        });
        setStatusMessage({
          type: "success",
          text: "Terima kasih! Doa restu Anda telah dicatat.",
        });
        setRsvpMessage("");
      } else {
        setStatusMessage({
          type: "error",
          text: "Koneksi terganggu. Mohon periksa jaringan Anda lalu kirim ulang.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function scrollToSection(id: string) {
    if (!ready) return;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }
  }

  const formattedDate = useMemo(
    () => formatEventDate(invitation.event_date || "2026-12-12"),
    [invitation.event_date]
  );

  return (
    <div
      ref={experienceRef}
      className={`${styles.experience} ${isUltraSlow ? styles.paceUltraSlow : ""} ${opened && !ready ? styles.scrollLocked : ""} ${themeClassName}`}
      style={{ "--sv-bg-image": `url("${resolveMediaUrl("/media/sunda-vibes/bg.webp")}")` } as React.CSSProperties}
    >
      {/* Background Audio */}
      <audio
        ref={audioRef}
        src={musicPath}
        loop
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />

      {/* ====================================================
          COVER SCREEN MODAL (BEFORE OPENING)
          ==================================================== */}
      {!opened && (
        <div className={`${styles.coverModal} ${isClosingCover ? styles.closing : ""}`}>
          <div className={`${styles.coverInner} ${hideCoverPhoto ? styles.coverInnerNoPhoto : ""}`}>
            {/* Top Siger Crown & Title */}
            <div>
              <div className={styles.coverSigerWrap}>
                <Image
                  src={resolveMediaUrl("/media/sunda-vibes/decor/siger.webp")}
                  alt="Siger Sunda"
                  width={90}
                  height={85}
                  priority
                  data-photo-exclude="true"
                  className={styles.coverSigerImg}
                />
              </div>
              <div className={styles.coverSubheader}>Undangan Pernikahan</div>
              <h1 className={styles.coverCoupleTitle}>
                {firstShortName} &amp; {secondShortName}
              </h1>
              <div className={styles.coverDateBadge}>{formattedDate}</div>
              {hideCoverPhoto && <div className={styles.coverNoPhotoDivider} aria-hidden="true" />}
            </div>

            {/* Arched Photo Frame (omitted cleanly when hide_cover_photo is enabled) */}
            {!hideCoverPhoto && coverPath && (
              <div className={styles.coverPhotoFrame} data-photo-slot="cover">
                <Image
                  src={coverPath}
                  alt={coupleNames}
                  fill
                  priority
                  className={styles.coverPhotoImg}
                />
              </div>
            )}

            {/* Guest Name & Open Button */}
            <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div className={styles.coverGuestCard}>
                <div className={styles.coverGuestLabel}>Kepada Yth. Bapak/Ibu/Saudara/i:</div>
                <div className={styles.coverGuestName}>{displayGuestName}</div>
              </div>

              <button
                type="button"
                onClick={openInvitation}
                className={styles.btnOpenInvitation}
                id="btn-open-invitation"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0l-9.75 6.75L2.25 6.75" />
                </svg>
                <span>Buka Undangan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MAIN INVITATION CONTENT (MOBILE FRAME 480PX)
          ==================================================== */}
      <div className={styles.containerMobile}>
        {/* SECTION 1: OPENING VIDEO (10 SECONDS, NO LOOP) */}
        <section id="pembuka" className={styles.heroVideoSection}>
          <video
            ref={heroVideoRef}
            className={styles.heroVideo}
            poster={
              hideCoverPhoto
                ? resolveMediaUrl("/media/sunda-vibes/bg.webp")
                : profilePath || coverPath || resolveMediaUrl("/media/sunda-vibes/bg.webp")
            }
            muted
            playsInline
            preload="auto"
            onTimeUpdate={handleHeroTimeUpdate}
            onEnded={() => {
              setHeroContentVisible(true);
              setOpeningCompleted(true);
            }}
            onError={() => {
              setHeroContentVisible(true);
              setOpeningCompleted(true);
            }}
            tabIndex={-1}
            aria-hidden="true"
          >
            <source
              src={resolveMediaUrl(
                typeof invitation.theme_overrides?.opening_video_path === "string" &&
                  invitation.theme_overrides.opening_video_path.trim()
                  ? invitation.theme_overrides.opening_video_path.trim()
                  : "/media/sunda-vibes/Opening Sunda Vibes v4.1 - Web 720p.mp4",
              )}
              type="video/mp4"
              onError={() => {
                setHeroContentVisible(true);
                setOpeningCompleted(true);
              }}
            />
          </video>

          <div
            className={[
              styles.heroVideoContent,
              opened && heroContentVisible ? styles.heroVideoContentVisible : "",
            ].join(" ")}
            aria-hidden={!opened || !heroContentVisible}
          >
            <p className={styles.heroTagline}>UNDANGAN PERNIKAHAN</p>
            <h1 className={styles.heroCoupleName}>
              <span>{firstShortName}</span>
              <span className={styles.heroAmpersand}>&amp;</span>
              <span>{secondShortName}</span>
            </h1>
            <p className={styles.heroDate}>{formattedDate}</p>

            <button
              type="button"
              className={[
                styles.heroScrollCue,
                ready ? styles.heroScrollCueVisible : "",
              ].join(" ")}
              onClick={() => scrollToSection("ayat-suci")}
              tabIndex={ready ? 0 : -1}
              aria-hidden={!ready}
              aria-label="Gulir ke bagian pembuka undangan"
            >
              <span>Gulir ke bawah</span>
              <svg width="18" height="22" viewBox="0 0 18 22" fill="none" aria-hidden="true">
                <path d="M9 2v16M3.5 12.5 9 18l5.5-5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </section>

        {/* SECTION 2: AYAT SUCI / QUOTE */}
        <section id="ayat-suci" className={styles.quoteSection}>
          <div className={`${styles.svReveal} ${styles.quoteCard}`}>
            <Image
              src={resolveMediaUrl("/media/sunda-vibes/decor/siger.webp")}
              alt="Siger Sunda"
              width={50}
              height={47}
              data-photo-exclude="true"
              className={`${styles.quoteSiger} ${isUltraSlow ? `${styles.svRevealScale} ${styles.svSlowD1}` : ""}`}
            />

            <div className={`${styles.bismillahText} ${isUltraSlow ? `${styles.svReveal} ${styles.svSlowD2}` : ""}`}>
              Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.
            </div>

            <p className={`${styles.quoteContent} ${isUltraSlow ? `${styles.svReveal} ${styles.svSlowD3}` : ""}`}>
              &ldquo;{invitation.quote_text ||
                "Di antara tanda-tanda (kebesaran)-Nya ialah bahwa Dia menciptakan pasangan-pasangan untukmu dari jenismu sendiri agar kamu merasa tenteram kepadanya. Dia menjadikan di antaramu rasa cinta dan kasih sayang. Sesungguhnya pada yang demikian itu benar-benar terdapat tanda-tanda bagi kaum yang berpikir."}&rdquo;
            </p>

            <div className={`${styles.quoteSurah} ${isUltraSlow ? `${styles.svReveal} ${styles.svSlowD4}` : ""}`}>
              {invitation.quote_source || "QS. Ar-Rum : 21"}
            </div>
          </div>
        </section>

        {/* SECTION 3: THE COUPLE (MEMPELAI) */}
        <section id="mempelai" className={styles.coupleSection}>
          <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
            Mempelai
          </h2>
          <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
            Kedua Calon Pengantin
          </div>

          {(() => {
            const brideProfile = {
              slot: "bride_photo" as const,
              role: "Pengantin Wanita",
              fullName: invitation.bride_name,
              parents: invitation.bride_parents || "Putri Pertama dari Bapak Bambang Wijaya & Ibu Siti Aminah",
              photoPath: bridePhotoPath,
              instagram: brideInstagram,
            };
            const groomProfile = {
              slot: "groom_photo" as const,
              role: "Pengantin Pria",
              fullName: invitation.groom_name,
              parents: invitation.groom_parents || "Putra Kedua dari Bapak Hendra Kusuma & Ibu Dewi Lestari",
              photoPath: groomPhotoPath,
              instagram: groomInstagram,
            };
            const orderedProfiles = isGroomFirst
              ? [groomProfile, brideProfile]
              : [brideProfile, groomProfile];

            return orderedProfiles.map((person, index) => (
              <div key={person.slot}>
                {index === 1 && (
                  <div className={`${styles.svRevealScale} ${styles.coupleAmpersand}`}>&amp;</div>
                )}
                <div
                  className={`${index === 0 ? styles.svRevealLeft : styles.svRevealRight} ${styles.coupleCard} ${
                    borderlessCouplePhotos ? styles.coupleCardBorderless : ""
                  }`}
                >
                  {borderlessCouplePhotos ? (
                    <div
                      className={`${styles.coupleAvatarWrap} ${isUltraSlow ? `${styles.svRevealScale} ${styles.svSlowD2}` : ""}`}
                      data-photo-slot={person.slot}
                    >
                      <Image
                        src={person.photoPath}
                        alt={person.fullName}
                        width={460}
                        height={740}
                        unoptimized
                        className={styles.coupleAvatarImg}
                      />
                    </div>
                  ) : (
                    <div className={styles.couplePhotoFrame} data-photo-slot={person.slot}>
                      <Image
                        src={person.photoPath}
                        alt={person.fullName}
                        fill
                        className={styles.couplePhotoImg}
                      />
                    </div>
                  )}
                  <div className={`${styles.coupleRole} ${isUltraSlow ? `${styles.svReveal} ${styles.svSlowD2}` : ""}`}>{person.role}</div>
                  <h3 className={`${styles.coupleFullName} ${isUltraSlow ? `${styles.svReveal} ${styles.svSlowD3}` : ""}`}>{person.fullName}</h3>
                  <p className={`${styles.coupleParents} ${isUltraSlow ? `${styles.svReveal} ${styles.svSlowD4}` : ""}`}>{person.parents}</p>
                  {person.instagram && (
                    <a
                      href={`https://instagram.com/${person.instagram}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.coupleIgPill}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                      </svg>
                      <span>@{person.instagram}</span>
                    </a>
                  )}
                </div>
              </div>
            ));
          })()}
        </section>

        {/* SECTION 4: ACARA PERNIKAHAN */}
        <section id="acara" className={styles.eventsSection}>
          <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
            Waktu &amp; Tempat
          </h2>
          <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
            Rangkaian Acara
          </div>

          <p className={`${styles.svReveal} ${styles.introSalam}`}>
            {invitation.opening_text ||
              "Dengan memohon rahmat dan rida Allah SWT, kami bermaksud mengundang Bapak/Ibu/Saudara/i untuk menghadiri pernikahan putra-putri kami:"}
          </p>

          {/* Akad Nikah Card */}
          <div className={`${isUltraSlow ? styles.svRevealLeft : styles.svReveal} ${styles.eventCard}`}>
            <h3 className={styles.eventTitle}>Akad Nikah</h3>
            <div className={styles.eventDateBadge}>{formattedDate}</div>
            <div className={styles.eventTimeText}>
              Pukul: {invitation.ceremony_time || "08.00 WIB - Selesai"}
            </div>

            <div className={styles.eventVenueDivider}></div>

            <div className={styles.eventVenueLabel}>Lokasi Acara</div>
            <div className={styles.eventVenueName}>{invitation.venue_name}</div>
            <div className={styles.eventVenueAddress}>{invitation.venue_address}</div>

            {invitation.maps_url && (
              <a
                href={invitation.maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnMap}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                <span>Petunjuk Lokasi (Google Maps)</span>
              </a>
            )}
          </div>

          {/* Resepsi Card */}
          <div className={`${isUltraSlow ? styles.svRevealRight : styles.svReveal} ${styles.eventCard}`}>
            <h3 className={styles.eventTitle}>Resepsi Pernikahan</h3>
            <div className={styles.eventDateBadge}>{formattedDate}</div>
            <div className={styles.eventTimeText}>
              Pukul: {invitation.reception_time || "11.00 WIB - Selesai"}
            </div>

            <div className={styles.eventVenueDivider}></div>

            <div className={styles.eventVenueLabel}>Lokasi Acara</div>
            <div className={styles.eventVenueName}>{invitation.venue_name}</div>
            <div className={styles.eventVenueAddress}>{invitation.venue_address}</div>

            {receptionMapsUrl && (
              <a
                href={receptionMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnMap}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                <span>Petunjuk Lokasi (Google Maps)</span>
              </a>
            )}
          </div>

          {/* Dress Code & Catatan */}
          {!hideDresscode && (
            <div className={`${styles.svReveal} ${styles.dressCodeCard}`}>
              <div className={styles.dressCodeTitle}>Ketentuan Busana</div>
              <p className={styles.dressCodeDesc}>
                Dengan hormat, kami mengundang para tamu untuk mengenakan busana bernuansa warna bumi:
              </p>
              <div className={styles.dressCodePalette}>
                <div className={styles.colorSwatch} style={{ backgroundColor: "#A87B57" }} title="Perunggu Hangat"></div>
                <div className={styles.colorSwatch} style={{ backgroundColor: "#C19C8E" }} title="Cokelat Mawar"></div>
                <div className={styles.colorSwatch} style={{ backgroundColor: "#E3CEBE" }} title="Krem Keemasan"></div>
                <div className={styles.colorSwatch} style={{ backgroundColor: "#85937D" }} title="Hijau Zaitun"></div>
              </div>
              <p className={styles.dressCodeDesc} style={{ marginTop: "0.8rem", fontSize: "0.72rem" }}>
                Mohon tetap menjaga kesehatan dan ketertiban selama acara berlangsung.
              </p>
            </div>
          )}
        </section>

        {/* SECTION 5: COUNTDOWN & GOOGLE CALENDAR */}
        <section className={styles.countdownSection}>
          <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
            Menghitung Hari
          </h2>
          <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
            Menuju Hari Bahagia
          </div>

          <div className={`${isUltraSlow ? `${styles.svRevealScale} ${styles.svSlowD2}` : styles.svReveal} ${styles.countdownGrid}`}>
            <div className={styles.countdownBox}>
              <div className={styles.countdownNumber}>{timeLeft.days}</div>
              <div className={styles.countdownLabel}>Hari</div>
            </div>
            <div className={styles.countdownBox}>
              <div className={styles.countdownNumber}>{timeLeft.hours}</div>
              <div className={styles.countdownLabel}>Jam</div>
            </div>
            <div className={styles.countdownBox}>
              <div className={styles.countdownNumber}>{timeLeft.minutes}</div>
              <div className={styles.countdownLabel}>Menit</div>
            </div>
            <div className={styles.countdownBox}>
              <div className={styles.countdownNumber}>{timeLeft.seconds}</div>
              <div className={styles.countdownLabel}>Detik</div>
            </div>
          </div>

          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.svReveal} ${styles.btnCalendar}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
            <span>Simpan ke Kalender Google</span>
          </a>

          {/* Siaran Langsung card (hanya tampil bila tersedia atau pada demo) */}
          {!hideLiveStream && (
            <div className={`${styles.svReveal} ${styles.streamingCard}`}>
              <div className={styles.streamingTitle}>Siaran Langsung</div>
              <p className={styles.streamingDesc}>
                Bagi keluarga dan sahabat yang belum dapat hadir, silakan menyaksikan momen bahagia kami melalui siaran langsung berikut:
              </p>
              <a
                href={youtubeLiveUrl || "https://youtube.com"}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnLive}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
                </svg>
                <span>Tonton Siaran Langsung</span>
              </a>
            </div>
          )}
        </section>

        {/* SECTION 6: KISAH CINTA (LOVE STORY) */}
        <section id="kisah" className={styles.storySection}>
          <div style={{ textAlign: "center" }}>
            <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
              Kisah Cinta Kami
            </h2>
            <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
              Perjalanan Bersama
            </div>
          </div>

          <div className={styles.storyTimeline}>
            {invitation.story && invitation.story.length > 0 ? (
              invitation.story.map((st, i) => (
                <div
                  key={i}
                  className={`${
                    isUltraSlow
                      ? i % 2 === 0
                        ? styles.svRevealLeft
                        : styles.svRevealRight
                      : styles.svReveal
                  } ${styles.storyCard}`}
                >
                  <div className={styles.storyNodeDot}></div>
                  <div className={styles.storyYearBadge}>{st.year}</div>
                  <h3 className={styles.storyTitle}>{st.title}</h3>
                  <p className={styles.storyText}>{st.text}</p>
                </div>
              ))
            ) : (
              <>
                <div className={`${styles.svReveal} ${styles.storyCard}`}>
                  <div className={styles.storyNodeDot}></div>
                  <div className={styles.storyYearBadge}>2021</div>
                  <h3 className={styles.storyTitle}>Pertemuan Pertama</h3>
                  <p className={styles.storyText}>
                    Berawal dari pertemuan sederhana, kami saling mengenal dan berbagi cerita hingga tumbuh rasa cinta yang tulus.
                  </p>
                </div>
                <div className={`${styles.svReveal} ${styles.storyCard}`}>
                  <div className={styles.storyNodeDot}></div>
                  <div className={styles.storyYearBadge}>2023</div>
                  <h3 className={styles.storyTitle}>Perjalanan Cinta</h3>
                  <p className={styles.storyText}>
                    Melalui berbagai cerita dan kebahagiaan bersama, kami menguatkan komitmen untuk saling mendampingi dalam setiap keadaan.
                  </p>
                </div>
                <div className={`${styles.svReveal} ${styles.storyCard}`}>
                  <div className={styles.storyNodeDot}></div>
                  <div className={styles.storyYearBadge}>2025</div>
                  <h3 className={styles.storyTitle}>Momen Lamaran</h3>
                  <p className={styles.storyText}>
                    Dengan restu kedua orang tua, kami memantapkan langkah untuk mengikat janji dalam acara lamaran yang khidmat.
                  </p>
                </div>
                <div className={`${styles.svReveal} ${styles.storyCard}`}>
                  <div className={styles.storyNodeDot}></div>
                  <div className={styles.storyYearBadge}>2026</div>
                  <h3 className={styles.storyTitle}>Menuju Halal</h3>
                  <p className={styles.storyText}>
                    Kini hari yang dinantikan telah tiba. Kami siap memulai kehidupan bersama dalam ikatan suci pernikahan.
                  </p>
                </div>
              </>
            )}
          </div>
        </section>

        {/* SECTION 7: GALERI FOTO & LIGHTBOX */}
        {!hideGallery && galleryPaths.length > 0 && (
          <section id="galeri" className={styles.gallerySection}>
            <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
              Galeri Kenangan
            </h2>
            <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
              Momen Bahagia
            </div>

            <div className={`${styles.svReveal} ${styles.galleryQuote}`}>
              &ldquo;Dalam setiap langkah dan waktu, selalu kamu.&rdquo;
            </div>

            <div className={`${styles.svReveal} ${styles.galleryGrid}`}>
              {galleryPaths.map((path, idx) => (
                <div
                  key={idx}
                  className={styles.galleryItem}
                  onClick={() => setLightboxIndex(idx)}
                >
                  <Image
                    src={path}
                    alt={`Galeri ${idx + 1}`}
                    fill
                    className={styles.galleryItemImg}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* LIGHTBOX MODAL */}
        {!hideGallery && lightboxIndex !== null && galleryPaths[lightboxIndex] && (
          <div
            className={styles.lightboxModal}
            onClick={() => setLightboxIndex(null)}
          >
            <button
              className={styles.lightboxCloseBtn}
              onClick={() => setLightboxIndex(null)}
              aria-label="Tutup Galeri"
            >
              ✕
            </button>

            {galleryPaths.length > 1 && (
              <>
                <button
                  className={`${styles.lightboxNavBtn} ${styles.prev}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev !== null ? (prev - 1 + galleryPaths.length) % galleryPaths.length : 0
                    );
                  }}
                  aria-label="Sebelumnya"
                >
                  ‹
                </button>
                <button
                  className={`${styles.lightboxNavBtn} ${styles.next}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev !== null ? (prev + 1) % galleryPaths.length : 0
                    );
                  }}
                  aria-label="Selanjutnya"
                >
                  ›
                </button>
              </>
            )}

            <div
              className={styles.lightboxImgWrap}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={galleryPaths[lightboxIndex]}
                alt={`Tampilan Galeri ${lightboxIndex + 1}`}
                className={styles.lightboxImg}
              />
            </div>
          </div>
        )}

        {/* SECTION 8: WEDDING GIFT (TANDA KASIH & AMPLOP DIGITAL) */}
        {(() => {
          const rawAccounts = invitation.gift_info?.accounts;
          const configuredAccounts =
            Array.isArray(rawAccounts) && rawAccounts.length > 0
              ? rawAccounts.filter((acc) => acc?.account_number)
              : invitation.gift_info?.account_number
                ? [
                    {
                      bank: invitation.gift_info.bank || "BCA",
                      account_number: invitation.gift_info.account_number,
                      account_name: invitation.gift_info.account_name || "",
                    },
                    ...(isSundaDemo
                      ? [
                          {
                            bank: "BANK MANDIRI",
                            account_number: "1320024981120",
                            account_name: "Dita Maharani Putri",
                          },
                        ]
                      : []),
                  ]
                : isSundaDemo
                  ? [
                      { bank: "BCA", account_number: "7125091428", account_name: "Fajar Sidik" },
                      { bank: "BANK MANDIRI", account_number: "1320024981120", account_name: "Dita Maharani Putri" },
                    ]
                  : [];
          const recipientName =
            typeof invitation.gift_info?.recipient_name === "string"
              ? invitation.gift_info.recipient_name.trim()
              : "";
          const shippingAddress =
            invitation.gift_info?.shipping_address !== undefined
              ? invitation.gift_info.shipping_address.trim()
              : isSundaDemo
                ? "Kediaman Mempelai Wanita, Jl. Cisurupan No. 28, RT 02 / RW 05, Cisurupan, Garut / Bandung. Penerima: Dita Maharani Putri (0812-3456-7890)."
                : "";
          const copyShippingText = recipientName
            ? `Penerima: ${recipientName}, Alamat: ${shippingAddress}`
            : shippingAddress;

          if (hideGift || (configuredAccounts.length === 0 && !shippingAddress)) {
            return null;
          }

          return (
            <section id="hadiah" className={styles.giftSection}>
              <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
                Hadiah Pernikahan
              </h2>
              <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
                Tanda Kasih
              </div>

              <p className={`${styles.svReveal} ${styles.giftIntro}`}>
                Tanpa mengurangi rasa hormat, bagi Bapak/Ibu/Saudara/i yang ingin memberikan tanda kasih kepada kedua mempelai, dapat melalui rekening berikut:
              </p>

              {configuredAccounts.map((acc, idx) => {
                const isBca = (acc.bank || "").toUpperCase() === "BCA";
                const copyId = `acct-${idx}`;
                return (
                  <div
                    key={`${acc.bank}-${acc.account_number}-${idx}`}
                    className={`${
                      isUltraSlow
                        ? idx % 2 === 0
                          ? styles.svRevealLeft
                          : styles.svRevealRight
                        : styles.svReveal
                    } ${styles.bankAtmCard}`}
                    style={idx % 2 === 1 ? { background: "linear-gradient(135deg, #7A5436 0%, #4D3320 100%)" } : undefined}
                  >
                    <div className={styles.bankHeaderRow}>
                      {isBca ? (
                        <Image
                          src={resolveMediaUrl("/media/sunda-vibes/decor/bca.webp")}
                          alt="BCA"
                          width={70}
                          height={26}
                          data-photo-exclude="true"
                          className={styles.bankLogoImg}
                        />
                      ) : (
                        <div style={{ fontFamily: "var(--font-sv-sans)", fontWeight: 700, fontSize: "1.1rem", letterSpacing: "0.08em" }}>
                          {(acc.bank || "BANK").toUpperCase()}
                        </div>
                      )}
                      <Image
                        src={resolveMediaUrl("/media/sunda-vibes/decor/chip-sim.webp")}
                        alt="Chip SIM"
                        width={36}
                        height={28}
                        data-photo-exclude="true"
                        className={styles.bankChipImg}
                      />
                    </div>

                    <div className={styles.bankNumberLabel}>Nomor Rekening {acc.bank || "Bank"}</div>
                    <div className={styles.bankAccountNumber}>{acc.account_number}</div>
                    {acc.account_name && (
                      <div className={styles.bankAccountHolder}>a.n. {acc.account_name}</div>
                    )}

                    <div>
                      <button
                        type="button"
                        className={styles.btnCopyAccount}
                        onClick={() => copyToClipboard(acc.account_number || "", copyId)}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                        <span>Salin Nomor Rekening</span>
                      </button>
                      {copiedKey === copyId && (
                        <span className={styles.copyToast}>Berhasil disalin!</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {shippingAddress && (
                <div className={`${styles.svReveal} ${styles.dressCodeCard}`} style={{ textAlign: "left" }}>
                  <div className={styles.giftPhysicalHeader}>
                    <span className={styles.giftPhysicalIcon} aria-hidden="true">
                      <SundaIcon name="hadiah" />
                    </span>
                    <div className={styles.dressCodeTitle} style={{ margin: 0 }}>
                      Kirim Kado Fisik
                    </div>
                  </div>
                  {recipientName && (
                    <div className={styles.giftRecipient}>Penerima: {recipientName}</div>
                  )}
                  <p className={styles.dressCodeDesc} style={{ marginBottom: "0.8rem" }}>
                    {isSundaDemo ? `Alamat Pengiriman: ${shippingAddress}` : shippingAddress}
                  </p>
                  <button
                    type="button"
                    className={styles.btnCopyAccount}
                    style={{ background: "var(--sv-bronze)", color: "#FFFFFF" }}
                    onClick={() => copyToClipboard(copyShippingText, "alamat-kado")}
                  >
                    <span>Salin Alamat Kado</span>
                  </button>
                  {copiedKey === "alamat-kado" && (
                    <span className={styles.copyToast}>Alamat berhasil disalin!</span>
                  )}
                </div>
              )}
            </section>
          );
        })()}

        {/* SECTION 9: RSVP & DOA UCAPAN */}
        <section id="ucapan" className={styles.wishesSection}>
          <h2 className={`${styles.svReveal} ${styles.sectionTitleScript}`}>
            Doa &amp; Ucapan
          </h2>
          <div className={`${styles.svReveal} ${styles.sectionSubtitle}`}>
            Doa Restu &amp; Konfirmasi
          </div>

          <div className={`${styles.svReveal} ${styles.wishesCard}`}>
            <form onSubmit={handleSubmitRsvp}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Nama Lengkap</label>
                <input
                  type="text"
                  value={rsvpName}
                  onChange={(e) => setRsvpName(e.target.value)}
                  placeholder="Tuliskan nama lengkap Anda..."
                  required
                  className={styles.formInput}
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Konfirmasi Kehadiran</label>
                <select
                  value={rsvpAttendance}
                  onChange={(e) =>
                    setRsvpAttendance(e.target.value as "attending" | "not_attending")
                  }
                  className={styles.formSelect}
                >
                  <option value="attending">Insya Allah Hadir</option>
                  <option value="not_attending">Maaf, Belum Bisa Hadir</option>
                </select>
              </div>

              {rsvpAttendance === "attending" && (
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Jumlah Tamu</label>
                  <select
                    value={rsvpGuestCount}
                    onChange={(e) => setRsvpGuestCount(Number(e.target.value))}
                    className={styles.formSelect}
                  >
                    <option value={1}>1 Orang</option>
                    <option value={2}>2 Orang</option>
                    <option value={3}>3 Orang</option>
                    <option value={4}>4 Orang</option>
                  </select>
                </div>
              )}

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Doa &amp; Ucapan untuk Mempelai</label>
                <textarea
                  value={rsvpMessage}
                  onChange={(e) => setRsvpMessage(e.target.value)}
                  placeholder="Tuliskan doa dan harapan terbaik untuk kedua mempelai..."
                  className={styles.formTextarea}
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={styles.btnSubmitWishes}
                id="btn-submit-rsvp"
              >
                <span>{submitting ? "Mengirim..." : "Kirim Doa & Konfirmasi"}</span>
              </button>

              {statusMessage && (
                <div
                  style={{
                    marginTop: "1rem",
                    padding: "0.75rem 1rem",
                    borderRadius: "14px",
                    fontSize: "0.8rem",
                    backgroundColor: statusMessage.type === "success" ? "#dcfce7" : "#fee2e2",
                    color: statusMessage.type === "success" ? "#166534" : "#991b1b",
                    textAlign: "center",
                  }}
                >
                  {statusMessage.text}
                </div>
              )}
            </form>

            {/* List of Wishes */}
            <div className={styles.wishesFeed}>
              {greetings.length === 0 ? (
                <div style={{ textAlign: "center", padding: "1.5rem", color: "var(--sv-muted)", fontSize: "0.82rem" }}>
                  Belum ada ucapan. Jadilah yang pertama mengirimkan doa restu!
                </div>
              ) : (
                greetings.map((item, idx) => (
                  <div key={item.id || idx} className={styles.wishItem}>
                    <div className={styles.wishHeader}>
                      <span className={styles.wishGuestName}>{item.guest_name}</span>
                      <span
                        className={`${styles.wishAttendanceBadge} ${
                          item.attendance === "attending"
                            ? styles.badgeAttending
                            : styles.badgeNotAttending
                        }`}
                      >
                        {item.attendance === "attending" ? "Hadir" : "Tidak Hadir"}
                      </span>
                    </div>
                    <p className={styles.wishMessage}>{item.message}</p>
                    {item.created_at && (
                      <div className={styles.wishTime}>
                        {formatRelativeTime(item.created_at)}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* SECTION 10: PENUTUP (HATUR NUHUN) */}
        <section className={styles.closingSection}>
          <Image
            src={resolveMediaUrl("/media/sunda-vibes/decor/siger.webp")}
            alt="Siger Sunda"
            width={80}
            height={75}
            data-photo-exclude="true"
            className={`${styles.svRevealScale} ${styles.closingSiger}`}
          />

          <h2 className={`${styles.svReveal} ${isUltraSlow ? styles.svSlowD1 : ""} ${styles.closingTitle}`}>
            Terima Kasih
          </h2>

          <p className={`${styles.svReveal} ${isUltraSlow ? styles.svSlowD2 : ""} ${styles.closingText}`}>
            {invitation.closing_text ||
              "Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu kepada kedua mempelai. Terima kasih atas perhatian dan doa baik yang diberikan."}
          </p>

          {closingPrayer && (
            <p className={`${styles.svReveal} ${isUltraSlow ? styles.svSlowD3 : ""} ${styles.closingPrayer}`}>
              &ldquo;{closingPrayer}&rdquo;
            </p>
          )}

          <div className={`${isUltraSlow ? `${styles.svRevealScale} ${styles.svSlowD3}` : styles.svReveal} ${styles.closingCoupleSign}`}>
            {firstShortName} &amp; {secondShortName}
          </div>

          {closingFamilies && (
            <div className={`${styles.svReveal} ${styles.closingFamilies}`}>
              {closingFamilies}
            </div>
          )}

          <div className={`${styles.svReveal} ${isUltraSlow ? styles.svSlowD4 : ""} ${styles.watermarkBrand}`}>
            <span className={styles.watermarkLabel}>Dibuat oleh</span>
            <a
              href={BRAND.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.watermarkLogoLink}
              aria-label={BRAND.name}
            >
              <Image
                src={BRAND.logoPath}
                alt={BRAND.name}
                width={380}
                height={140}
                data-photo-exclude="true"
                className={styles.watermarkLogoImg}
              />
            </a>
            <div className={styles.watermarkSocials}>
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.watermarkSocialBtn}
                title="Instagram InDif Digital"
                aria-label="Instagram InDif Digital"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              <a
                href={BRAND.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.watermarkSocialBtn}
                title="TikTok InDif Digital"
                aria-label="TikTok InDif Digital"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 3 15.68 6.34 6.34 0 0 0 9.34 22a6.33 6.33 0 0 0 6.34-6.32V8.75a8.28 8.28 0 0 0 4.81 1.52V6.8a4.84 4.84 0 0 1-.9-.11z" />
                </svg>
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* ====================================================
          FLOATING CONTROLS (MUSIC & BOTTOM NAVIGATION)
          ==================================================== */}
      {opened && (
        <>
          <button
            type="button"
            onClick={toggleMusic}
            className={styles.floatingAudioBtn}
            title={playing ? "Matikan musik" : "Nyalakan musik"}
            aria-label="Musik latar"
            aria-pressed={playing}
          >
            <SundaIcon name={playing ? "music" : "music-off"} />
            <span>Musik {playing ? "On" : "Off"}</span>
            <span className={styles.audioStatus} aria-hidden="true" />
          </button>

          {ready && (
            <nav className={styles.floatingBottomNav} aria-label="Navigasi Undangan">
              {visibleNavItems.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => scrollToSection(id)}
                  className={`${styles.navBtn} ${activeSection === id ? styles.active : ""}`}
                  title={label}
                  aria-label={label}
                  aria-current={activeSection === id ? "location" : undefined}
                >
                  <SundaIcon name={id} />
                </button>
              ))}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
