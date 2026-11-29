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
  type TouchEvent,
} from "react";
import { BRAND } from "@/lib/brand";
import type { Greeting, Invitation } from "@/lib/types";
import { MinangCrest } from "../majestic-minang/majestic-minang-icons";
import { BankLogoBadge, CoupleMonogram, OrnateOvalFrameSvg, SlideIcon } from "./monogram-ti";
import {
  buildGoogleCalendarUrl,
  MAJESTIC_MINANG_SLIDES,
  type MajesticMinangSlideConfig,
  type SlideGalleryPhoto,
} from "./slide-config";
import styles from "./majestic-minang-slide.module.css";

const ASSET = "/media/majestic-minang/web";
const GREETINGS_PER_PAGE = 5;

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

function getMosaicTileClass(photo: SlideGalleryPhoto, idx: number, total: number): string {
  if (photo.orientation === "landscape") {
    return styles.tileSpan6;
  }
  if (total === 5) {
    // 5-photo balanced magazine layout: [2+4], [2+2+2]
    if (idx === 0) return styles.tileSpan2;
    if (idx === 1) return styles.tileSpan4;
    return styles.tileSpan2;
  }
  const mod = idx % 7;
  if (mod === 0) return styles.tileSpan2;
  if (mod === 1) return styles.tileSpan4;
  if (mod >= 2 && mod <= 4) return styles.tileSpan2;
  if (mod === 5) return styles.tileSpan4;
  return styles.tileSpan2;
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [countdown, setCountdown] = useState([0, 0, 0, 0]);
  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);

  // Gallery filter + lightbox state
  const [activeGallerySet, setActiveGallerySet] = useState<string>("all");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // RSVP & Guestbook state
  const [greetings, setGreetings] = useState<Greeting[]>(initialGreetings);
  const [greetingsPage, setGreetingsPage] = useState(1);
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
  const slideScrollRef = useRef<HTMLDivElement>(null);
  const navBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentSlide = MAJESTIC_MINANG_SLIDES[activeIndex] ?? MAJESTIC_MINANG_SLIDES[0];

  const displayedGalleryPhotos = useMemo(() => {
    if (activeGallerySet === "all") return config.allGalleryPhotos;
    const found = config.gallerySets.find((s) => s.id === activeGallerySet);
    return found ? found.photos : config.allGalleryPhotos;
  }, [activeGallerySet, config.allGalleryPhotos, config.gallerySets]);

  const totalGreetingPages = Math.max(1, Math.ceil(greetings.length / GREETINGS_PER_PAGE));
  const paginatedGreetings = useMemo(() => {
    const start = (greetingsPage - 1) * GREETINGS_PER_PAGE;
    return greetings.slice(start, start + GREETINGS_PER_PAGE);
  }, [greetings, greetingsPage]);

  const akadCalendarHref = useMemo(
    () => buildGoogleCalendarUrl(config.coupleNames, config.akad, config.salam.bodyText),
    [config.coupleNames, config.akad, config.salam.bodyText],
  );

  const resepsiCalendarHref = useMemo(
    () => buildGoogleCalendarUrl(config.coupleNames, config.resepsi, config.salam.bodyText),
    [config.coupleNames, config.resepsi, config.salam.bodyText],
  );

  const goToSlide = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(MAJESTIC_MINANG_SLIDES.length - 1, nextIdx));
    setActiveIndex(clamped);
    if (slideScrollRef.current) {
      slideScrollRef.current.scrollTop = 0;
    }
  }, []);

  const goPrev = useCallback(() => {
    if (!opened) return;
    goToSlide(activeIndex - 1);
  }, [activeIndex, goToSlide, opened]);

  const goNext = useCallback(() => {
    if (!opened) return;
    goToSlide(activeIndex + 1);
  }, [activeIndex, goToSlide, opened]);

  // Keep active bottom nav button smoothly centered in viewport
  useEffect(() => {
    if (!opened) return;
    const btn = navBtnRefs.current[activeIndex];
    if (btn && typeof btn.scrollIntoView === "function") {
      btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeIndex, opened]);

  // Countdown timer toward Akad Nikah start time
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

  // Keyboard navigation (ArrowLeft/Right for slides, Escape/Arrows for lightbox)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (lightboxIndex !== null) {
        if (event.key === "Escape") {
          setLightboxIndex(null);
        } else if (event.key === "ArrowLeft") {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev - 1 + displayedGalleryPhotos.length) % displayedGalleryPhotos.length,
          );
        } else if (event.key === "ArrowRight") {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % displayedGalleryPhotos.length,
          );
        }
        return;
      }

      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!opened) return;

      if (event.key === "ArrowRight") {
        goNext();
      } else if (event.key === "ArrowLeft") {
        goPrev();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [displayedGalleryPhotos.length, goNext, goPrev, lightboxIndex, opened]);

  async function handleOpenInvitation() {
    setOpened(true);
    goToSlide(1);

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

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (!opened || event.touches.length !== 1) return;
    const t = event.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (!opened || !touchStartRef.current || event.changedTouches.length !== 1) return;
    const start = touchStartRef.current;
    touchStartRef.current = null;

    const end = event.changedTouches[0];
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;

    // Horizontal swipe triggers smooth slide change without interfering with vertical internal scroll
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0 && activeIndex < MAJESTIC_MINANG_SLIDES.length - 1) {
        goNext();
      } else if (dx > 0 && activeIndex > 0) {
        goPrev();
      }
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

  const surfaceClass =
    currentSlide.surface === "opening"
      ? styles.surfaceOpening
      : currentSlide.surface === "maroon"
        ? styles.surfaceMaroon
        : styles.surfaceCream;

  const isScrollCentered =
    currentSlide.id === "opening" ||
    currentSlide.id === "salam" ||
    currentSlide.id === "quotes" ||
    currentSlide.id === "couple" ||
    currentSlide.id === "akad" ||
    currentSlide.id === "resepsi" ||
    currentSlide.id === "maps" ||
    currentSlide.id === "gift" ||
    currentSlide.id === "thanks";

  return (
    <div className={`${styles.root} ${themeClassName}`} style={themeStyle}>
      {/* Persistent Audio Element (never unmounts or restarts across slide changes) */}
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
              <span>Slide {String(activeIndex + 1).padStart(2, "0")} / 11</span>
              <span>·</span>
              <span>{currentSlide.label}</span>
            </div>
          </div>
          <small className={styles.showcaseBrand}>{BRAND.name} · Majestic Minang Slide Edition</small>
        </aside>

        {/* Full-Page Interactive Slide Deck */}
        <main
          className={styles.deckPanel}
          aria-label={`Undangan Digital ${config.coupleNames}`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Persistent Top-Right Slide Indicator & Music Toggle (NO Auto Scroll!) */}
          {opened && (
            <div className={styles.topRightControls}>
              <span className={styles.slideCounterPill} aria-live="polite">
                {String(activeIndex + 1).padStart(2, "0")} / 11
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

          {/* Edge Previous / Next Slide Controls */}
          {opened && activeIndex > 0 && (
            <button
              type="button"
              className={`${styles.edgeNavBtn} ${styles.edgeNavPrev}`}
              onClick={goPrev}
              aria-label="Slide sebelumnya"
            >
              <SlideIcon name="prev" size={18} />
            </button>
          )}
          {opened && activeIndex < MAJESTIC_MINANG_SLIDES.length - 1 && (
            <button
              type="button"
              className={`${styles.edgeNavBtn} ${styles.edgeNavNext}`}
              onClick={goNext}
              aria-label="Slide berikutnya"
            >
              <SlideIcon name="next" size={18} />
            </button>
          )}

          {/* Active Slide Viewport */}
          <div className={styles.slideViewport}>
            <section
              key={currentSlide.id}
              className={`${styles.slideSurface} ${surfaceClass}`}
              aria-label={currentSlide.label}
              data-slide-id={currentSlide.id}
              data-slide-index={activeIndex}
            >
              {/* Scenery Layers Matched to Majestic Minang Identity */}
              {currentSlide.id === "opening" ? (
                <>
                  <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainOpening} priority aria-hidden="true" />
                  <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} priority aria-hidden="true" />
                  <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} priority aria-hidden="true" />
                  <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahOpening} priority aria-hidden="true" />
                  <Image src={`${ASSET}/12-floral-bottom-hero.webp`} alt="" width={1376} height={644} className={styles.bgFloralOpening} priority aria-hidden="true" />
                </>
              ) : currentSlide.surface === "maroon" ? (
                <>
                  <Image src={`${ASSET}/02-opening-curtain.webp`} alt="" width={768} height={1376} className={styles.bgCurtainTop} aria-hidden="true" />
                  <Image src={`${ASSET}/14-floral-side-left.webp`} alt="" width={582} height={1342} className={styles.bgSideLeft} aria-hidden="true" />
                  <Image src={`${ASSET}/15-floral-side-right.webp`} alt="" width={582} height={1342} className={styles.bgSideRight} aria-hidden="true" />
                  <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
                  <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />
                </>
              ) : (
                <>
                  <Image src={`${ASSET}/05-golden-tree.webp`} alt="" width={888} height={935} className={styles.bgGoldenTree} aria-hidden="true" />
                  <Image src={`${ASSET}/03-woodland-left.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandLeft} aria-hidden="true" />
                  <Image src={`${ASSET}/04-woodland-right.webp`} alt="" width={896} height={1200} className={styles.bgWoodlandRight} aria-hidden="true" />
                  <Image src={`${ASSET}/06-rumah-gadang.webp`} alt="" width={1137} height={643} className={styles.bgRumahBottom} aria-hidden="true" />
                  <Image src={`${ASSET}/13-floral-bottom-cushion.webp`} alt="" width={1376} height={605} className={styles.bgFloralBottom} aria-hidden="true" />
                </>
              )}

              {/* Scrollable Content Slot Inside Slide */}
              <div
                ref={slideScrollRef}
                className={[
                  styles.slideScroll,
                  currentSlide.id === "opening"
                    ? opened
                      ? styles.slideScrollOpeningWithNav
                      : styles.slideScrollOpening
                    : isScrollCentered
                      ? styles.slideScrollCentered
                      : "",
                ].join(" ")}
              >
                {/* ─── SLIDE 01: OPENING / COVER ─── */}
                {currentSlide.id === "opening" && (
                  <div className={styles.openingArch}>
                    <div className={styles.openingArchInner}>
                      <CoupleMonogram
                        first={config.monogram.first}
                        second={config.monogram.second}
                        tone="gold"
                        size={54}
                      />
                      <p className={styles.openingKicker}>The Wedding Of</p>
                      <h1 className={styles.openingNames}>
                        {config.couple.bride.shortName}
                        <span className={styles.openingAmp}>&amp;</span>
                        {config.couple.groom.shortName}
                      </h1>

                      {/* Portrait Oval Couple Photo with Ornate Baroque Gold Lace Frame */}
                      <div className={styles.openingOvalWrap}>
                        <div className={styles.openingOvalClip}>
                          <Image
                            src={config.coverPhoto.src}
                            alt={`Foto ${config.coupleNames}`}
                            fill
                            priority
                            unoptimized={isRemoteUrl(config.coverPhoto.src)}
                            sizes="200px"
                            className={styles.openingOvalImg}
                            style={{ objectPosition: config.coverPhoto.focalPosition }}
                          />
                        </div>
                        <OrnateOvalFrameSvg className={styles.openingOvalSvg} />
                      </div>

                      <p className={styles.openingDate}>{config.coverDateSummary}</p>

                      {/* Dynamic Guest Name WITHOUT ANY BOX / BORDER / SHADOW */}
                      <div className={styles.guestNoBox} data-testid="opening-guest-nobox">
                        <span className={styles.guestNoBoxLabel}>Kepada Yth. Bapak/Ibu/Saudara/i</span>
                        <strong className={styles.guestNoBoxName}>
                          {guestName || "Tamu Undangan"}
                        </strong>
                      </div>

                      <button
                        type="button"
                        className={styles.goldCtaBtn}
                        onClick={handleOpenInvitation}
                      >
                        <span>{opened ? "Lanjut ke Salam" : "Buka Undangan"}</span>
                        <SlideIcon name="next" size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {/* ─── SLIDE 02: SALAM PEMBUKA & 3-PHOTO CAPSULE ─── */}
                {currentSlide.id === "salam" && (
                  <div className={styles.salamWrap}>
                    <div className={styles.salamCapsuleOuter}>
                      <div className={styles.salamCapsuleInner}>
                        {config.salam.triptychPhotos.map((photo, idx) => (
                          <div key={`${photo.src}-${idx}`} className={styles.salamSlice}>
                            <Image
                              src={photo.src}
                              alt={photo.alt}
                              fill
                              unoptimized={isRemoteUrl(photo.src)}
                              sizes="260px"
                              className={styles.salamImg}
                              style={{ objectPosition: photo.focalPosition }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <h2 className={styles.salamHeading}>{config.salam.greetingHeading}</h2>
                    <p className={styles.salamBody}>{config.salam.bodyText}</p>
                  </div>
                )}

                {/* ─── SLIDE 03: QUOTES ─── */}
                {currentSlide.id === "quotes" && (
                  <div className={`${styles.royalCard} ${styles.quoteCard}`}>
                    <span className={styles.royalCardInnerLine} aria-hidden="true" />
                    <div className={styles.royalCardBody}>
                      <div className={styles.quoteMonogramWrap}>
                        <CoupleMonogram
                          first={config.monogram.first}
                          second={config.monogram.second}
                          tone="gold"
                          size={72}
                        />
                      </div>
                      <blockquote style={{ margin: 0 }}>
                        <p className={styles.quoteText}>“{config.quotes.text}”</p>
                        <cite className={styles.quoteSource}>{config.quotes.source}</cite>
                      </blockquote>
                    </div>
                  </div>
                )}

                {/* ─── SLIDE 04: MEMPELAI KANAN & KIRI (SIDE-BY-SIDE ON ALL VIEWPORTS) ─── */}
                {currentSlide.id === "couple" && (
                  <>
                    <header className={styles.slideHeader}>
                      <MinangCrest />
                      <p className={styles.eyebrowDark}>The Wedding Couple</p>
                      <h2 className={styles.headingDark}>Mempelai</h2>
                    </header>

                    <div className={styles.coupleSideBySide} data-testid="couple-side-by-side">
                      <span className={styles.coupleCenterAmp} aria-hidden="true">
                        &amp;
                      </span>

                      {/* Left Column: Bride */}
                      <article className={styles.personCol} data-role="bride">
                        <div className={styles.personOvalFrame}>
                          <div className={styles.personOvalInner}>
                            <Image
                              src={config.couple.bride.photoSrc}
                              alt={config.couple.bride.name}
                              fill
                              unoptimized={isRemoteUrl(config.couple.bride.photoSrc)}
                              sizes="170px"
                              className={styles.personPhoto}
                              style={{ objectPosition: config.couple.bride.focalPosition }}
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
                        <p className={styles.personRole}>{config.couple.bride.roleLabel}</p>
                        <h3 className={styles.personName}>{config.couple.bride.name}</h3>
                        {config.couple.bride.parents && (
                          <p className={styles.personParents}>{config.couple.bride.parents}</p>
                        )}
                      </article>

                      {/* Right Column: Groom */}
                      <article className={styles.personCol} data-role="groom">
                        <div className={styles.personOvalFrame}>
                          <div className={styles.personOvalInner}>
                            <Image
                              src={config.couple.groom.photoSrc}
                              alt={config.couple.groom.name}
                              fill
                              unoptimized={isRemoteUrl(config.couple.groom.photoSrc)}
                              sizes="170px"
                              className={styles.personPhoto}
                              style={{ objectPosition: config.couple.groom.focalPosition }}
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
                        <p className={styles.personRole}>{config.couple.groom.roleLabel}</p>
                        <h3 className={styles.personName}>{config.couple.groom.name}</h3>
                        {config.couple.groom.parents && (
                          <p className={styles.personParents}>{config.couple.groom.parents}</p>
                        )}
                      </article>
                    </div>
                  </>
                )}

                {/* ─── SLIDE 05: AKAD NIKAH ─── */}
                {currentSlide.id === "akad" && (
                  <>
                    <div className={styles.countdownGrid} aria-label="Hitung mundur Akad Nikah">
                      {["Hari", "Jam", "Menit", "Detik"].map((label, idx) => (
                        <div key={label} className={styles.countdownBox}>
                          <strong className={styles.countdownValue}>
                            {String(countdown[idx]).padStart(2, "0")}
                          </strong>
                          <span className={styles.countdownLabel}>{label}</span>
                        </div>
                      ))}
                    </div>

                    <div className={`${styles.royalCard} ${styles.eventCard}`}>
                      <span className={styles.royalCardInnerLine} aria-hidden="true" />
                      <div className={styles.royalCardBody}>
                        <MinangCrest light />
                        <p className={styles.eyebrowLight}>Rangkaian Acara</p>
                        <h2 className={styles.eventTitle}>{config.akad.title}</h2>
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
                          <SlideIcon name="calendar" size={15} />
                          <span>Simpan ke Kalender</span>
                        </a>
                      </div>
                    </div>
                  </>
                )}

                {/* ─── SLIDE 06: RESEPSI PERNIKAHAN ─── */}
                {currentSlide.id === "resepsi" && (
                  <div className={`${styles.royalCard} ${styles.eventCard}`}>
                    <span className={styles.royalCardInnerLine} aria-hidden="true" />
                    <div className={styles.royalCardBody}>
                      <MinangCrest light />
                      <p className={styles.eyebrowLight}>Rangkaian Acara</p>
                      <h2 className={styles.eventTitle}>{config.resepsi.title}</h2>
                      <span className={styles.eventDateBadge}>{config.resepsi.dateLabel}</span>
                      <p className={styles.eventTime}>{config.resepsi.timeLabel}</p>
                      <div className={styles.goldDivider} aria-hidden="true" />
                      <p className={styles.venueNameBold}>{config.resepsi.venueName}</p>
                      <p className={styles.venueAddressRegular}>{config.resepsi.venueAddress}</p>
                      <a
                        href={resepsiCalendarHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.goldOutlineBtn}
                      >
                        <SlideIcon name="calendar" size={15} />
                        <span>Simpan ke Kalender</span>
                      </a>
                    </div>
                  </div>
                )}

                {/* ─── SLIDE 07: MAPS / LOKASI (2 LOKASI ACARA) ─── */}
                {currentSlide.id === "maps" && (
                  <>
                    <header className={styles.slideHeader}>
                      <MinangCrest light />
                      <p className={styles.eyebrowLight}>Petunjuk Lokasi</p>
                      <h2 className={styles.headingLight}>Maps &amp; Lokasi</h2>
                    </header>

                    <div className={styles.mapsStack}>
                      {[config.akad, config.resepsi].map((evt) => (
                        <article key={evt.id} className={`${styles.royalCard} ${styles.mapCard}`}>
                          <span className={styles.royalCardInnerLine} aria-hidden="true" />
                          <div className={styles.royalCardBody}>
                            <span className={styles.mapTag}>
                              <SlideIcon name="mapPin" size={13} />
                              <span>Lokasi {evt.title}</span>
                            </span>
                            <p className={styles.venueNameBold}>{evt.venueName}</p>
                            <p className={styles.venueAddressRegular} style={{ marginBottom: 14 }}>
                              {evt.venueAddress}
                            </p>
                            <a
                              href={evt.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.goldCtaBtn}
                            >
                              <SlideIcon name="mapPin" size={15} />
                              <span>Buka Google Maps</span>
                            </a>
                            {!evt.mapsIsOfficialPin && (
                              <p className={styles.mapPendingHint}>
                                Tautan pencarian alamat sementara (menunggu pin koordinat resmi).
                              </p>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* ─── SLIDE 08: RSVP & UCAPAN (SEBELUM GIFT) ─── */}
                {currentSlide.id === "rsvp" && (
                  <div className={styles.rsvpWrap}>
                    <header className={styles.slideHeader} style={{ marginBottom: 4 }}>
                      <MinangCrest />
                      <p className={styles.eyebrowDark}>Wishes &amp; Confirmation</p>
                      <h2 className={styles.headingDark}>RSVP &amp; Ucapan</h2>
                      <p className={styles.leadDark}>
                        Konfirmasikan kehadiran serta tuliskan doa restu terbaik untuk kedua mempelai.
                      </p>
                    </header>

                    <div className={styles.royalCard}>
                      <span className={styles.royalCardInnerLine} aria-hidden="true" />
                      <div className={styles.royalCardBody}>
                        <form onSubmit={handleRsvpSubmit} className={styles.rsvpForm}>
                          <label className={styles.fieldLabel} htmlFor="mms-rsvp-name">
                            Nama Tamu
                            <input
                              id="mms-rsvp-name"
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

                          <div className={styles.formRow2}>
                            <label className={styles.fieldLabel} htmlFor="mms-rsvp-attendance">
                              Kehadiran
                              <select
                                id="mms-rsvp-attendance"
                                name="attendance"
                                className={styles.select}
                                value={rsvpAttendance}
                                onChange={(e) =>
                                  setRsvpAttendance(
                                    e.target.value as "attending" | "not_attending",
                                  )
                                }
                                required
                              >
                                <option value="attending">InsyaAllah Hadir</option>
                                <option value="not_attending">Belum Bisa Hadir</option>
                              </select>
                            </label>

                            <label className={styles.fieldLabel} htmlFor="mms-rsvp-count">
                              Jumlah
                              <input
                                id="mms-rsvp-count"
                                name="guestCount"
                                type="number"
                                className={styles.input}
                                min={1}
                                max={10}
                                value={rsvpGuestCount}
                                onChange={(e) => setRsvpGuestCount(Number(e.target.value) || 1)}
                                disabled={rsvpAttendance === "not_attending"}
                                required
                              />
                            </label>
                          </div>

                          <label className={styles.fieldLabel} htmlFor="mms-rsvp-message">
                            Ucapan &amp; Doa
                            <textarea
                              id="mms-rsvp-message"
                              name="message"
                              className={styles.textarea}
                              value={rsvpMessage}
                              onChange={(e) => setRsvpMessage(e.target.value)}
                              maxLength={500}
                              placeholder="Tuliskan doa terbaik untuk Tania & Idil..."
                            />
                          </label>

                          <button
                            type="submit"
                            className={styles.goldCtaBtn}
                            disabled={submitting}
                            style={{ width: "100%" }}
                          >
                            {submitting ? "Mengirim..." : "Kirim Konfirmasi & Ucapan"}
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
                      </div>
                    </div>

                    <div className={styles.greetingsWrap} aria-label="Daftar ucapan tamu">
                      <p className={styles.greetingsCount}>{greetings.length} Ucapan &amp; Doa</p>
                      {greetings.length === 0 ? (
                        <p className={styles.leadDark} style={{ textAlign: "center", marginTop: 2 }}>
                          Jadilah yang pertama memberikan ucapan dan doa restu.
                        </p>
                      ) : (
                        <>
                          {paginatedGreetings.map((item) => (
                            <article key={item.id} className={styles.greetingItem}>
                              <div className={styles.greetingHead}>
                                <strong className={styles.greetingAuthor}>{item.guest_name}</strong>
                                {item.attendance && (
                                  <span className={styles.attendanceBadge}>
                                    {item.attendance === "attending" ? "Hadir" : "Berhalangan"}
                                  </span>
                                )}
                              </div>
                              <p className={styles.greetingMsg}>{item.message}</p>
                              <time className={styles.greetingTime} dateTime={item.created_at}>
                                {new Intl.DateTimeFormat("id-ID", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                  timeZone: "Asia/Jakarta",
                                }).format(new Date(item.created_at))}
                              </time>
                            </article>
                          ))}

                          {totalGreetingPages > 1 && (
                            <div className={styles.pagerRow}>
                              <button
                                type="button"
                                className={styles.pagerBtn}
                                disabled={greetingsPage <= 1}
                                onClick={() => setGreetingsPage((p) => Math.max(1, p - 1))}
                              >
                                Sebelumnya
                              </button>
                              <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#581c28" }}>
                                {greetingsPage} / {totalGreetingPages}
                              </span>
                              <button
                                type="button"
                                className={styles.pagerBtn}
                                disabled={greetingsPage >= totalGreetingPages}
                                onClick={() =>
                                  setGreetingsPage((p) => Math.min(totalGreetingPages, p + 1))
                                }
                              >
                                Berikutnya
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* ─── SLIDE 09: WEDDING GIFT / TANDA KASIH ─── */}
                {currentSlide.id === "gift" && (
                  <>
                    <header className={styles.slideHeader}>
                      <MinangCrest light />
                      <p className={styles.eyebrowLight}>Wedding Gift</p>
                      <h2 className={styles.headingLight}>{config.gift.title}</h2>
                      <p className={styles.leadLight}>{config.gift.description}</p>
                    </header>

                    <div className={styles.giftStack}>
                      {config.gift.accounts.map((acc, idx) => {
                        const key = `${acc.bank}-${acc.account_number}-${idx}`;
                        const isCopied = copiedAccountKey === key;
                        return (
                          <article key={key} className={styles.giftBankCard}>
                            <BankLogoBadge bank={acc.bank} />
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
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ─── SLIDE 10: GALLERY / OUR MEMORIES (EDITORIAL COLLAGE) ─── */}
                {currentSlide.id === "gallery" && (
                  <>
                    <header className={styles.galleryHeaderWrap}>
                      <MinangCrest />
                      <p className={styles.eyebrowDark}>Photo Gallery</p>
                      <h2 className={styles.headingDark}>Our Memories</h2>

                      {config.gallerySets.length > 1 && (
                        <div className={styles.galleryTabs} role="tablist" aria-label="Pilihan album galeri">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeGallerySet === "all"}
                            className={`${styles.galleryTabBtn} ${
                              activeGallerySet === "all" ? styles.galleryTabBtnActive : ""
                            }`}
                            onClick={() => setActiveGallerySet("all")}
                          >
                            Semua ({config.allGalleryPhotos.length})
                          </button>
                          {config.gallerySets.map((set) => (
                            <button
                              key={set.id}
                              type="button"
                              role="tab"
                              aria-selected={activeGallerySet === set.id}
                              className={`${styles.galleryTabBtn} ${
                                activeGallerySet === set.id ? styles.galleryTabBtnActive : ""
                              }`}
                              onClick={() => setActiveGallerySet(set.id)}
                            >
                              {set.label} ({set.photos.length})
                            </button>
                          ))}
                        </div>
                      )}
                    </header>

                    <div className={styles.editorialMosaic} data-testid="editorial-gallery">
                      {displayedGalleryPhotos.map((photo, idx) => (
                        <button
                          key={`${photo.src}-${idx}`}
                          type="button"
                          className={`${styles.mosaicTile} ${getMosaicTileClass(
                            photo,
                            idx,
                            displayedGalleryPhotos.length,
                          )}`}
                          onClick={() => setLightboxIndex(idx)}
                          aria-label={`Buka foto kenangan ${idx + 1}`}
                        >
                          <Image
                            src={photo.src}
                            alt={photo.alt}
                            fill
                            loading="lazy"
                            unoptimized={isRemoteUrl(photo.src)}
                            sizes="(max-width: 959px) 48vw, 220px"
                            className={styles.mosaicImg}
                            style={{ objectPosition: photo.focalPosition }}
                          />
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {/* ─── SLIDE 11: THANKS / PENUTUP ─── */}
                {currentSlide.id === "thanks" && (
                  <>
                    <div className={`${styles.royalCard} ${styles.thanksCard}`}>
                      <span className={styles.royalCardInnerLine} aria-hidden="true" />
                      <div className={styles.royalCardBody}>
                        <div className={styles.quoteMonogramWrap}>
                          <CoupleMonogram
                            first={config.monogram.first}
                            second={config.monogram.second}
                            tone="gold"
                            size={64}
                          />
                        </div>
                        <p className={styles.thanksText}>{config.closingText}</p>
                        <p className={styles.thanksGreeting}>{config.closingGreeting}</p>
                        <h2 className={styles.thanksCouple}>{config.coupleNames}</h2>
                      </div>
                    </div>

                    <div
                      className={styles.brandSignature}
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
                      {config.musicCredit && (
                        <p className={styles.musicCreditNote}>Musik: {config.musicCredit}</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>

          {/* Single-Hand Bottom Navigation Dock (11 Slides, Safe-Area Aware) */}
          {opened && (
            <nav className={styles.bottomNavDock} aria-label="Navigasi slide undangan">
              <div className={styles.bottomNavList}>
                {MAJESTIC_MINANG_SLIDES.map((slide, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      ref={(el) => {
                        navBtnRefs.current[idx] = el;
                      }}
                      type="button"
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

      {/* Fullscreen Editorial Gallery Lightbox */}
      {lightboxIndex !== null && displayedGalleryPhotos[lightboxIndex] && (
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
              src={displayedGalleryPhotos[lightboxIndex].src}
              alt={displayedGalleryPhotos[lightboxIndex].alt}
              fill
              unoptimized={isRemoteUrl(displayedGalleryPhotos[lightboxIndex].src)}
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
                  (lightboxIndex - 1 + displayedGalleryPhotos.length) %
                    displayedGalleryPhotos.length,
                )
              }
            >
              <SlideIcon name="prev" size={16} />
              <span>Prev</span>
            </button>
            <span>
              {lightboxIndex + 1} / {displayedGalleryPhotos.length}
            </span>
            <button
              type="button"
              className={styles.lightboxNavBtn}
              onClick={() =>
                setLightboxIndex((lightboxIndex + 1) % displayedGalleryPhotos.length)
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
