"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getInvitationExpiryState,
  normalizeSlugInput,
  PLAN_TIER_LABELS,
} from "@/lib/invitation-rules";
import {
  DEFAULT_SHARE_MESSAGE,
  renderGuestShareMessage,
  SHARE_MESSAGE_FIELDS,
} from "@/lib/invitation-share-message";
import {
  listTemplateCapabilities,
  resolveEffectiveTemplateCapabilities,
} from "@/lib/template-capabilities";
import {
  buildStableGallerySlotIdsForList,
  isIdentityPhotoTransform,
  normalizePhotoTransformEntry,
  readPhotoTransformsFromOverrides,
  type PhotoTransformEntry,
  type PhotoTransformsMap,
} from "@/lib/photo-transforms";
import {
  doesSlotSupportModeB,
  formatPhotoSlotLabel,
  PHOTO_EDITOR_CHANNEL,
  previewToParentMessageSchema,
  resolveTemplatePhotoEditorSpec,
  type DetectedPhotoSlotSummary,
  type ParentToPreviewMessage,
} from "@/lib/photo-editor-registry";
import type {
  GiftAccount,
  GiftInfo,
  InvitationLifecycleStage,
  InvitationMediaAsset,
  PlanTier,
  StoryItem,
} from "@/lib/types";
import { AdminIcon } from "../../admin-icons";
import styles from "../../workspace.module.css";
import { EditorGalleryManager, EditorSingleMediaSlot } from "./editor-media-slot";
import { PhotoEditorInspectorPanel } from "./photo-editor-panel";
import ed from "./editor.module.css";

export type EditorInitialData = {
  invitation: Record<string, any>;
  templates: Array<{ id: string; slug: string; name: string; is_active?: boolean; catalog_status?: string }>;
  customers: Array<{ id: string; full_name: string; whatsapp_phone: string }>;
  revisions: Array<{
    id: string;
    revision_number: number;
    snapshot: Record<string, any>;
    change_note: string;
    actor_id: string | null;
    actorUsername: string;
    created_at: string;
  }>;
  mediaAssets: InvitationMediaAsset[];
  initialPreviewUrls: Record<string, string>;
  dashboardAccess: {
    accessToken: string;
    shareMessageTemplate: string | null;
  } | null;
  rsvps: Array<{
    id: string;
    guest_name: string;
    attendance: string;
    guest_count: number;
    created_at: string;
  }>;
  greetings: Array<{
    id: string;
    guest_name: string;
    message: string;
    attendance: string | null;
    created_at: string;
  }>;
  viewCount: number;
  initialTab: string;
  photoEditorSessionToken?: string;
};

type EditorTabKey =
  | "couple"
  | "events"
  | "media"
  | "story_gift"
  | "settings"
  | "rsvp"
  | "revisions";

type FormState = {
  template_id: string;
  customer_id: string;
  slug: string;
  plan_tier: PlanTier;
  expires_at: string;
  bride_name: string;
  bride_short_name: string;
  bride_parents: string;
  bride_photo_path: string;
  groom_name: string;
  groom_short_name: string;
  groom_parents: string;
  groom_photo_path: string;
  event_date: string;
  ceremony_time: string;
  reception_time: string;
  venue_name: string;
  venue_address: string;
  maps_url: string;
  opening_text: string;
  quote_text: string;
  quote_source: string;
  story: StoryItem[];
  story_image_path: string;
  cover_path: string;
  profile_path: string;
  gallery_paths: string[];
  music_path: string;
  gift_info: GiftInfo;
  theme_overrides: Record<string, any>;
  closing_text: string;
  closing_greeting: string;
};

const ALL_CAPABILITIES = listTemplateCapabilities();

