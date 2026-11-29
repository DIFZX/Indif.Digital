"use client";

import { MEDIA_LIMITS, validateUploadMetadata, type ManagedMediaKind } from "@/lib/media/validation";
import type { MediaSlotId } from "@/lib/template-capabilities";

export type PreparedUploadFile = {
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  wasOptimized: boolean;
};

const MAX_IMAGE_DIMENSION = 1920;
const WEBP_QUALITY = 0.85;

/**
 * Client-side pre-flight validation + gentle image optimization:
 * - Resizes oversized photos (> 1920px) keeping aspect ratio & alpha channel.
 * - Converts JPEG/PNG to WebP (quality 0.85) only when output is smaller.
 * - Keeps audio & video untouched while enforcing strict size/MIME/extension checks.
 */
export async function prepareFileForR2Upload(
  file: File,
  kind: ManagedMediaKind,
  slot: MediaSlotId,
): Promise<PreparedUploadFile> {
  const originalBytes = file.size;

  if (kind !== "photos") {
    const check = validateUploadMetadata({
      kind,
      slot,
      filename: file.name,
      contentType: file.type,
      sizeBytes: file.size,
    });
    if (!check.valid) {
      throw new Error(check.reason ?? "File media tidak memenuhi standar upload.");
    }
    return {
      file,
      originalBytes,
      optimizedBytes: file.size,
      wasOptimized: false,
    };
  }

  // Validate photo extension/MIME first (blocks SVG/HTML before touching canvas)
  const initialMime = file.type.toLowerCase();
  if (!MEDIA_LIMITS.photos.allowedMimes.includes(initialMime)) {
    throw new Error("Format foto tidak didukung. Gunakan WebP, JPEG, atau PNG.");
  }

  let optimizedFile = file;
  let wasOptimized = false;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));
    const needsResize = scale < 1;
    const needsFormatUpgrade = initialMime !== "image/webp";

    if (needsResize || needsFormatUpgrade) {
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((result) => resolve(result), "image/webp", WEBP_QUALITY),
        );
        if (blob && (needsResize || blob.size < file.size)) {
          const baseName = file.name.replace(/\.[^.]+$/, "");
          optimizedFile = new File([blob], `${baseName}.webp`, { type: "image/webp" });
          wasOptimized = true;
        }
      }
    }
    bitmap.close();
  } catch {
    // Fallback to original file if browser cannot decode via createImageBitmap
  }

  const finalCheck = validateUploadMetadata({
    kind: "photos",
    slot,
    filename: optimizedFile.name,
    contentType: optimizedFile.type,
    sizeBytes: optimizedFile.size,
  });
  if (!finalCheck.valid) {
    throw new Error(finalCheck.reason ?? "Foto melebihi batas ukuran 5 MB setelah optimasi.");
  }

  return {
    file: optimizedFile,
    originalBytes,
    optimizedBytes: optimizedFile.size,
    wasOptimized,
  };
}
