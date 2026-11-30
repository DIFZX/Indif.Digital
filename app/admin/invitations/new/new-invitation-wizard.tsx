"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  normalizeSlugInput,
  PLAN_TIER_LABELS,
  suggestSlugFromNames,
} from "@/lib/invitation-rules";
import { listTemplateCapabilities } from "@/lib/template-capabilities";
import { listCustomVariantsForBaseTemplate } from "@/lib/template-contract";
import type { PlanTier } from "@/lib/types";
import { AdminIcon } from "../../admin-icons";
import styles from "../../workspace.module.css";
import ed from "../[id]/editor.module.css";

type CustomerOption = {
  id: string;
  full_name: string;
  whatsapp_phone: string;
  ordered_template_slug?: string | null;
  package_tier?: PlanTier;
};

type DbTemplateRow = {
  id: string;
  slug: string;
  name: string;
  is_active?: boolean;
  catalog_status?: string;
};

type Props = {
  initialCustomers: CustomerOption[];
  dbTemplates: DbTemplateRow[];
  preselectedCustomerId: string;
  preselectedTemplateSlug: string;
};

const TEMPLATES = listTemplateCapabilities();

function computeDefaultEventDate(): string {
  return new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);
}

export function NewInvitationWizard({
  initialCustomers,
  dbTemplates,
  preselectedCustomerId,
  preselectedTemplateSlug,
}: Props) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(
    preselectedCustomerId && preselectedTemplateSlug ? 3 : preselectedCustomerId ? 2 : 1,
  );
  const [customers, setCustomers] = useState<CustomerOption[]>(initialCustomers);
  const [customerMode, setCustomerMode] = useState<"existing" | "inline">(
    initialCustomers.length === 0 ? "inline" : "existing",
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    preselectedCustomerId || initialCustomers[0]?.id || "",
  );

  // Inline customer creation state
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerWa, setNewCustomerWa] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newCustomerNotes, setNewCustomerNotes] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  // Step 2: Template selection
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedTemplateSlug, setSelectedTemplateSlug] = useState(
    preselectedTemplateSlug && TEMPLATES.some((t) => t.slug === preselectedTemplateSlug)
      ? preselectedTemplateSlug
      : "greeny-flowers",
  );
  const [selectedVariantSlug, setSelectedVariantSlug] = useState("");

  // Step 3: Couple & Slug
  const [brideName, setBrideName] = useState("");
  const [brideShortName, setBrideShortName] = useState("");
  const [groomName, setGroomName] = useState("");
  const [groomShortName, setGroomShortName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [eventDate, setEventDate] = useState(computeDefaultEventDate);
  const [planTier, setPlanTier] = useState<PlanTier>(() => {
    const initialCust = initialCustomers.find((c) => c.id === (preselectedCustomerId || initialCustomers[0]?.id));
    return initialCust?.package_tier ?? "12_months";
  });

  const [remoteSlugStatus, setRemoteSlugStatus] = useState<{
    checkedSlug: string;
    valid: boolean;
    available: boolean;
    reason?: string;
    suggestions: string[];
  }>({
    checkedSlug: "",
    valid: false,
    available: false,
    suggestions: [],
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const effectiveSlug = slugTouched
    ? slug
    : suggestSlugFromNames(
        brideShortName || brideName.split(/\s+/)[0] || "",
        groomShortName || groomName.split(/\s+/)[0] || "",
      );
  const cleanEffectiveSlug = normalizeSlugInput(effectiveSlug);

  // Real-time slug availability check against backend API
  useEffect(() => {
    if (!cleanEffectiveSlug || cleanEffectiveSlug.length < 3) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          slug: cleanEffectiveSlug,
          brideShort: brideShortName,
          groomShort: groomShortName,
        });
        const res = await fetch(`/admin/api/invitations/check-slug?${params.toString()}`);
        const data = await res.json();
        if (cancelled) return;
        setRemoteSlugStatus({
          checkedSlug: cleanEffectiveSlug,
          valid: Boolean(data.valid),
          available: Boolean(data.available),
          reason: data.reason,
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        });
      } catch {
        if (!cancelled) {
          setRemoteSlugStatus({
            checkedSlug: cleanEffectiveSlug,
            valid: false,
            available: false,
            reason: "Gagal memeriksa ketersediaan slug.",
            suggestions: [],
          });
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cleanEffectiveSlug, brideShortName, groomShortName]);

  const slugCheck =
    !cleanEffectiveSlug || cleanEffectiveSlug.length < 3
      ? {
          checking: false,
          valid: false,
          available: false,
          reason: cleanEffectiveSlug ? "Slug minimal 3 karakter." : undefined,
          suggestions: [] as string[],
        }
      : remoteSlugStatus.checkedSlug !== cleanEffectiveSlug
        ? {
            checking: true,
            valid: false,
            available: false,
            reason: undefined,
            suggestions: [] as string[],
          }
        : {
            checking: false,
            valid: remoteSlugStatus.valid,
            available: remoteSlugStatus.available,
            reason: remoteSlugStatus.reason,
            suggestions: remoteSlugStatus.suggestions,
          };

  async function handleCreateInlineCustomer(event: FormEvent) {
    event.preventDefault();
    setErrorMessage("");
    setCreatingCustomer(true);
    try {
      const res = await fetch("/admin/api/owner/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newCustomerName,
          whatsappPhone: newCustomerWa,
          email: newCustomerEmail,
          notes: newCustomerNotes,
          orderedTemplateSlug: selectedTemplateSlug,
          packageTier: planTier,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.customer) {
        throw new Error(data.error ?? "Gagal menambahkan pelanggan baru.");
      }
      const created = data.customer as CustomerOption;
      setCustomers((prev) => [created, ...prev]);
      setSelectedCustomerId(created.id);
      setCustomerMode("existing");
      setStep(2);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Gagal menyimpan pelanggan.");
    } finally {
      setCreatingCustomer(false);
    }
  }

  async function handleCreateDraft(event: FormEvent) {
    event.preventDefault();
    setErrorMessage("");
    if (!slugCheck.valid || !slugCheck.available) {
      setErrorMessage(slugCheck.reason ?? "Pastikan custom slug valid dan belum dipakai.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/admin/api/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomerId || null,
          templateSlug: selectedTemplateSlug,
          templateVariant: selectedVariantSlug || undefined,
          slug: cleanEffectiveSlug,
          brideName,
          brideShortName: brideShortName || brideName.split(/\s+/)[0] || brideName,
          groomName,
          groomShortName: groomShortName || groomName.split(/\s+/)[0] || groomName,
          eventDate,
          planTier,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.id) {
        throw new Error(data.error ?? "Gagal membuat draft undangan.");
      }
      router.push(`/admin/invitations/${data.id}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Pembuatan draft gagal.");
      setSubmitting(false);
    }
  }

  const dbStatusBySlug = new Map(dbTemplates.map((t) => [t.slug, t]));
  const visibleTemplates = TEMPLATES.filter(
    (t) => categoryFilter === "all" || t.category === categoryFilter,
  );
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const selectedTemplate = TEMPLATES.find((t) => t.slug === selectedTemplateSlug) ?? TEMPLATES[0];
  const availableVariants = listCustomVariantsForBaseTemplate(selectedTemplateSlug);

  return (
    <div className={ed.wizardWrap}>
      <div className={ed.stepper} role="tablist" aria-label="Tahapan pembuatan undangan">
        <button
          type="button"
          role="tab"
          aria-selected={step === 1}
          className={ed.stepItem}
          data-active={step === 1}
          data-done={Boolean(selectedCustomerId)}
          onClick={() => setStep(1)}
        >
          <span className={ed.stepNum}>1</span>
          <span>Pilih Pelanggan</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={step === 2}
          className={ed.stepItem}
          data-active={step === 2}
          data-done={Boolean(selectedTemplateSlug)}
          onClick={() => setStep(2)}
        >
          <span className={ed.stepNum}>2</span>
          <span>Pilih Template ({selectedTemplate.displayName})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={step === 3}
          className={ed.stepItem}
          data-active={step === 3}
          data-done={slugCheck.valid && slugCheck.available}
          onClick={() => setStep(3)}
        >
          <span className={ed.stepNum}>3</span>
          <span>Data Mempelai &amp; Custom Slug</span>
        </button>
      </div>

      {errorMessage && (
        <div className={styles.errorBanner} role="alert">
          <AdminIcon name="alert" />
          <span>{errorMessage}</span>
        </div>
      )}

      {step === 1 && (
        <section className={ed.formCard} aria-labelledby="step1-heading">
          <div className={ed.formCardHeader}>
            <div>
              <h2 id="step1-heading">Langkah 1: Pilih atau Tambah Pelanggan</h2>
              <p>Satu pelanggan dapat memiliki satu atau beberapa undangan yang terisolasi.</p>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={customerMode === "existing" ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => setCustomerMode("existing")}
              >
                Pelanggan Terdaftar ({customers.length})
              </button>
              <button
                type="button"
                className={customerMode === "inline" ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => setCustomerMode("inline")}
              >
                <AdminIcon name="plus" />
                <span>Pelanggan Baru</span>
              </button>
            </div>
          </div>

          {customerMode === "existing" ? (
            <div style={{ display: "grid", gap: 14 }}>
              {customers.length === 0 ? (
                <div className={styles.emptyBox}>
                  <AdminIcon name="users" />
                  <h3>Belum ada pelanggan terdaftar</h3>
                  <p>Klik tombol Pelanggan Baru di atas untuk mendaftarkan pemesan pertama.</p>
                </div>
              ) : (
                <div className={styles.field}>
                  <label htmlFor="wizard-customer-select">Pilih Pelanggan</label>
                  <select
                    id="wizard-customer-select"
                    value={selectedCustomerId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedCustomerId(nextId);
                      const cust = customers.find((c) => c.id === nextId);
                      if (cust?.ordered_template_slug && !preselectedTemplateSlug) {
                        setSelectedTemplateSlug(cust.ordered_template_slug);
                      }
                      if (cust?.package_tier) {
                        setPlanTier(cust.package_tier);
                      }
                    }}
                  >
                    <option value="">Tanpa tautan pelanggan (isi nanti)</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.whatsapp_phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className={styles.primaryBtn} onClick={() => setStep(2)}>
                  <span>Lanjut Pilih Template</span>
                  <AdminIcon name="arrowRight" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateInlineCustomer} style={{ display: "grid", gap: 14 }}>
              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="inline-cust-name">Nama Lengkap Pelanggan</label>
                  <input
                    id="inline-cust-name"
                    type="text"
                    required
                    minLength={2}
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="Ketik nama pemesan"
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="inline-cust-wa">Nomor WhatsApp</label>
                  <input
                    id="inline-cust-wa"
                    type="tel"
                    required
                    value={newCustomerWa}
                    onChange={(e) => setNewCustomerWa(e.target.value)}
                    placeholder="081234567890"
                  />
                </div>
              </div>

              <div className={ed.grid2}>
                <div className={styles.field}>
                  <label htmlFor="inline-cust-email">Email (Opsional)</label>
                  <input
                    id="inline-cust-email"
                    type="email"
                    value={newCustomerEmail}
                    onChange={(e) => setNewCustomerEmail(e.target.value)}
                    placeholder="nama@email.com"
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="inline-cust-notes">Catatan Internal (Opsional)</label>
                  <input
                    id="inline-cust-notes"
                    type="text"
                    value={newCustomerNotes}
                    onChange={(e) => setNewCustomerNotes(e.target.value)}
                    placeholder="Catatan singkat pesanan"
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="submit" className={styles.primaryBtn} disabled={creatingCustomer}>
                  {creatingCustomer ? "Menyimpan Pelanggan..." : "Simpan Pelanggan & Lanjut"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {step === 2 && (
        <section className={ed.formCard} aria-labelledby="step2-heading">
          <div className={ed.formCardHeader}>
            <div>
              <h2 id="step2-heading">Langkah 2: Pilih dari {TEMPLATES.length} Template InDif Digital</h2>
              <p>Form Visual Editor akan menyesuaikan otomatis dengan kapabilitas asli template yang dipilih.</p>
            </div>
            <div className={styles.filterPills}>
              {[
                { key: "all", label: `Semua (${TEMPLATES.length})` },
                { key: "minimalis", label: "Minimalis" },
                { key: "animasi", label: "Animasi" },
                { key: "spesial", label: "Adat & Spesial" },
                { key: "interactive", label: "Interactive" },
              ].map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  className={styles.filterPill}
                  aria-pressed={categoryFilter === cat.key}
                  onClick={() => setCategoryFilter(cat.key)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className={ed.templateGrid}>
            {visibleTemplates.map((tpl) => {
              const dbInfo = dbStatusBySlug.get(tpl.slug);
              const isMaintenance = dbInfo?.catalog_status === "maintenance";
              const selected = selectedTemplateSlug === tpl.slug;

              return (
                <button
                  key={tpl.slug}
                  type="button"
                  className={ed.templateCard}
                  data-selected={selected}
                  onClick={() => {
                    setSelectedTemplateSlug(tpl.slug);
                    setSelectedVariantSlug("");
                  }}
                >
                  <div>
                    <span className={ed.templateCardCategory}>{tpl.category}</span>
                    <h3 className={ed.templateCardTitle}>{tpl.displayName}</h3>
                  </div>

                  <div className={styles.capChips}>
                    {tpl.mediaSlots.openingVideo.supported && <span className={styles.capChip}>Video Opening</span>}
                    {tpl.features.interactivePixelWorld && <span className={styles.capChip}>Pixel World</span>}
                    {tpl.features.storyAsEpisodes && <span className={styles.capChip}>Episode</span>}
                    {tpl.features.multiBankAccounts && <span className={styles.capChip}>Multi-Rekening</span>}
                    {tpl.features.dualEventVenues && <span className={styles.capChip}>2 Venue</span>}
                    {isMaintenance && (
                      <span className={styles.badge} data-tone="warning">
                        Maintenance Katalog
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {availableVariants.length > 0 && (
            <div className={styles.field} style={{ marginTop: 12 }}>
              <label htmlFor="wiz-template-variant">Edisi Custom Private Variant (Opsional)</label>
              <select
                id="wiz-template-variant"
                value={selectedVariantSlug}
                onChange={(e) => setSelectedVariantSlug(e.target.value)}
              >
                <option value="">Edisi Standar Katalog ({selectedTemplate.displayName})</option>
                {availableVariants.map((variant) => (
                  <option key={variant.slug} value={variant.slug}>
                    {variant.name} (Custom Private, tidak tampil di katalog publik)
                  </option>
                ))}
              </select>
              <small className={styles.cellSub}>
                Variant private hanya aktif untuk undangan ini, memakai namespace R2 terisolasi, dan tidak mengubah template dasar atau undangan pelanggan lain.
              </small>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <button type="button" className={styles.secondaryBtn} onClick={() => setStep(1)}>
              Kembali
            </button>
            <button type="button" className={styles.primaryBtn} onClick={() => setStep(3)}>
              <span>Lanjut Atur Slug &amp; Mempelai</span>
              <AdminIcon name="arrowRight" />
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <form onSubmit={handleCreateDraft} className={ed.formCard} aria-labelledby="step3-heading">
          <div className={ed.formCardHeader}>
            <div>
              <h2 id="step3-heading">Langkah 3: Data Awal Mempelai &amp; Custom Dynamic Slug</h2>
              <p>
                Pelanggan: <strong>{selectedCustomer ? selectedCustomer.full_name : "Belum ditautkan"}</strong> · Template:{" "}
                <strong>{selectedTemplate.displayName}</strong>
              </p>
            </div>
          </div>

          <div className={ed.grid2}>
            <div className={styles.field}>
              <label htmlFor="wiz-bride-name">Nama Lengkap Mempelai Wanita</label>
              <input
                id="wiz-bride-name"
                type="text"
                required
                minLength={2}
                value={brideName}
                onChange={(e) => setBrideName(e.target.value)}
                placeholder="Nama lengkap mempelai wanita"
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="wiz-bride-short">Nama Panggilan Wanita</label>
              <input
                id="wiz-bride-short"
                type="text"
                required
                minLength={1}
                value={brideShortName}
                onChange={(e) => setBrideShortName(e.target.value)}
                placeholder="Nama panggilan"
              />
            </div>
          </div>

          <div className={ed.grid2}>
            <div className={styles.field}>
              <label htmlFor="wiz-groom-name">Nama Lengkap Mempelai Pria</label>
              <input
                id="wiz-groom-name"
                type="text"
                required
                minLength={2}
                value={groomName}
                onChange={(e) => setGroomName(e.target.value)}
                placeholder="Nama lengkap mempelai pria"
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="wiz-groom-short">Nama Panggilan Pria</label>
              <input
                id="wiz-groom-short"
                type="text"
                required
                minLength={1}
                value={groomShortName}
                onChange={(e) => setGroomShortName(e.target.value)}
                placeholder="Nama panggilan"
              />
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="wiz-slug">Custom URL Slug Undangan</label>
            <input
              id="wiz-slug"
              type="text"
              required
              value={effectiveSlug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(normalizeSlugInput(e.target.value));
              }}
              placeholder="rina-dan-budi"
            />
            <small className={styles.cellSub}>
              Pratinjau URL publik: <code>https://inv.indifdigital.my.id/{cleanEffectiveSlug || "slug-pasangan"}</code>
            </small>

            {cleanEffectiveSlug && (
              <div style={{ marginTop: 4 }}>
                {slugCheck.checking ? (
                  <span className={styles.badge}>Memeriksa ketersediaan slug...</span>
                ) : slugCheck.valid && slugCheck.available ? (
                  <span className={styles.badge} data-tone="success">
                    <AdminIcon name="check" /> Slug tersedia dan siap digunakan
                  </span>
                ) : (
                  <div>
                    <span className={styles.badge} data-tone="danger">
                      {slugCheck.reason ?? "Slug belum valid"}
                    </span>
                    {slugCheck.suggestions.length > 0 && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                        <small className={styles.cellSub}>Rekomendasi tersedia:</small>
                        {slugCheck.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            className={ed.miniBtn}
                            onClick={() => {
                              setSlugTouched(true);
                              setSlug(sug);
                            }}
                          >
                            /{sug}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={ed.grid2}>
            <div className={styles.field}>
              <label htmlFor="wiz-event-date">Tanggal Acara Utama</label>
              <input
                id="wiz-event-date"
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="wiz-plan-tier">Paket Masa Aktif</label>
              <select
                id="wiz-plan-tier"
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value as PlanTier)}
              >
                {Object.entries(PLAN_TIER_LABELS)
                  .filter(([val]) => val !== "custom")
                  .map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, paddingTop: 6 }}>
            <button type="button" className={styles.secondaryBtn} onClick={() => setStep(2)}>
              Kembali Pilih Template
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={submitting || slugCheck.checking || !slugCheck.valid || !slugCheck.available}
            >
              <AdminIcon name="check" />
              <span>{submitting ? "Membuat Draft Undangan..." : "Buat Draft & Buka Visual Editor"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
