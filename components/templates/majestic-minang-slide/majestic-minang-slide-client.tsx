"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { BRAND } from "@/lib/brand";
import type { Greeting, Invitation } from "@/lib/types";
import { MinangCrest } from "../majestic-minang/majestic-minang-icons";
import { BankLogoBadge, CoupleMonogram, SlideIcon } from "./monogram-ti";
import {
  buildGoogleCalendarUrl,
  MAJESTIC_MINANG_SLIDES,
  type MajesticMinangSlideConfig,
  type SlideGalleryPhoto,
} from "./slide-config";
import styles from "./majestic-minang-slide.module.css";

const ASSET = "/media/majestic-minang/web";
const HERO_CONTENT_REVEAL_SECONDS = 9.5;

type Props = {
  invitation: Invitation;
  config: MajesticMinangSlideConfig;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
  themeClassName: string;
  themeStyle: CSSProperties;
};

function isRemoteUrl(url: string): boolean {
  return url.startsWith("https://") || url.startsWith("http://");
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TU";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getFixedTileSpanClass(setIndex: number, photoIndex: number): string {
  if (setIndex === 0) {
    // 5 photos on 6-col x 2-row fixed grid: [2+4], [2+2+2]
    if (photoIndex === 0) return styles.colSpan2;
    if (photoIndex === 1) return styles.colSpan4;
    return styles.colSpan2;
  }
  if (setIndex === 1) {
    // 7 photos on 12-col x 3-row fixed grid: [4+4+4], [IMG_6400 full-body 6x2] + [6] / [3+3]
    if (photoIndex <= 2) return styles.colSpan4;
    if (photoIndex === 3) return styles.tileFullBodyHero;
    if (photoIndex === 4) return styles.colSpan6;
    return styles.colSpan3;
  }
  // 8 photos on 12-col x 3-row fixed grid: [12], [3+3+3+3], [4+4+4]
  if (photoIndex === 0) return styles.colSpan12;
  if (photoIndex <= 4) return styles.colSpan3;
  return styles.colSpan4;
}

function getGalleryTileMotion(
  setIndex: number,
  photoIndex: number,
): { dirClass: string; delayMs: number } {
  if (setIndex === 0) {
    const map: [string, number][] = [
      [styles.tileFromLeft, 320],
      [styles.tileFromRight, 580],
      [styles.tileFromLeft, 840],
      [styles.tileFromBottom, 1080],
      [styles.tileFromRight, 1320],
    ];
    const [dirClass, delayMs] = map[photoIndex] ?? [styles.tileFromBottom, 480];
    return { dirClass, delayMs };
  }
  if (setIndex === 1) {
    const map: [string, number][] = [
      [styles.tileFromLeft, 300],
      [styles.tileFromBottom, 520],
      [styles.tileFromRight, 740],
      [styles.tileFromLeft, 960],
      [styles.tileFromRight, 1180],
      [styles.tileFromBottom, 1400],
      [styles.tileFromRight, 1620],
    ];
    const [dirClass, delayMs] = map[photoIndex] ?? [styles.tileFromBottom, 480];
    return { dirClass, delayMs };
  }
  const map: [string, number][] = [
    [styles.tileFromBottom, 300],
    [styles.tileFromLeft, 520],
    [styles.tileFromLeft, 720],
    [styles.tileFromRight, 720],
    [styles.tileFromRight, 920],
    [styles.tileFromLeft, 1140],
    [styles.tileFromBottom, 1360],
    [styles.tileFromRight, 1580],
  ];
  const [dirClass, delayMs] = map[photoIndex] ?? [styles.tileFromBottom, 480];
  return { dirClass, delayMs };
}

