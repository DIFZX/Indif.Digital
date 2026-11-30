"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  DEFAULT_PHOTO_CROP,
  DEFAULT_PHOTO_TRANSFORM,
  isIdentityPhotoTransform,
  normalizePhotoTransformEntry,
  readPhotoTransformsFromOverrides,
  type PhotoTransformEntry,
  type PhotoTransformsMap,
} from "@/lib/photo-transforms";
import {
  PHOTO_EDITOR_CHANNEL,
  parentToPreviewMessageSchema,
  resolveTemplatePhotoEditorSpec,
  type DetectedPhotoSlotSummary,
  type PreviewToParentMessage,
} from "@/lib/photo-editor-registry";
import type { Invitation } from "@/lib/types";
import {
  applyPhotoTransformToDomTarget,
  discoverEditablePhotoTargets,
  type DiscoveredPhotoTarget,
  type SavedInlineStyle,
} from "./photo-dom-utils";
import styles from "./photo-editor-overlay.module.css";

export type PhotoEditorBridgeConfig = {
  invitationId: string;
  sessionToken: string;
};

type RuntimeProps = {
  invitation: Invitation;
  editorBridge?: PhotoEditorBridgeConfig;
  children: ReactNode;
};

type RectBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

type OverlayViewSnapshot = {
  selRect: RectBox | null;
  selLabel: string;
  selSupportsModeB: boolean;
  selEntry: Required<PhotoTransformEntry> | null;
  hovRect: RectBox | null;
  hovLabel: string;
  portalTarget: HTMLElement | null;
  viewportW: number;
  viewportH: number;
};

const EMPTY_OVERLAY_VIEW: OverlayViewSnapshot = {
  selRect: null,
  selLabel: "",
  selSupportsModeB: false,
  selEntry: null,
  hovRect: null,
  hovLabel: "",
  portalTarget: null,
  viewportW: 390,
  viewportH: 640,
};

const subscribeNoop = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toRectBox(domRect: DOMRect): RectBox {
  return {
    left: domRect.left,
    top: domRect.top,
    right: domRect.right,
    bottom: domRect.bottom,
    width: domRect.width,
    height: domRect.height,
  };
}

function getCompleteEntry(entry: PhotoTransformEntry | undefined): Required<PhotoTransformEntry> {
  if (!entry) {
    return {
      ...DEFAULT_PHOTO_TRANSFORM,
      crop: { ...DEFAULT_PHOTO_CROP },
    };
  }
  return {
    x: entry.x ?? 0,
    y: entry.y ?? 0,
    scale: entry.scale ?? 1,
    rotation: entry.rotation ?? 0,
    fit: entry.fit ?? "cover",
    lockAspectRatio: entry.lockAspectRatio ?? true,
    focalX: entry.focalX ?? 50,
    focalY: entry.focalY ?? 50,
    crop: entry.crop ? { ...entry.crop } : { ...DEFAULT_PHOTO_CROP },
    frameScale: entry.frameScale ?? 1,
    frameOffsetX: entry.frameOffsetX ?? 0,
    frameOffsetY: entry.frameOffsetY ?? 0,
  };
}

type ActiveGesture =
  | {
      kind: "pan";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      rectWidth: number;
      rectHeight: number;
      startEntry: Required<PhotoTransformEntry>;
      mode: "photo" | "frame";
    }
  | {
      kind: "corner";
      pointerId: number;
      corner: "nw" | "ne" | "sw" | "se";
      centerX: number;
      centerY: number;
      startDist: number;
      rectWidth: number;
      rectHeight: number;
      startClientX: number;
      startClientY: number;
      startEntry: Required<PhotoTransformEntry>;
      mode: "photo" | "frame" | "crop";
    }
  | {
      kind: "crop-edge";
      pointerId: number;
      edge: "n" | "e" | "s" | "w";
      startClientX: number;
      startClientY: number;
      rectWidth: number;
      rectHeight: number;
      startEntry: Required<PhotoTransformEntry>;
    }
  | {
      kind: "rotate";
      pointerId: number;
      centerX: number;
      centerY: number;
      startAngleRad: number;
      startRotation: number;
      startEntry: Required<PhotoTransformEntry>;
    }
  | {
      kind: "focal";
      pointerId: number;
      rectLeft: number;
      rectTop: number;
      rectWidth: number;
      rectHeight: number;
      startEntry: Required<PhotoTransformEntry>;
    }
  | {
      kind: "pinch";
      startDist: number;
      startMidX: number;
      startMidY: number;
      rectWidth: number;
      rectHeight: number;
      startEntry: Required<PhotoTransformEntry>;
    };

