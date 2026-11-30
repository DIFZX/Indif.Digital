"use client";

import {
  DEFAULT_PHOTO_CROP,
  DEFAULT_PHOTO_TRANSFORM,
  isIdentityPhotoTransform,
  type PhotoTransformEntry,
  type PhotoTransformsMap,
} from "@/lib/photo-transforms";
import {
  doesSlotSupportModeB,
  formatPhotoSlotLabel,
  type DetectedPhotoSlotSummary,
  type TemplatePhotoEditorSpec,
} from "@/lib/photo-editor-registry";
import ed from "./editor.module.css";

type InspectorProps = {
  spec: TemplatePhotoEditorSpec;
  interactiveMode: "edit" | "preview";
  editingMode: "photo" | "frame";
  selectedSlotId: string | null;
  availableSlots: DetectedPhotoSlotSummary[];
  transforms: PhotoTransformsMap;
  undoCount: number;
  redoCount: number;
  dirty: boolean;
  savingDraft: boolean;
  onChangeInteractiveMode: (mode: "edit" | "preview") => void;
  onChangeEditingMode: (mode: "photo" | "frame") => void;
  onSelectAndFocusSlot: (slotId: string) => void;
  onUpdateSlotEntry: (slotId: string, next: PhotoTransformEntry) => void;
  onResetSlot: (slotId: string) => void;
  onResetAllSlots: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveDraftNow: () => void;
};

function completeEntry(raw: PhotoTransformEntry | undefined): Required<PhotoTransformEntry> {
  if (!raw) {
    return {
      ...DEFAULT_PHOTO_TRANSFORM,
      crop: { ...DEFAULT_PHOTO_CROP },
    };
  }
  return {
    x: raw.x ?? 0,
    y: raw.y ?? 0,
    scale: raw.scale ?? 1,
    rotation: raw.rotation ?? 0,
    fit: raw.fit ?? "cover",
    lockAspectRatio: raw.lockAspectRatio ?? true,
    focalX: raw.focalX ?? 50,
    focalY: raw.focalY ?? 50,
    crop: raw.crop ? { ...raw.crop } : { ...DEFAULT_PHOTO_CROP },
    frameScale: raw.frameScale ?? 1,
    frameOffsetX: raw.frameOffsetX ?? 0,
    frameOffsetY: raw.frameOffsetY ?? 0,
  };
}

