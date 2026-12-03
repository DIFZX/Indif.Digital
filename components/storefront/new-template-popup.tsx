"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { getCatalogPriceInfo, getTemplateThumbnail } from "@/lib/catalog-settings";
import type { CatalogTemplate } from "@/app/dashboard/template-catalog";
import styles from "./new-template-popup.module.css";

const DISMISS_STORAGE_KEY = "indif_new_template_popup_v1";
const WHATSAPP_URL = "https://wa.me/6281776396965";

type FeaturedMeta = {
  slug: string;
  shortLabel: string;
  highlight: string;
};

const FEATURED_RELEASES: readonly FeaturedMeta[] = [
  {
    slug: "ivory-mosque",
    shortLabel: "Ivory Mosque",
    highlight:
      "Nuansa Islami putih pualam & emas champagne dengan video opening masjid gading, nasyid Arab, dan animasi ultra-slow.",
  },
  {
    slug: "ivory-mosque-tanpa-foto",
    shortLabel: "Ivory (Tanpa Foto)",
    highlight:
      "Edisi spesial tanpa foto & tanpa galeri dengan avatar mempelai transparan tanpa border, cocok untuk menjaga privasi.",
  },
  {
    slug: "royale-bugis",
    shortLabel: "Royale Bugis",
    highlight:
      "Adat Bugis Makassar mewah bernuansa hijau zamrud Sengkang & emas Timpa Laja lengkap dengan video Bola Ugi dan lagu Indo Logo.",
  },
];

type NewTemplatePopupProps = {
  templates: CatalogTemplate[];
};

export function NewTemplatePopup({ templates }: NewTemplatePopupProps) {
  const featuredItems = useMemo(() => {
    const bySlug = new Map(templates.map((t) => [t.slug, t]));
    return FEATURED_RELEASES.map((meta) => {
      const tpl = bySlug.get(meta.slug);
      if (!tpl) return null;
      if (tpl.catalog_status && tpl.catalog_status !== "available") return null;
      return { meta, tpl };
    }).filter((item): item is { meta: FeaturedMeta; tpl: CatalogTemplate } => item !== null);
  }, [templates]);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Open smoothly shortly after entering the storefront (once per browser session)
  useEffect(() => {
    if (featuredItems.length === 0) return;
    try {
      if (window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1") return;
    } catch {
      // Ignore storage access errors in private browsing modes
    }
    const timer = window.setTimeout(() => {
      setOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [featuredItems.length]);

  // Auto-cycle between Ivory Mosque, Ivory Mosque (Tanpa Foto), and Royale Bugis
  useEffect(() => {
    if (!open || paused || featuredItems.length <= 1) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % featuredItems.length);
    }, 5500);
    return () => window.clearInterval(interval);
  }, [open, paused, featuredItems.length]);

  // Close on Escape and lock body scroll while popup is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleClose() {
    setOpen(false);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  }

  if (!open || featuredItems.length === 0) return null;

  const safeIndex = activeIndex % featuredItems.length;
  const current = featuredItems[safeIndex];
  const { tpl, meta } = current;
  const priceInfo = getCatalogPriceInfo(tpl.price, tpl.promo_price);
  const previewHref = tpl.preview_path || `/${tpl.slug}?to=Tamu%20Undangan`;
  const orderHref = `${WHATSAPP_URL}?text=${encodeURIComponent(
    `Halo InDif Digital, saya tertarik memesan template terbaru ${tpl.name}.`,
  )}`;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-template-popup-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        className={styles.dialog}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <button
          ref={closeBtnRef}
          type="button"
          className={styles.closeBtn}
          onClick={handleClose}
          aria-label="Tutup popup template terbaru"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <div className={styles.grid}>
          <div className={styles.mediaCol}>
            <div className={styles.mediaBadges}>
              <span className={styles.newBadge}>
                <span className={styles.liveDot} aria-hidden="true" />
                Baru Rilis
              </span>
              {priceInfo.discountBadge && (
                <span className={styles.discountBadge}>{priceInfo.discountBadge}</span>
              )}
            </div>
            {featuredItems.map((item, idx) => {
              const itemThumb = getTemplateThumbnail(item.tpl.slug, item.tpl.thumbnail_path);
              const isActive = idx === safeIndex;
              return (
                <Image
                  key={item.tpl.slug}
                  src={itemThumb}
                  alt={`Preview ${item.tpl.name}`}
                  fill
                  priority
                  sizes="(max-width: 679px) 92vw, 390px"
                  className={`${styles.mockupImg} ${isActive ? styles.mockupImgActive : ""}`}
                  aria-hidden={!isActive}
                />
              );
            })}
          </div>

          <div className={styles.contentCol}>
            <div className={styles.headerBlock}>
              <p className={styles.kicker}>Koleksi Baru · Tema Spesial</p>
              <h2 id="new-template-popup-title" className={styles.headline}>
                Intip Template Terbaru Kami!
              </h2>
              <p className={styles.intro}>
                Desain eksklusif baru hadir untuk hari bahagiamu. Pilih salah satu untuk langsung lihat demonya:
              </p>
            </div>

            {featuredItems.length > 1 && (
              <div className={styles.switcherRow} role="tablist" aria-label="Pilih template terbaru">
                {featuredItems.map((item, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={item.tpl.slug}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveIndex(idx);
                        setPaused(true);
                      }}
                      className={`${styles.switchTab} ${isActive ? styles.switchTabActive : ""}`}
                    >
                      {item.meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}

            <div className={styles.featuredMeta}>
              <div className={styles.templateTitleRow}>
                <h3 className={styles.templateName}>{tpl.name}</h3>
                <span className={styles.categoryChip}>Tema Spesial</span>
              </div>
              <p className={styles.templateHighlight}>{meta.highlight}</p>
              <div className={styles.priceRow}>
                {priceInfo.originalPrice && (
                  <span className={styles.originalPrice}>{priceInfo.originalPrice}</span>
                )}
                <span className={styles.currentPrice}>{priceInfo.currentPrice}</span>
              </div>
            </div>

            <div className={styles.actions}>
              <a
                href={previewHref}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.primaryBtn}
              >
                <span>Buka Undangan</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </a>
              <a
                href={orderHref}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.secondaryBtn}
              >
                Pesan
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
