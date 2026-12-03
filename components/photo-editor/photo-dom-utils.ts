import {
  buildStableGallerySlotId,
  extractCanonicalAssetToken,
  isIdentityPhotoTransform,
  type PhotoTransformEntry,
} from "@/lib/photo-transforms";
import {
  doesSlotSupportModeB,
  formatPhotoSlotLabel,
  type TemplatePhotoEditorSpec,
} from "@/lib/photo-editor-registry";
import type { Invitation } from "@/lib/types";

export type DiscoveredPhotoTarget = {
  slotId: string;
  label: string;
  imgEl: HTMLImageElement;
  clipFrameEl: HTMLElement;
  modeBFrameEl: HTMLElement | null;
  supportsModeB: boolean;
  slideIndex?: number;
  visible: boolean;
};

export type SavedInlineStyle = {
  objectFit: string;
  objectPosition: string;
  transform: string;
  transformOrigin: string;
  clipPath: string;
  willChange: string;
};

export const STATIC_DECOR_PATTERNS = [
  "/templates/ivory-mosque/photos/",
  "/templates/royale-bugis/web/",
  "/media/blue-garden-v2/web/",
  "/media/majestic-minang/web/",
  "/media/adventure-wedding-pixel/",
  "/media/elegant/decor/",
  "/media/elegant/icons/",
  "/media/elegant/backgrounds/",
  "/media/brand/",
  "/media/prewedding/",
  "/jade-pavilion/bg-",
  "/gazebo.webp",
  "/peacock.webp",
  "/portrait-gold-frame",
  "/garden-lawn",
  "/palm-left",
  "/palm-right",
  "/logo-bni",
  "/logo-bca",
  "/logo-bri",
  "/logo-mandiri",
  "/logo-bsi",
  "/chip-atm",
  "/chip-sim",
  "/gift-icon",
  "/rose-pink-red",
  "/portrait-flower",
  "/floral.",
  "/orchid",
  "/peony",
  "/hydrangea",
  "/siger",
  "/decor/",
  "/icons/",
  "/ornaments/",
  "/ornament-",
  "/flower-",
  "-flower.",
  "/floral-",
  "/curtain",
  "/woodland",
  "/wisteria",
  "/pavilion",
  "/bluebird",
  "/koi-pond",
  "/warnabingkai",
  "/arch-frame",
  "/frame-akhir",
  "/tapestry",
  "/rumah-gadang",
  "/payung",
  "/golden-tree",
  "/sky-backdrop",
  "/bank-",
  ".svg",
];

export function unwrapRawImgSrc(img: HTMLImageElement): string {
  const attr = img.getAttribute("src") || img.currentSrc || img.src || "";
  if (attr.includes("/_next/image")) {
    try {
      const parsed = new URL(attr, "http://localhost");
      return parsed.searchParams.get("url") || attr;
    } catch {
      return attr;
    }
  }
  return attr;
}

export function isExcludedDecorativeImg(img: HTMLImageElement): boolean {
  if (img.closest("[data-photo-editor-overlay]")) return true;
  if (img.dataset.photoExclude === "true") return true;

  const rawSrc = unwrapRawImgSrc(img).toLowerCase();
  if (!rawSrc || rawSrc.startsWith("data:image/svg")) return true;
  for (const pat of STATIC_DECOR_PATTERNS) {
    if (rawSrc.includes(pat)) return true;
  }

  if (img.getAttribute("aria-hidden") === "true" && !img.dataset.photoSlot) {
    return true;
  }

  if (
    !img.dataset.photoSlot &&
    img.closest('[class*="brand" i], [class*="gift" i], [class*="bank" i], .brand-signature')
  ) {
    return true;
  }

  const lightboxAncestor = img.closest(
    '[class*="lightbox" i], [aria-label*="Lightbox" i], [aria-label*="Perbesar" i]',
  );
  if (lightboxAncestor && !lightboxAncestor.matches("button")) {
    return true;
  }

  return false;
}