export function PhotoEditorInspectorPanel({
  spec,
  interactiveMode,
  editingMode,
  selectedSlotId,
  availableSlots,
  transforms,
  undoCount,
  redoCount,
  dirty,
  savingDraft,
  onChangeInteractiveMode,
  onChangeEditingMode,
  onSelectAndFocusSlot,
  onUpdateSlotEntry,
  onResetSlot,
  onResetAllSlots,
  onUndo,
  onRedo,
  onSaveDraftNow,
}: InspectorProps) {
  const activeEntry = selectedSlotId ? completeEntry(transforms[selectedSlotId]) : null;
  const activeSlotSupportsModeB = selectedSlotId ? doesSlotSupportModeB(spec, selectedSlotId) : false;
  const effectiveEditingMode =
    editingMode === "frame" && activeSlotSupportsModeB ? "frame" : "photo";
  const transformedCount = Object.keys(transforms).length;

  return (
    <section
      className={ed.photoStudioCard}
      aria-label="Canva-like Visual Photo Editor"
      data-testid="photo-editor-inspector"
    >
      <div className={ed.photoStudioHeader}>
        <div>
          <h3 className={ed.photoStudioTitle}>Visual Photo Studio ({spec.displayName})</h3>
          <span style={{ fontSize: 11, color: "#9eb3a5" }}>
            {dirty
              ? "Perubahan belum disimpan ke server"
              : savingDraft
                ? "Menyimpan draft..."
                : `${transformedCount} foto dikustomisasi`}
          </span>
        </div>

        <div className={ed.photoQuickRow}>
          <button
            type="button"
            className={ed.photoQuickBtn}
            disabled={undoCount === 0}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            data-testid="photo-btn-undo"
          >
            ↶ Undo ({undoCount})
          </button>
          <button
            type="button"
            className={ed.photoQuickBtn}
            disabled={redoCount === 0}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            data-testid="photo-btn-redo"
          >
            ↷ Redo ({redoCount})
          </button>
          {dirty && (
            <button
              type="button"
              className={ed.photoQuickBtn}
              data-active="true"
              disabled={savingDraft}
              onClick={onSaveDraftNow}
            >
              Simpan
            </button>
          )}
        </div>
      </div>

      {/* Mode Edit vs Mode Pratinjau Tamu */}
      <div className={ed.photoModeRow} role="group" aria-label="Mode interaksi live preview">
        <button
          type="button"
          className={ed.photoModeBtn}
          data-active={interactiveMode === "edit"}
          onClick={() => onChangeInteractiveMode("edit")}
          data-testid="photo-toggle-edit-mode"
        >
          Mode Edit Foto
        </button>
        <button
          type="button"
          className={ed.photoModeBtn}
          data-active={interactiveMode === "preview"}
          onClick={() => onChangeInteractiveMode("preview")}
          data-testid="photo-toggle-guest-mode"
        >
          Pratinjau Tamu
        </button>
      </div>

      {interactiveMode === "preview" ? (
        <p className={ed.photoHintNote}>
          Mode Pratinjau Tamu aktif: klik pada galeri dan tombol undangan berfungsi normal seperti tampilan tamu.
          Kembalikan ke <strong>Mode Edit Foto</strong> untuk memilih, menggeser, memperbesar, atau memotong foto.
        </p>
      ) : (
        <>
          {/* Quick Slot Selector Pills */}
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
                fontSize: 11,
                color: "#b7c9bd",
              }}
            >
              <span>Klik foto langsung di preview atau pilih slot:</span>
              {transformedCount > 0 && (
                <button
                  type="button"
                  className={ed.photoQuickBtn}
                  onClick={onResetAllSlots}
                  data-testid="photo-btn-reset-all"
                >
                  Reset Semua ({transformedCount})
                </button>
              )}
            </div>

            <div className={ed.photoSlotPills} role="listbox" aria-label="Daftar slot foto template">
              {availableSlots.map((slot) => {
                const hasCustom = !isIdentityPhotoTransform(transforms[slot.slotId]);
                return (
                  <button
                    key={slot.slotId}
                    type="button"
                    role="option"
                    aria-selected={selectedSlotId === slot.slotId}
                    className={ed.photoSlotPill}
                    data-selected={selectedSlotId === slot.slotId}
                    data-testid={`photo-slot-pill-${slot.slotId}`}
                    onClick={() => onSelectAndFocusSlot(slot.slotId)}
                  >
                    {hasCustom && <span className={ed.photoSlotDot} aria-hidden="true" />}
                    <span>{slot.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!selectedSlotId || !activeEntry ? (
            <p className={ed.photoHintNote}>
              Klik atau ketuk foto mana pun pada Live Preview untuk mengaktifkan bingkai seleksi, handle sudut,
              rotasi, crop non-destructive, dan titik fokus wajah.
            </p>
          ) : (
            <>
              {/* Mode A vs Mode B Selector */}
              <div className={ed.photoModeRow} role="group" aria-label="Mode edit foto vs bingkai">
                <button
                  type="button"
                  className={ed.photoModeBtn}
                  data-active={effectiveEditingMode === "photo"}
                  onClick={() => onChangeEditingMode("photo")}
                  data-testid="photo-mode-a-btn"
                >
                  Mode A: Isi Foto
                </button>
                <button
                  type="button"
                  className={ed.photoModeBtn}
                  data-active={effectiveEditingMode === "frame"}
                  disabled={!activeSlotSupportsModeB}
                  onClick={() => {
                    if (activeSlotSupportsModeB) onChangeEditingMode("frame");
                  }}
                  title={
                    activeSlotSupportsModeB
                      ? "Atur ukuran dan posisi bingkai elemen"
                      : spec.modeBLimitationReason
                  }
                  data-testid="photo-mode-b-btn"
                >
                  Mode B: Bingkai {activeSlotSupportsModeB ? "" : "(Dikunci)"}
                </button>
              </div>

              {!activeSlotSupportsModeB && (
                <p className={ed.photoHintNote} data-testid="photo-mode-b-note">
                  {spec.modeBLimitationReason}
                </p>
              )}

              {effectiveEditingMode === "photo" ? (
                <>
                  {/* Fit / Fill / Lock Ratio / Reset Row */}
                  <div className={ed.photoQuickRow}>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      data-active={activeEntry.fit === "cover"}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, { ...activeEntry, fit: "cover" })
                      }
                      data-testid="photo-btn-fill"
                    >
                      Fill (Penuh)
                    </button>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      data-active={activeEntry.fit === "contain"}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, { ...activeEntry, fit: "contain" })
                      }
                      data-testid="photo-btn-fit"
                    >
                      Fit (Utuh)
                    </button>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      data-active={activeEntry.lockAspectRatio}
                      aria-pressed={activeEntry.lockAspectRatio}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          lockAspectRatio: !activeEntry.lockAspectRatio,
                        })
                      }
                    >
                      Rasio Terkunci
                    </button>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      onClick={() => onResetSlot(selectedSlotId)}
                      data-testid="photo-btn-reset-slot"
                    >
                      Reset {formatPhotoSlotLabel(selectedSlotId)}
                    </button>
                  </div>

                  {/* Alignment Presets */}
                  <div className={ed.photoQuickRow} role="group" aria-label="Perataan cepat foto">
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          x: 0,
                          y: 0,
                          focalX: 50,
                          focalY: 20,
                        })
                      }
                    >
                      Fokus Wajah Atas
                    </button>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          x: 0,
                          y: 0,
                          focalX: 50,
                          focalY: 50,
                        })
                      }
                    >
                      Tengah Presisi
                    </button>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          rotation: activeEntry.rotation - 90 < -180 ? activeEntry.rotation + 270 : activeEntry.rotation - 90,
                        })
                      }
                    >
                      ↺ −90°
                    </button>
                    <button
                      type="button"
                      className={ed.photoQuickBtn}
                      onClick={() =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          rotation: activeEntry.rotation + 90 > 180 ? activeEntry.rotation - 270 : activeEntry.rotation + 90,
                        })
                      }
                    >
                      ↻ +90°
                    </button>
                  </div>

                  {/* Numeric Sliders synced live with Canvas */}
                  <div className={ed.photoSliderGrid}>
                    <label className={ed.photoSliderRow}>
                      <span>Zoom</span>
                      <input
                        type="range"
                        min={20}
                        max={400}
                        step={1}
                        value={Math.round(activeEntry.scale * 100)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            scale: Number(e.target.value) / 100,
                          })
                        }
                        data-testid="photo-slider-scale"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.scale * 100)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Geser X</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        step={0.5}
                        value={activeEntry.x}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            x: Number(e.target.value),
                          })
                        }
                        data-testid="photo-slider-x"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.x)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Geser Y</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        step={0.5}
                        value={activeEntry.y}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            y: Number(e.target.value),
                          })
                        }
                        data-testid="photo-slider-y"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.y)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Rotasi</span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={Math.round(activeEntry.rotation)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            rotation: Number(e.target.value),
                          })
                        }
                        data-testid="photo-slider-rotation"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.rotation)}°</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Titik Fokus X</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(activeEntry.focalX)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            focalX: Number(e.target.value),
                          })
                        }
                        data-testid="photo-slider-focal-x"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.focalX)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Titik Fokus Y</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(activeEntry.focalY)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            focalY: Number(e.target.value),
                          })
                        }
                        data-testid="photo-slider-focal-y"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.focalY)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Crop Atas</span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={1}
                        value={Math.round(activeEntry.crop.top)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            crop: {
                              ...activeEntry.crop,
                              top: Math.min(Number(e.target.value), 80 - activeEntry.crop.bottom),
                            },
                          })
                        }
                        data-testid="photo-slider-crop-top"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.crop.top)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Crop Bawah</span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={1}
                        value={Math.round(activeEntry.crop.bottom)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            crop: {
                              ...activeEntry.crop,
                              bottom: Math.min(Number(e.target.value), 80 - activeEntry.crop.top),
                            },
                          })
                        }
                        data-testid="photo-slider-crop-bottom"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.crop.bottom)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Crop Kiri</span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={1}
                        value={Math.round(activeEntry.crop.left)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            crop: {
                              ...activeEntry.crop,
                              left: Math.min(Number(e.target.value), 80 - activeEntry.crop.right),
                            },
                          })
                        }
                        data-testid="photo-slider-crop-left"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.crop.left)}%</span>
                    </label>

                    <label className={ed.photoSliderRow}>
                      <span>Crop Kanan</span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={1}
                        value={Math.round(activeEntry.crop.right)}
                        onChange={(e) =>
                          onUpdateSlotEntry(selectedSlotId, {
                            ...activeEntry,
                            crop: {
                              ...activeEntry.crop,
                              right: Math.min(Number(e.target.value), 80 - activeEntry.crop.left),
                            },
                          })
                        }
                        data-testid="photo-slider-crop-right"
                      />
                      <span className={ed.photoSliderVal}>{Math.round(activeEntry.crop.right)}%</span>
                    </label>
                  </div>
                </>
              ) : (
                <div className={ed.photoSliderGrid}>
                  <label className={ed.photoSliderRow}>
                    <span>Skala Bingkai</span>
                    <input
                      type="range"
                      min={75}
                      max={125}
                      step={1}
                      value={Math.round(activeEntry.frameScale * 100)}
                      onChange={(e) =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          frameScale: Number(e.target.value) / 100,
                        })
                      }
                      data-testid="photo-slider-frame-scale"
                    />
                    <span className={ed.photoSliderVal}>{Math.round(activeEntry.frameScale * 100)}%</span>
                  </label>

                  <label className={ed.photoSliderRow}>
                    <span>Bingkai X</span>
                    <input
                      type="range"
                      min={-20}
                      max={20}
                      step={0.5}
                      value={activeEntry.frameOffsetX}
                      onChange={(e) =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          frameOffsetX: Number(e.target.value),
                        })
                      }
                      data-testid="photo-slider-frame-x"
                    />
                    <span className={ed.photoSliderVal}>{Math.round(activeEntry.frameOffsetX)}%</span>
                  </label>

                  <label className={ed.photoSliderRow}>
                    <span>Bingkai Y</span>
                    <input
                      type="range"
                      min={-20}
                      max={20}
                      step={0.5}
                      value={activeEntry.frameOffsetY}
                      onChange={(e) =>
                        onUpdateSlotEntry(selectedSlotId, {
                          ...activeEntry,
                          frameOffsetY: Number(e.target.value),
                        })
                      }
                      data-testid="photo-slider-frame-y"
                    />
                    <span className={ed.photoSliderVal}>{Math.round(activeEntry.frameOffsetY)}%</span>
                  </label>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