function buildInitialFormState(inv: Record<string, any>): FormState {
  const wd =
    inv.working_draft && typeof inv.working_draft === "object" && !Array.isArray(inv.working_draft)
      ? inv.working_draft
      : {};
  const merged = { ...inv, ...wd };

  const rawGift: GiftInfo =
    merged.gift_info && typeof merged.gift_info === "object"
      ? merged.gift_info
      : { bank: "", account_number: "", account_name: "" };

  const accounts: GiftAccount[] =
    Array.isArray(rawGift.accounts) && rawGift.accounts.length > 0
      ? rawGift.accounts
      : rawGift.account_number
        ? [
            {
              bank: rawGift.bank || "",
              account_number: rawGift.account_number || "",
              account_name: rawGift.account_name || "",
            },
          ]
        : [{ bank: "", account_number: "", account_name: "" }];

  return {
    template_id: merged.template_id ?? inv.template?.id ?? "",
    customer_id: merged.customer_id ?? "",
    slug: inv.slug ?? "",
    plan_tier: (merged.plan_tier ?? "12_months") as PlanTier,
    expires_at: merged.expires_at ? String(merged.expires_at).slice(0, 10) : "",
    bride_name: merged.bride_name ?? "",
    bride_short_name: merged.bride_short_name ?? "",
    bride_parents: merged.bride_parents ?? "",
    bride_photo_path: merged.bride_photo_path ?? "",
    groom_name: merged.groom_name ?? "",
    groom_short_name: merged.groom_short_name ?? "",
    groom_parents: merged.groom_parents ?? "",
    groom_photo_path: merged.groom_photo_path ?? "",
    event_date: merged.event_date ? String(merged.event_date).slice(0, 10) : "",
    ceremony_time: merged.ceremony_time ?? "",
    reception_time: merged.reception_time ?? "",
    venue_name: merged.venue_name ?? "",
    venue_address: merged.venue_address ?? "",
    maps_url: merged.maps_url ?? "",
    opening_text: merged.opening_text ?? "",
    quote_text: merged.quote_text ?? "",
    quote_source: merged.quote_source ?? "",
    story: Array.isArray(merged.story) ? merged.story : [],
    story_image_path: merged.story_image_path ?? "",
    cover_path: merged.cover_path ?? "",
    profile_path: merged.profile_path ?? "",
    gallery_paths: Array.isArray(merged.gallery_paths) ? merged.gallery_paths : [],
    music_path: merged.music_path ?? "",
    gift_info: {
      bank: rawGift.bank ?? "",
      account_number: rawGift.account_number ?? "",
      account_name: rawGift.account_name ?? "",
      shipping_address: rawGift.shipping_address ?? "",
      recipient_name: rawGift.recipient_name ?? "",
      accounts,
    },
    theme_overrides:
      merged.theme_overrides && typeof merged.theme_overrides === "object"
        ? { ...merged.theme_overrides }
        : {},
    closing_text: merged.closing_text ?? "",
    closing_greeting: merged.closing_greeting ?? "",
  };
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function computeSnapshotDiffLabels(
  revSnap: Record<string, any>,
  liveInv: Record<string, any>,
): string[] {
  const fieldNames: Array<[string, string]> = [
    ["bride_name", "Nama Mempelai Wanita"],
    ["groom_name", "Nama Mempelai Pria"],
    ["event_date", "Tanggal Acara"],
    ["ceremony_time", "Jam Akad"],
    ["reception_time", "Jam Resepsi"],
    ["venue_name", "Lokasi Acara"],
    ["cover_path", "Foto Cover"],
    ["bride_photo_path", "Foto Wanita"],
    ["groom_photo_path", "Foto Pria"],
    ["music_path", "Musik Latar"],
    ["gallery_paths", "Galeri Foto"],
    ["story", "Love Story"],
    ["gift_info", "Rekening Hadiah"],
    ["opening_text", "Teks Pembuka"],
    ["quote_text", "Kutipan"],
    ["closing_text", "Teks Penutup"],
  ];

  const diffs: string[] = [];
  for (const [key, label] of fieldNames) {
    if (JSON.stringify(revSnap[key] ?? null) !== JSON.stringify(liveInv[key] ?? null)) {
      diffs.push(label);
    }
  }

  const revTransforms = revSnap.theme_overrides?.photo_transforms ?? {};
  const liveTransforms = liveInv.theme_overrides?.photo_transforms ?? {};
  if (JSON.stringify(revTransforms) !== JSON.stringify(liveTransforms)) {
    diffs.push("Transformasi Visual Foto");
  }

  const stripPhotoTransforms = (ov: unknown) => {
    if (!ov || typeof ov !== "object") return {};
    const copy = { ...(ov as Record<string, unknown>) };
    delete copy.photo_transforms;
    return copy;
  };
  if (
    JSON.stringify(stripPhotoTransforms(revSnap.theme_overrides)) !==
    JSON.stringify(stripPhotoTransforms(liveInv.theme_overrides))
  ) {
    diffs.push("Pengaturan Template");
  }

  return diffs;
}

export function InvitationEditor({ initialData }: { initialData: EditorInitialData }) {
  const router = useRouter();
  const inv = initialData.invitation;

  const validTabs: EditorTabKey[] = [
    "couple",
    "events",
    "media",
    "story_gift",
    "settings",
    "rsvp",
    "revisions",
  ];
  const startTab = validTabs.includes(initialData.initialTab as EditorTabKey)
    ? (initialData.initialTab as EditorTabKey)
    : "couple";

  const [activeTab, setActiveTab] = useState<EditorTabKey>(startTab);
  const [mobilePane, setMobilePane] = useState<"editor" | "preview">("editor");

  const [form, setForm] = useState<FormState>(() => buildInitialFormState(inv));
  const [currentRevision, setCurrentRevision] = useState<number>(inv.current_revision ?? 1);
  const [lifecycleStage, setLifecycleStage] = useState<InvitationLifecycleStage>(
    (inv.lifecycle_stage ??
      (inv.status === "published" ? "published" : inv.status === "archived" ? "archived" : "draft")) as InvitationLifecycleStage,
  );
  const [hasWorkingDraft, setHasWorkingDraft] = useState<boolean>(
    Boolean(inv.working_draft && Object.keys(inv.working_draft).length > 0),
  );
  const [slugLocked, setSlugLocked] = useState<boolean>(
    Boolean(inv.slug_locked || inv.status === "published"),
  );

  const [assets, setAssets] = useState<InvitationMediaAsset[]>(initialData.mediaAssets);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>(initialData.initialPreviewUrls);

  const [dirty, setDirty] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [autosaveNote, setAutosaveNote] = useState("");
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Live Preview Controls
  const [previewViewport, setPreviewViewport] = useState<"mobile" | "desktop">("mobile");
  const [previewGuestName, setPreviewGuestName] = useState("Bapak/Ibu Tamu Kehormatan");
  const [previewOpened, setPreviewOpened] = useState(false);
  const [previewMode, setPreviewMode] = useState<"draft" | "published">("draft");
  const [previewRevision, setPreviewRevision] = useState<number | null>(null);
  const [previewNonce, setPreviewNonce] = useState(1);

  // Phase 4.1 Canva-like Visual Photo Editor State
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const [interactiveMode, setInteractiveMode] = useState<"edit" | "preview">("edit");
  const [photoEditingMode, setPhotoEditingMode] = useState<"photo" | "frame">("photo");
  const [selectedPhotoSlotId, setSelectedPhotoSlotId] = useState<string | null>(null);
  const [detectedPreviewSlots, setDetectedPreviewSlots] = useState<DetectedPhotoSlotSummary[]>([]);
  const [fullscreenPhotoStudio, setFullscreenPhotoStudio] = useState(false);
  const [undoStack, setUndoStack] = useState<PhotoTransformsMap[]>([]);
  const [redoStack, setRedoStack] = useState<PhotoTransformsMap[]>([]);
  const [revisionConflictBlocked, setRevisionConflictBlocked] = useState(false);

  const onlyPhotoTransformsDirtyRef = useRef(false);
  const preGestureSnapshotRef = useRef<PhotoTransformsMap | null>(null);
  const pendingFocusSlotRef = useRef<string | null>(null);

  // Modals & Confirmations
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishChangeNote, setPublishChangeNote] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishedSuccessUrl, setPublishedSuccessUrl] = useState<string | null>(null);

  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmRotateKey, setConfirmRotateKey] = useState(false);
  const [rollbackTargetRev, setRollbackTargetRev] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // RSVP, KEY & WhatsApp Share state
  const [accessToken, setAccessToken] = useState(initialData.dashboardAccess?.accessToken ?? "");
  const [shareMessage, setShareMessage] = useState(
    initialData.dashboardAccess?.shareMessageTemplate || DEFAULT_SHARE_MESSAGE,
  );
  const [waGuestInput, setWaGuestInput] = useState("");
  const [waPhoneInput, setWaPhoneInput] = useState("");
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  const publishDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = publishDialogRef.current;
    if (!dlg) return;
    if (publishModalOpen && !dlg.open) dlg.showModal();
    else if (!publishModalOpen && dlg.open) dlg.close();
  }, [publishModalOpen]);

  // Warn before closing tab with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const activeTemplateRow = useMemo(
    () =>
      initialData.templates.find((t) => t.id === form.template_id) ??
      initialData.templates.find((t) => t.slug === inv.template?.slug) ?? {
        id: form.template_id,
        slug: inv.template?.slug ?? "greeny-flowers",
        name: inv.template?.name ?? "Greeny Flowers",
      },
    [form.template_id, initialData.templates, inv.template],
  );

  const capability = useMemo(
    () => resolveEffectiveTemplateCapabilities(activeTemplateRow.slug, form.theme_overrides),
    [activeTemplateRow.slug, form.theme_overrides],
  );

  const photoEditorSpec = useMemo(
    () => resolveTemplatePhotoEditorSpec(activeTemplateRow.slug, form.theme_overrides),
    [activeTemplateRow.slug, form.theme_overrides],
  );

  const photoTransforms = useMemo(
    () => readPhotoTransformsFromOverrides(form.theme_overrides),
    [form.theme_overrides],
  );

  const availablePhotoSlots = useMemo<DetectedPhotoSlotSummary[]>(() => {
    const byId = new Map<string, DetectedPhotoSlotSummary>();
    for (const named of photoEditorSpec.supportedNamedSlots) {
      byId.set(named, {
        slotId: named,
        label: formatPhotoSlotLabel(named),
        supportsModeB: doesSlotSupportModeB(photoEditorSpec, named),
        visible: false,
      });
    }
    if (photoEditorSpec.supportsGalleryItems) {
      const effectiveGalleryList: string[] = [];
      const gs = form.theme_overrides?.gallery_sets;
      if (gs && typeof gs === "object" && !Array.isArray(gs)) {
        for (const key of ["set1", "set2", "set3"]) {
          const arr = (gs as Record<string, unknown>)[key];
          if (Array.isArray(arr)) {
            for (const item of arr) {
              if (typeof item === "string" && item.trim()) effectiveGalleryList.push(item.trim());
            }
          }
        }
      }
      const listToUse = effectiveGalleryList.length > 0 ? effectiveGalleryList : form.gallery_paths;
      const gallerySlotIds = buildStableGallerySlotIdsForList(listToUse);
      gallerySlotIds.forEach((slotId, idx) => {
        byId.set(slotId, {
          slotId,
          label: formatPhotoSlotLabel(slotId, idx),
          supportsModeB: false,
          visible: false,
        });
      });
    }
    for (const detected of detectedPreviewSlots) {
      byId.set(detected.slotId, detected);
    }
    return Array.from(byId.values());
  }, [detectedPreviewSlots, form.gallery_paths, form.theme_overrides, photoEditorSpec]);

  const sendMessageToPreview = useCallback(
    (msg: ParentToPreviewMessage) => {
      const win = previewIframeRef.current?.contentWindow;
      if (!win || typeof window === "undefined") return;
      win.postMessage(msg, window.location.origin);
    },
    [],
  );

  const applyPhotoTransformsState = useCallback(
    (nextTransforms: PhotoTransformsMap, options?: { pushHistoryFrom?: PhotoTransformsMap }) => {
      if (revisionConflictBlocked) return;
      if (options?.pushHistoryFrom) {
        const prevSnap = options.pushHistoryFrom;
        if (JSON.stringify(prevSnap) !== JSON.stringify(nextTransforms)) {
          setUndoStack((stack) => [...stack.slice(-39), prevSnap]);
          setRedoStack([]);
        }
      }
      setForm((prev) => {
        const nextOverrides = { ...prev.theme_overrides };
        if (Object.keys(nextTransforms).length === 0) {
          delete nextOverrides.photo_transforms;
        } else {
          nextOverrides.photo_transforms = nextTransforms;
        }
        return {
          ...prev,
          theme_overrides: nextOverrides,
        };
      });
      setDirty((wasDirty) => {
        if (!wasDirty) {
          onlyPhotoTransformsDirtyRef.current = true;
        }
        return true;
      });
    },
    [revisionConflictBlocked],
  );

  const handleUndoPhotoTransform = useCallback(() => {
    if (revisionConflictBlocked) return;
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const target = prevUndo[prevUndo.length - 1];
      setRedoStack((prevRedo) => [...prevRedo.slice(-39), photoTransforms]);
      applyPhotoTransformsState(target);
      return prevUndo.slice(0, -1);
    });
  }, [applyPhotoTransformsState, photoTransforms, revisionConflictBlocked]);

  const handleRedoPhotoTransform = useCallback(() => {
    if (revisionConflictBlocked) return;
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const target = prevRedo[prevRedo.length - 1];
      setUndoStack((prevUndo) => [...prevUndo.slice(-39), photoTransforms]);
      applyPhotoTransformsState(target);
      return prevRedo.slice(0, -1);
    });
  }, [applyPhotoTransformsState, photoTransforms, revisionConflictBlocked]);

  const handleResetSlotTransform = useCallback(
    (slotId: string) => {
      if (!photoTransforms[slotId]) return;
      const next = { ...photoTransforms };
      delete next[slotId];
      applyPhotoTransformsState(next, { pushHistoryFrom: photoTransforms });
    },
    [applyPhotoTransformsState, photoTransforms],
  );

  const handleResetAllPhotoTransforms = useCallback(() => {
    if (Object.keys(photoTransforms).length === 0) return;
    applyPhotoTransformsState({}, { pushHistoryFrom: photoTransforms });
  }, [applyPhotoTransformsState, photoTransforms]);

  const handleUpdateSlotEntry = useCallback(
    (slotId: string, rawEntry: PhotoTransformEntry) => {
      const normalized = normalizePhotoTransformEntry(rawEntry);
      const next = { ...photoTransforms };
      if (isIdentityPhotoTransform(normalized)) {
        delete next[slotId];
      } else {
        next[slotId] = normalized;
      }
      applyPhotoTransformsState(next, { pushHistoryFrom: photoTransforms });
    },
    [applyPhotoTransformsState, photoTransforms],
  );

  const handleSelectAndFocusPhotoSlot = useCallback(
    (slotId: string) => {
      setSelectedPhotoSlotId(slotId);
      const token = initialData.photoEditorSessionToken;
      if (!token) return;

      // Auto-open or show cover if slot requires interior vs cover
      if (!previewOpened && slotId !== "cover") {
        pendingFocusSlotRef.current = slotId;
        setPreviewOpened(true);
        return;
      }
      const coverDetectedVisible = detectedPreviewSlots.some(
        (s) => s.slotId === "cover" && s.visible,
      );
      if (previewOpened && slotId === "cover" && !coverDetectedVisible) {
        pendingFocusSlotRef.current = slotId;
        setPreviewOpened(false);
        return;
      }

      sendMessageToPreview({
        channel: PHOTO_EDITOR_CHANNEL,
        type: "focus-slot",
        invitationId: inv.id,
        sessionToken: token,
        slotId,
      });
    },
    [detectedPreviewSlots, initialData.photoEditorSessionToken, inv.id, previewOpened, sendMessageToPreview],
  );

  // Sync Photo Editor state to iframe whenever state changes
  useEffect(() => {
    const token = initialData.photoEditorSessionToken;
    if (!token || previewRevision !== null || previewMode !== "draft") return;
    sendMessageToPreview({
      channel: PHOTO_EDITOR_CHANNEL,
      type: "sync-state",
      invitationId: inv.id,
      sessionToken: token,
      interactiveMode,
      editingMode: photoEditingMode,
      selectedSlotId: selectedPhotoSlotId,
      transforms: photoTransforms,
    });
  }, [
    initialData.photoEditorSessionToken,
    interactiveMode,
    inv.id,
    photoEditingMode,
    photoTransforms,
    previewMode,
    previewRevision,
    selectedPhotoSlotId,
    sendMessageToPreview,
  ]);

  // Listen to verified postMessage events from Live Preview iframe
  useEffect(() => {
    const token = initialData.photoEditorSessionToken;
    if (!token) return;

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== previewIframeRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== "object") return;
      if ((event.data as { channel?: unknown }).channel !== PHOTO_EDITOR_CHANNEL) return;

      const parsed = previewToParentMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      const msg = parsed.data;
      if (msg.invitationId !== inv.id || msg.sessionToken !== token) return;

      if (msg.type === "ready" || msg.type === "slots-updated") {
        setDetectedPreviewSlots(msg.detectedSlots);
        if (msg.type === "ready") {
          sendMessageToPreview({
            channel: PHOTO_EDITOR_CHANNEL,
            type: "sync-state",
            invitationId: inv.id,
            sessionToken: token,
            interactiveMode,
            editingMode: photoEditingMode,
            selectedSlotId: pendingFocusSlotRef.current ?? selectedPhotoSlotId,
            transforms: photoTransforms,
          });
          if (pendingFocusSlotRef.current) {
            const focusTarget = pendingFocusSlotRef.current;
            pendingFocusSlotRef.current = null;
            window.setTimeout(() => {
              sendMessageToPreview({
                channel: PHOTO_EDITOR_CHANNEL,
                type: "focus-slot",
                invitationId: inv.id,
                sessionToken: token,
                slotId: focusTarget,
              });
            }, 90);
          }
        }
      } else if (msg.type === "select-slot") {
        setSelectedPhotoSlotId(msg.slotId);
      } else if (msg.type === "live-transform") {
        if (!preGestureSnapshotRef.current) {
          preGestureSnapshotRef.current = photoTransforms;
        }
        const normalized = normalizePhotoTransformEntry(msg.entry);
        const next = { ...photoTransforms };
        if (isIdentityPhotoTransform(normalized)) {
          delete next[msg.slotId];
        } else {
          next[msg.slotId] = normalized;
        }
        if (msg.commit) {
          const originSnap = preGestureSnapshotRef.current ?? photoTransforms;
          preGestureSnapshotRef.current = null;
          applyPhotoTransformsState(next, { pushHistoryFrom: originSnap });
        } else {
          applyPhotoTransformsState(next);
        }
      } else if (msg.type === "shortcut") {
        if (msg.action === "undo") handleUndoPhotoTransform();
        else if (msg.action === "redo") handleRedoPhotoTransform();
        else if (msg.action === "reset" && selectedPhotoSlotId) {
          handleResetSlotTransform(selectedPhotoSlotId);
        }
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    applyPhotoTransformsState,
    handleRedoPhotoTransform,
    handleResetSlotTransform,
    handleUndoPhotoTransform,
    initialData.photoEditorSessionToken,
    interactiveMode,
    inv.id,
    photoEditingMode,
    photoTransforms,
    selectedPhotoSlotId,
    sendMessageToPreview,
  ]);

  // Parent-window Undo/Redo keyboard shortcuts (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedoPhotoTransform();
        else handleUndoPhotoTransform();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedoPhotoTransform();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedoPhotoTransform, handleUndoPhotoTransform]);

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    onlyPhotoTransformsDirtyRef.current = false;
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  }

  function updateOverride(key: string, value: unknown) {
    if (key !== "photo_transforms") {
      onlyPhotoTransformsDirtyRef.current = false;
    }
    setForm((prev) => ({
      ...prev,
      theme_overrides: {
        ...prev.theme_overrides,
        [key]: value,
      },
    }));
    setDirty(true);
  }

  const serializePatch = useCallback((): Record<string, unknown> => {
    const cleanedAccounts = (form.gift_info.accounts ?? []).filter(
      (a) => (a.account_number ?? "").trim().length > 0,
    );
    const primary = cleanedAccounts[0] ?? {
      bank: form.gift_info.bank,
      account_number: form.gift_info.account_number,
      account_name: form.gift_info.account_name,
    };

    return {
      template_id: form.template_id,
      customer_id: form.customer_id || null,
      ...(!slugLocked ? { slug: form.slug } : {}),
      plan_tier: form.plan_tier,
      expires_at:
        form.plan_tier === "lifetime"
          ? null
          : form.expires_at
            ? `${form.expires_at}T23:59:59+07:00`
            : null,
      bride_name: form.bride_name,
      bride_short_name: form.bride_short_name,
      bride_parents: form.bride_parents,
      bride_photo_path: form.bride_photo_path || null,
      groom_name: form.groom_name,
      groom_short_name: form.groom_short_name,
      groom_parents: form.groom_parents,
      groom_photo_path: form.groom_photo_path || null,
      event_date: form.event_date,
      ceremony_time: form.ceremony_time,
      reception_time: form.reception_time,
      venue_name: form.venue_name,
      venue_address: form.venue_address,
      maps_url: form.maps_url || null,
      opening_text: form.opening_text,
      quote_text: form.quote_text,
      quote_source: form.quote_source,
      story: form.story,
      story_image_path: form.story_image_path || null,
      cover_path: form.cover_path,
      profile_path: form.profile_path || null,
      gallery_paths: form.gallery_paths,
      music_path: form.music_path || null,
      gift_info: {
        bank: primary.bank || "",
        account_number: primary.account_number || "",
        account_name: primary.account_name || "",
        shipping_address: form.gift_info.shipping_address ?? "",
        recipient_name: form.gift_info.recipient_name ?? "",
        ...(cleanedAccounts.length > 0 ? { accounts: cleanedAccounts } : {}),
      },
      theme_overrides: form.theme_overrides,
      closing_text: form.closing_text,
      closing_greeting: form.closing_greeting,
    };
  }, [form, slugLocked]);

  const performSaveDraft = useCallback(
    async (isAutosave: boolean) => {
      if (revisionConflictBlocked) return;
      const keepIframeMounted = onlyPhotoTransformsDirtyRef.current;
      setSavingDraft(true);
      if (!isAutosave) setBanner(null);

      try {
        const res = await fetch(`/admin/api/invitations/${inv.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: currentRevision,
            patch: serializePatch(),
            isAutosave,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 409) {
            setRevisionConflictBlocked(true);
            setUndoStack([]);
            setRedoStack([]);
            setBanner({
              type: "error",
              text:
                data.error ??
                "Konflik versi antar-Owner terdeteksi. Muat ulang halaman agar tidak menimpa revisi terbaru.",
            });
          }
          throw new Error(data.error ?? "Gagal menyimpan draft.");
        }

        onlyPhotoTransformsDirtyRef.current = false;
        setDirty(false);
        setHasWorkingDraft(Boolean(data.savedToWorkingDraft));
        setPreviewRevision(null);
        setPreviewMode("draft");
        if (!keepIframeMounted) {
          setPreviewNonce((n) => n + 1);
        }
        const timeStr = new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        });
        setAutosaveNote(
          data.savedToWorkingDraft
            ? `Draft revisi tersimpan (${timeStr}) · versi publik tetap aman`
            : `Draft tersimpan (${timeStr})`,
        );

        if (!isAutosave) {
          setBanner({
            type: "success",
            text: data.savedToWorkingDraft
              ? "Draft revisi tersimpan. Halaman publik masih menampilkan versi terbit sebelumnya sampai Anda menekan Publish Perubahan."
              : "Draft undangan berhasil disimpan.",
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Penyimpanan draft gagal.";
        if (!isAutosave) {
          setBanner({ type: "error", text: msg });
        } else {
          setAutosaveNote(`Autosave tertunda: ${msg}`);
        }
      } finally {
        setSavingDraft(false);
      }
    },
    [currentRevision, inv.id, revisionConflictBlocked, serializePatch],
  );

  // Safe debounced autosave (3.5s after idle)
  useEffect(() => {
    if (!dirty || savingDraft || publishing || revisionConflictBlocked) return;
    if (!form.bride_name.trim() || !form.groom_name.trim() || !form.event_date || !form.cover_path) {
      return;
    }
    const timer = window.setTimeout(() => {
      void performSaveDraft(true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [dirty, savingDraft, publishing, revisionConflictBlocked, form, performSaveDraft]);

  async function handleConfirmPublish() {
    setPublishing(true);
    setBanner(null);

    try {
      const res = await fetch(`/admin/api/invitations/${inv.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedRevision: currentRevision,
          confirmPublish: true,
          changeNote: publishChangeNote,
          patch: serializePatch(),
          shareMessageTemplate: shareMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Publikasi undangan gagal.");
      }

      setCurrentRevision(data.currentRevision);
      setLifecycleStage("published");
      setHasWorkingDraft(false);
      setSlugLocked(true);
      setDirty(false);
      setPublishModalOpen(false);
      setPublishChangeNote("");
      setPublishedSuccessUrl(data.publicUrl);
      setPreviewRevision(null);
      setPreviewNonce((n) => n + 1);
      setBanner({
        type: "success",
        text: `Undangan berhasil dipublikasikan (Versi #${data.currentRevision}, ${data.promotedCount} aset baru dipromosikan ke CDN publik) tanpa perlu deployment ulang.`,
      });
      router.refresh();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Publikasi gagal.",
      });
    } finally {
      setPublishing(false);
    }
  }

  async function runLifecycleAction(payload: Record<string, unknown>, successMsg: string) {
    setBusyAction(true);
    setBanner(null);
    try {
      const res = await fetch(`/admin/api/invitations/${inv.id}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Aksi gagal dijalankan.");
      }

      if (payload.action === "unpublish") {
        setLifecycleStage("unpublished");
        setConfirmUnpublish(false);
      } else if (payload.action === "archive") {
        setLifecycleStage("archived");
        setConfirmArchive(false);
      } else if (payload.action === "rotate_key" && typeof data.accessToken === "string") {
        setAccessToken(data.accessToken);
        setConfirmRotateKey(false);
      } else if (payload.action === "rollback_revision" && typeof data.current_revision === "number") {
        setRollbackTargetRev(null);
        window.location.reload();
        return;
      } else if (payload.action === "extend_expiry") {
        setForm((prev) => ({
          ...prev,
          plan_tier: (data.plan_tier as PlanTier) ?? prev.plan_tier,
          expires_at: data.expires_at ? String(data.expires_at).slice(0, 10) : "",
        }));
      }

      setBanner({
        type: "success",
        text: typeof data.publicMediaNote === "string" ? data.publicMediaNote : successMsg,
      });
      router.refresh();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal memproses aksi.",
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      window.setTimeout(() => setCopiedLabel(null), 2200);
    } catch {
      setCopiedLabel(null);
    }
  }

  // Completion Progress %
  const completionChecks = [
    Boolean(form.bride_name.trim() && form.bride_short_name.trim()),
    Boolean(form.groom_name.trim() && form.groom_short_name.trim()),
    Boolean(form.event_date && form.ceremony_time.trim()),
    Boolean(form.venue_name.trim() && form.venue_address.trim()),
    Boolean(form.cover_path.trim()),
    Boolean(form.opening_text.trim() && form.closing_text.trim()),
  ];
  const completionPct = Math.round(
    (completionChecks.filter(Boolean).length / completionChecks.length) * 100,
  );

  // Count pending draft R2 media to promote on publish
  const draftMediaToPromoteCount = useMemo(() => {
    const allPaths = [
      form.cover_path,
      form.profile_path,
      form.bride_photo_path,
      form.groom_photo_path,
      form.story_image_path,
      form.music_path,
      ...form.gallery_paths,
      String(form.theme_overrides?.opening_video_path ?? ""),
    ];
    return new Set(allPaths.filter((p) => p && p.startsWith("r2://drafts/"))).size;
  }, [form]);

  const expiryState = getInvitationExpiryState(
    form.plan_tier === "lifetime" ? null : form.expires_at ? `${form.expires_at}T23:59:59+07:00` : null,
  );

  const previewSrc = useMemo(() => {
    const params = new URLSearchParams();
    if (previewGuestName.trim()) params.set("to", previewGuestName.trim());
    if (previewOpened) params.set("opened", "1");
    if (previewRevision !== null) {
      params.set("revision", String(previewRevision));
    } else {
      params.set("mode", previewMode);
      if (previewMode === "draft" && initialData.photoEditorSessionToken) {
        params.set("photoEdit", "1");
        params.set("peToken", initialData.photoEditorSessionToken);
      }
    }
    params.set("_v", String(previewNonce));
    return `/admin/invitations/${inv.id}/preview?${params.toString()}`;
  }, [
    initialData.photoEditorSessionToken,
    inv.id,
    previewGuestName,
    previewMode,
    previewNonce,
    previewOpened,
    previewRevision,
  ]);

  const originBase =
    typeof window !== "undefined" && window.location.hostname === "localhost"
      ? window.location.origin
      : "https://inv.indifdigital.my.id";
  const publicInvitationUrl = `${originBase}/${form.slug}`;
  const clientDashboardUrl = accessToken
    ? `${originBase}/${form.slug}/dashboard/access?key=${accessToken}`
    : "";
  const personalizedGuestUrl = waGuestInput.trim()
    ? `${publicInvitationUrl}?to=${encodeURIComponent(waGuestInput.trim())}`
    : publicInvitationUrl;
  const renderedWaMessage = renderGuestShareMessage(
    shareMessage,
    {
      bride_name: form.bride_name,
      groom_name: form.groom_name,
      bride_short_name: form.bride_short_name,
      groom_short_name: form.groom_short_name,
      event_date: form.event_date || "2026-12-12",
      venue_name: form.venue_name,
      theme_overrides: form.theme_overrides,
    },
    waGuestInput,
    personalizedGuestUrl,
  );

  const attendingGuests = initialData.rsvps
    .filter((r) => r.attendance === "attending")
    .reduce((sum, r) => sum + Number(r.guest_count || 1), 0);
  const notAttendingCount = initialData.rsvps.filter((r) => r.attendance === "not_attending").length;

  const isPublished = lifecycleStage === "published";
  const hideGiftSection = Boolean(
    form.theme_overrides?.hide_gift_section || form.theme_overrides?.hide_gift,
  );

  return (
    <div>
      {/* Sticky Workspace Top Bar */}
      <header className={ed.editorTopBar}>
        <div className={ed.editorTopMeta}>
          <nav className={ed.breadcrumbRow} aria-label="Breadcrumb">
            <Link href="/admin/invitations" className={styles.panelLink}>
              Undangan
            </Link>
            <span>/</span>
            <span>/{form.slug}</span>
            <span>·</span>
            <span>{capability.displayName}</span>
          </nav>

          <div className={ed.editorTitleRow}>
            <h1>
              {form.bride_short_name || "Mempelai"} &amp; {form.groom_short_name || "Mempelai"}
            </h1>

            {lifecycleStage === "published" ? (
              <span className={styles.badge} data-tone="success">
                Published (v{currentRevision})
              </span>
            ) : lifecycleStage === "unpublished" ? (
              <span className={styles.badge} data-tone="warning">
                Unpublished
              </span>
            ) : lifecycleStage === "archived" ? (
              <span className={styles.badge}>Archived</span>
            ) : (
              <span className={styles.badge} data-tone="warning">
                Draft
              </span>
            )}

            {hasWorkingDraft && (
              <span className={styles.badge} data-tone="info">
                Ada Draft Revisi
              </span>
            )}

            {dirty && (
              <span className={styles.badge} data-tone="warning">
                Perubahan belum disimpan
              </span>
            )}

            <span className={ed.progressPill} title="Kelengkapan data utama undangan">
              <span className={ed.progressTrack}>
                <span className={ed.progressFill} style={{ width: `${completionPct}%` }} />
              </span>
              <span>{completionPct}% lengkap</span>
            </span>
          </div>

          {autosaveNote && <small className={styles.cellSub}>{autosaveNote}</small>}
        </div>

        <div className={ed.editorTopActions}>
          <a
            href={previewSrc}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.secondaryBtn}
          >
            <AdminIcon name="external" />
            <span>Tab Preview</span>
          </a>

          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={savingDraft || publishing}
            onClick={() => void performSaveDraft(false)}
          >
            <span>{savingDraft ? "Menyimpan..." : "Simpan Draft"}</span>
          </button>

          <button
            type="button"
            className={styles.primaryBtn}
            disabled={publishing}
            onClick={() => setPublishModalOpen(true)}
          >
            <AdminIcon name="check" />
            <span>{isPublished ? "Publish Perubahan" : "Publish Undangan"}</span>
          </button>
        </div>
      </header>

      {banner && (
        <div className={banner.type === "success" ? styles.successBanner : styles.errorBanner} role="status">
          <AdminIcon name={banner.type === "success" ? "check" : "alert"} />
          <div style={{ flex: 1 }}>
            <span>{banner.text}</span>
            {publishedSuccessUrl && banner.type === "success" && (
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                <code>{publishedSuccessUrl}</code>
                <button
                  type="button"
                  className={ed.miniBtn}
                  onClick={() => copyText(publicInvitationUrl, "pub-url")}
                >
                  {copiedLabel === "pub-url" ? "Link Tersalin" : "Salin Link Publik"}
                </button>
                <a
                  href={`/${form.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={ed.miniBtn}
                  style={{ textDecoration: "none" }}
                >
                  Buka Undangan Publik
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Tab Switch (Editor vs Live Preview) */}
      <div className={ed.mobileModeSwitch} role="tablist" aria-label="Mode tampilan mobile">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "editor"}
          className={ed.mobileModeBtn}
          data-active={mobilePane === "editor"}
          onClick={() => setMobilePane("editor")}
        >
          Editor Konten
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "preview"}
          className={ed.mobileModeBtn}
          data-active={mobilePane === "preview"}
          onClick={() => setMobilePane("preview")}
        >
          Live Preview
        </button>
      </div>

      {/* Main Split-Screen Workspace */}
      <div className={fullscreenPhotoStudio ? ed.editorSplitFullscreen : ed.editorSplit}>
        <div
          className={fullscreenPhotoStudio ? ed.fullscreenLeftDock : ed.editorLeft}
          data-mobile-hidden={mobilePane !== "editor" && !fullscreenPhotoStudio}
        >
          {fullscreenPhotoStudio && initialData.photoEditorSessionToken && (
            <PhotoEditorInspectorPanel
              spec={photoEditorSpec}
              interactiveMode={interactiveMode}
              editingMode={photoEditingMode}
              selectedSlotId={selectedPhotoSlotId}
              availableSlots={availablePhotoSlots}
              transforms={photoTransforms}
              undoCount={undoStack.length}
              redoCount={redoStack.length}
              dirty={dirty}
              savingDraft={savingDraft}
              onChangeInteractiveMode={setInteractiveMode}
              onChangeEditingMode={setPhotoEditingMode}
              onSelectAndFocusSlot={handleSelectAndFocusPhotoSlot}
              onUpdateSlotEntry={handleUpdateSlotEntry}
              onResetSlot={handleResetSlotTransform}
              onResetAllSlots={handleResetAllPhotoTransforms}
              onUndo={handleUndoPhotoTransform}
              onRedo={handleRedoPhotoTransform}
              onSaveDraftNow={() => void performSaveDraft(false)}
            />
          )}
          {/* Editor Section Navigation */}
          <div className={ed.sectionTabs} role="tablist" aria-label="Bagian editor undangan">
            {[
              { key: "couple", label: "1. Pengantin" },
              { key: "events", label: "2. Detail Acara" },
              { key: "media", label: "3. Media & Galeri" },
              { key: "story_gift", label: "4. Cerita & Hadiah" },
              { key: "settings", label: "5. Pengaturan & Masa Aktif" },
              { key: "rsvp", label: `6. RSVP & WhatsApp (${initialData.rsvps.length})` },
              { key: "revisions", label: `7. Riwayat Revisi (${initialData.revisions.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={ed.sectionTabBtn}
                data-active={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key as EditorTabKey)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: PENGANTIN */}
          {activeTab === "couple" && (
            <section className={ed.formCard} aria-labelledby="sec-couple-heading">
              <div className={ed.formCardHeader}>
                <div>
                  <h2 id="sec-couple-heading">Data Pengantin ({capability.displayName})</h2>
                  <p>Lengkapi nama lengkap, nama panggilan, silsilah orang tua, dan foto kedua mempelai.</p>
                </div>
              </div>

              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="ed-bride-name">Nama Lengkap Mempelai Wanita</label>
                  <input
                    id="ed-bride-name"
                    type="text"
                    value={form.bride_name}
                    onChange={(e) => updateForm("bride_name", e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="ed-bride-short">Nama Panggilan Wanita</label>
                  <input
                    id="ed-bride-short"
                    type="text"
                    value={form.bride_short_name}
                    onChange={(e) => updateForm("bride_short_name", e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="ed-bride-parents">Keterangan Orang Tua Mempelai Wanita</label>
                <input
                  id="ed-bride-parents"
                  type="text"
                  value={form.bride_parents}
                  onChange={(e) => updateForm("bride_parents", e.target.value)}
                  placeholder="Putri pertama dari Bapak ... & Ibu ..."
                />
              </div>

              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="ed-groom-name">Nama Lengkap Mempelai Pria</label>
                  <input
                    id="ed-groom-name"
                    type="text"
                    value={form.groom_name}
                    onChange={(e) => updateForm("groom_name", e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="ed-groom-short">Nama Panggilan Pria</label>
                  <input
                    id="ed-groom-short"
                    type="text"
                    value={form.groom_short_name}
                    onChange={(e) => updateForm("groom_short_name", e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="ed-groom-parents">Keterangan Orang Tua Mempelai Pria</label>
                <input
                  id="ed-groom-parents"
                  type="text"
                  value={form.groom_parents}
                  onChange={(e) => updateForm("groom_parents", e.target.value)}
                  placeholder="Putra kedua dari Bapak ... & Ibu ..."
                />
              </div>

              {capability.features.coupleInstagram && (
                <div className={ed.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="ed-bride-ig">Instagram Mempelai Wanita (tanpa @)</label>
                    <input
                      id="ed-bride-ig"
                      type="text"
                      value={String(form.theme_overrides.bride_instagram ?? "")}
                      onChange={(e) => updateOverride("bride_instagram", e.target.value)}
                      placeholder="username_wanita"
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="ed-groom-ig">Instagram Mempelai Pria (tanpa @)</label>
                    <input
                      id="ed-groom-ig"
                      type="text"
                      value={String(form.theme_overrides.groom_instagram ?? "")}
                      onChange={(e) => updateOverride("groom_instagram", e.target.value)}
                      placeholder="username_pria"
                    />
                  </div>
                </div>
              )}

              <div className={ed.grid2}>
                <EditorSingleMediaSlot
                  invitationId={inv.id}
                  slot="bride_photo"
                  label="Foto Mempelai Wanita"
                  value={form.bride_photo_path}
                  assets={assets}
                  previewUrls={previewUrls}
                  onAssetUploaded={(asset, pUrl) => {
                    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                    if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                  }}
                  onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                  onChange={(uri) => updateForm("bride_photo_path", uri)}
                />

                <EditorSingleMediaSlot
                  invitationId={inv.id}
                  slot="groom_photo"
                  label="Foto Mempelai Pria"
                  value={form.groom_photo_path}
                  assets={assets}
                  previewUrls={previewUrls}
                  onAssetUploaded={(asset, pUrl) => {
                    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                    if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                  }}
                  onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                  onChange={(uri) => updateForm("groom_photo_path", uri)}
                />
              </div>

              {capability.mediaSlots.profile && (
                <EditorSingleMediaSlot
                  invitationId={inv.id}
                  slot="profile"
                  label="Foto Profil Bersama (Pasangan)"
                  helperText="Ditampilkan pada medali hero atau kartu kutipan."
                  value={form.profile_path}
                  assets={assets}
                  previewUrls={previewUrls}
                  onAssetUploaded={(asset, pUrl) => {
                    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                    if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                  }}
                  onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                  onChange={(uri) => updateForm("profile_path", uri)}
                />
              )}
            </section>
          )}

          {/* TAB 2: DETAIL ACARA */}
          {activeTab === "events" && (
            <section className={ed.formCard} aria-labelledby="sec-events-heading">
              <div className={ed.formCardHeader}>
                <div>
                  <h2 id="sec-events-heading">Detail Rangkaian Acara &amp; Lokasi</h2>
                  <p>Atur tanggal, jam, zona waktu, countdown, alamat venue, dan tautan Google Maps.</p>
                </div>
              </div>

              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="ed-event-date">Tanggal Acara</label>
                  <input
                    id="ed-event-date"
                    type="date"
                    value={form.event_date}
                    onChange={(e) => updateForm("event_date", e.target.value)}
                  />
                </div>

                {capability.features.customEventLabels && (
                  <div className={styles.field}>
                    <label htmlFor="ed-ceremony-label">Label Acara Pertama</label>
                    <input
                      id="ed-ceremony-label"
                      type="text"
                      value={String(form.theme_overrides.ceremony_label ?? "")}
                      onChange={(e) => updateOverride("ceremony_label", e.target.value)}
                      placeholder="Akad Nikah / Pemberkatan"
                    />
                  </div>
                )}
              </div>

              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="ed-ceremony-time">Waktu Acara Pertama (beserta Zona Waktu)</label>
                  <input
                    id="ed-ceremony-time"
                    type="text"
                    value={form.ceremony_time}
                    onChange={(e) => updateForm("ceremony_time", e.target.value)}
                    placeholder="08.00 - 10.00 WIB"
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="ed-reception-time">Waktu Resepsi / Acara Kedua (kosongkan jika 1 sesi)</label>
                  <input
                    id="ed-reception-time"
                    type="text"
                    value={form.reception_time}
                    onChange={(e) => updateForm("reception_time", e.target.value)}
                    placeholder="11.00 - 14.00 WIB (opsional)"
                  />
                </div>
              </div>

              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="ed-starts-at">Target Countdown &amp; Kalender Mulai (ISO Opsional)</label>
                  <input
                    id="ed-starts-at"
                    type="text"
                    value={String(form.theme_overrides.ceremony_starts_at ?? "")}
                    onChange={(e) => updateOverride("ceremony_starts_at", e.target.value)}
                    placeholder={`${form.event_date || "2026-12-12"}T08:00:00+07:00`}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="ed-ends-at">Target Kalender Selesai (ISO Opsional)</label>
                  <input
                    id="ed-ends-at"
                    type="text"
                    value={String(form.theme_overrides.ceremony_ends_at ?? "")}
                    onChange={(e) => updateOverride("ceremony_ends_at", e.target.value)}
                    placeholder={`${form.event_date || "2026-12-12"}T14:00:00+07:00`}
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="ed-venue-name">Nama Gedung / Lokasi Utama</label>
                <input
                  id="ed-venue-name"
                  type="text"
                  value={form.venue_name}
                  onChange={(e) => updateForm("venue_name", e.target.value)}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="ed-venue-address">Alamat Lengkap Lokasi</label>
                <textarea
                  id="ed-venue-address"
                  value={form.venue_address}
                  onChange={(e) => updateForm("venue_address", e.target.value)}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="ed-maps-url">Link Google Maps Lokasi Utama</label>
                <input
                  id="ed-maps-url"
                  type="url"
                  value={form.maps_url}
                  onChange={(e) => updateForm("maps_url", e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                />
              </div>

              {capability.features.dualEventVenues && (
                <div className={ed.repeaterCard}>
                  <div className={ed.repeaterHead}>
                    <strong>Lokasi Resepsi Terpisah (Opsional pada {capability.displayName})</strong>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="ed-rec-venue">Nama Lokasi Resepsi</label>
                    <input
                      id="ed-rec-venue"
                      type="text"
                      value={String(form.theme_overrides.reception_venue_name ?? "")}
                      onChange={(e) => updateOverride("reception_venue_name", e.target.value)}
                      placeholder="Kosongkan jika sama dengan lokasi akad"
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="ed-rec-addr">Alamat Lokasi Resepsi</label>
                    <input
                      id="ed-rec-addr"
                      type="text"
                      value={String(form.theme_overrides.reception_venue_address ?? "")}
                      onChange={(e) => updateOverride("reception_venue_address", e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="ed-rec-maps">Link Google Maps Resepsi</label>
                    <input
                      id="ed-rec-maps"
                      type="url"
                      value={String(form.theme_overrides.reception_maps_url ?? "")}
                      onChange={(e) => updateOverride("reception_maps_url", e.target.value)}
                      placeholder="https://maps.app.goo.gl/..."
                    />
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 3: MEDIA & GALERI */}
          {activeTab === "media" && (
            <section className={ed.formCard} aria-labelledby="sec-media-heading">
              <div className={ed.formCardHeader}>
                <div>
                  <h2 id="sec-media-heading">Media Cloudflare R2 &amp; Galeri ({capability.displayName})</h2>
                  <p>
                    Seluruh unggahan baru disimpan privat di <code>indifdigital-media-private</code> lebih dulu dan baru
                    disalin ke CDN publik saat Anda menyetujui Publish.
                  </p>
                </div>
              </div>

              <div className={ed.grid2}>
                <EditorSingleMediaSlot
                  invitationId={inv.id}
                  slot="cover"
                  label="Foto Sampul Utama (Cover)"
                  helperText="Wajib tersedia (otomatis dikonversi ke WebP maks 1920px)."
                  value={form.cover_path}
                  assets={assets}
                  previewUrls={previewUrls}
                  onAssetUploaded={(asset, pUrl) => {
                    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                    if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                  }}
                  onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                  onChange={(uri) => updateForm("cover_path", uri)}
                />

                {capability.mediaSlots.storyImage && (
                  <EditorSingleMediaSlot
                    invitationId={inv.id}
                    slot="story_image"
                    label="Foto Pendukung Love Story"
                    helperText="Ditampilkan pada bagian kisah perjalanan cinta."
                    value={form.story_image_path}
                    assets={assets}
                    previewUrls={previewUrls}
                    onAssetUploaded={(asset, pUrl) => {
                      setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                      if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                    }}
                    onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                    onChange={(uri) => updateForm("story_image_path", uri)}
                  />
                )}
              </div>

              <EditorSingleMediaSlot
                invitationId={inv.id}
                slot="music"
                label="Musik Latar Undangan (MP3 / M4A / OGG)"
                helperText="Maksimal 10 MB, disarankan 96-128 kbps tanpa cover art besar."
                value={form.music_path}
                defaultFallbackPath={capability.mediaSlots.music.defaultPath}
                assets={assets}
                previewUrls={previewUrls}
                onAssetUploaded={(asset, pUrl) => {
                  setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                  if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                }}
                onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                onChange={(uri) => updateForm("music_path", uri)}
              />

              {capability.mediaSlots.openingVideo.supported && (
                <EditorSingleMediaSlot
                  invitationId={inv.id}
                  slot="opening_video"
                  label="Video Opening Sinematik (MP4 H.264)"
                  helperText="Kosongkan untuk memakai animasi video bawaan template, atau unggah MP4 kustom (maks 25 MB, yuv420p)."
                  value={String(form.theme_overrides.opening_video_path ?? "")}
                  defaultFallbackPath={capability.mediaSlots.openingVideo.defaultPath}
                  assets={assets}
                  previewUrls={previewUrls}
                  onAssetUploaded={(asset, pUrl) => {
                    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                    if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                  }}
                  onAssetDeleted={(aid) => setAssets((prev) => prev.filter((a) => a.id !== aid))}
                  onChange={(uri) => updateOverride("opening_video_path", uri)}
                />
              )}

              {capability.mediaSlots.gallery.enabled && (
                <EditorGalleryManager
                  invitationId={inv.id}
                  paths={form.gallery_paths}
                  recommendedMin={capability.mediaSlots.gallery.recommendedMin}
                  recommendedMax={capability.mediaSlots.gallery.recommendedMax}
                  assets={assets}
                  previewUrls={previewUrls}
                  onAssetUploaded={(asset, pUrl) => {
                    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
                    if (pUrl) setPreviewUrls((prev) => ({ ...prev, [asset.id]: pUrl }));
                  }}
                  onChange={(nextPaths) => updateForm("gallery_paths", nextPaths)}
                />
              )}
            </section>
          )}

          {/* TAB 4: CERITA & WEDDING GIFT */}
          {activeTab === "story_gift" && (
            <div style={{ display: "grid", gap: 14 }}>
              <section className={ed.formCard} aria-labelledby="sec-story-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-story-heading">
                      {capability.features.storyAsEpisodes ? "Daftar Episode Cerita (Netflix)" : "Love Story"}
                    </h2>
                    <p>Tambahkan, ubah urutan, atau hapus babak cerita perjalanan pasangan.</p>
                  </div>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() =>
                      updateForm("story", [
                        ...form.story,
                        { year: "2024", title: "Awal Pertemuan", text: "Cerita singkat momen berkesan..." },
                      ])
                    }
                  >
                    <AdminIcon name="plus" />
                    <span>{capability.features.storyAsEpisodes ? "Tambah Episode" : "Tambah Cerita"}</span>
                  </button>
                </div>

                {form.story.length === 0 ? (
                  <div className={styles.emptyBox} style={{ padding: "24px 16px" }}>
                    <p>Belum ada item cerita. Klik tombol tambah di kanan atas jika klien menyertakan kisah cinta.</p>
                  </div>
                ) : (
                  form.story.map((item, idx) => (
                    <div key={idx} className={ed.repeaterCard}>
                      <div className={ed.repeaterHead}>
                        <strong>
                          {capability.features.storyAsEpisodes ? `Episode ${idx + 1}` : `Babak #${idx + 1}`}
                        </strong>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            className={ed.miniBtn}
                            disabled={idx === 0}
                            onClick={() => {
                              const copy = [...form.story];
                              const [picked] = copy.splice(idx, 1);
                              copy.splice(idx - 1, 0, picked);
                              updateForm("story", copy);
                            }}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className={ed.miniBtn}
                            disabled={idx === form.story.length - 1}
                            onClick={() => {
                              const copy = [...form.story];
                              const [picked] = copy.splice(idx, 1);
                              copy.splice(idx + 1, 0, picked);
                              updateForm("story", copy);
                            }}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className={ed.miniBtn}
                            onClick={() =>
                              updateForm(
                                "story",
                                form.story.filter((_, i) => i !== idx),
                              )
                            }
                          >
                            Hapus
                          </button>
                        </div>
                      </div>

                      <div className={ed.grid2}>
                        <div className={styles.field}>
                          <label htmlFor={`story-year-${idx}`}>Tahun / Waktu</label>
                          <input
                            id={`story-year-${idx}`}
                            type="text"
                            value={item.year}
                            onChange={(e) => {
                              const copy = [...form.story];
                              copy[idx] = { ...copy[idx], year: e.target.value };
                              updateForm("story", copy);
                            }}
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor={`story-title-${idx}`}>Judul Cerita</label>
                          <input
                            id={`story-title-${idx}`}
                            type="text"
                            value={item.title}
                            onChange={(e) => {
                              const copy = [...form.story];
                              copy[idx] = { ...copy[idx], title: e.target.value };
                              updateForm("story", copy);
                            }}
                          />
                        </div>
                      </div>

                      <div className={styles.field}>
                        <label htmlFor={`story-text-${idx}`}>Deskripsi</label>
                        <textarea
                          id={`story-text-${idx}`}
                          value={item.text}
                          onChange={(e) => {
                            const copy = [...form.story];
                            copy[idx] = { ...copy[idx], text: e.target.value };
                            updateForm("story", copy);
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </section>

              <section className={ed.formCard} aria-labelledby="sec-gift-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-gift-heading">Wedding Gift &amp; Amplop Digital</h2>
                    <p>Kelola nomor rekening, e-wallet, alamat kado fisik, atau nonaktifkan bagian hadiah.</p>
                  </div>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={!hideGiftSection}
                      onChange={(e) => updateOverride("hide_gift_section", !e.target.checked)}
                    />
                    <span>Aktifkan Wedding Gift</span>
                  </label>
                </div>

                {!hideGiftSection && (
                  <>
                    {(form.gift_info.accounts ?? [{ bank: "", account_number: "", account_name: "" }]).map(
                      (acc, idx) => (
                        <div key={idx} className={ed.repeaterCard}>
                          <div className={ed.repeaterHead}>
                            <strong>Rekening / E-Wallet #{idx + 1}</strong>
                            {(form.gift_info.accounts?.length ?? 0) > 1 && (
                              <button
                                type="button"
                                className={ed.miniBtn}
                                onClick={() => {
                                  const nextAcc = (form.gift_info.accounts ?? []).filter((_, i) => i !== idx);
                                  updateForm("gift_info", { ...form.gift_info, accounts: nextAcc });
                                }}
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                          <div className={ed.grid3}>
                            <div className={styles.field}>
                              <label htmlFor={`gift-bank-${idx}`}>Nama Bank / E-Wallet</label>
                              <input
                                id={`gift-bank-${idx}`}
                                type="text"
                                value={acc.bank}
                                placeholder="BCA / Mandiri / GoPay"
                                onChange={(e) => {
                                  const list = [...(form.gift_info.accounts ?? [])];
                                  list[idx] = { ...list[idx], bank: e.target.value };
                                  updateForm("gift_info", {
                                    ...form.gift_info,
                                    bank: idx === 0 ? e.target.value : form.gift_info.bank,
                                    accounts: list,
                                  });
                                }}
                              />
                            </div>
                            <div className={styles.field}>
                              <label htmlFor={`gift-num-${idx}`}>Nomor Rekening</label>
                              <input
                                id={`gift-num-${idx}`}
                                type="text"
                                value={acc.account_number}
                                placeholder="Nomor rekening / nomor HP"
                                onChange={(e) => {
                                  const list = [...(form.gift_info.accounts ?? [])];
                                  list[idx] = { ...list[idx], account_number: e.target.value };
                                  updateForm("gift_info", {
                                    ...form.gift_info,
                                    account_number: idx === 0 ? e.target.value : form.gift_info.account_number,
                                    accounts: list,
                                  });
                                }}
                              />
                            </div>
                            <div className={styles.field}>
                              <label htmlFor={`gift-holder-${idx}`}>Atas Nama Pemilik</label>
                              <input
                                id={`gift-holder-${idx}`}
                                type="text"
                                value={acc.account_name}
                                placeholder="Nama pemilik rekening"
                                onChange={(e) => {
                                  const list = [...(form.gift_info.accounts ?? [])];
                                  list[idx] = { ...list[idx], account_name: e.target.value };
                                  updateForm("gift_info", {
                                    ...form.gift_info,
                                    account_name: idx === 0 ? e.target.value : form.gift_info.account_name,
                                    accounts: list,
                                  });
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ),
                    )}

                    {capability.features.multiBankAccounts && (
                      <div>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() =>
                            updateForm("gift_info", {
                              ...form.gift_info,
                              accounts: [
                                ...(form.gift_info.accounts ?? []),
                                { bank: "", account_number: "", account_name: "" },
                              ],
                            })
                          }
                        >
                          <AdminIcon name="plus" />
                          <span>Tambah Rekening Kedua</span>
                        </button>
                      </div>
                    )}

                    {capability.features.shippingGiftAddress && (
                      <div className={ed.grid2}>
                        <div className={styles.field}>
                          <label htmlFor="gift-recipient">Nama Penerima Kado Fisik (Opsional)</label>
                          <input
                            id="gift-recipient"
                            type="text"
                            value={form.gift_info.recipient_name ?? ""}
                            onChange={(e) =>
                              updateForm("gift_info", {
                                ...form.gift_info,
                                recipient_name: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor="gift-address">Alamat Pengiriman Hadiah (Opsional)</label>
                          <input
                            id="gift-address"
                            type="text"
                            value={form.gift_info.shipping_address ?? ""}
                            onChange={(e) =>
                              updateForm("gift_info", {
                                ...form.gift_info,
                                shipping_address: e.target.value,
                              })
                            }
                            placeholder="Kosongkan jika tidak menampilkan alamat kirim kado"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          )}

          {/* TAB 5: PENGATURAN, FITUR KHUSUS TEMPLATE & MASA AKTIF */}
          {activeTab === "settings" && (
            <div style={{ display: "grid", gap: 14 }}>
              <section className={ed.formCard} aria-labelledby="sec-copy-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-copy-heading">Teks Undangan, Template &amp; Konfigurasi Khusus</h2>
                    <p>Sesuaikan kata pengantar, kutipan ayat/doa, penutup, serta opsi eksklusif template.</p>
                  </div>
                </div>

                <div className={ed.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="ed-template-switch">Ganti Template Undangan</label>
                    <select
                      id="ed-template-switch"
                      value={form.template_id}
                      onChange={(e) => updateForm("template_id", e.target.value)}
                    >
                      {initialData.templates.map((t) => {
                        const capInfo = ALL_CAPABILITIES.find((c) => c.slug === t.slug);
                        return (
                          <option key={t.id} value={t.id}>
                            {capInfo?.displayName ?? t.name}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="ed-customer-link">Pelanggan Terkait</label>
                    <select
                      id="ed-customer-link"
                      value={form.customer_id}
                      onChange={(e) => updateForm("customer_id", e.target.value)}
                    >
                      <option value="">Tidak ditautkan</option>
                      {initialData.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} ({c.whatsapp_phone})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor="ed-slug-input">
                    Custom Slug Undangan {slugLocked ? "(Terkunci otomatis setelah dipublikasikan)" : ""}
                  </label>
                  <input
                    id="ed-slug-input"
                    type="text"
                    disabled={slugLocked}
                    value={form.slug}
                    onChange={(e) => updateForm("slug", normalizeSlugInput(e.target.value))}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="ed-opening-text">Teks Pembuka</label>
                  <textarea
                    id="ed-opening-text"
                    value={form.opening_text}
                    onChange={(e) => updateForm("opening_text", e.target.value)}
                  />
                </div>

                <div className={ed.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="ed-quote-text">Kutipan Ayat / Doa</label>
                    <textarea
                      id="ed-quote-text"
                      value={form.quote_text}
                      onChange={(e) => updateForm("quote_text", e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="ed-quote-source">Sumber Kutipan</label>
                    <input
                      id="ed-quote-source"
                      type="text"
                      value={form.quote_source}
                      onChange={(e) => updateForm("quote_source", e.target.value)}
                    />
                  </div>
                </div>

                <div className={ed.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="ed-closing-text">Teks Penutup</label>
                    <textarea
                      id="ed-closing-text"
                      value={form.closing_text}
                      onChange={(e) => updateForm("closing_text", e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="ed-closing-greeting">Salam Penutup</label>
                    <input
                      id="ed-closing-greeting"
                      type="text"
                      value={form.closing_greeting}
                      onChange={(e) => updateForm("closing_greeting", e.target.value)}
                    />
                  </div>
                </div>

                {capability.overrideFields.filter(
                  (f) =>
                    ![
                      "bride_instagram",
                      "groom_instagram",
                      "ceremony_label",
                      "reception_venue_name",
                      "reception_venue_address",
                      "reception_maps_url",
                      "opening_video_path",
                    ].includes(f.key),
                ).length > 0 && (
                  <div className={ed.repeaterCard}>
                    <strong>Fitur Khusus Template {capability.displayName}</strong>
                    <div className={ed.grid2}>
                      {capability.overrideFields
                        .filter(
                          (f) =>
                            ![
                              "bride_instagram",
                              "groom_instagram",
                              "ceremony_label",
                              "reception_venue_name",
                              "reception_venue_address",
                              "reception_maps_url",
                              "opening_video_path",
                            ].includes(f.key),
                        )
                        .map((spec) => {
                          const currentVal = form.theme_overrides[spec.key];
                          if (spec.kind === "boolean") {
                            return (
                              <label
                                key={spec.key}
                                style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(currentVal)}
                                  onChange={(e) => updateOverride(spec.key, e.target.checked)}
                                />
                                <span>{spec.label}</span>
                              </label>
                            );
                          }
                          if (spec.kind === "select" && spec.options) {
                            return (
                              <div key={spec.key} className={styles.field}>
                                <label htmlFor={`ov-${spec.key}`}>{spec.label}</label>
                                <select
                                  id={`ov-${spec.key}`}
                                  value={String(currentVal ?? spec.options[0]?.value ?? "")}
                                  onChange={(e) => updateOverride(spec.key, e.target.value)}
                                >
                                  {spec.options.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          }
                          if (spec.kind === "tags") {
                            const strVal = Array.isArray(currentVal)
                              ? currentVal.join(", ")
                              : String(currentVal ?? "");
                            return (
                              <div key={spec.key} className={styles.field}>
                                <label htmlFor={`ov-${spec.key}`}>{spec.label}</label>
                                <input
                                  id={`ov-${spec.key}`}
                                  type="text"
                                  value={strVal}
                                  placeholder={spec.placeholder}
                                  onChange={(e) =>
                                    updateOverride(
                                      spec.key,
                                      e.target.value
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    )
                                  }
                                />
                              </div>
                            );
                          }
                          return (
                            <div key={spec.key} className={styles.field}>
                              <label htmlFor={`ov-${spec.key}`}>{spec.label}</label>
                              <input
                                id={`ov-${spec.key}`}
                                type={spec.kind === "url" ? "url" : "text"}
                                value={String(currentVal ?? "")}
                                placeholder={spec.placeholder}
                                onChange={(e) => updateOverride(spec.key, e.target.value)}
                              />
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </section>

              {/* MASA AKTIF & LIFECYCLE */}
              <section className={ed.formCard} aria-labelledby="sec-expiry-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-expiry-heading">Masa Aktif &amp; Siklus Hidup Undangan</h2>
                    <p>Masa aktif diperiksa berdasarkan waktu server. Data RSVP dan media tidak pernah dihapus otomatis saat kedaluwarsa.</p>
                  </div>
                  <span
                    className={styles.badge}
                    data-tone={
                      expiryState === "expired"
                        ? "danger"
                        : expiryState === "expiring_soon"
                          ? "warning"
                          : "success"
                    }
                  >
                    {expiryState === "lifetime"
                      ? "Aktif Selamanya (Lifetime)"
                      : expiryState === "expired"
                        ? "Kedaluwarsa"
                        : expiryState === "expiring_soon"
                          ? "Hampir Kedaluwarsa"
                          : "Masa Aktif Berjalan"}
                  </span>
                </div>

                <div className={ed.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="ed-plan-tier">Paket Masa Aktif</label>
                    <select
                      id="ed-plan-tier"
                      value={form.plan_tier}
                      onChange={(e) => {
                        const nextTier = e.target.value as PlanTier;
                        updateForm("plan_tier", nextTier);
                        if (nextTier === "lifetime") updateForm("expires_at", "");
                      }}
                    >
                      {Object.entries(PLAN_TIER_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {form.plan_tier !== "lifetime" && (
                    <div className={styles.field}>
                      <label htmlFor="ed-expires-date">Tanggal Kedaluwarsa</label>
                      <input
                        id="ed-expires-date"
                        type="date"
                        value={form.expires_at}
                        onChange={(e) => {
                          updateForm("plan_tier", "custom");
                          updateForm("expires_at", e.target.value);
                        }}
                      />
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busyAction}
                    onClick={() =>
                      void runLifecycleAction(
                        { action: "extend_expiry", planTier: "3_months" },
                        "Masa aktif diperpanjang +3 bulan.",
                      )
                    }
                  >
                    Perpanjang +3 Bulan
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busyAction}
                    onClick={() =>
                      void runLifecycleAction(
                        { action: "extend_expiry", planTier: "12_months" },
                        "Masa aktif diperpanjang +1 tahun.",
                      )
                    }
                  >
                    Perpanjang +1 Tahun
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busyAction}
                    onClick={() =>
                      void runLifecycleAction(
                        { action: "extend_expiry", planTier: "lifetime" },
                        "Masa aktif diubah menjadi Lifetime.",
                      )
                    }
                  >
                    Ubah ke Lifetime
                  </button>
                </div>

                <div style={{ borderTop: "1px solid #e6eee8", paddingTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {isPublished && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setConfirmUnpublish(true)}
                    >
                      Unpublish Undangan
                    </button>
                  )}

                  {hasWorkingDraft && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      disabled={busyAction}
                      onClick={() =>
                        void runLifecycleAction(
                          { action: "discard_working_draft" },
                          "Draft revisi dibuang dan form dikembalikan ke versi publik aktif.",
                        )
                      }
                    >
                      Buang Draft Revisi
                    </button>
                  )}

                  {lifecycleStage !== "archived" && (
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => setConfirmArchive(true)}
                    >
                      Arsipkan Undangan
                    </button>
                  )}
                </div>

                {confirmUnpublish && (
                  <div className={styles.warnBanner} role="alert">
                    <AdminIcon name="alert" />
                    <div style={{ flex: 1 }}>
                      <strong>Nonaktifkan sementara (Unpublish) halaman publik /{form.slug}?</strong>
                      <p style={{ margin: "4px 0 8px", fontSize: 12.5 }}>
                        Halaman publik langsung tidak dapat diakses tamu, sementara seluruh RSVP dan media tetap utuh.
                        Catatan penting: objek media yang pernah dipublikasikan pada URL R2 publik tidak otomatis
                        menjadi privat kembali hanya karena halaman di-unpublish.
                      </p>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => setConfirmUnpublish(false)}>
                          Batal
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={busyAction}
                          onClick={() =>
                            void runLifecycleAction({ action: "unpublish" }, "Undangan berhasil di-unpublish.")
                          }
                        >
                          Ya, Unpublish
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {confirmArchive && (
                  <div className={styles.warnBanner} role="alert">
                    <AdminIcon name="alert" />
                    <div style={{ flex: 1 }}>
                      <strong>Arsipkan undangan /{form.slug}?</strong>
                      <p style={{ margin: "4px 0 8px", fontSize: 12.5 }}>
                        Undangan dipindahkan ke arsip tanpa menghapus data RSVP, ucapan tamu, maupun aset R2.
                      </p>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => setConfirmArchive(false)}>
                          Batal
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={busyAction}
                          onClick={() =>
                            void runLifecycleAction({ action: "archive" }, "Undangan berhasil diarsipkan.")
                          }
                        >
                          Ya, Arsipkan
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 6: DASHBOARD RSVP, KEY PELANGGAN & SEBAR WHATSAPP */}
          {activeTab === "rsvp" && (
            <div style={{ display: "grid", gap: 14 }}>
              <section className={ed.formCard} aria-labelledby="sec-rsvp-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-rsvp-heading">Dashboard RSVP Pelanggan &amp; KEY Akses</h2>
                    <p>Revisi konten undangan tidak pernah mengubah KEY dashboard pelanggan secara otomatis.</p>
                  </div>
                </div>

                <div className={ed.grid3}>
                  <div className={ed.repeaterCard}>
                    <small className={styles.cellSub}>Tamu Hadir</small>
                    <strong style={{ fontSize: 22 }}>{attendingGuests} orang</strong>
                  </div>
                  <div className={ed.repeaterCard}>
                    <small className={styles.cellSub}>Berhalangan / Ucapan</small>
                    <strong style={{ fontSize: 22 }}>
                      {notAttendingCount} / {initialData.greetings.length} doa
                    </strong>
                  </div>
                  <div className={ed.repeaterCard}>
                    <small className={styles.cellSub}>Kunjungan Unik</small>
                    <strong style={{ fontSize: 22 }}>{initialData.viewCount} kunjungan</strong>
                  </div>
                </div>

                {clientDashboardUrl ? (
                  <div className={ed.repeaterCard}>
                    <strong>Link Akses Dashboard RSVP Khusus Pelanggan</strong>
                    <small className={styles.cellSub}>
                      Bagikan link ini hanya kepada mempelai. Link akan menanamkan sesi akses dashboard mereka secara aman.
                    </small>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={() => copyText(clientDashboardUrl, "dash-link")}
                      >
                        <AdminIcon name={copiedLabel === "dash-link" ? "check" : "copy"} />
                        <span>
                          {copiedLabel === "dash-link" ? "Link Dashboard Tersalin" : "Salin Link Dashboard Klien"}
                        </span>
                      </button>

                      {isPublished && (
                        <a
                          href={clientDashboardUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.secondaryBtn}
                        >
                          <AdminIcon name="external" />
                          <span>Buka Dashboard Klien</span>
                        </a>
                      )}

                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => setConfirmRotateKey(true)}
                      >
                        Rotasi KEY Baru
                      </button>
                    </div>

                    {confirmRotateKey && (
                      <div className={styles.warnBanner} role="alert" style={{ marginTop: 8 }}>
                        <AdminIcon name="alert" />
                        <div style={{ flex: 1 }}>
                          <strong>Rotasi KEY Dashboard Pelanggan?</strong>
                          <p style={{ margin: "4px 0 8px", fontSize: 12.5 }}>
                            Link dashboard lama yang sudah diberikan kepada mempelai tidak akan berlaku lagi dan harus
                            diganti dengan link baru.
                          </p>
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => setConfirmRotateKey(false)}
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              disabled={busyAction}
                              onClick={() =>
                                void runLifecycleAction(
                                  { action: "rotate_key", confirmRotate: true },
                                  "KEY dashboard pelanggan berhasil dirotasi. Silakan salin link baru.",
                                )
                              }
                            >
                              Ya, Buat KEY Baru
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className={styles.cellSub}>KEY akses dashboard otomatis aktif untuk undangan ini.</p>
                )}
              </section>

              <section className={ed.formCard} aria-labelledby="sec-wa-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-wa-heading">Sebar Undangan &amp; Personalisasi Nama Tamu (WhatsApp)</h2>
                    <p>Uji atau bantu pelanggan membuat tautan personalisasi <code>?to=Nama Tamu</code> dan kirim ke WhatsApp.</p>
                  </div>
                </div>

                <div className={ed.grid2}>
                  <div className={styles.field}>
                    <label htmlFor="wa-guest-name">Nama Tamu Undangan</label>
                    <input
                      id="wa-guest-name"
                      type="text"
                      value={waGuestInput}
                      onChange={(e) => setWaGuestInput(e.target.value)}
                      placeholder="Contoh: Keluarga Bapak Ahmad"
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="wa-guest-phone">Nomor WhatsApp Tamu (Opsional)</label>
                    <input
                      id="wa-guest-phone"
                      type="tel"
                      value={waPhoneInput}
                      onChange={(e) => setWaPhoneInput(e.target.value)}
                      placeholder="081234567890"
                    />
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor="wa-template-msg">Template Pesan Undangan Pelanggan</label>
                  <textarea
                    id="wa-template-msg"
                    rows={6}
                    value={shareMessage}
                    onChange={(e) => setShareMessage(e.target.value)}
                  />
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    {SHARE_MESSAGE_FIELDS.map((tokenItem) => (
                      <button
                        key={tokenItem.token}
                        type="button"
                        className={ed.miniBtn}
                        onClick={() => setShareMessage((prev) => `${prev} ${tokenItem.token}`)}
                      >
                        + {tokenItem.token}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busyAction}
                    onClick={() =>
                      void runLifecycleAction(
                        { action: "save_share_message", shareMessageTemplate: shareMessage },
                        "Template pesan WhatsApp berhasil disimpan.",
                      )
                    }
                  >
                    Simpan Template Pesan
                  </button>

                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => copyText(personalizedGuestUrl, "guest-url")}
                  >
                    <AdminIcon name={copiedLabel === "guest-url" ? "check" : "copy"} />
                    <span>{copiedLabel === "guest-url" ? "Link Tamu Tersalin" : "Salin Link Tamu"}</span>
                  </button>

                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => copyText(renderedWaMessage, "wa-msg")}
                  >
                    <AdminIcon name={copiedLabel === "wa-msg" ? "check" : "copy"} />
                    <span>{copiedLabel === "wa-msg" ? "Pesan Tersalin" : "Salin Pesan Undangan"}</span>
                  </button>

                  <a
                    href={`https://wa.me/${waPhoneInput.replace(/\D/g, "").replace(/^0/, "62")}?text=${encodeURIComponent(renderedWaMessage)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.primaryBtn}
                  >
                    <AdminIcon name="external" />
                    <span>Kirim via WhatsApp</span>
                  </a>
                </div>
              </section>

              <section className={ed.formCard} aria-labelledby="sec-rsvp-list-heading">
                <div className={ed.formCardHeader}>
                  <div>
                    <h2 id="sec-rsvp-list-heading">Daftar RSVP &amp; Ucapan Masuk</h2>
                  </div>
                </div>

                {initialData.rsvps.length === 0 && initialData.greetings.length === 0 ? (
                  <div className={styles.emptyBox} style={{ padding: "24px 16px" }}>
                    <p>Belum ada konfirmasi kehadiran atau ucapan tamu yang masuk untuk undangan ini.</p>
                  </div>
                ) : (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Nama Tamu</th>
                          <th>Kehadiran</th>
                          <th>Jumlah</th>
                          <th>Waktu</th>
                        </tr>
                      </thead>
                      <tbody>
                        {initialData.rsvps.slice(0, 20).map((r) => (
                          <tr key={r.id}>
                            <td>
                              <span className={styles.cellTitle}>{r.guest_name}</span>
                            </td>
                            <td>
                              <span
                                className={styles.badge}
                                data-tone={r.attendance === "attending" ? "success" : "warning"}
                              >
                                {r.attendance === "attending" ? "Hadir" : "Tidak Hadir"}
                              </span>
                            </td>
                            <td>{r.guest_count} orang</td>
                            <td>{formatDateTime(r.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 7: RIWAYAT REVISI & ROLLBACK */}
          {activeTab === "revisions" && (
            <section className={ed.formCard} aria-labelledby="sec-rev-heading">
              <div className={ed.formCardHeader}>
                <div>
                  <h2 id="sec-rev-heading">Version History &amp; Rollback</h2>
                  <p>
                    Setiap publikasi tersimpan sebagai snapshot permanen. Rollback mengembalikan konten undangan tanpa
                    mengubah URL, ID, KEY dashboard, maupun data RSVP tamu.
                  </p>
                </div>
              </div>

              {initialData.revisions.length === 0 ? (
                <div className={styles.emptyBox} style={{ padding: "24px 16px" }}>
                  <p>Belum ada riwayat revisi terpublikasi. Publikasikan undangan pertama kali untuk mencatat Versi #2.</p>
                </div>
              ) : (
                initialData.revisions.map((rev) => {
                  const diffFields = computeSnapshotDiffLabels(rev.snapshot, inv);
                  const isCurrent = rev.revision_number === currentRevision;
                  return (
                    <div key={rev.id} className={ed.repeaterCard}>
                      <div className={ed.repeaterHead}>
                        <div>
                          <strong>
                            Versi #{rev.revision_number} {isCurrent ? "(Aktif Saat Ini)" : ""}
                          </strong>
                          <span className={styles.cellSub}>
                            Oleh {rev.actorUsername} · {formatDateTime(rev.created_at)}
                          </span>
                        </div>

                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className={ed.miniBtn}
                            onClick={() => {
                              setPreviewRevision(rev.revision_number);
                              setPreviewNonce((n) => n + 1);
                              setMobilePane("preview");
                            }}
                          >
                            Preview Versi #{rev.revision_number}
                          </button>

                          {!isCurrent && (
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              style={{ minHeight: 32, padding: "4px 10px", fontSize: 12 }}
                              onClick={() => setRollbackTargetRev(rev.revision_number)}
                            >
                              Rollback ke Versi #{rev.revision_number}
                            </button>
                          )}
                        </div>
                      </div>

                      {rev.change_note && <p style={{ margin: 0, fontSize: 12.5 }}>{rev.change_note}</p>}

                      {!isCurrent && (
                        <div className={ed.diffList}>
                          {diffFields.length === 0 ? (
                            <span className={ed.diffTag}>Konten identik dengan versi aktif</span>
                          ) : (
                            diffFields.map((label) => (
                              <span key={label} className={ed.diffTag}>
                                Berbeda pada: {label}
                              </span>
                            ))
                          )}
                        </div>
                      )}

                      {rollbackTargetRev === rev.revision_number && (
                        <div className={styles.warnBanner} role="alert">
                          <AdminIcon name="alert" />
                          <div style={{ flex: 1 }}>
                            <strong>Kembalikan konten publik ke Versi #{rev.revision_number}?</strong>
                            <p style={{ margin: "4px 0 8px", fontSize: 12 }}>
                              Slug, Invitation ID, KEY dashboard, RSVP, ucapan tamu, dan statistik kunjungan tetap
                              dipertahankan 100%.
                            </p>
                            <div style={{ display: "flex", gap: 8 }}>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                onClick={() => setRollbackTargetRev(null)}
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                className={styles.primaryBtn}
                                disabled={busyAction}
                                onClick={() =>
                                  void runLifecycleAction(
                                    {
                                      action: "rollback_revision",
                                      targetRevisionNumber: rev.revision_number,
                                      expectedCurrentRevision: currentRevision,
                                    },
                                    `Berhasil rollback ke Versi #${rev.revision_number}.`,
                                  )
                                }
                              >
                                Ya, Rollback Sekarang
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          )}
        </div>

        {/* RIGHT PANE: LIVE PREVIEW (REAL RENDERER) */}
        <aside
          className={ed.previewRight}
          aria-label="Live Preview Undangan"
          data-mobile-hidden={mobilePane !== "preview"}
        >
          <div className={ed.previewToolbar}>
            <div className={ed.previewGroup} role="group" aria-label="Ukuran layar preview">
              <button
                type="button"
                className={ed.previewToggleBtn}
                data-active={previewViewport === "mobile"}
                onClick={() => setPreviewViewport("mobile")}
              >
                Mobile
              </button>
              <button
                type="button"
                className={ed.previewToggleBtn}
                data-active={previewViewport === "desktop"}
                onClick={() => setPreviewViewport("desktop")}
              >
                Desktop
              </button>
            </div>

            <div className={ed.previewGroup} role="group" aria-label="Kondisi buka sampul">
              <button
                type="button"
                className={ed.previewToggleBtn}
                data-active={!previewOpened}
                onClick={() => setPreviewOpened(false)}
              >
                Cover
              </button>
              <button
                type="button"
                className={ed.previewToggleBtn}
                data-active={previewOpened}
                onClick={() => setPreviewOpened(true)}
              >
                Isi Terbuka
              </button>
            </div>

            <button
              type="button"
              className={ed.previewToggleBtn}
              data-active={fullscreenPhotoStudio}
              onClick={() => setFullscreenPhotoStudio((v) => !v)}
              data-testid="photo-btn-fullscreen"
            >
              {fullscreenPhotoStudio ? "Keluar Layar Penuh" : "Studio Penuh"}
            </button>

            {isPublished && (
              <div className={ed.previewGroup} role="group" aria-label="Sumber data preview">
                <button
                  type="button"
                  className={ed.previewToggleBtn}
                  data-active={previewRevision === null && previewMode === "draft"}
                  onClick={() => {
                    setPreviewRevision(null);
                    setPreviewMode("draft");
                  }}
                >
                  Draft
                </button>
                <button
                  type="button"
                  className={ed.previewToggleBtn}
                  data-active={previewRevision === null && previewMode === "published"}
                  onClick={() => {
                    setPreviewRevision(null);
                    setPreviewMode("published");
                  }}
                >
                  Publik Aktif
                </button>
              </div>
            )}
          </div>

          <div className={ed.previewGuestRow}>
            <input
              type="text"
              aria-label="Nama tamu untuk pratinjau"
              value={previewGuestName}
              onChange={(e) => setPreviewGuestName(e.target.value)}
              placeholder="Simulasi nama tamu (?to=...)"
            />
            <button
              type="button"
              className={ed.previewToggleBtn}
              data-active="true"
              onClick={async () => {
                if (dirty) {
                  await performSaveDraft(true);
                } else {
                  setPreviewNonce((n) => n + 1);
                }
              }}
            >
              Segarkan
            </button>
          </div>

          {previewRevision !== null && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#dfeee3" }}>
              <span>Menampilkan snapshot historis Versi #{previewRevision}</span>
              <button
                type="button"
                className={ed.previewToggleBtn}
                onClick={() => setPreviewRevision(null)}
              >
                Kembali ke Draft
              </button>
            </div>
          )}

          {!fullscreenPhotoStudio &&
            previewRevision === null &&
            previewMode === "draft" &&
            initialData.photoEditorSessionToken && (
              <PhotoEditorInspectorPanel
                spec={photoEditorSpec}
                interactiveMode={interactiveMode}
                editingMode={photoEditingMode}
                selectedSlotId={selectedPhotoSlotId}
                availableSlots={availablePhotoSlots}
                transforms={photoTransforms}
                undoCount={undoStack.length}
                redoCount={redoStack.length}
                dirty={dirty}
                savingDraft={savingDraft}
                onChangeInteractiveMode={setInteractiveMode}
                onChangeEditingMode={setPhotoEditingMode}
                onSelectAndFocusSlot={handleSelectAndFocusPhotoSlot}
                onUpdateSlotEntry={handleUpdateSlotEntry}
                onResetSlot={handleResetSlotTransform}
                onResetAllSlots={handleResetAllPhotoTransforms}
                onUndo={handleUndoPhotoTransform}
                onRedo={handleRedoPhotoTransform}
                onSaveDraftNow={() => void performSaveDraft(false)}
              />
            )}

          <div className={ed.previewStage}>
            <iframe
              ref={previewIframeRef}
              key={previewSrc}
              src={previewSrc}
              title={`Live Preview ${form.bride_short_name} & ${form.groom_short_name}`}
              className={ed.previewFrame}
              data-viewport={previewViewport}
            />
          </div>
        </aside>
      </div>

      {/* PRE-PUBLISH CHECKLIST & CONFIRMATION MODAL */}
      <dialog
        ref={publishDialogRef}
        className={styles.modal}
        aria-labelledby="publish-modal-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!publishing) setPublishModalOpen(false);
        }}
      >
        <header className={styles.modalHeader}>
          <h2 id="publish-modal-title">
            {isPublished ? "Ringkasan Publish Perubahan" : "Ringkasan Publikasi Undangan"}
          </h2>
          <button
            type="button"
            className={styles.ghostBtn}
            aria-label="Tutup dialog publish"
            disabled={publishing}
            onClick={() => setPublishModalOpen(false)}
          >
            <AdminIcon name="close" />
          </button>
        </header>

        <div className={styles.modalBody}>
          <div className={ed.repeaterCard}>
            <strong>
              {form.bride_name} &amp; {form.groom_name}
            </strong>
            <span className={styles.cellSub}>
              URL Publik: <code>https://inv.indifdigital.my.id/{form.slug}</code>
            </span>
            <span className={styles.cellSub}>
              Template: {capability.displayName} · Paket: {PLAN_TIER_LABELS[form.plan_tier]}
            </span>
            <span className={styles.cellSub}>
              Media Draft Privat yang akan dipromosikan ke CDN Publik: <strong>{draftMediaToPromoteCount} file</strong>
            </span>
            <span className={styles.cellSub}>
              Slug setelah publikasi: <strong>Dikunci permanen</strong> (link tamu, RSVP, dan KEY dashboard tetap utuh).
            </span>
          </div>

          <div className={styles.field}>
            <label htmlFor="pub-change-note">Catatan Revisi (Opsional, tercatat di Version History)</label>
            <input
              id="pub-change-note"
              type="text"
              value={publishChangeNote}
              onChange={(e) => setPublishChangeNote(e.target.value)}
              placeholder={
                isPublished
                  ? "Contoh: Revisi jam resepsi & tambah 2 foto galeri"
                  : "Publikasi perdana undangan"
              }
            />
          </div>
        </div>

        <footer className={styles.modalFooter}>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={publishing}
            onClick={() => setPublishModalOpen(false)}
          >
            Batal
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={publishing}
            onClick={() => void handleConfirmPublish()}
          >
            <AdminIcon name="check" />
            <span>
              {publishing
                ? "Mempromosikan Media & Menayangkan..."
                : isPublished
                  ? "Konfirmasi & Publish Perubahan"
                  : "Konfirmasi & Tayangkan Sekarang"}
            </span>
          </button>
        </footer>
      </dialog>
    </div>
  );
}