export function MajesticMinangSlideClient({
  invitation,
  config,
  greetings: initialGreetings,
  guestName,
  initiallyOpened = false,
  themeClassName,
  themeStyle,
}: Props) {
  const [opened, setOpened] = useState(initiallyOpened);
  const [heroRevealed, setHeroRevealed] = useState(initiallyOpened);
  const [activeIndex, setActiveIndex] = useState(0);
  const [maxVisitedIndex, setMaxVisitedIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [countdown, setCountdown] = useState([0, 0, 0, 0]);
  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);

  // RSVP Pop-Up Modal + Gallery Lightbox
  const [rsvpModalOpen, setRsvpModalOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // RSVP & Guestbook state
  const [greetings, setGreetings] = useState<Greeting[]>(initialGreetings);
  const [rsvpName, setRsvpName] = useState(guestName || "");
  const [rsvpAttendance, setRsvpAttendance] = useState<"attending" | "not_attending">("attending");
  const [rsvpGuestCount, setRsvpGuestCount] = useState(1);
  const [rsvpMessage, setRsvpMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLDivElement>(null);
  const navBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const navScrollRafRef = useRef<number | null>(null);
  const wheelCooldownUntilRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [navPill, setNavPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 60,
    ready: false,
  });

  const ready = opened && heroRevealed;
  const currentSlide = MAJESTIC_MINANG_SLIDES[activeIndex] ?? MAJESTIC_MINANG_SLIDES[0];

  const attendingCount = useMemo(
    () => greetings.filter((g) => g.attendance === "attending").length,
    [greetings],
  );

  const akadCalendarHref = useMemo(
    () => buildGoogleCalendarUrl(config.coupleNames, config.akad, config.salam.bodyText),
    [config.coupleNames, config.akad, config.salam.bodyText],
  );

  const resepsiCalendarHref = useMemo(
    () => buildGoogleCalendarUrl(config.coupleNames, config.resepsi, config.salam.bodyText),
    [config.coupleNames, config.resepsi, config.salam.bodyText],
  );

  const goToSlide = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(MAJESTIC_MINANG_SLIDES.length - 1, idx));
    setActiveIndex(clamped);
    setMaxVisitedIndex((prev) => Math.max(prev, clamped));
  }, []);

  const stepSlide = useCallback((delta: number) => {
    setActiveIndex((prev) => {
      const next = Math.max(0, Math.min(MAJESTIC_MINANG_SLIDES.length - 1, prev + delta));
      setMaxVisitedIndex((m) => Math.max(m, next));
      return next;
    });
  }, []);

  // Ensure iOS Safari recognizes inline muted attributes directly on the opening video node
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

  // Sync couple oval cameo & names emergence to Majestic Minang opening video timeline
  useEffect(() => {
    const video = videoRef.current;
    if (!opened || !video) return;

    if (initiallyOpened) {
      const seekFinal = () => {
        if (Number.isFinite(video.duration) && video.duration > 0.1) {
          video.currentTime = Math.max(0, video.duration - 0.05);
        }
        video.pause();
        setHeroRevealed(true);
      };
      if (video.readyState >= 1) {
        seekFinal();
      } else {
        video.addEventListener("loadedmetadata", seekFinal, { once: true });
      }
      return () => video.removeEventListener("loadedmetadata", seekFinal);
    }

    let frameId: number | undefined;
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

    const fallbackTimer = window.setTimeout(reveal, 13000);
    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      window.clearTimeout(fallbackTimer);
      window.setTimeout(reveal, 0);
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

  // Scroll wheel triggers clean 1-page cross-fade transition (instead of scrolling down vertically)
  useEffect(() => {
    const deck = deckRef.current;
    if (!deck || !ready) return;

    const handleWheel = (event: WheelEvent) => {
      if (rsvpModalOpen || lightboxIndex !== null) return;
      if (Math.abs(event.deltaY) < 18) return;
      event.preventDefault();
      const now = Date.now();
      if (now < wheelCooldownUntilRef.current) return;
      wheelCooldownUntilRef.current = now + 980;
      stepSlide(event.deltaY > 0 ? 1 : -1);
    };

    deck.addEventListener("wheel", handleWheel, { passive: false });
    return () => deck.removeEventListener("wheel", handleWheel);
  }, [lightboxIndex, ready, rsvpModalOpen, stepSlide]);

  // Silky smooth bottom navbar: glides floating gold pill + cubic-bezier horizontal scroll centering
  useEffect(() => {
    if (!ready) return;
    const list = navListRef.current;
    const btn = navBtnRefs.current[activeIndex];
    if (!list || !btn) return;

    const updatePill = () => {
      setNavPill({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: true,
      });
    };
    updatePill();

    const targetLeft = Math.max(
      0,
      Math.min(
        list.scrollWidth - list.clientWidth,
        btn.offsetLeft - (list.clientWidth - btn.offsetWidth) / 2,
      ),
    );
    const startLeft = list.scrollLeft;
    const delta = targetLeft - startLeft;

    if (navScrollRafRef.current !== null) {
      window.cancelAnimationFrame(navScrollRafRef.current);
    }

    if (Math.abs(delta) > 1) {
      const duration = 720;
      const startTime = performance.now();
      const easeInOutCubic = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const animate = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        list.scrollLeft = startLeft + delta * easeInOutCubic(progress);
        if (progress < 1) {
          navScrollRafRef.current = window.requestAnimationFrame(animate);
        } else {
          navScrollRafRef.current = null;
        }
      };
      navScrollRafRef.current = window.requestAnimationFrame(animate);
    }

    window.addEventListener("resize", updatePill);
    return () => {
      window.removeEventListener("resize", updatePill);
      if (navScrollRafRef.current !== null) {
        window.cancelAnimationFrame(navScrollRafRef.current);
        navScrollRafRef.current = null;
      }
    };
  }, [activeIndex, ready]);

  // Countdown timer toward Akad Nikah
  useEffect(() => {
    const target = new Date(config.akad.startsAtIso).getTime();
    if (!Number.isFinite(target)) return;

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
  }, [config.akad.startsAtIso]);

  // Escape key closes RSVP modal or Lightbox; ArrowUp/Down steps slides cleanly
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (lightboxIndex !== null) {
        if (event.key === "Escape") {
          setLightboxIndex(null);
        } else if (event.key === "ArrowLeft") {
          setLightboxIndex(
            (lightboxIndex - 1 + config.allGalleryPhotos.length) %
              config.allGalleryPhotos.length,
          );
        } else if (event.key === "ArrowRight") {
          setLightboxIndex((lightboxIndex + 1) % config.allGalleryPhotos.length);
        }
        return;
      }

      if (rsvpModalOpen) {
        if (event.key === "Escape") setRsvpModalOpen(false);
        return;
      }

      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!ready) return;

      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        goToSlide(activeIndex + 1);
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        goToSlide(activeIndex - 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, config.allGalleryPhotos.length, goToSlide, lightboxIndex, ready, rsvpModalOpen]);

  async function handleOpenInvitation() {
    if (opened) return;
    setOpened(true);

    const video = videoRef.current;
    if (video) {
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
    }

    const audio = audioRef.current;
    if (audio && audio.paused) {
      try {
        await audio.play();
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

  async function handleCopyBankAccount(accountNumber: string, key: string) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(accountNumber);
      } else {
        const temp = document.createElement("textarea");
        temp.value = accountNumber;
        temp.setAttribute("readonly", "");
        temp.style.position = "fixed";
        temp.style.opacity = "0";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
      }
      setCopiedAccountKey(key);
      window.setTimeout(() => {
        setCopiedAccountKey((prev) => (prev === key ? null : prev));
      }, 2400);
    } catch {
      setCopiedAccountKey(null);
    }
  }

  async function handleRsvpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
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
        setGreetings((current) => [data.greeting, ...current]);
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

  function renderGallerySlide(setIdx: 0 | 1 | 2, slideIndex: number, isMaroon: boolean) {
    const slideDef = MAJESTIC_MINANG_SLIDES[slideIndex];
    const gallerySet = config.gallerySets[setIdx];
    const photos: SlideGalleryPhoto[] = gallerySet?.photos ?? [];
    const gridClass =
      setIdx === 0
        ? styles.galleryFixedGrid5
        : setIdx === 1
          ? styles.galleryFixedGrid7
          : styles.galleryFixedGrid8Casual;

    return (
      <section
        key={slideDef.id}
        className={`${styles.snapSlide} ${isMaroon ? styles.surfaceMaroon : styles.surfaceCream}`}
        data-slide-id={slideDef.id}
        data-slide-index={slideIndex}
        data-inview={activeIndex === slideIndex ? "true" : "false"}
        aria-label={slideDef.label}
        aria-hidden={activeIndex !== slideIndex}
      >
        {isMaroon ? (
          <>
            <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
            <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
            <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
            <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />
          </>
        ) : (
          <>
            <Image src={`${ASSET}/05-golden-tree.webp`} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" />
            <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} aria-hidden="true" />
            <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} aria-hidden="true" />
            <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />
          </>
        )}

        <div className={styles.gallerySlideShell}>
          <header className={`${styles.slideHeader} ${styles.animItem} ${styles.d1}`}>
            <p className={isMaroon ? styles.eyebrowLight : styles.eyebrowDark}>
              Our Memories
            </p>
            <h2 className={isMaroon ? styles.headingLight : styles.headingDark}>
              Galeri
            </h2>
          </header>

          <div
            className={gridClass}
            data-testid={`editorial-gallery-${setIdx + 1}`}
          >
            {photos.map((photo, pIdx) => {
              const tileMotion = getGalleryTileMotion(setIdx, pIdx);
              const shouldMountImg = opened && (maxVisitedIndex >= slideIndex - 1 || activeIndex === slideIndex);
              return (
                <button
                  key={`${photo.src}-${pIdx}`}
                  type="button"
                  className={`${styles.fixedTile} ${tileMotion.dirClass} ${getFixedTileSpanClass(setIdx, pIdx)} ${
                    photo.fit === "contain" ? styles.tileDarkStudio : ""
                  }`}
                  style={{ "--tile-delay": `${tileMotion.delayMs}ms` } as CSSProperties}
                  onClick={() => setLightboxIndex(photo.globalIndex)}
                  aria-label={`Lihat foto galeri ${photo.globalIndex + 1}`}
                >
                  {shouldMountImg && (
                    <Image
                      src={photo.src}
                      alt={photo.alt}
                      fill
                      unoptimized={isRemoteUrl(photo.src)}
                      sizes="(max-width: 959px) 48vw, 240px"
                      className={photo.fit === "contain" ? styles.mosaicImgContain : styles.mosaicImg}
                      style={{
                        objectPosition: photo.focalPosition,
                        ...(photo.zoom
                          ? { transform: `scale(${photo.zoom})`, transformOrigin: "50% 96%" }
                          : {}),
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className={`${styles.root} ${themeClassName}`} style={themeStyle}>
      {/* ─── AUTHENTIC MAJESTIC MINANG COVER OVERLAY (warnabingkai.webp + TI Monogram + Guest Name WITHOUT Box) ─── */}
      <div
        className={`${styles.coverOverlay} ${opened ? styles.coverOverlayHidden : ""}`}
        role="dialog"
        aria-modal={!opened}
        aria-label={`Undangan Pernikahan ${config.coupleNames}`}
        aria-hidden={opened}
        inert={opened}
      >
        <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.coverCurtain} priority aria-hidden="true" />
        <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.coverWoodlandLeft} priority aria-hidden="true" />
        <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.coverWoodlandRight} priority aria-hidden="true" />
        <Image src={`${ASSET}/10-payung-left.webp`} alt="" width={710} height={941} className={styles.coverPayungLeft} priority aria-hidden="true" />
        <Image src={`${ASSET}/11-payung-right.webp`} alt="" width={735} height={952} className={styles.coverPayungRight} priority aria-hidden="true" />
        <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.coverRumahGadang} priority aria-hidden="true" />
        <Image src={`${ASSET}/12-floral-bottom-hero.webp`} alt="" width={1376} height={644} className={styles.coverFloralBottom} priority aria-hidden="true" />

        <div className={styles.coverFrameWrap}>
          <Image
            src={`${ASSET}/warnabingkai.webp`}
            alt=""
            width={1020}
            height={1400}
            className={styles.coverFrameBg}
            priority
            aria-hidden="true"
          />
          <div className={styles.coverFrameInner}>
            {/* Circled Revision #2: Monogram TI replaces small top ornament */}
            <CoupleMonogram
              first={config.monogram.first}
              second={config.monogram.second}
              tone="gold"
              size={52}
            />
            <p className={styles.coverKicker}>The Wedding Of</p>
            <h1 className={styles.coverNames}>
              <span>{config.couple.bride.shortName}</span>
              <span className={styles.coverAmp}>&amp;</span>
              <span>{config.couple.groom.shortName}</span>
            </h1>

            {/* Circled Revision #1: Guest Name directly on background with ZERO box/border/shadow */}
            <div className={styles.guestNoBox} data-testid="opening-guest-nobox">
              <span className={styles.guestNoBoxLabel}>Kepada Yth. Bapak/Ibu/Saudara/i</span>
              <strong className={styles.guestNoBoxName}>{guestName || "Tamu Undangan"}</strong>
            </div>

            <button
              type="button"
              className={styles.goldCtaBtn}
              onClick={handleOpenInvitation}
            >
              <span>Buka Undangan</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </div>

      {/* Persistent Audio Element (never unmounts or restarts across scroll-snap slides) */}
      {config.musicPath && (
        <audio
          ref={audioRef}
          src={config.musicPath}
          loop
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setPlaying(false)}
        />
      )}

      <div className={styles.layout}>
        {/* Desktop Split Showcase */}
        <aside className={styles.desktopShowcase} aria-label={`Foto ${config.coupleNames}`}>
          <Image
            src={config.coverPhoto.src}
            alt={`Pernikahan ${config.coupleNames}`}
            fill
            priority
            unoptimized={isRemoteUrl(config.coverPhoto.src)}
            sizes="(min-width: 960px) 62vw, 1px"
            className={styles.showcasePhoto}
            style={{ objectPosition: config.coverPhoto.focalPosition }}
          />
          <div className={styles.showcaseShade} />
          <div className={styles.showcaseContent}>
            <CoupleMonogram
              first={config.monogram.first}
              second={config.monogram.second}
              tone="gold"
              size={66}
            />
            <p className={styles.showcaseKicker}>The Wedding Of</p>
            <h2 className={styles.showcaseTitle}>{config.coupleNames}</h2>
            <p className={styles.showcaseDate}>{config.coverDateSummary}</p>
            <div className={styles.showcaseHint}>
              <span>Slide {String(activeIndex + 1).padStart(2, "0")} / {MAJESTIC_MINANG_SLIDES.length}</span>
              <span>·</span>
              <span>{currentSlide.label}</span>
            </div>
          </div>
          <small className={styles.showcaseBrand}>{BRAND.name} · Majestic Minang Slide Edition</small>
        </aside>

        {/* Vertical Scroll-Snap Full-Page Slide Deck (NO Left/Right Buttons, NO Auto Scroll!) */}
        <main className={styles.deckPanel} aria-label={`Undangan Digital ${config.coupleNames}`}>
          {ready && (
            <div className={styles.topRightControls}>
              <span className={styles.slideCounterPill} aria-live="polite">
                {String(activeIndex + 1).padStart(2, "0")} / {MAJESTIC_MINANG_SLIDES.length}
              </span>
              {config.musicPath && (
                <button
                  type="button"
                  className={styles.musicBtn}
                  onClick={toggleMusic}
                  aria-label={playing ? "Matikan musik" : "Putar musik"}
                  aria-pressed={playing}
                >
                  <SlideIcon name={playing ? "music" : "muted"} size={15} />
                  <span>{playing ? "Musik On" : "Musik Off"}</span>
                </button>
              )}
            </div>
          )}

          <div
            ref={deckRef}
            className={`${styles.snapDeck} ${!ready || rsvpModalOpen ? styles.snapDeckLocked : ""}`}
            data-testid="fade-page-deck"
            onTouchStart={(event) => {
              if (!ready || rsvpModalOpen || lightboxIndex !== null) return;
              const t = event.changedTouches[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(event) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              if (!start || !ready || rsvpModalOpen || lightboxIndex !== null) return;
              const t = event.changedTouches[0];
              if (!t) return;
              const dy = start.y - t.clientY;
              const dx = start.x - t.clientX;
              if (Math.abs(dy) >= 36 && Math.abs(dy) > Math.abs(dx) * 1.15) {
                stepSlide(dy > 0 ? 1 : -1);
              }
            }}
          >
            {/* ─── SLIDE 01: MAJESTIC MINANG OPENING VIDEO (R2) + CLEAN TEXT ONLY (NO PHOTO!) ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideHero} ${styles.surfaceOpening}`}
              data-slide-id="opening"
              data-slide-index={0}
              data-inview={activeIndex === 0 ? "true" : "false"}
              aria-label="Opening Video"
              aria-hidden={activeIndex !== 0}
            >
              <video
                ref={videoRef}
                className={styles.heroVideo}
                src={config.openingVideoPath}
                poster={`${ASSET}/01-sky-backdrop.webp`}
                muted
                playsInline
                preload="metadata"
                tabIndex={-1}
                aria-hidden="true"
              />
              <div
                className={`${styles.heroOverlay} ${heroRevealed ? styles.heroOverlayVisible : ""}`}
                aria-hidden={!heroRevealed}
              >
                <div className={styles.heroMonogramWrap}>
                  <CoupleMonogram
                    first={config.monogram.first}
                    second={config.monogram.second}
                    tone="gold"
                    size={46}
                  />
                </div>
                <p className={styles.heroKicker}>The Wedding Of</p>
                <h2 className={styles.heroTitle}>
                  {config.couple.bride.shortName}
                  <span className={styles.heroAmp}>&amp;</span>
                  {config.couple.groom.shortName}
                </h2>
                <button
                  type="button"
                  className={styles.scrollCueBtn}
                  onClick={() => goToSlide(1)}
                >
                  <span>Gulir ke bawah</span>
                  <SlideIcon name="arrowDown" size={15} />
                </button>
              </div>
            </section>

            {/* ─── SLIDE 02: SALAM PEMBUKA & SINGLE OVAL PORTRAIT (IMG_8249) ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideTop} ${styles.surfaceCream}`}
              data-slide-id="salam"
              data-slide-index={1}
              data-inview={activeIndex === 1 ? "true" : "false"}
              aria-label="Salam Pembuka"
              aria-hidden={activeIndex !== 1}
            >
              <Image src={`${ASSET}/05-golden-tree.webp`} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" />
              <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} aria-hidden="true" />
              <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                {config.salam.triptychPhotos.length <= 1 ? (
                  <div className={`${styles.salamSingleOuter} ${styles.animScale} ${styles.d1}`}>
                    <div className={styles.salamSingleInner}>
                      <Image
                        src={config.salam.triptychPhotos[0]?.src || config.coverPhoto.src}
                        alt={config.salam.triptychPhotos[0]?.alt || `Potret ${config.coupleNames}`}
                        fill
                        unoptimized={isRemoteUrl(config.salam.triptychPhotos[0]?.src || config.coverPhoto.src)}
                        sizes="240px"
                        style={{
                          objectFit: "cover",
                          objectPosition: config.salam.triptychPhotos[0]?.focalPosition || "50% 20%",
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className={`${styles.salamCapsuleOuter} ${styles.animScale} ${styles.d1}`}>
                    <div className={styles.salamCapsuleInner}>
                      {config.salam.triptychPhotos.map((photo, idx) => (
                        <div key={`${photo.src}-${idx}`} className={styles.salamSlice}>
                          <Image
                            src={photo.src}
                            alt={photo.alt}
                            fill
                            unoptimized={isRemoteUrl(photo.src)}
                            sizes="260px"
                            style={{ objectFit: "cover", objectPosition: photo.focalPosition }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <h2 className={`${styles.salamHeading} ${styles.animItem} ${styles.d2}`}>
                  {config.salam.greetingHeading}
                </h2>
                <p className={`${styles.salamBody} ${styles.animItem} ${styles.d3}`}>
                  {config.salam.bodyText}
                </p>
              </div>
            </section>

            {/* ─── SLIDE 03: QUOTES ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideClearFloral} ${styles.surfaceMaroon}`}
              data-slide-id="quotes"
              data-slide-index={2}
              data-inview={activeIndex === 2 ? "true" : "false"}
              aria-label="Quotes"
              aria-hidden={activeIndex !== 2}
            >
              <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
              <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
              <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <div className={`${styles.royalCard} ${styles.quoteRoyalCard} ${styles.animScale} ${styles.d1}`}>
                  <span className={styles.royalCardInnerLine} aria-hidden="true" />
                  <div className={styles.royalCardBody}>
                    <div className={`${styles.quoteMonogramWrap} ${styles.animItem} ${styles.d2}`}>
                      <CoupleMonogram
                        first={config.monogram.first}
                        second={config.monogram.second}
                        tone="gold"
                        size={52}
                      />
                    </div>
                    <blockquote className={styles.quoteBlock}>
                      <p className={`${styles.quoteText} ${styles.animItem} ${styles.d3}`}>
                        “{config.quotes.text}”
                      </p>
                      <cite className={`${styles.quoteSource} ${styles.animItem} ${styles.d4}`}>
                        {config.quotes.source}
                      </cite>
                    </blockquote>
                  </div>
                </div>
              </div>
            </section>

            {/* ─── SLIDE 04: MEMPELAI KANAN & KIRI (OFFICIAL PDF DATA + IG HANDLES) ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideTop} ${styles.surfaceCream}`}
              data-slide-id="couple"
              data-slide-index={3}
              data-inview={activeIndex === 3 ? "true" : "false"}
              aria-label="Mempelai"
              aria-hidden={activeIndex !== 3}
            >
              <Image src={`${ASSET}/05-golden-tree.webp`} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" />
              <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} aria-hidden="true" />
              <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <header className={`${styles.slideHeader} ${styles.coupleHeader} ${styles.animItem} ${styles.d1}`}>
                  <MinangCrest />
                  <p className={styles.eyebrowDark}>The Wedding Couple</p>
                  <h2 className={styles.headingDark}>Mempelai</h2>
                </header>

                <div className={styles.coupleSideBySide} data-testid="couple-side-by-side">
                  <div className={styles.coupleCenterAmpWrap} aria-hidden="true">
                    <span className={`${styles.coupleCenterAmp} ${styles.animScale} ${styles.d3}`}>
                      &amp;
                    </span>
                  </div>

                  {/* Left: Bride */}
                  <article className={`${styles.personCol} ${styles.animLeft} ${styles.d2}`} data-role="bride">
                    <div className={styles.personOvalFrame}>
                      <div className={styles.personOvalInner}>
                        <Image
                          src={config.couple.bride.photoSrc}
                          alt={config.couple.bride.name}
                          fill
                          unoptimized={isRemoteUrl(config.couple.bride.photoSrc)}
                          sizes="160px"
                          style={{ objectFit: "cover", objectPosition: config.couple.bride.focalPosition }}
                        />
                      </div>
                      <Image
                        src={`${ASSET}/floral-corner.webp`}
                        alt=""
                        width={120}
                        height={120}
                        className={styles.personFlowerLeft}
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className={styles.personName}>{config.couple.bride.name}</h3>
                    <p className={styles.personParents}>{config.couple.bride.parents}</p>
                    {config.couple.bride.instagram && (
                      <a
                        href={`https://instagram.com/${config.couple.bride.instagram.replace(/^@/, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.igBadge}
                      >
                        <SlideIcon name="instagram" size={12} />
                        <span>{config.couple.bride.instagram}</span>
                      </a>
                    )}
                  </article>

                  {/* Right: Groom */}
                  <article className={`${styles.personCol} ${styles.animRight} ${styles.d2}`} data-role="groom">
                    <div className={styles.personOvalFrame}>
                      <div className={styles.personOvalInner}>
                        <Image
                          src={config.couple.groom.photoSrc}
                          alt={config.couple.groom.name}
                          fill
                          unoptimized={isRemoteUrl(config.couple.groom.photoSrc)}
                          sizes="160px"
                          style={{ objectFit: "cover", objectPosition: config.couple.groom.focalPosition }}
                        />
                      </div>
                      <Image
                        src={`${ASSET}/floral-corner.webp`}
                        alt=""
                        width={120}
                        height={120}
                        className={styles.personFlowerRight}
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className={styles.personName}>{config.couple.groom.name}</h3>
                    <p className={styles.personParents}>{config.couple.groom.parents}</p>
                    {config.couple.groom.instagram && (
                      <a
                        href={`https://instagram.com/${config.couple.groom.instagram.replace(/^@/, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.igBadge}
                      >
                        <SlideIcon name="instagram" size={12} />
                        <span>{config.couple.groom.instagram}</span>
                      </a>
                    )}
                  </article>
                </div>
              </div>
            </section>

            {/* ─── SLIDE 05: AKAD NIKAH ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideClearFloral} ${styles.surfaceMaroon}`}
              data-slide-id="akad"
              data-slide-index={4}
              data-inview={activeIndex === 4 ? "true" : "false"}
              aria-label="Akad Nikah"
              aria-hidden={activeIndex !== 4}
            >
              <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
              <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
              <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <div className={`${styles.countdownGrid} ${styles.animItem} ${styles.d1}`} aria-label="Hitung mundur Akad Nikah">
                  {["Hari", "Jam", "Menit", "Detik"].map((label, idx) => (
                    <div key={label} className={styles.countdownBox}>
                      <strong className={styles.countdownValue}>
                        {String(countdown[idx]).padStart(2, "0")}
                      </strong>
                      <span className={styles.countdownLabel}>{label}</span>
                    </div>
                  ))}
                </div>

                <div className={`${styles.royalCard} ${styles.akadRoyalCard} ${styles.animScale} ${styles.d2}`}>
                  <span className={styles.royalCardInnerLine} aria-hidden="true" />
                  <div className={styles.royalCardBody}>
                    <MinangCrest light />
                    <p className={styles.eyebrowLight}>Rangkaian Acara</p>
                    <h2 className={`${styles.eventTitle} ${styles.animItem} ${styles.d3}`}>
                      {config.akad.title}
                    </h2>
                    <span className={styles.eventDateBadge}>{config.akad.dateLabel}</span>
                    <p className={styles.eventTime}>{config.akad.timeLabel}</p>
                    <div className={styles.goldDivider} aria-hidden="true" />
                    <p className={styles.venueNameBold}>{config.akad.venueName}</p>
                    <p className={styles.venueAddressRegular}>{config.akad.venueAddress}</p>
                    <a
                      href={akadCalendarHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.goldOutlineBtn}
                    >
                      <SlideIcon name="calendar" size={14} />
                      <span>Simpan ke Kalender</span>
                    </a>
                  </div>
                </div>
              </div>
            </section>

            {/* ─── SLIDE 06: RESEPSI PERNIKAHAN ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideClearFloral} ${styles.surfaceCream}`}
              data-slide-id="resepsi"
              data-slide-index={5}
              data-inview={activeIndex === 5 ? "true" : "false"}
              aria-label="Resepsi Pernikahan"
              aria-hidden={activeIndex !== 5}
            >
              <Image src={`${ASSET}/05-golden-tree.webp`} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" />
              <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} aria-hidden="true" />
              <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <div className={`${styles.royalCard} ${styles.akadRoyalCard} ${styles.animScale} ${styles.d1}`}>
                  <span className={styles.royalCardInnerLine} aria-hidden="true" />
                  <div className={styles.royalCardBody}>
                    <MinangCrest light />
                    <p className={styles.eyebrowLight}>Rangkaian Acara</p>
                    <h2 className={`${styles.eventTitle} ${styles.animItem} ${styles.d2}`}>
                      {config.resepsi.title}
                    </h2>
                    <span className={styles.eventDateBadge}>{config.resepsi.dateLabel}</span>
                    <p className={styles.eventTime}>{config.resepsi.timeLabel}</p>
                    <div className={styles.goldDivider} aria-hidden="true" />
                    <p className={`${styles.venueNameBold} ${styles.animItem} ${styles.d3}`}>
                      {config.resepsi.venueName}
                    </p>
                    <p className={styles.venueAddressRegular}>{config.resepsi.venueAddress}</p>
                    <a
                      href={resepsiCalendarHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.goldOutlineBtn}
                    >
                      <SlideIcon name="calendar" size={14} />
                      <span>Simpan ke Kalender</span>
                    </a>
                  </div>
                </div>
              </div>
            </section>

            {/* ─── SLIDE 07: MAPS & LOKASI ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideClearFloral} ${styles.surfaceMaroon}`}
              data-slide-id="maps"
              data-slide-index={6}
              data-inview={activeIndex === 6 ? "true" : "false"}
              aria-label="Maps & Lokasi"
              aria-hidden={activeIndex !== 6}
            >
              <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
              <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
              <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <header className={`${styles.slideHeader} ${styles.compactSlideHeader} ${styles.animItem} ${styles.d1}`}>
                  <p className={styles.eyebrowLight}>Petunjuk Lokasi</p>
                  <h2 className={styles.headingLight}>Maps &amp; Lokasi</h2>
                </header>

                <div className={styles.mapsStack}>
                  {[config.akad, config.resepsi].map((evt, idx) => (
                    <article
                      key={evt.id}
                      className={`${styles.royalCard} ${styles.mapCard} ${styles.animItem} ${
                        idx === 0 ? styles.d2 : styles.d3
                      }`}
                    >
                      <span className={styles.royalCardInnerLine} aria-hidden="true" />
                      <div className={styles.royalCardBody}>
                        <span className={styles.mapTag}>
                          <SlideIcon name="mapPin" size={12} />
                          <span>Lokasi {evt.title}</span>
                        </span>
                        <p className={styles.venueNameBold}>{evt.venueName}</p>
                        <p className={styles.venueAddressRegular}>{evt.venueAddress}</p>
                        <p className={styles.mapScheduleMeta}>
                          {evt.dateLabel} · {evt.timeLabel}
                        </p>
                        {evt.mapsUrl && (
                          <div className={styles.mapBtnWrap}>
                            <a
                              href={evt.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.goldCtaBtn}
                              style={{ minHeight: 34, padding: "6px 18px", fontSize: "0.66rem" }}
                            >
                              <SlideIcon name="mapPin" size={13} />
                              <span>Buka Google Maps</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* ─── SLIDE 08: RSVP FIXED SLIDE (OPENS POP-UP MODAL WITH FORM + SCROLLABLE COMMENTS!) ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideClearFloral} ${styles.surfaceCream}`}
              data-slide-id="rsvp"
              data-slide-index={7}
              data-inview={activeIndex === 7 ? "true" : "false"}
              aria-label="RSVP & Ucapan"
              aria-hidden={activeIndex !== 7}
            >
              <Image src={`${ASSET}/05-golden-tree.webp`} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" />
              <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} aria-hidden="true" />
              <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <div className={`${styles.royalCard} ${styles.rsvpSummaryCard} ${styles.animScale} ${styles.d1}`}>
                  <span className={styles.royalCardInnerLine} aria-hidden="true" />
                  <div className={styles.royalCardBody}>
                    <MinangCrest light />
                    <p className={styles.eyebrowLight}>Wishes &amp; Confirmation</p>
                    <h2 className={`${styles.headingLight} ${styles.animItem} ${styles.d2}`}>
                      RSVP &amp; Ucapan
                    </h2>
                    <p className={`${styles.leadLight} ${styles.animItem} ${styles.d3}`}>
                      Doa restu serta konfirmasi kehadiran Bapak/Ibu/Saudara/i sangat berarti bagi kebahagiaan kami.
                    </p>

                    <div className={`${styles.rsvpStatRow} ${styles.animItem} ${styles.d4}`}>
                      <div className={styles.rsvpStatBox}>
                        <strong className={styles.rsvpStatNum}>{greetings.length}</strong>
                        <span className={styles.rsvpStatLabel}>Ucapan &amp; Doa</span>
                      </div>
                      <div className={styles.rsvpStatBox}>
                        <strong className={styles.rsvpStatNum}>{attendingCount}</strong>
                        <span className={styles.rsvpStatLabel}>Tamu Hadir</span>
                      </div>
                    </div>

                    {greetings[0] && (
                      <div className={`${styles.rsvpLatestPreview} ${styles.animItem} ${styles.d4}`}>
                        <strong>{greetings[0].guest_name}</strong>: “{greetings[0].message.slice(0, 88)}
                        {greetings[0].message.length > 88 ? "..." : ""}”
                      </div>
                    )}

                    <button
                      type="button"
                      className={`${styles.goldCtaBtn} ${styles.rsvpCtaBtn} ${styles.animItem} ${styles.d5}`}
                      style={{ width: "100%" }}
                      onClick={() => setRsvpModalOpen(true)}
                      data-testid="open-rsvp-modal-btn"
                    >
                      <SlideIcon name="rsvp" size={15} />
                      <span>Kirim Ucapan &amp; RSVP</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* ─── SLIDE 09: WEDDING GIFT / TANDA KASIH ─── */}
            <section
              className={`${styles.snapSlide} ${styles.snapSlideClearFloral} ${styles.surfaceMaroon}`}
              data-slide-id="gift"
              data-slide-index={8}
              data-inview={activeIndex === 8 ? "true" : "false"}
              aria-label="Tanda Kasih"
              aria-hidden={activeIndex !== 8}
            >
              <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
              <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
              <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <header className={`${styles.slideHeader} ${styles.compactSlideHeader} ${styles.animItem} ${styles.d1}`}>
                  <MinangCrest light />
                  <p className={styles.eyebrowLight}>Wedding Gift</p>
                  <h2 className={styles.headingLight}>{config.gift.title}</h2>
                  <p className={styles.leadLight}>{config.gift.description}</p>
                </header>

                <div className={styles.giftStack}>
                  {config.gift.accounts.map((acc, idx) => {
                    const key = `${acc.bank}-${acc.account_number}-${idx}`;
                    const isCopied = copiedAccountKey === key;
                    const logoUrl = config.gift.bankLogos[acc.bank.trim().toUpperCase()] ?? null;
                    return (
                      <article
                        key={key}
                        className={`${styles.royalCard} ${styles.giftBankCard} ${styles.animItem} ${
                          idx === 0 ? styles.d2 : styles.d3
                        }`}
                      >
                        <span className={styles.royalCardInnerLine} aria-hidden="true" />
                        <div className={styles.giftBankBody}>
                          {logoUrl ? (
                            <div className={styles.giftLogoWrap}>
                              <Image
                                src={logoUrl}
                                alt={`Logo Bank ${acc.bank}`}
                                width={140}
                                height={44}
                                unoptimized={isRemoteUrl(logoUrl)}
                                className={styles.giftLogoImg}
                              />
                            </div>
                          ) : (
                            <BankLogoBadge bank={acc.bank} />
                          )}
                          <div className={styles.giftBankRight}>
                            <strong className={styles.giftAccNumber}>{acc.account_number}</strong>
                            <button
                              type="button"
                              className={styles.giftCopyBtn}
                              onClick={() => handleCopyBankAccount(acc.account_number, key)}
                              aria-label={`Salin nomor rekening ${acc.bank} atas nama ${acc.account_name}`}
                            >
                              <SlideIcon name={isCopied ? "check" : "copy"} size={14} />
                              <span>{isCopied ? "Rekening Tersalin" : "Salin Rekening"}</span>
                            </button>
                            <p className={styles.giftAccName}>{acc.account_name}</p>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* ─── SLIDES 10, 11, 12: 3 FIXED-LAYOUT GALLERY SLIDES (NO INTERNAL SCROLL!) ─── */}
            {renderGallerySlide(0, 9, false)}
            {renderGallerySlide(1, 10, true)}
            {renderGallerySlide(2, 11, false)}

            {/* ─── SLIDE 13: THANKS / PENUTUP ─── */}
            <section
              className={`${styles.snapSlide} ${styles.surfaceMaroon}`}
              data-slide-id="thanks"
              data-slide-index={12}
              data-inview={activeIndex === 12 ? "true" : "false"}
              aria-label="Penutup"
              aria-hidden={activeIndex !== 12}
            >
              <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
              <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
              <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
              <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
              <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />

              <div className={styles.slideInner}>
                <div className={`${styles.royalCard} ${styles.quoteRoyalCard} ${styles.animScale} ${styles.d1}`}>
                  <span className={styles.royalCardInnerLine} aria-hidden="true" />
                  <div className={styles.royalCardBody}>
                    <div className={`${styles.quoteMonogramWrap} ${styles.animItem} ${styles.d2}`}>
                      <CoupleMonogram
                        first={config.monogram.first}
                        second={config.monogram.second}
                        tone="gold"
                        size={54}
                      />
                    </div>
                    <p className={`${styles.thanksText} ${styles.animItem} ${styles.d3}`}>
                      {config.closingText}
                    </p>
                    <p className={`${styles.thanksGreeting} ${styles.animItem} ${styles.d4}`}>
                      {config.closingGreeting}
                    </p>
                    <h2 className={`${styles.thanksCouple} ${styles.animItem} ${styles.d5}`}>
                      {config.coupleNames}
                    </h2>
                  </div>
                </div>

                <div
                  className={`${styles.brandSignature} ${styles.animItem} ${styles.d5}`}
                  role="contentinfo"
                  aria-label={`Dibuat oleh ${BRAND.name}`}
                >
                  <span>Digital Invitation by</span>
                  <Image
                    src={BRAND.logoPath}
                    alt={BRAND.name}
                    width={220}
                    height={80}
                    className={styles.brandLogoImg}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Single-Hand Bottom Navigation Dock with Sliding Gold Active Pill */}
          {ready && (
            <nav className={styles.bottomNavDock} aria-label="Navigasi slide undangan">
              <div ref={navListRef} className={styles.bottomNavList}>
                <span
                  aria-hidden="true"
                  className={styles.navActivePill}
                  style={{
                    transform: `translate3d(${navPill.left}px, 0, 0)`,
                    width: `${navPill.width}px`,
                    opacity: navPill.ready ? 1 : 0,
                  }}
                />
                {MAJESTIC_MINANG_SLIDES.map((slide, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      ref={(el) => {
                        navBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      data-nav-id={slide.id}
                      className={`${styles.navTab} ${isActive ? styles.navTabActive : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => goToSlide(idx)}
                    >
                      <SlideIcon name={slide.id} size={17} />
                      <span>{slide.navLabel}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </main>
      </div>

      {/* ─── POP-UP MODAL RSVP & SCROLLABLE DAFTAR UCAPAN TAMU ─── */}
      {rsvpModalOpen && (
        <div
          className={styles.rsvpModalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rsvp-modal-heading"
          onClick={() => setRsvpModalOpen(false)}
        >
          <div className={styles.rsvpModalCard} onClick={(e) => e.stopPropagation()}>
            <header className={styles.rsvpModalHeader}>
              <h2 id="rsvp-modal-heading" className={styles.rsvpModalTitle}>
                RSVP
              </h2>
            </header>

            <div className={styles.rsvpModalScroll}>
              <form onSubmit={handleRsvpSubmit} className={styles.modalForm}>
                <label className={styles.modalLabel} htmlFor="mms-modal-name">
                  Nama
                  <input
                    id="mms-modal-name"
                    name="guestName"
                    type="text"
                    className={styles.modalInput}
                    value={rsvpName}
                    onChange={(e) => setRsvpName(e.target.value)}
                    minLength={2}
                    maxLength={80}
                    required
                    placeholder="Nama Tamu"
                  />
                </label>

                <div className={styles.modalRow2}>
                  <label className={styles.modalLabel} htmlFor="mms-modal-attendance">
                    Kehadiran
                    <select
                      id="mms-modal-attendance"
                      name="attendance"
                      className={styles.modalSelect}
                      value={rsvpAttendance}
                      onChange={(e) =>
                        setRsvpAttendance(e.target.value as "attending" | "not_attending")
                      }
                      required
                    >
                      <option value="attending">Hadir</option>
                      <option value="not_attending">Tidak Hadir</option>
                    </select>
                  </label>

                  <label className={styles.modalLabel} htmlFor="mms-modal-count">
                    Jumlah Tamu
                    <input
                      id="mms-modal-count"
                      name="guestCount"
                      type="number"
                      className={styles.modalInput}
                      min={1}
                      max={10}
                      value={rsvpGuestCount}
                      onChange={(e) => setRsvpGuestCount(Number(e.target.value) || 1)}
                      disabled={rsvpAttendance === "not_attending"}
                      required
                    />
                  </label>
                </div>

                <label className={styles.modalLabel} htmlFor="mms-modal-message">
                  Komentar atau Ucapan
                  <textarea
                    id="mms-modal-message"
                    name="message"
                    className={styles.modalTextarea}
                    value={rsvpMessage}
                    onChange={(e) => setRsvpMessage(e.target.value)}
                    maxLength={500}
                    placeholder="Tuliskan ucapan dan doa terbaik..."
                  />
                </label>

                <button type="submit" className={styles.modalSubmitBtn} disabled={submitting}>
                  {submitting ? "Mengirim..." : "Kirim"}
                </button>

                {statusMessage && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`${styles.modalStatus} ${
                      statusMessage.type === "error"
                        ? styles.modalStatusError
                        : styles.modalStatusSuccess
                    }`}
                  >
                    {statusMessage.text}
                  </p>
                )}
              </form>

              <div className={styles.modalDivider} />

              <div className={styles.modalCommentsList} aria-label="Daftar komentar dan ucapan tamu">
                {greetings.length === 0 ? (
                  <p style={{ margin: 0, textAlign: "center", fontSize: "0.78rem", color: "#7b5e64" }}>
                    Belum ada ucapan. Jadilah yang pertama mengirim doa restu.
                  </p>
                ) : (
                  greetings.map((item) => (
                    <article key={item.id} className={styles.modalCommentCard}>
                      <div className={styles.modalAvatar} aria-hidden="true">
                        {initialsOf(item.guest_name)}
                      </div>
                      <div>
                        <div className={styles.modalCommentHead}>
                          <strong className={styles.modalCommentAuthor}>{item.guest_name}</strong>
                          {item.attendance && (
                            <span
                              className={
                                item.attendance === "attending"
                                  ? styles.modalBadgeAttend
                                  : styles.modalBadgeAbsent
                              }
                            >
                              {item.attendance === "attending" ? "Hadir" : "Tidak Hadir"}
                            </span>
                          )}
                        </div>
                        <p className={styles.modalCommentText}>{item.message}</p>
                        <time className={styles.modalCommentDate} dateTime={item.created_at}>
                          {new Intl.DateTimeFormat("id-ID", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                            timeZone: "Asia/Jakarta",
                          }).format(new Date(item.created_at))}
                        </time>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={styles.rsvpModalCloseFab}
            onClick={() => setRsvpModalOpen(false)}
            aria-label="Tutup pop-up RSVP"
          >
            <SlideIcon name="close" size={20} />
          </button>
        </div>
      )}

      {/* Fullscreen Editorial Gallery Lightbox (All 22 Photos) */}
      {lightboxIndex !== null && config.allGalleryPhotos[lightboxIndex] && (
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
            <SlideIcon name="close" size={20} />
          </button>

          <div className={styles.lightboxStage} onClick={(e) => e.stopPropagation()}>
            <Image
              src={config.allGalleryPhotos[lightboxIndex].src}
              alt={config.allGalleryPhotos[lightboxIndex].alt}
              fill
              unoptimized={isRemoteUrl(config.allGalleryPhotos[lightboxIndex].src)}
              sizes="94vw"
              style={{ objectFit: "contain" }}
            />
          </div>

          <div className={styles.lightboxFooter} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.lightboxNavBtn}
              onClick={() =>
                setLightboxIndex(
                  (lightboxIndex - 1 + config.allGalleryPhotos.length) %
                    config.allGalleryPhotos.length,
                )
              }
            >
              <SlideIcon name="prev" size={16} />
              <span>Prev</span>
            </button>
            <span>
              {lightboxIndex + 1} / {config.allGalleryPhotos.length}
            </span>
            <button
              type="button"
              className={styles.lightboxNavBtn}
              onClick={() =>
                setLightboxIndex((lightboxIndex + 1) % config.allGalleryPhotos.length)
              }
            >
              <span>Next</span>
              <SlideIcon name="next" size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
