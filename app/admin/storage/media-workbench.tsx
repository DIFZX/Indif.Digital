"use client";

import { useState } from "react";
import { prepareFileForR2Upload } from "@/lib/media/client-optimizer";
import { MEDIA_LIMITS, MEDIA_SLOT_TO_KIND } from "@/lib/media/validation";
import type { MediaSlotId } from "@/lib/template-capabilities";
import type { InvitationMediaAsset } from "@/lib/types";
import { AdminIcon } from "../admin-icons";
import styles from "../workspace.module.css";
import wb from "./media-workbench.module.css";

export type UploadableInvitationOption = {
  id: string;
  slug: string;
  label: string;
  status: string;
};

type Props = {
  invitations: UploadableInvitationOption[];
  initialAssets: InvitationMediaAsset[];
  migrationPending: boolean;
};

type PreviewEntry = {
  url: string;
  visibility: "private" | "public";
  expiresIn: number | null;
};

const SLOT_OPTIONS: { value: MediaSlotId; label: string }[] = [
  { value: "cover", label: "Foto Cover (maks 5 MB · WebP/JPG/PNG)" },
  { value: "profile", label: "Foto Profil (maks 5 MB · WebP/JPG/PNG)" },
  { value: "bride_photo", label: "Foto Mempelai Wanita (maks 5 MB)" },
  { value: "groom_photo", label: "Foto Mempelai Pria (maks 5 MB)" },
  { value: "story_image", label: "Foto Kisah Cinta (maks 5 MB)" },
  { value: "gallery", label: "Galeri Foto (maks 5 MB)" },
  { value: "music", label: "Musik Latar (maks 10 MB · MP3/M4A/OGG)" },
  { value: "opening_video", label: "Video Opening (maks 25 MB · MP4 H.264)" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function uploadWithProgress(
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
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Upload ke R2 gagal (HTTP ${xhr.status}). Periksa CORS atau coba ulang.`));
      }
    };
    xhr.onerror = () => {
      reject(new Error("Koneksi upload ke Cloudflare R2 terputus. Silakan coba ulang."));
    };
    xhr.onabort = () => {
      reject(new Error("Upload dibatalkan."));
    };
    xhr.send(file);
  });
}

export function MediaWorkbench({ invitations, initialAssets, migrationPending }: Props) {
  const [selectedInvitationId, setSelectedInvitationId] = useState(invitations[0]?.id ?? "");
  const [slot, setSlot] = useState<MediaSlotId>("cover");
  const [assets, setAssets] = useState<InvitationMediaAsset[]>(initialAssets);
  const [previews, setPreviews] = useState<Record<string, PreviewEntry>>({});
  const [dragging, setDragging] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStatusText, setUploadStatusText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [failedFile, setFailedFile] = useState<File | null>(null);

  const [confirmingPublishAsset, setConfirmingPublishAsset] = useState<InvitationMediaAsset | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);

  const activeKind = MEDIA_SLOT_TO_KIND[slot];
  const activeRule = MEDIA_LIMITS[activeKind];
  const visibleAssets = assets.filter(
    (a) => a.status !== "deleted" && (!selectedInvitationId || a.invitation_id === selectedInvitationId),
  );

  async function handleFileUpload(file: File) {
    if (!selectedInvitationId) {
      setErrorMessage("Pilih undangan pelanggan terlebih dahulu sebelum mengunggah media.");
      return;
    }

    setErrorMessage("");
    setSuccessMessage("");
    setFailedFile(null);
    setUploadProgress(5);
    setUploadStatusText("Memvalidasi & mengoptimalkan file di browser...");

    try {
      const prepared = await prepareFileForR2Upload(file, activeKind, slot);
      setUploadProgress(15);
      setUploadStatusText(
        prepared.wasOptimized
          ? `Dioptimalkan WebP (${formatBytes(prepared.originalBytes)} → ${formatBytes(prepared.optimizedBytes)}). Meminta presigned URL...`
          : "Meminta presigned URL bucket private...",
      );

      const presignRes = await fetch("/admin/api/media/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId: selectedInvitationId,
          slot,
          kind: activeKind,
          filename: prepared.file.name,
          contentType: prepared.file.type,
          sizeBytes: prepared.file.size,
        }),
      });
      const presignData = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(presignData.error ?? "Gagal mendapatkan izin upload R2.");
      }

      setUploadStatusText("Mengunggah langsung ke bucket indifdigital-media-private...");
      await uploadWithProgress(presignData.uploadUrl, prepared.file, presignData.headers, (pct) => {
        setUploadProgress(Math.max(20, Math.min(92, pct)));
      });

      setUploadProgress(95);
      setUploadStatusText("Memverifikasi signature biner (magic bytes) & menyimpan draft...");

      const confirmRes = await fetch("/admin/api/media/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId: selectedInvitationId,
          slot,
          kind: activeKind,
          key: presignData.key,
          contentType: prepared.file.type,
        }),
      });
      const confirmData = await confirmRes.json();
      if (!confirmRes.ok) {
        throw new Error(confirmData.error ?? "Verifikasi file di server gagal.");
      }

      setAssets((prev) => [confirmData.asset as InvitationMediaAsset, ...prev]);
      setUploadProgress(100);
      setSuccessMessage(
        `Draft tersimpan aman di bucket private (${formatBytes(prepared.optimizedBytes)})${
          prepared.wasOptimized ? " · dioptimalkan otomatis ke WebP" : ""
        }. Belum dipublikasikan sebelum Anda menyetujui Publish.`,
      );
      window.setTimeout(() => {
        setUploadProgress(null);
        setUploadStatusText("");
      }, 900);
    } catch (err) {
      setFailedFile(file);
      setUploadProgress(null);
      setUploadStatusText("");
      setErrorMessage(err instanceof Error ? err.message : "Upload gagal. Silakan coba kembali.");
    }
  }

  async function handleLoadPreview(asset: InvitationMediaAsset) {
    setErrorMessage("");
    setBusyAssetId(asset.id);
    try {
      const res = await fetch("/admin/api/media/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: asset.id, invitationId: asset.invitation_id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal memuat preview media.");
      setPreviews((prev) => ({
        ...prev,
        [asset.id]: {
          url: data.previewUrl,
          visibility: data.visibility,
          expiresIn: data.expiresIn,
        },
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Preview gagal dimuat.");
    } finally {
      setBusyAssetId(null);
    }
  }

  async function handleConfirmPublish(asset: InvitationMediaAsset) {
    setErrorMessage("");
    setSuccessMessage("");
    setBusyAssetId(asset.id);
    try {
      const res = await fetch("/admin/api/media/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invitationId: asset.invitation_id,
          assetIds: [asset.id],
          confirmPublish: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publikasi media ke bucket publik gagal.");

      const pub = data.published?.[0];
      if (pub) {
        const publicAsset: InvitationMediaAsset = {
          ...asset,
          id: pub.publicAssetId,
          visibility: "public",
          r2_bucket: "indifdigital-media",
          r2_key: pub.publicKey,
          status: "published",
        };
        setAssets((prev) => [publicAsset, ...prev.filter((item) => item.id !== pub.publicAssetId)]);
        setPreviews((prev) => ({
          ...prev,
          [pub.publicAssetId]: { url: pub.publicUrl, visibility: "public", expiresIn: null },
        }));
      }
      setConfirmingPublishAsset(null);
      setSuccessMessage("Media berhasil dipublikasikan ke bucket publik indifdigital-media.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Gagal mempublikasikan media.");
    } finally {
      setBusyAssetId(null);
    }
  }

  async function handleDeleteAsset(asset: InvitationMediaAsset) {
    setErrorMessage("");
    setSuccessMessage("");
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/admin/api/media/${asset.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menghapus aset media.");
      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
      setSuccessMessage("Aset media yang tidak digunakan berhasil dihapus dari R2.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Aset media tidak dapat dihapus.");
    } finally {
      setBusyAssetId(null);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="media-workbench-title" style={{ marginBottom: 20 }}>
      <div className={styles.panelHeader}>
        <div>
          <h2 id="media-workbench-title">Pengelolaan Media R2 (Direct Upload Private → Publish)</h2>
          <p>
            Upload langsung dari browser ke <code>indifdigital-media-private</code> via presigned URL. Media hanya
            masuk bucket publik <code>indifdigital-media</code> setelah Anda menekan konfirmasi Publish.
          </p>
        </div>
        <span className={styles.badge} data-tone="locked">
          <AdminIcon name="lock" /> Khusus Owner
        </span>
      </div>

      {migrationPending && (
        <div className={styles.infoBanner}>
          <AdminIcon name="alert" />
          <div>
            <strong>Mode Persiapan Lokal:</strong> Tabel <code>invitation_media_assets</code> menunggu persetujuan
            migrasi Fase 1 sebelum pencatatan DB aktif di production.
          </div>
        </div>
      )}

      <div className={wb.workbench}>
        <div className={wb.controlsRow}>
          <div className={styles.field}>
            <label htmlFor="media-target-invitation">Target Undangan Pelanggan (Non-Legacy)</label>
            <select
              id="media-target-invitation"
              value={selectedInvitationId}
              onChange={(event) => setSelectedInvitationId(event.target.value)}
              disabled={invitations.length === 0}
            >
              {invitations.length === 0 ? (
                <option value="">Belum ada undangan dinamis (4 klien lama terkunci)</option>
              ) : (
                invitations.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.label} (/{inv.slug} · {inv.status})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="media-target-slot">Slot Media</label>
            <select
              id="media-target-slot"
              value={slot}
              onChange={(event) => setSlot(event.target.value as MediaSlotId)}
            >
              {SLOT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className={wb.dropzone}
          data-dragging={dragging}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const dropped = event.dataTransfer.files?.[0];
            if (dropped) void handleFileUpload(dropped);
          }}
        >
          <AdminIcon name="hardDrive" />
          <strong>Tarik &amp; lepas file {activeRule.label.toLowerCase()} di sini</strong>
          <p>
            Format diizinkan: {activeRule.allowedExtensions.join(", ")} · Maksimal{" "}
            {Math.round(activeRule.maxBytes / (1024 * 1024))} MB · Foto otomatis dioptimalkan ke WebP tanpa mengurangi
            ketajaman visual.
          </p>
          <label className={wb.fileInputLabel}>
            <AdminIcon name="plus" />
            <span>Pilih File {activeRule.label}</span>
            <input
              type="file"
              accept={activeRule.allowedMimes.join(",")}
              disabled={uploadProgress !== null || invitations.length === 0}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                if (chosen) void handleFileUpload(chosen);
                event.target.value = "";
              }}
            />
          </label>
        </div>

        {uploadProgress !== null && (
          <div className={wb.progressCard} role="status" aria-live="polite">
            <div className={wb.progressTop}>
              <span>{uploadStatusText}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div
              className={wb.progressTrack}
              role="progressbar"
              aria-valuenow={uploadProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${uploadProgress}%` }} />
            </div>
          </div>
        )}

        {errorMessage && (
          <div className={styles.errorBanner} role="alert" style={{ marginBottom: 0 }}>
            <AdminIcon name="alert" />
            <div style={{ flex: 1 }}>
              <div>{errorMessage}</div>
              {failedFile && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  style={{ marginTop: 8 }}
                  onClick={() => void handleFileUpload(failedFile)}
                >
                  Coba Upload Ulang ({failedFile.name})
                </button>
              )}
            </div>
          </div>
        )}

        {successMessage && (
          <div className={styles.successBanner} role="status" style={{ marginBottom: 0 }}>
            <AdminIcon name="check" />
            <span>{successMessage}</span>
          </div>
        )}

        {confirmingPublishAsset && (
          <div className={wb.publishConfirmBox} role="alert">
            <strong>Konfirmasi Publikasi Media ke Bucket Publik</strong>
            <div>
              Salin draft <code>{confirmingPublishAsset.r2_key}</code> dari <code>indifdigital-media-private</code> ke{" "}
              <code>indifdigital-media</code>? Proses bersifat idempotent dan draft privat tetap disimpan sebagai
              cadangan pemulihan.
            </div>
            <div className={wb.publishConfirmActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={busyAssetId === confirmingPublishAsset.id}
                onClick={() => setConfirmingPublishAsset(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={busyAssetId === confirmingPublishAsset.id}
                onClick={() => void handleConfirmPublish(confirmingPublishAsset)}
              >
                {busyAssetId === confirmingPublishAsset.id ? "Mempublikasikan..." : "Ya, Publikasikan ke CDN Publik"}
              </button>
            </div>
          </div>
        )}

        {visibleAssets.length === 0 ? (
          <div className={styles.emptyBox}>
            <AdminIcon name="layers" />
            <h3>Belum ada aset media pelanggan di workspace ini</h3>
            <p>
              Unggah foto, musik MP3, atau video MP4 untuk melihat preview privat (signed URL 120 detik) sebelum
              dipublikasikan.
            </p>
          </div>
        ) : (
          <div className={wb.assetGrid}>
            {visibleAssets.map((asset) => {
              const preview = previews[asset.id];
              const isPrivate = asset.visibility === "private";
              const filename = asset.r2_key.split("/").pop() ?? asset.r2_key;

              return (
                <article key={asset.id} className={wb.assetCard}>
                  <div>
                    <div className={wb.assetTop}>
                      <div>
                        <span className={wb.assetTitle}>{filename}</span>
                        <span className={wb.assetMeta}>
                          Slot: {asset.slot} · {formatBytes(asset.size_bytes)} · {asset.content_type}
                        </span>
                      </div>
                      <span className={styles.badge} data-tone={isPrivate ? "locked" : "success"}>
                        {isPrivate ? "Draft Privat" : "Publik CDN"}
                      </span>
                    </div>

                    <div className={wb.previewBox} style={{ marginTop: 10 }}>
                      {preview ? (
                        asset.kind === "photos" ? (
                          // eslint-disable-next-line @next/next/no-img-element -- Short-lived signed private preview URLs must bypass image optimizer
                          <img src={preview.url} alt={`Preview ${filename}`} />
                        ) : asset.kind === "audio" ? (
                          <audio controls preload="metadata" src={preview.url} />
                        ) : (
                          <video controls playsInline preload="metadata" src={preview.url} />
                        )
                      ) : (
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          disabled={busyAssetId === asset.id}
                          title={isPrivate ? "Signed URL privat berlaku 2 menit" : "URL publik CDN"}
                          onClick={() => void handleLoadPreview(asset)}
                        >
                          <AdminIcon name="external" />
                          <span>
                            {busyAssetId === asset.id
                              ? "Memuat..."
                              : isPrivate
                                ? "Preview Privat"
                                : "Preview Publik"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className={wb.assetActions}>
                    {isPrivate && (
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={busyAssetId === asset.id}
                        onClick={() => setConfirmingPublishAsset(asset)}
                      >
                        <AdminIcon name="check" />
                        <span>Publish</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.ghostBtn}
                      disabled={busyAssetId === asset.id}
                      onClick={() => void handleDeleteAsset(asset)}
                    >
                      <AdminIcon name="trash" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