export function PhotoEditorRuntime({ invitation, editorBridge, children }: RuntimeProps) {
  const portalMounted = useSyncExternalStore(subscribeNoop, getClientMounted, getServerMounted);

  const rootRef = useRef<HTMLDivElement>(null);
  const origStylesRef = useRef<WeakMap<HTMLElement, SavedInlineStyle>>(new WeakMap());
  const targetsRef = useRef<DiscoveredPhotoTarget[]>([]);

  const initialTransforms = useMemo(
    () => readPhotoTransformsFromOverrides(invitation.theme_overrides),
    [invitation.theme_overrides],
  );
  const spec = useMemo(
    () => resolveTemplatePhotoEditorSpec(invitation.template.slug, invitation.theme_overrides),
    [invitation.template.slug, invitation.theme_overrides],
  );

  const transformsRef = useRef<PhotoTransformsMap>(initialTransforms);
  const selectedSlotRef = useRef<string | null>(null);
  const hoveredSlotRef = useRef<string | null>(null);

  const [interactiveMode, setInteractiveMode] = useState<"edit" | "preview">("edit");
  const [editingMode, setEditingMode] = useState<"photo" | "frame">("photo");
  const [cropModeActive, setCropModeActive] = useState(false);
  const [showFocalPin, setShowFocalPin] = useState(true);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [overlayView, setOverlayView] = useState<OverlayViewSnapshot>(EMPTY_OVERLAY_VIEW);

  const gestureRef = useRef<ActiveGesture | null>(null);
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const liveDraftEntryRef = useRef<PhotoTransformEntry | null>(null);
  const rafMoveIdRef = useRef<number | null>(null);

  const postToParent = useCallback(
    (msg: PreviewToParentMessage) => {
      if (!editorBridge || typeof window === "undefined") return;
      if (window.parent === window) return;
      window.parent.postMessage(msg, window.location.origin);
    },
    [editorBridge],
  );

  const buildDetectedSummary = useCallback((targets: DiscoveredPhotoTarget[]): DetectedPhotoSlotSummary[] => {
    const bySlot = new Map<string, DetectedPhotoSlotSummary>();
    for (const t of targets) {
      const prev = bySlot.get(t.slotId);
      if (!prev || (!prev.visible && t.visible)) {
        bySlot.set(t.slotId, {
          slotId: t.slotId,
          label: t.label,
          supportsModeB: t.supportsModeB,
          ...(t.slideIndex !== undefined ? { slideIndex: t.slideIndex } : {}),
          visible: t.visible,
        });
      }
    }
    return Array.from(bySlot.values());
  }, []);

  const refreshOverlayView = useCallback(() => {
    if (!editorBridge || typeof window === "undefined") return;
    const selId = selectedSlotRef.current;
    const hovId = hoveredSlotRef.current;
    const targets = targetsRef.current;

    const selTarget = selId
      ? (targets.find((t) => t.slotId === selId && t.visible) ??
          targets.find((t) => t.slotId === selId) ??
          null)
      : null;
    const hovTarget =
      hovId && hovId !== selId
        ? (targets.find((t) => t.slotId === hovId && t.visible) ?? null)
        : null;

    const openDialog =
      selTarget?.clipFrameEl.closest<HTMLElement>("dialog[open]") ??
      hovTarget?.clipFrameEl.closest<HTMLElement>("dialog[open]") ??
      null;

    setOverlayView({
      selRect:
        selTarget && selTarget.visible ? toRectBox(selTarget.clipFrameEl.getBoundingClientRect()) : null,
      selLabel: selTarget?.label ?? "",
      selSupportsModeB: Boolean(selTarget?.supportsModeB),
      selEntry: selId ? getCompleteEntry(transformsRef.current[selId]) : null,
      hovRect:
        hovTarget && hovTarget.visible ? toRectBox(hovTarget.clipFrameEl.getBoundingClientRect()) : null,
      hovLabel: hovTarget?.label ?? "",
      portalTarget: openDialog ?? document.body,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    });
  }, [editorBridge]);

  const syncDomTransforms = useCallback(
    (activeMap: PhotoTransformsMap) => {
      const rootEl = rootRef.current;
      if (!rootEl) return;
      const discovered = discoverEditablePhotoTargets(rootEl, invitation, spec);
      targetsRef.current = discovered;

      for (const target of discovered) {
        applyPhotoTransformToDomTarget(target, activeMap[target.slotId], origStylesRef.current);
      }
    },
    [invitation, spec],
  );

  useLayoutEffect(() => {
    transformsRef.current = initialTransforms;
    syncDomTransforms(initialTransforms);
  }, [initialTransforms, syncDomTransforms]);

  // Observe lazy-mounted slides (`majestic-minang-slide`) or opened dialogs (`adventure-wedding-pixel`)
  useEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl) return;

    let scheduled = false;
    const refresh = () => {
      scheduled = false;
      syncDomTransforms(transformsRef.current);
      if (editorBridge) {
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "slots-updated",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          detectedSlots: buildDetectedSummary(targetsRef.current),
        });
      }
      refreshOverlayView();
    };

    const observer = new MutationObserver(() => {
      if (!scheduled) {
        scheduled = true;
        window.setTimeout(refresh, 0);
      }
    });

    observer.observe(rootEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-inview", "aria-hidden", "hidden", "open", "src"],
    });

    let readyTimer: number | undefined;
    if (editorBridge) {
      readyTimer = window.setTimeout(() => {
        syncDomTransforms(transformsRef.current);
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "ready",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          templateSlug: spec.slug,
          detectedSlots: buildDetectedSummary(targetsRef.current),
        });
        refreshOverlayView();
      }, 0);
    }

    return () => {
      observer.disconnect();
      if (readyTimer !== undefined) window.clearTimeout(readyTimer);
    };
  }, [buildDetectedSummary, editorBridge, postToParent, refreshOverlayView, spec.slug, syncDomTransforms]);

  // Keep selection box aligned on scroll, resize, and CSS entrance animations
  useEffect(() => {
    if (!editorBridge || interactiveMode !== "edit") return;
    let raf = 0;
    const onViewportChange = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        syncDomTransforms(transformsRef.current);
        refreshOverlayView();
      });
    };
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);

    let trackRaf = 0;
    let lastSig = "";
    const trackSelectedRect = () => {
      const selId = selectedSlotRef.current;
      if (selId) {
        const current =
          targetsRef.current.find((t) => t.slotId === selId && t.visible) ??
          targetsRef.current.find((t) => t.slotId === selId);
        if (current?.clipFrameEl.isConnected) {
          const r = current.clipFrameEl.getBoundingClientRect();
          const sig = `${Math.round(r.left)}:${Math.round(r.top)}:${Math.round(r.width)}:${Math.round(r.height)}`;
          if (sig !== lastSig) {
            lastSig = sig;
            refreshOverlayView();
          }
        }
      }
      trackRaf = window.requestAnimationFrame(trackSelectedRect);
    };
    if (selectedSlotId) {
      trackRaf = window.requestAnimationFrame(trackSelectedRect);
    }

    return () => {
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
      if (raf) window.cancelAnimationFrame(raf);
      if (trackRaf) window.cancelAnimationFrame(trackRaf);
    };
  }, [editorBridge, interactiveMode, refreshOverlayView, selectedSlotId, syncDomTransforms]);

  const navigateToSlotInPreview = useCallback(
    (slotId: string) => {
      const rootEl = rootRef.current;
      if (!rootEl) return;

      if (spec.slug === "adventure-wedding-pixel") {
        if (slotId === "bride_photo" || slotId === "groom_photo") {
          const btn = rootEl.querySelector<HTMLButtonElement>(
            'button[aria-label*="Mempelai" i], button[aria-label*="Pasangan" i], nav button:first-of-type',
          );
          const coupleNavImg = rootEl.querySelector<HTMLImageElement>('img[src*="nav-couple"]');
          (coupleNavImg?.closest("button") ?? btn)?.click();
        } else if (slotId.startsWith("gallery::")) {
          const galNavImg = rootEl.querySelector<HTMLImageElement>('img[src*="nav-gallery"]');
          galNavImg?.closest("button")?.click();
        }
        window.setTimeout(() => {
          syncDomTransforms(transformsRef.current);
          refreshOverlayView();
        }, 140);
        return;
      }

      const latest = discoverEditablePhotoTargets(rootEl, invitation, spec);
      targetsRef.current = latest;
      const match =
        latest.find((t) => t.slotId === slotId && t.visible) ??
        latest.find((t) => t.slotId === slotId);

      if (match?.slideIndex !== undefined && spec.slideNavigationSupported) {
        const navButtons = Array.from(rootEl.querySelectorAll<HTMLButtonElement>("nav button"));
        if (navButtons[match.slideIndex]) {
          navButtons[match.slideIndex].click();
          window.setTimeout(() => {
            syncDomTransforms(transformsRef.current);
            refreshOverlayView();
          }, 120);
          return;
        }
      } else if (!match && slotId.startsWith("gallery::") && spec.slideNavigationSupported) {
        const navButtons = Array.from(rootEl.querySelectorAll<HTMLButtonElement>("nav button"));
        for (const gSlideIdx of [9, 10, 11]) {
          navButtons[gSlideIdx]?.click();
        }
        window.setTimeout(() => {
          const afterMount = discoverEditablePhotoTargets(rootEl, invitation, spec);
          targetsRef.current = afterMount;
          const mountedMatch = afterMount.find((t) => t.slotId === slotId);
          if (mountedMatch?.slideIndex !== undefined) {
            navButtons[mountedMatch.slideIndex]?.click();
          }
          syncDomTransforms(transformsRef.current);
          refreshOverlayView();
        }, 140);
        return;
      }

      if (match?.clipFrameEl) {
        const scrollTargetIntoCenter = () => {
          if (document.body.style.overflow === "hidden") {
            document.body.style.overflow = "";
          }
          match.clipFrameEl.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
          syncDomTransforms(transformsRef.current);
          refreshOverlayView();
        };
        scrollTargetIntoCenter();
        window.setTimeout(scrollTargetIntoCenter, 180);
        window.setTimeout(scrollTargetIntoCenter, 480);
      } else {
        refreshOverlayView();
      }
    },
    [invitation, refreshOverlayView, spec, syncDomTransforms],
  );

  // Strict postMessage listener from authenticated parent Admin Editor
  useEffect(() => {
    if (!editorBridge) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window.parent) return;
      if (!event.data || typeof event.data !== "object") return;
      if ((event.data as { channel?: unknown }).channel !== PHOTO_EDITOR_CHANNEL) return;

      const parsed = parentToPreviewMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      const msg = parsed.data;
      if (
        msg.invitationId !== editorBridge.invitationId ||
        msg.sessionToken !== editorBridge.sessionToken
      ) {
        return;
      }

      if (msg.type === "sync-state") {
        if (msg.interactiveMode !== "edit") {
          hoveredSlotRef.current = null;
        }
        selectedSlotRef.current = msg.selectedSlotId;
        transformsRef.current = msg.transforms;
        setInteractiveMode(msg.interactiveMode);
        setEditingMode(msg.editingMode);
        setSelectedSlotId(msg.selectedSlotId);
        syncDomTransforms(msg.transforms);
        refreshOverlayView();
      } else if (msg.type === "focus-slot") {
        selectedSlotRef.current = msg.slotId;
        setSelectedSlotId(msg.slotId);
        navigateToSlotInPreview(msg.slotId);
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [editorBridge, navigateToSlotInPreview, refreshOverlayView, syncDomTransforms]);

  // Direct click/hover selection on photos inside Live Preview when in Edit mode
  useEffect(() => {
    if (!editorBridge || interactiveMode !== "edit") return;
    const rootEl = rootRef.current;
    if (!rootEl) return;

    const findHitTarget = (clientX: number, clientY: number): DiscoveredPhotoTarget | null => {
      const candidates = targetsRef.current.filter((t) => t.visible);
      for (let i = candidates.length - 1; i >= 0; i -= 1) {
        const cand = candidates[i];
        const rect = cand.clipFrameEl.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return cand;
        }
      }
      return null;
    };

    const onPointerMovePassive = (e: PointerEvent) => {
      if (gestureRef.current) return;
      const targetNode = e.target as HTMLElement | null;
      if (targetNode?.closest("[data-photo-editor-overlay]")) return;
      const hit = findHitTarget(e.clientX, e.clientY);
      const nextHov = hit ? hit.slotId : null;
      if (hoveredSlotRef.current !== nextHov) {
        hoveredSlotRef.current = nextHov;
        refreshOverlayView();
      }
    };

    const onClickCapture = (e: MouseEvent) => {
      const targetNode = e.target as HTMLElement | null;
      if (targetNode?.closest("[data-photo-editor-overlay]")) return;
      if (
        targetNode?.closest(
          'nav, input, textarea, select, a[href], [class*="openBtn" i], [class*="goldCtaBtn" i], [class*="musicBtn" i], [class*="scrollCue" i]',
        )
      ) {
        return;
      }

      const hit = findHitTarget(e.clientX, e.clientY);
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        selectedSlotRef.current = hit.slotId;
        setSelectedSlotId(hit.slotId);
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "select-slot",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          slotId: hit.slotId,
        });
        refreshOverlayView();
      } else if (selectedSlotRef.current) {
        selectedSlotRef.current = null;
        setSelectedSlotId(null);
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "select-slot",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          slotId: null,
        });
        refreshOverlayView();
      }
    };

    rootEl.addEventListener("pointermove", onPointerMovePassive, { passive: true });
    rootEl.addEventListener("click", onClickCapture, true);
    return () => {
      rootEl.removeEventListener("pointermove", onPointerMovePassive);
      rootEl.removeEventListener("click", onClickCapture, true);
    };
  }, [editorBridge, interactiveMode, postToParent, refreshOverlayView]);

  const applyAndEmitEntry = useCallback(
    (slotId: string, rawNext: PhotoTransformEntry, commit: boolean) => {
      const normalized = normalizePhotoTransformEntry(rawNext);
      liveDraftEntryRef.current = normalized;

      const nextMap: PhotoTransformsMap = { ...transformsRef.current };
      if (isIdentityPhotoTransform(normalized)) {
        delete nextMap[slotId];
      } else {
        nextMap[slotId] = normalized;
      }
      transformsRef.current = nextMap;

      for (const target of targetsRef.current) {
        if (target.slotId === slotId) {
          applyPhotoTransformToDomTarget(target, nextMap[slotId], origStylesRef.current);
        }
      }

      refreshOverlayView();

      if (editorBridge) {
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "live-transform",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          slotId,
          entry: normalized,
          commit,
        });
      }
    },
    [editorBridge, postToParent, refreshOverlayView],
  );

  // Keyboard shortcuts inside preview iframe (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, Arrow nudge, `+`/`-`, `0`, `Escape`)
  useEffect(() => {
    if (!editorBridge || interactiveMode !== "edit") return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.stopPropagation();
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "shortcut",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          action: e.shiftKey ? "redo" : "undo",
        });
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        e.stopPropagation();
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "shortcut",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          action: "redo",
        });
        return;
      }

      const activeSlot = selectedSlotRef.current;
      if (!activeSlot) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (cropModeActive) {
          setCropModeActive(false);
        } else {
          selectedSlotRef.current = null;
          setSelectedSlotId(null);
          postToParent({
            channel: PHOTO_EDITOR_CHANNEL,
            type: "select-slot",
            invitationId: editorBridge.invitationId,
            sessionToken: editorBridge.sessionToken,
            slotId: null,
          });
          refreshOverlayView();
        }
        return;
      }

      if (e.key === "0" && !mod) {
        e.preventDefault();
        e.stopPropagation();
        postToParent({
          channel: PHOTO_EDITOR_CHANNEL,
          type: "shortcut",
          invitationId: editorBridge.invitationId,
          sessionToken: editorBridge.sessionToken,
          action: "reset",
        });
        return;
      }

      const curr = getCompleteEntry(transformsRef.current[activeSlot]);
      const step = e.shiftKey ? 5 : 1;

      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (editingMode === "frame") {
          applyAndEmitEntry(
            activeSlot,
            {
              ...curr,
              frameOffsetX: clamp(curr.frameOffsetX + dx, -20, 20),
              frameOffsetY: clamp(curr.frameOffsetY + dy, -20, 20),
            },
            true,
          );
        } else {
          applyAndEmitEntry(
            activeSlot,
            {
              ...curr,
              x: clamp(curr.x + dx, -100, 100),
              y: clamp(curr.y + dy, -100, 100),
            },
            true,
          );
        }
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        e.stopPropagation();
        applyAndEmitEntry(
          activeSlot,
          { ...curr, scale: clamp(curr.scale + 0.08, 0.2, 4) },
          true,
        );
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        e.stopPropagation();
        applyAndEmitEntry(
          activeSlot,
          { ...curr, scale: clamp(curr.scale - 0.08, 0.2, 4) },
          true,
        );
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [applyAndEmitEntry, cropModeActive, editingMode, editorBridge, interactiveMode, postToParent, refreshOverlayView]);

  const effectiveEditingMode =
    editingMode === "frame" && overlayView.selSupportsModeB ? "frame" : "photo";

  const handleGestureStart = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const activeSlot = selectedSlotRef.current;
    if (!activeSlot) return;
    const target =
      targetsRef.current.find((t) => t.slotId === activeSlot && t.visible) ??
      targetsRef.current.find((t) => t.slotId === activeSlot);
    if (!target) return;

    const ds = e.currentTarget.dataset;
    const kind = ds.gestureKind || "pan";
    const modeAttr = (ds.gestureMode || "photo") as "photo" | "frame" | "crop";

    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = target.clipFrameEl.getBoundingClientRect();
    const curr = getCompleteEntry(transformsRef.current[activeSlot]);
    liveDraftEntryRef.current = curr;
    const rw = Math.max(24, rect.width);
    const rh = Math.max(24, rect.height);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    if (touchPointersRef.current.size === 2) {
      const pts = Array.from(touchPointersRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      gestureRef.current = {
        kind: "pinch",
        startDist: dist,
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        rectWidth: rw,
        rectHeight: rh,
        startEntry: curr,
      };
    } else if (kind === "pan") {
      gestureRef.current = {
        kind: "pan",
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        rectWidth: rw,
        rectHeight: rh,
        startEntry: curr,
        mode: modeAttr === "frame" ? "frame" : "photo",
      };
    } else if (kind === "corner") {
      const corner = (ds.gestureCorner || "se") as "nw" | "ne" | "sw" | "se";
      gestureRef.current = {
        kind: "corner",
        pointerId: e.pointerId,
        corner,
        centerX: cx,
        centerY: cy,
        startDist: Math.max(12, Math.hypot(e.clientX - cx, e.clientY - cy)),
        rectWidth: rw,
        rectHeight: rh,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startEntry: curr,
        mode: modeAttr,
      };
    } else if (kind === "crop-edge") {
      const edge = (ds.gestureEdge || "n") as "n" | "e" | "s" | "w";
      gestureRef.current = {
        kind: "crop-edge",
        pointerId: e.pointerId,
        edge,
        startClientX: e.clientX,
        startClientY: e.clientY,
        rectWidth: rw,
        rectHeight: rh,
        startEntry: curr,
      };
    } else if (kind === "rotate") {
      gestureRef.current = {
        kind: "rotate",
        pointerId: e.pointerId,
        centerX: cx,
        centerY: cy,
        startAngleRad: Math.atan2(e.clientY - cy, e.clientX - cx),
        startRotation: curr.rotation,
        startEntry: curr,
      };
    } else {
      gestureRef.current = {
        kind: "focal",
        pointerId: e.pointerId,
        rectLeft: rect.left,
        rectTop: rect.top,
        rectWidth: rw,
        rectHeight: rh,
        startEntry: curr,
      };
    }
    setIsDragging(true);
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      const activeSlot = selectedSlotRef.current;
      if (!gesture || !activeSlot) return;
      e.preventDefault();
      e.stopPropagation();

      if (touchPointersRef.current.has(e.pointerId)) {
        touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      const clientX = e.clientX;
      const clientY = e.clientY;
      const shiftKey = e.shiftKey;
      const pointerId = e.pointerId;

      if (rafMoveIdRef.current !== null) {
        window.cancelAnimationFrame(rafMoveIdRef.current);
      }

      rafMoveIdRef.current = window.requestAnimationFrame(() => {
        rafMoveIdRef.current = null;
        const g = gestureRef.current;
        const slotNow = selectedSlotRef.current;
        if (!g || !slotNow) return;

        if (g.kind === "pinch" && touchPointersRef.current.size >= 2) {
          const pts = Array.from(touchPointersRef.current.values());
          const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          const ratio = dist / g.startDist;
          const dxPct = ((midX - g.startMidX) / g.rectWidth) * 100;
          const dyPct = ((midY - g.startMidY) / g.rectHeight) * 100;
          applyAndEmitEntry(
            slotNow,
            {
              ...g.startEntry,
              scale: clamp(g.startEntry.scale * ratio, 0.2, 4),
              x: clamp(g.startEntry.x + dxPct, -100, 100),
              y: clamp(g.startEntry.y + dyPct, -100, 100),
            },
            false,
          );
          return;
        }

        if (g.kind === "pan" && g.pointerId === pointerId) {
          const dxPct = ((clientX - g.startClientX) / g.rectWidth) * 100;
          const dyPct = ((clientY - g.startClientY) / g.rectHeight) * 100;
          if (g.mode === "frame") {
            applyAndEmitEntry(
              slotNow,
              {
                ...g.startEntry,
                frameOffsetX: clamp(g.startEntry.frameOffsetX + dxPct, -20, 20),
                frameOffsetY: clamp(g.startEntry.frameOffsetY + dyPct, -20, 20),
              },
              false,
            );
          } else {
            applyAndEmitEntry(
              slotNow,
              {
                ...g.startEntry,
                x: clamp(g.startEntry.x + dxPct, -100, 100),
                y: clamp(g.startEntry.y + dyPct, -100, 100),
              },
              false,
            );
          }
        } else if (g.kind === "corner" && g.pointerId === pointerId) {
          if (g.mode === "crop") {
            const dxPct = ((clientX - g.startClientX) / g.rectWidth) * 100;
            const dyPct = ((clientY - g.startClientY) / g.rectHeight) * 100;
            const nextCrop = { ...g.startEntry.crop };
            if (g.corner.includes("n")) {
              nextCrop.top = clamp(g.startEntry.crop.top + dyPct, 0, Math.min(45, 78 - nextCrop.bottom));
            }
            if (g.corner.includes("s")) {
              nextCrop.bottom = clamp(g.startEntry.crop.bottom - dyPct, 0, Math.min(45, 78 - nextCrop.top));
            }
            if (g.corner.includes("w")) {
              nextCrop.left = clamp(g.startEntry.crop.left + dxPct, 0, Math.min(45, 78 - nextCrop.right));
            }
            if (g.corner.includes("e")) {
              nextCrop.right = clamp(g.startEntry.crop.right - dxPct, 0, Math.min(45, 78 - nextCrop.left));
            }
            applyAndEmitEntry(slotNow, { ...g.startEntry, crop: nextCrop }, false);
          } else {
            const distNow = Math.max(8, Math.hypot(clientX - g.centerX, clientY - g.centerY));
            const ratio = distNow / Math.max(12, g.startDist);
            if (g.mode === "frame") {
              applyAndEmitEntry(
                slotNow,
                { ...g.startEntry, frameScale: clamp(g.startEntry.frameScale * ratio, 0.75, 1.25) },
                false,
              );
            } else {
              applyAndEmitEntry(
                slotNow,
                { ...g.startEntry, scale: clamp(g.startEntry.scale * ratio, 0.2, 4) },
                false,
              );
            }
          }
        } else if (g.kind === "crop-edge" && g.pointerId === pointerId) {
          const dxPct = ((clientX - g.startClientX) / g.rectWidth) * 100;
          const dyPct = ((clientY - g.startClientY) / g.rectHeight) * 100;
          const nextCrop = { ...g.startEntry.crop };
          if (g.edge === "n") {
            nextCrop.top = clamp(g.startEntry.crop.top + dyPct, 0, Math.min(45, 78 - nextCrop.bottom));
          } else if (g.edge === "s") {
            nextCrop.bottom = clamp(g.startEntry.crop.bottom - dyPct, 0, Math.min(45, 78 - nextCrop.top));
          } else if (g.edge === "w") {
            nextCrop.left = clamp(g.startEntry.crop.left + dxPct, 0, Math.min(45, 78 - nextCrop.right));
          } else if (g.edge === "e") {
            nextCrop.right = clamp(g.startEntry.crop.right - dxPct, 0, Math.min(45, 78 - nextCrop.left));
          }
          applyAndEmitEntry(slotNow, { ...g.startEntry, crop: nextCrop }, false);
        } else if (g.kind === "rotate" && g.pointerId === pointerId) {
          const angleNow = Math.atan2(clientY - g.centerY, clientX - g.centerX);
          const deltaDeg = ((angleNow - g.startAngleRad) * 180) / Math.PI;
          let nextRot = g.startRotation + deltaDeg;
          while (nextRot > 180) nextRot -= 360;
          while (nextRot < -180) nextRot += 360;
          if (shiftKey) {
            nextRot = Math.round(nextRot / 15) * 15;
          } else {
            for (const snapAngle of [-180, -90, 0, 90, 180]) {
              if (Math.abs(nextRot - snapAngle) <= 2.2) {
                nextRot = snapAngle;
                break;
              }
            }
          }
          applyAndEmitEntry(
            slotNow,
            { ...g.startEntry, rotation: clamp(nextRot, -180, 180) },
            false,
          );
        } else if (g.kind === "focal" && g.pointerId === pointerId) {
          const fx = clamp(((clientX - g.rectLeft) / g.rectWidth) * 100, 0, 100);
          const fy = clamp(((clientY - g.rectTop) / g.rectHeight) * 100, 0, 100);
          applyAndEmitEntry(slotNow, { ...g.startEntry, focalX: fx, focalY: fy }, false);
        }
      });
    },
    [applyAndEmitEntry],
  );

  const endGesture = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      touchPointersRef.current.delete(e.pointerId);
      const activeSlot = selectedSlotRef.current;
      if (!gestureRef.current || !activeSlot) return;
      if (touchPointersRef.current.size > 0 && gestureRef.current.kind === "pinch") return;

      if (rafMoveIdRef.current !== null) {
        window.cancelAnimationFrame(rafMoveIdRef.current);
        rafMoveIdRef.current = null;
      }

      const finalEntry =
        liveDraftEntryRef.current ?? getCompleteEntry(transformsRef.current[activeSlot]);
      gestureRef.current = null;
      setIsDragging(false);
      applyAndEmitEntry(activeSlot, finalEntry, true);
    },
    [applyAndEmitEntry],
  );

  const { selRect, selLabel, selEntry, hovRect, hovLabel, portalTarget, viewportW, viewportH } =
    overlayView;
  const activePortalTarget =
    portalTarget ?? (portalMounted && typeof document !== "undefined" ? document.body : null);

  const toolbarWidth = 368;
  const toolbarLeft = selRect
    ? clamp(selRect.left + selRect.width / 2 - toolbarWidth / 2, 8, Math.max(8, viewportW - toolbarWidth - 8))
    : 8;
  const toolbarTop = selRect
    ? selRect.bottom + 96 <= viewportH
      ? selRect.bottom + 14
      : selRect.top >= 112
        ? selRect.top - 96
        : 8
    : 8;

  return (
    <div ref={rootRef} className={styles.runtimeContents}>
      {children}
      {portalMounted &&
        editorBridge &&
        interactiveMode === "edit" &&
        activePortalTarget &&
        createPortal(
          <div
            className={styles.overlayLayer}
            data-photo-editor-overlay="true"
            data-testid="photo-editor-overlay"
          >
            {hovRect && hovLabel && (
              <div
                className={styles.hoverOutline}
                style={{
                  left: `${hovRect.left}px`,
                  top: `${hovRect.top}px`,
                  width: `${hovRect.width}px`,
                  height: `${hovRect.height}px`,
                }}
              >
                <span className={styles.hoverBadge}>Klik untuk edit · {hovLabel}</span>
              </div>
            )}

            {selRect && selEntry && selectedSlotId && (
              <>
                <div
                  className={`${styles.selectionBox} ${isDragging ? styles.selectionBoxDragging : ""} ${
                    cropModeActive ? styles.selectionBoxCrop : ""
                  } ${effectiveEditingMode === "frame" ? styles.selectionBoxFrame : ""}`}
                  style={{
                    left: `${selRect.left}px`,
                    top: `${selRect.top}px`,
                    width: `${selRect.width}px`,
                    height: `${selRect.height}px`,
                  }}
                  data-testid="photo-selection-box"
                  data-selected-slot={selectedSlotId}
                  data-gesture-kind="pan"
                  data-gesture-mode={effectiveEditingMode}
                  onPointerDown={handleGestureStart}
                  onPointerMove={handlePointerMove}
                  onPointerUp={endGesture}
                  onPointerCancel={endGesture}
                  onWheel={(e) => {
                    if (!e.ctrlKey && !e.altKey) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const delta = e.deltaY < 0 ? 0.08 : -0.08;
                    applyAndEmitEntry(
                      selectedSlotId,
                      { ...selEntry, scale: clamp(selEntry.scale + delta, 0.2, 4) },
                      true,
                    );
                  }}
                >
                  {(cropModeActive ||
                    selEntry.crop.top > 0 ||
                    selEntry.crop.right > 0 ||
                    selEntry.crop.bottom > 0 ||
                    selEntry.crop.left > 0) && (
                    <>
                      <div className={styles.cropGrid} />
                      <div
                        className={styles.cropShadeTop}
                        style={{ left: 0, right: 0, top: 0, height: `${selEntry.crop.top}%` }}
                      />
                      <div
                        className={styles.cropShadeBottom}
                        style={{ left: 0, right: 0, bottom: 0, height: `${selEntry.crop.bottom}%` }}
                      />
                      <div
                        className={styles.cropShadeLeft}
                        style={{
                          left: 0,
                          top: `${selEntry.crop.top}%`,
                          bottom: `${selEntry.crop.bottom}%`,
                          width: `${selEntry.crop.left}%`,
                        }}
                      />
                      <div
                        className={styles.cropShadeRight}
                        style={{
                          right: 0,
                          top: `${selEntry.crop.top}%`,
                          bottom: `${selEntry.crop.bottom}%`,
                          width: `${selEntry.crop.right}%`,
                        }}
                      />
                    </>
                  )}

                  {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      aria-label={`Ubah ukuran sudut ${corner.toUpperCase()}`}
                      data-testid={`photo-handle-${corner}`}
                      className={`${styles.handle} ${
                        corner === "nw"
                          ? styles.handleNw
                          : corner === "ne"
                            ? styles.handleNe
                            : corner === "sw"
                              ? styles.handleSw
                              : styles.handleSe
                      }`}
                      data-gesture-kind="corner"
                      data-gesture-corner={corner}
                      data-gesture-mode={cropModeActive ? "crop" : effectiveEditingMode}
                      onPointerDown={handleGestureStart}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endGesture}
                      onPointerCancel={endGesture}
                    />
                  ))}

                  {effectiveEditingMode === "photo" &&
                    (["n", "e", "s", "w"] as const).map((edge) => (
                      <button
                        key={edge}
                        type="button"
                        aria-label={`Crop tepi ${edge.toUpperCase()}`}
                        data-testid={`photo-crop-edge-${edge}`}
                        className={`${styles.edgeHandle} ${
                          edge === "n"
                            ? styles.edgeN
                            : edge === "e"
                              ? styles.edgeE
                              : edge === "s"
                                ? styles.edgeS
                                : styles.edgeW
                        }`}
                        data-gesture-kind="crop-edge"
                        data-gesture-edge={edge}
                        onPointerDown={handleGestureStart}
                        onPointerMove={handlePointerMove}
                        onPointerUp={endGesture}
                        onPointerCancel={endGesture}
                      />
                    ))}

                  {effectiveEditingMode === "photo" && (
                    <>
                      <span className={styles.rotateStem} aria-hidden="true" />
                      <button
                        type="button"
                        aria-label="Putar foto"
                        data-testid="photo-handle-rotate"
                        className={styles.rotateHandle}
                        data-gesture-kind="rotate"
                        onPointerDown={handleGestureStart}
                        onPointerMove={handlePointerMove}
                        onPointerUp={endGesture}
                        onPointerCancel={endGesture}
                      >
                        ↻
                      </button>
                    </>
                  )}

                  {effectiveEditingMode === "photo" && showFocalPin && (
                    <button
                      type="button"
                      aria-label="Geser titik fokus wajah"
                      data-testid="photo-handle-focal"
                      className={styles.focalPin}
                      style={{
                        left: `${selEntry.focalX}%`,
                        top: `${selEntry.focalY}%`,
                      }}
                      data-gesture-kind="focal"
                      onPointerDown={handleGestureStart}
                      onPointerMove={handlePointerMove}
                      onPointerUp={endGesture}
                      onPointerCancel={endGesture}
                    />
                  )}
                </div>

                <div
                  className={styles.floatingToolbar}
                  style={{ left: `${toolbarLeft}px`, top: `${toolbarTop}px` }}
                  role="toolbar"
                  aria-label={`Kontrol cepat ${selLabel}`}
                  data-testid="photo-floating-toolbar"
                >
                  <span className={styles.slotChip} title={selLabel}>
                    {selLabel}
                  </span>
                  <button
                    type="button"
                    className={styles.toolBtn}
                    aria-label="Perkecil zoom"
                    onClick={() =>
                      applyAndEmitEntry(
                        selectedSlotId,
                        { ...selEntry, scale: clamp(selEntry.scale - 0.1, 0.2, 4) },
                        true,
                      )
                    }
                  >
                    −
                  </button>
                  <span className={styles.toolReadout}>{Math.round(selEntry.scale * 100)}%</span>
                  <button
                    type="button"
                    className={styles.toolBtn}
                    aria-label="Perbesar zoom"
                    onClick={() =>
                      applyAndEmitEntry(
                        selectedSlotId,
                        { ...selEntry, scale: clamp(selEntry.scale + 0.1, 0.2, 4) },
                        true,
                      )
                    }
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className={`${styles.toolBtn} ${selEntry.fit === "cover" ? styles.toolBtnActive : ""}`}
                    onClick={() =>
                      applyAndEmitEntry(
                        selectedSlotId,
                        { ...selEntry, fit: selEntry.fit === "cover" ? "contain" : "cover" },
                        true,
                      )
                    }
                  >
                    {selEntry.fit === "cover" ? "Fill" : "Fit"}
                  </button>
                  <button
                    type="button"
                    className={styles.toolBtn}
                    aria-label="Putar 90 derajat"
                    onClick={() => {
                      let nextRot = selEntry.rotation + 90;
                      if (nextRot > 180) nextRot -= 360;
                      applyAndEmitEntry(selectedSlotId, { ...selEntry, rotation: nextRot }, true);
                    }}
                  >
                    ↻ 90°
                  </button>
                  <button
                    type="button"
                    className={`${styles.toolBtn} ${cropModeActive ? styles.toolBtnActive : ""}`}
                    aria-pressed={cropModeActive}
                    onClick={() => setCropModeActive((v) => !v)}
                  >
                    Crop
                  </button>
                  <button
                    type="button"
                    className={`${styles.toolBtn} ${showFocalPin ? styles.toolBtnActive : ""}`}
                    aria-pressed={showFocalPin}
                    onClick={() => setShowFocalPin((v) => !v)}
                  >
                    Fokus
                  </button>
                  <button
                    type="button"
                    className={styles.toolBtn}
                    onClick={() =>
                      postToParent({
                        channel: PHOTO_EDITOR_CHANNEL,
                        type: "shortcut",
                        invitationId: editorBridge.invitationId,
                        sessionToken: editorBridge.sessionToken,
                        action: "reset",
                      })
                    }
                  >
                    Reset
                  </button>
                </div>
              </>
            )}
          </div>,
          activePortalTarget,
        )}
    </div>
  );
}
