"use client";

import { useState } from "react";
import { resolveMediaUrl } from "@/lib/media";
import { prepareFileForR2Upload } from "@/lib/media/client-optimizer";
import { MEDIA_LIMITS, MEDIA_SLOT_TO_KIND } from "@/lib/media/validation";
import type { MediaSlotId } from "@/lib/template-capabilities";
import type { InvitationMediaAsset } from "@/lib/types";
import { AdminIcon } from "../../admin-icons";
import styles from "../../workspace.module.css";
import ed from "./editor.module.css";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function uploadViaXhr(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(98, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Upload ke R2 gagal (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Koneksi upload ke Cloudflare R2 terputus."));
    xhr.send(file);
  });
}

type SingleMediaSlotProps = {
  invitationId: string;
  slot: Exclude<MediaSlotId, "gallery">;
  label: string;
  helperText?: string;
  value: string | null | undefined;
  defaultFallbackPath?: string | null;
  assets: InvitationMediaAsset[];
  previewUrls: Record<string, string>;
  onAssetUploaded: (asset: InvitationMediaAsset, previewUrl?: string) => void;
  onAssetDeleted: (assetId: string) => void;
  onChange: (nextUri: string) => void;
};

export function EditorSingleMediaSlot({
  invitationId,
  slot,
  label,
  helperText,
  value,
  defaultFallbackPath,
  assets,
  previewUrls,
  onAssetUploaded,
  onAssetDeleted,
  onChange,
}: SingleMediaSlotProps) {
  const kind = MEDIA_SLOT_TO_KIND[slot];
  const rule = MEDIA_LIMITS[kind];
  const [progress, setProgress] = useState<number | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [errorText, setErrorText] = useState("");
  const [showLibrary, setShowLibrary] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const currentVal = (value ?? "").trim();
  const isDraftR2 = currentVal.startsWith("r2://drafts/");
  const isPublicR2 = currentVal.startsWith("r2://clients/");
  const matchingAsset = assets.find((a) => `r2://${a.r2_key}` === currentVal);
  const resolvedDisplayUrl = isDraftR2
    ? (matchingAsset ? previewUrls[matchingAsset.id] : "") || ""
    : currentVal
      ? resolveMediaUrl(currentVal) || ""
      : "";

  async function requestSignedPreview(asset: InvitationMediaAsset): Promise<string | undefined> {
    try {
      const res = await fetch("/admin/api/media/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: asset.id, invitationId }),
      });
      const data = await res.json();
      if (res.ok && typeof data.previewUrl === "string") {
        return data.previewUrl;
      }
    } catch {
      // ignore
    }
    return undefined;
  }

  async function handleFileSelect(file: File) {
    setErrorText("");
    setStatusNote("Mengoptimalkan & memeriksa file...");
    setProgress(8);

    try {
      const prepared = await prepareFileForR2Upload(file, kind, slot);
      setProgress(18);
      setStatusNote(
        prepared.wasOptimized
          ? `Optimasi WebP selesai (${formatBytes(prepared.originalBytes)} -> ${formatBytes(prepared.optimizedBytes)}). Mengunggah ke R2 private...`
          : `Ukuran file ${formatBytes(prepared.optimizedBytes)}. Mengunggah ke R2 private...`,
      );

      const presignRes = await fetch("/admin/api/media/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId,
          slot,
          kind,
          filename: prepared.file.name,
          contentType: prepared.file.type,
          sizeBytes: prepared.file.size,
        }),
      });
      const presignData = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(presignData.error ?? "Gagal meminta presigned URL R2.");
      }

      await uploadViaXhr(presignData.uploadUrl, prepared.file, presignData.headers, (pct) => {
        setProgress(Math.max(22, Math.min(92, pct)));
      });

      setProgress(96);
      setStatusNote("Memverifikasi signature biner (magic bytes)...");

      const confirmRes = await fetch("/admin/api/media/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId,
          slot,
          kind,
          key: presignData.key,
          contentType: prepared.file.type,
        }),
      });
      const confirmData = await confirmRes.json();
      if (!confirmRes.ok || !confirmData.asset) {
        throw new Error(confirmData.error ?? "Verifikasi integritas file di R2 gagal.");
      }

      const uploadedAsset = confirmData.asset as InvitationMediaAsset;
      const signedUrl = await requestSignedPreview(uploadedAsset);
      onAssetUploaded(uploadedAsset, signedUrl);
      onChange(`r2://${uploadedAsset.r2_key}`);

      setProgress(null);
      setStatusNote(
        prepared.wasOptimized
          ? `Tersimpan di R2 private (${formatBytes(prepared.originalBytes)} -> ${formatBytes(prepared.optimizedBytes)} WebP).`
          : `Tersimpan di R2 private (${formatBytes(prepared.optimizedBytes)}).`,
      );
    } catch (err) {
      setProgress(null);
      setStatusNote("");
      setErrorText(err instanceof Error ? err.message : "Upload media gagal.");
    }
  }

  async function handleDeleteUnused(asset: InvitationMediaAsset) {
    setDeletingId(asset.id);
    setErrorText("");
    try {
      const res = await fetch(`/admin/api/media/${asset.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Media masih digunakan dan tidak dapat dihapus.");
      }
      onAssetDeleted(asset.id);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Gagal menghapus media.");
    } finally {
      setDeletingId(null);
    }
  }

  const compatibleAssets = assets.filter((a) => a.kind === kind && a.status !== "deleted");
  const acceptAttr = rule.allowedExtensions.join(",");

  return (
    <div className={ed.mediaSlotBox}>
      <div className={ed.mediaSlotHead}>
        <div>
          <strong>{label}</strong>
          {helperText && <span className={styles.cellSub}>{helperText}</span>}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {isDraftR2 ? (
            <span className={styles.badge} data-tone="warning">
              Draft Privat R2
            </span>
          ) : isPublicR2 ? (
            <span className={styles.badge} data-tone="success">
              R2 Publik Aktif
            </span>
          ) : currentVal ? (
            <span className={styles.badge}>Default Template</span>
          ) : (
            <span className={styles.badge}>Kosong</span>
          )}
        </div>
      </div>

      {/* Preview Media */}
      {kind === "photos" && resolvedDisplayUrl && (
        <div className={ed.mediaPreviewThumb}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={resolvedDisplayUrl} alt={label} width={220} height={275} />
        </div>
      )}

      {kind === "audio" && resolvedDisplayUrl && (
        <audio controls preload="none" src={resolvedDisplayUrl} style={{ width: "100%", height: 38 }} />
      )}

      {kind === "video" && resolvedDisplayUrl && (
        <video
          controls
          muted
          playsInline
          preload="metadata"
          src={resolvedDisplayUrl}
          style={{ width: "100%", maxWidth: 280, borderRadius: 8, aspectRatio: "9 / 16", background: "#000" }}
        />
      )}

      {isDraftR2 && !resolvedDisplayUrl && matchingAsset && (
        <button
          type="button"
          className={ed.miniBtn}
          onClick={async () => {
            const url = await requestSignedPreview(matchingAsset);
            if (url) onAssetUploaded(matchingAsset, url);
          }}
        >
          Muat Pratinjau Media Privat
        </button>
      )}

      {progress !== null && (
        <div>
          <div className={ed.uploadBarTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className={ed.uploadBarFill} style={{ width: `${progress}%` }} />
          </div>
          <small className={styles.cellSub}>{statusNote}</small>
        </div>
      )}

      {progress === null && statusNote && <small className={styles.cellSub}>{statusNote}</small>}
      {errorText && (
        <small style={{ color: "#a12626", fontWeight: 600 }} role="alert">
          {errorText}
        </small>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label className={styles.secondaryBtn} style={{ cursor: progress !== null ? "not-allowed" : "pointer" }}>
          <AdminIcon name="plus" />
          <span>Unggah {rule.label} Baru</span>
          <input
            type="file"
            accept={acceptAttr}
            disabled={progress !== null}
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.currentTarget.value = "";
              if (file) void handleFileSelect(file);
            }}
          />
        </label>

        {compatibleAssets.length > 0 && (
          <button
            type="button"
            className={ed.miniBtn}
            onClick={() => setShowLibrary((v) => !v)}
          >
            {showLibrary ? "Tutup Pustaka Undangan" : `Pilih dari Unggahan (${compatibleAssets.length})`}
          </button>
        )}

        {defaultFallbackPath && currentVal !== defaultFallbackPath && (
          <button
            type="button"
            className={ed.miniBtn}
            onClick={() => onChange(defaultFallbackPath)}
          >
            Gunakan Bawaan Template
          </button>
        )}

        {slot !== "cover" && currentVal && (
          <button
            type="button"
            className={ed.miniBtn}
            onClick={() => onChange("")}
          >
            Kosongkan Slot
          </button>
        )}
      </div>

      {showLibrary && compatibleAssets.length > 0 && (
        <div style={{ borderTop: "1px solid #e4ece6", paddingTop: 10, display: "grid", gap: 6 }}>
          <small className={styles.cellSub}>Pustaka {rule.label} milik undangan ini:</small>
          {compatibleAssets.map((asset) => {
            const assetUri = `r2://${asset.r2_key}`;
            const isSelected = currentVal === assetUri;
            const shortName = asset.r2_key.split("/").pop() ?? asset.r2_key;
            return (
              <div
                key={asset.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 8px",
                  borderRadius: 8,
                  background: isSelected ? "#edf5ef" : "#fff",
                  border: "1px solid #dde6df",
                  fontSize: "12px",
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {shortName} ({formatBytes(asset.size_bytes)} · {asset.visibility})
                </span>
                <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className={ed.miniBtn}
                    disabled={isSelected}
                    onClick={async () => {
                      if (asset.visibility === "private" && !previewUrls[asset.id]) {
                        const signed = await requestSignedPreview(asset);
                        if (signed) onAssetUploaded(asset, signed);
                      }
                      onChange(assetUri);
                    }}
                  >
                    {isSelected ? "Dipakai" : "Pakai"}
                  </button>
                  {!isSelected && (
                    <button
                      type="button"
                      className={ed.miniBtn}
                      disabled={deletingId === asset.id}
                      aria-label={`Hapus file ${shortName}`}
                      onClick={() => void handleDeleteUnused(asset)}
                    >
                      {deletingId === asset.id ? "..." : "Hapus"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type GalleryManagerProps = {
  invitationId: string;
  paths: string[];
  recommendedMin: number;
  recommendedMax: number;
  assets: InvitationMediaAsset[];
  previewUrls: Record<string, string>;
  onAssetUploaded: (asset: InvitationMediaAsset, previewUrl?: string) => void;
  onChange: (nextPaths: string[]) => void;
};

export function EditorGalleryManager({
  invitationId,
  paths,
  recommendedMin,
  recommendedMax,
  assets,
  previewUrls,
  onAssetUploaded,
  onChange,
}: GalleryManagerProps) {
  const [uploading, setUploading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [errorText, setErrorText] = useState("");

  async function handleMultiUpload(fileList: FileList) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    setErrorText("");
    const addedUris: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgressText(`Mengoptimalkan & mengunggah foto ${i + 1}/${files.length} (${file.name})...`);
        const prepared = await prepareFileForR2Upload(file, "photos", "gallery");

        const presignRes = await fetch("/admin/api/media/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invitationId,
            slot: "gallery",
            kind: "photos",
            filename: prepared.file.name,
            contentType: prepared.file.type,
            sizeBytes: prepared.file.size,
          }),
        });
        const presignData = await presignRes.json();
        if (!presignRes.ok) throw new Error(presignData.error ?? "Gagal meminta presigned URL galeri.");

        await uploadViaXhr(presignData.uploadUrl, prepared.file, presignData.headers, () => {});

        const confirmRes = await fetch("/admin/api/media/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invitationId,
            slot: "gallery",
            kind: "photos",
            key: presignData.key,
            contentType: prepared.file.type,
          }),
        });
        const confirmData = await confirmRes.json();
        if (!confirmRes.ok || !confirmData.asset) {
          throw new Error(confirmData.error ?? "Verifikasi foto galeri gagal.");
        }

        const asset = confirmData.asset as InvitationMediaAsset;
        let signedPreview: string | undefined;
        try {
          const prevRes = await fetch("/admin/api/media/preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ assetId: asset.id, invitationId }),
          });
          const prevData = await prevRes.json();
          if (prevRes.ok && typeof prevData.previewUrl === "string") signedPreview = prevData.previewUrl;
        } catch {
          // ignore
        }

        onAssetUploaded(asset, signedPreview);
        addedUris.push(`r2://${asset.r2_key}`);
      }

      onChange([...paths, ...addedUris]);
      setProgressText(`${addedUris.length} foto berhasil ditambahkan ke galeri draft R2.`);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Upload galeri gagal.");
    } finally {
      setUploading(false);
    }
  }

  function moveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= paths.length) return;
    const copy = [...paths];
    const [picked] = copy.splice(index, 1);
    copy.splice(target, 0, picked);
    onChange(copy);
  }

  function removeItem(index: number) {
    onChange(paths.filter((_, idx) => idx !== index));
  }

  return (
    <div className={ed.mediaSlotBox}>
      <div className={ed.mediaSlotHead}>
        <div>
          <strong>Galeri Foto ({paths.length} foto)</strong>
          <span className={styles.cellSub}>
            Rekomendasi template ini: {recommendedMin} sampai {recommendedMax} foto (otomatis dioptimalkan ke WebP).
          </span>
        </div>

        <label className={styles.primaryBtn} style={{ cursor: uploading ? "not-allowed" : "pointer" }}>
          <AdminIcon name="plus" />
          <span>{uploading ? "Mengunggah..." : "Tambah Foto Galeri"}</span>
          <input
            type="file"
            accept=".webp,.jpg,.jpeg,.png"
            multiple
            disabled={uploading}
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files) void handleMultiUpload(e.target.files);
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>

      {progressText && <small className={styles.cellSub}>{progressText}</small>}
      {errorText && (
        <small style={{ color: "#a12626", fontWeight: 600 }} role="alert">
          {errorText}
        </small>
      )}

      {paths.length === 0 ? (
        <div className={styles.emptyBox} style={{ padding: "24px 16px" }}>
          <p>Belum ada foto di galeri. Unggah beberapa foto prewedding untuk ditampilkan pada bagian Galeri.</p>
        </div>
      ) : (
        <div className={ed.galleryStrip}>
          {paths.map((uri, idx) => {
            const isDraft = uri.startsWith("r2://drafts/");
            const matched = assets.find((a) => `r2://${a.r2_key}` === uri);
            const imgSrc = isDraft
              ? (matched ? previewUrls[matched.id] : "") || ""
              : resolveMediaUrl(uri) || "";

            return (
              <div key={`${uri}-${idx}`} className={ed.galleryTile}>
                <div className={ed.galleryTileImg}>
                  {imgSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imgSrc} alt={`Galeri ${idx + 1}`} width={140} height={175} />
                  ) : (
                    <div style={{ padding: 10, fontSize: 11, color: "#5b6d61" }}>
                      Foto #{idx + 1} (Draft R2)
                    </div>
                  )}
                </div>
                <div className={ed.galleryTileActions}>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="button"
                      className={ed.miniBtn}
                      disabled={idx === 0}
                      aria-label={`Geser foto ${idx + 1} ke kiri`}
                      onClick={() => moveItem(idx, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={ed.miniBtn}
                      disabled={idx === paths.length - 1}
                      aria-label={`Geser foto ${idx + 1} ke kanan`}
                      onClick={() => moveItem(idx, 1)}
                    >
                      ↓
                    </button>
                  </div>
                  <button
                    type="button"
                    className={ed.miniBtn}
                    aria-label={`Hapus foto ${idx + 1} dari galeri`}
                    onClick={() => removeItem(idx)}
                  >
                    Hapus
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
