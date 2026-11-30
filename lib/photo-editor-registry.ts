import { z } from "zod";
import {
  photoTransformEntrySchema,
  type PhotoTransformsMap,
} from "@/lib/photo-transforms";
import {
  getTemplateContract,
  TEMPLATE_CONTRACTS,
  type TemplateContract,
} from "@/lib/template-contract";

export const PHOTO_EDITOR_CHANNEL = "INDIF_PHOTO_EDITOR_V1" as const;

export type PhotoEditorTemplateSupportLevel = "full_mode_a_and_b" | "mode_a_only";

export type TemplatePhotoEditorSpec = {
  slug: string;
  displayName: string;
  batch: 1 | 2 | 3;
  supportLevel: PhotoEditorTemplateSupportLevel;
  supportedNamedSlots: readonly string[];
  supportsGalleryItems: boolean;
  modeBAllowedSlots: readonly string[];
  excludedElementsNote: string;
  modeBLimitationReason: string;
  slideNavigationSupported?: boolean;
};

function derivePhotoEditorSpec(contract: TemplateContract): TemplatePhotoEditorSpec {
  return {
    slug: contract.slug,
    displayName: contract.name,
    batch: contract.batch,
    supportLevel:
      contract.photoEditor.modeBAllowedSlots.length > 0 ? "full_mode_a_and_b" : "mode_a_only",
    supportedNamedSlots: contract.photoSlots.namedSlots,
    supportsGalleryItems: contract.photoSlots.gallery.enabled,
    modeBAllowedSlots: contract.photoEditor.modeBAllowedSlots,
    excludedElementsNote: contract.photoEditor.excludedDecorativeElements,
    modeBLimitationReason: contract.photoEditor.frameEditingRestrictions,
    slideNavigationSupported: contract.photoEditor.slideNavigationSupported,
  };
}

/**
 * Single-source-of-truth Phase 4.1 + Phase 5 Photo Editor matrix derived directly
 * from `TEMPLATE_CONTRACTS` (17 public catalog templates + private custom variants).
 */
export const TEMPLATE_PHOTO_EDITOR_MATRIX: Record<string, TemplatePhotoEditorSpec> =
  Object.fromEntries(
    Object.values(TEMPLATE_CONTRACTS).map((contract) => [
      contract.slug,
      derivePhotoEditorSpec(contract),
    ]),
  );

export function resolveTemplatePhotoEditorSpec(
  templateSlug: string,
  themeOverrides?: Record<string, unknown> | null,
): TemplatePhotoEditorSpec {
  const contract = getTemplateContract(templateSlug, themeOverrides);
  return TEMPLATE_PHOTO_EDITOR_MATRIX[contract.slug] ?? derivePhotoEditorSpec(contract);
}

export function doesSlotSupportModeB(spec: TemplatePhotoEditorSpec, slotId: string): boolean {
  if (slotId.startsWith("gallery::")) return false;
  return spec.modeBAllowedSlots.includes(slotId);
}

export function formatPhotoSlotLabel(slotId: string, galleryDisplayIndex?: number): string {
  switch (slotId) {
    case "cover":
      return "Foto Sampul / Cover";
    case "profile":
      return "Foto Profil Pembuka";
    case "salam_0":
      return "Foto Oval Salam";
    case "salam_1":
      return "Foto Salam Kedua";
    case "salam_2":
      return "Foto Salam Ketiga";
    case "save_date":
      return "Foto Save the Date";
    case "bride_photo":
      return "Foto Mempelai Wanita";
    case "groom_photo":
      return "Foto Mempelai Pria";
    case "story_image":
      return "Foto Kisah Cinta";
    case "closing_photo":
      return "Foto Penutup";
    default:
      if (slotId.startsWith("gallery::")) {
        return galleryDisplayIndex !== undefined
          ? `Foto Galeri #${galleryDisplayIndex + 1}`
          : "Foto Galeri";
      }
      return slotId;
  }
}

export const detectedPhotoSlotSchema = z.object({
  slotId: z.string().min(1).max(200),
  label: z.string().min(1).max(120),
  supportsModeB: z.boolean(),
  slideIndex: z.number().int().min(0).max(30).optional(),
  visible: z.boolean(),
});

export type DetectedPhotoSlotSummary = z.infer<typeof detectedPhotoSlotSchema>;

export const parentToPreviewMessageSchema = z.discriminatedUnion("type", [
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("sync-state"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    interactiveMode: z.enum(["edit", "preview"]),
    editingMode: z.enum(["photo", "frame"]),
    selectedSlotId: z.string().max(200).nullable(),
    transforms: z.record(z.string(), photoTransformEntrySchema),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("focus-slot"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    slotId: z.string().min(1).max(200),
  }),
]);

export type ParentToPreviewMessage = z.infer<typeof parentToPreviewMessageSchema>;

export const previewToParentMessageSchema = z.discriminatedUnion("type", [
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("ready"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    templateSlug: z.string().min(1).max(80),
    detectedSlots: z.array(detectedPhotoSlotSchema).max(80),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("slots-updated"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    detectedSlots: z.array(detectedPhotoSlotSchema).max(80),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("select-slot"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    slotId: z.string().max(200).nullable(),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("live-transform"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    slotId: z.string().min(1).max(200),
    entry: photoTransformEntrySchema,
    commit: z.boolean(),
  }),
  z.object({
    channel: z.literal(PHOTO_EDITOR_CHANNEL),
    type: z.literal("shortcut"),
    invitationId: z.string().uuid(),
    sessionToken: z.string().min(40).max(512),
    action: z.enum(["undo", "redo", "reset"]),
  }),
]);

export type PreviewToParentMessage = z.infer<typeof previewToParentMessageSchema>;

export function buildPhotoTransformsPayloadHelper(map: PhotoTransformsMap): Record<string, unknown> {
  return map;
}