export function isElementVisiblyRendered(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.closest("[hidden], [inert]")) return false;
  const ariaHiddenSlide = el.closest('[data-slide-index][aria-hidden="true"]');
  if (ariaHiddenSlide) return false;
  let curr: HTMLElement | null = el;
  while (curr && curr !== document.body) {
    const style = window.getComputedStyle(curr);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    curr = curr.parentElement;
  }
  const rect = el.getBoundingClientRect();
  return rect.width >= 24 && rect.height >= 24;
}

export function findClippingFrameElement(img: HTMLImageElement): HTMLElement {
  let curr: HTMLElement | null = img.parentElement;
  for (let depth = 0; curr && depth < 5; depth += 1) {
    const computed = window.getComputedStyle(curr);
    const maskImg =
      computed.maskImage ||
      computed.getPropertyValue("-webkit-mask-image") ||
      "none";
    if (
      computed.overflow === "hidden" ||
      computed.overflowX === "hidden" ||
      computed.overflowY === "hidden" ||
      (maskImg && maskImg !== "none") ||
      curr.tagName === "BUTTON"
    ) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return img.parentElement ?? img;
}

export function findSafeModeBWrapper(
  clipFrameEl: HTMLElement,
  supportsModeB: boolean,
): HTMLElement | null {
  if (!supportsModeB) return null;
  let candidate: HTMLElement = clipFrameEl;
  let curr: HTMLElement | null = clipFrameEl.parentElement;
  for (let depth = 0; curr && depth < 3; depth += 1) {
    if (
      curr.tagName === "SECTION" ||
      curr.tagName === "MAIN" ||
      curr.tagName === "ARTICLE" ||
      curr.hasAttribute("data-reveal")
    ) {
      break;
    }
    const cls = curr.className || "";
    if (/outer|frame|arch|cameo|medallion|portrait|media/i.test(cls)) {
      candidate = curr;
    }
    curr = curr.parentElement;
  }
  return candidate;
}

export function discoverEditablePhotoTargets(
  rootEl: HTMLElement,
  invitation: Invitation,
  spec: TemplatePhotoEditorSpec,
): DiscoveredPhotoTarget[] {
  const imgs = Array.from(rootEl.querySelectorAll<HTMLImageElement>("img"));
  const overrides = (invitation.theme_overrides ?? {}) as Record<string, unknown>;
  const groomFirst = overrides.name_order === "groom-first";

  const galleryOccurrenceCounts = new Map<string, number>();
  let galleryDisplayCounter = 0;
  let salamCounter = 0;
  let couplePersonCounter = 0;

  const targets: DiscoveredPhotoTarget[] = [];

  for (const img of imgs) {
    if (isExcludedDecorativeImg(img)) continue;

    const slideAncestor = img.closest<HTMLElement>("[data-slide-index]");
    const slideIdxRaw = slideAncestor?.getAttribute("data-slide-index");
    const slideIndex =
      slideIdxRaw !== null && slideIdxRaw !== undefined && /^\d+$/.test(slideIdxRaw)
        ? Number.parseInt(slideIdxRaw, 10)
        : undefined;

    let slotId = img.dataset.photoSlot?.trim() || "";
    let galleryDisplayIndex: number | undefined;

    if (!slotId) {
      const inGallery = Boolean(
        img.closest(
          '#galeri, #gallery, [data-testid^="editorial-gallery-"], .gallery-grid, [class*="gallery" i], [class*="episodes" i]',
        ),
      );
      const inSalam = Boolean(img.closest('[data-slide-id="salam"], [class*="salam" i]'));
      const inStory = Boolean(
        img.closest('#kisah, #cerita, #story, [id*="story" i], [class*="story" i]'),
      );
      const inCouple = Boolean(
        img.closest(
          '#mempelai, #pemeran, [data-slide-id="couple"], [id*="couple" i], [class*="couple" i], [class*="people" i], [class*="cast" i], .person-card',
        ),
      );
      const inClosing = Boolean(
        img.closest('#penutup, [data-slide-id="thanks"], footer, [class*="closing" i]'),
      );
      const inSaveDate = Boolean(
        img.closest('[class*="saveDate" i], [class*="countdownPhoto" i]'),
      );
      const inMedallionOrProfile = Boolean(
        img.closest('.hero-medallion, [class*="medallion" i], [class*="profile" i]'),
      );
      const inCoverOrHero = Boolean(
        img.closest(
          '#home, #pembuka, [data-slide-id="opening"], aside[class*="showcase" i], .desktop-showcase, [class*="cover" i], [class*="hero" i], [class*="billboard" i]',
        ),
      );

      if (inCouple) {
        const roleEl = img.closest<HTMLElement>("[data-role]");
        const explicitRole = roleEl?.getAttribute("data-role");
        const personCardCls = (img.closest(".person-card")?.className || "").toLowerCase();
        if (explicitRole === "bride" || personCardCls.includes("bride-card")) {
          slotId = "bride_photo";
        } else if (explicitRole === "groom" || personCardCls.includes("groom-card")) {
          slotId = "groom_photo";
        } else {
          const altLower = (img.getAttribute("alt") || "").toLowerCase();
          const brideShort = (invitation.bride_short_name || "").toLowerCase();
          const groomShort = (invitation.groom_short_name || "").toLowerCase();
          if (brideShort && altLower.includes(brideShort) && (!groomShort || !altLower.includes(groomShort))) {
            slotId = "bride_photo";
          } else if (groomShort && altLower.includes(groomShort) && (!brideShort || !altLower.includes(brideShort))) {
            slotId = "groom_photo";
          } else {
            const firstSlot = groomFirst ? "groom_photo" : "bride_photo";
            const secondSlot = groomFirst ? "bride_photo" : "groom_photo";
            slotId = couplePersonCounter === 0 ? firstSlot : secondSlot;
          }
          couplePersonCounter += 1;
        }
      } else if (inSalam) {
        slotId = `salam_${Math.min(2, salamCounter)}`;
        salamCounter += 1;
      } else if (inStory) {
        slotId = "story_image";
      } else if (inGallery) {
        const token = extractCanonicalAssetToken(unwrapRawImgSrc(img)) || `item-${galleryDisplayCounter}`;
        const occ = galleryOccurrenceCounts.get(token) ?? 0;
        galleryOccurrenceCounts.set(token, occ + 1);
        slotId = buildStableGallerySlotId(unwrapRawImgSrc(img), occ);
        galleryDisplayIndex = galleryDisplayCounter;
        galleryDisplayCounter += 1;
      } else if (inSaveDate) {
        slotId = "save_date";
      } else if (inMedallionOrProfile && spec.supportedNamedSlots.includes("profile")) {
        slotId = "profile";
      } else if (inCoverOrHero) {
        slotId = "cover";
      } else if (inClosing) {
        slotId = "closing_photo";
      } else {
        const imgToken = extractCanonicalAssetToken(unwrapRawImgSrc(img));
        const coverToken = extractCanonicalAssetToken(
          String(overrides.cover_photo_path ?? invitation.cover_path ?? ""),
        );
        const profileToken = extractCanonicalAssetToken(String(invitation.profile_path ?? ""));
        const brideToken = extractCanonicalAssetToken(String(invitation.bride_photo_path ?? ""));
        const groomToken = extractCanonicalAssetToken(String(invitation.groom_photo_path ?? ""));
        const storyToken = extractCanonicalAssetToken(String(invitation.story_image_path ?? ""));

        if (imgToken && imgToken === profileToken && spec.supportedNamedSlots.includes("profile")) {
          slotId = "profile";
        } else if (imgToken && imgToken === brideToken) {
          slotId = "bride_photo";
        } else if (imgToken && imgToken === groomToken) {
          slotId = "groom_photo";
        } else if (imgToken && imgToken === storyToken) {
          slotId = "story_image";
        } else if (imgToken && imgToken === coverToken) {
          slotId = "cover";
        } else {
          continue;
        }
      }
    }

    const clipFrameEl = findClippingFrameElement(img);
    const supportsModeB = doesSlotSupportModeB(spec, slotId);
    const modeBFrameEl = findSafeModeBWrapper(clipFrameEl, supportsModeB);
    const visible = isElementVisiblyRendered(clipFrameEl);

    targets.push({
      slotId,
      label: formatPhotoSlotLabel(slotId, galleryDisplayIndex),
      imgEl: img,
      clipFrameEl,
      modeBFrameEl,
      supportsModeB,
      slideIndex,
      visible,
    });
  }

  return targets;
}

function captureOriginalInlineStyle(
  el: HTMLElement,
  map: WeakMap<HTMLElement, SavedInlineStyle>,
): SavedInlineStyle {
  const existing = map.get(el);
  if (existing) return existing;
  const saved: SavedInlineStyle = {
    objectFit: el.style.objectFit,
    objectPosition: el.style.objectPosition,
    transform: el.style.transform,
    transformOrigin: el.style.transformOrigin,
    clipPath: el.style.clipPath,
    willChange: el.style.willChange,
  };
  map.set(el, saved);
  return saved;
}

export function applyPhotoTransformToDomTarget(
  target: DiscoveredPhotoTarget,
  entry: PhotoTransformEntry | undefined,
  origStyles: WeakMap<HTMLElement, SavedInlineStyle>,
) {
  const origImg = captureOriginalInlineStyle(target.imgEl, origStyles);
  if (!entry || isIdentityPhotoTransform(entry)) {
    target.imgEl.style.objectFit = origImg.objectFit;
    target.imgEl.style.objectPosition = origImg.objectPosition;
    target.imgEl.style.transform = origImg.transform;
    target.imgEl.style.transformOrigin = origImg.transformOrigin;
    target.imgEl.style.clipPath = origImg.clipPath;
    target.imgEl.style.willChange = origImg.willChange;
  } else {
    target.imgEl.style.objectFit = entry.fit;
    target.imgEl.style.objectPosition = `${entry.focalX}% ${entry.focalY}%`;
    target.imgEl.style.transformOrigin = `${entry.focalX}% ${entry.focalY}%`;
    target.imgEl.style.transform = `translate3d(${entry.x}%, ${entry.y}%, 0) scale(${entry.scale}) rotate(${entry.rotation}deg)`;
    target.imgEl.style.willChange = "transform";
    if (
      entry.crop &&
      (entry.crop.top > 0 || entry.crop.right > 0 || entry.crop.bottom > 0 || entry.crop.left > 0)
    ) {
      target.imgEl.style.clipPath = `inset(${entry.crop.top}% ${entry.crop.right}% ${entry.crop.bottom}% ${entry.crop.left}%)`;
    } else {
      target.imgEl.style.clipPath = origImg.clipPath;
    }
  }

  if (target.modeBFrameEl) {
    const origFrame = captureOriginalInlineStyle(target.modeBFrameEl, origStyles);
    const fs = entry?.frameScale ?? 1;
    const fx = entry?.frameOffsetX ?? 0;
    const fy = entry?.frameOffsetY ?? 0;
    if (
      !target.supportsModeB ||
      !entry ||
      (Math.abs(fs - 1) <= 0.001 && Math.abs(fx) <= 0.001 && Math.abs(fy) <= 0.001)
    ) {
      target.modeBFrameEl.style.transform = origFrame.transform;
      target.modeBFrameEl.style.transformOrigin = origFrame.transformOrigin;
    } else {
      target.modeBFrameEl.style.transformOrigin = "center center";
      target.modeBFrameEl.style.transform = `translate3d(${fx}%, ${fy}%, 0) scale(${fs})`;
    }
  }
}
