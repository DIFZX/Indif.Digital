"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { PLAN_TIER_LABELS } from "@/lib/invitation-rules";
import { listTemplateCapabilities } from "@/lib/template-capabilities";
import type {
  Customer,
  CustomerPaymentStatus,
  CustomerWorkStatus,
  PlanTier,
} from "@/lib/types";
import { AdminIcon } from "../admin-icons";
import { deleteCustomer, saveCustomer, type CustomerActionState } from "./actions";
import styles from "../workspace.module.css";

export type CustomerInvitationSummary = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  coupleLabel: string;
  templateName: string;
};

export type CustomerWithCount = Customer & {
  invitationCount: number;
  linkedInvitations: CustomerInvitationSummary[];
};

type Props = {
  customers: CustomerWithCount[];
  migrationPending: boolean;
};

const WORK_STATUS_LABELS: Record<CustomerWorkStatus, string> = {
  new: "Baru Masuk",
  in_progress: "Dikerjakan",
  review: "Review Klien",
  published: "Sudah Tayang",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const WORK_STATUS_TONES: Record<CustomerWorkStatus, string | undefined> = {
  new: "info",
  in_progress: "warning",
  review: "warning",
  published: "success",
  completed: "success",
  cancelled: "danger",
};

const PAYMENT_STATUS_LABELS: Record<CustomerPaymentStatus, string> = {
  unpaid: "Belum Bayar",
  dp: "DP Masuk",
  paid: "Lunas",
  refunded: "Refund",
};

const PAYMENT_STATUS_TONES: Record<CustomerPaymentStatus, string | undefined> = {
  unpaid: "warning",
  dp: "info",
  paid: "success",
  refunded: "danger",
};

const TEMPLATES = listTemplateCapabilities();

function buildWaHref(phone: string, customerName: string): string {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const text = encodeURIComponent(
    `Halo Kak ${customerName}, kami dari tim InDif Digital ingin mengonfirmasi progres pesanan undangan digital Kakak.`,
  );
  return `https://wa.me/${intl}?text=${text}`;
}

function formatOrderDate(raw?: string | null): string {
  if (!raw) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${raw.slice(0, 10)}T12:00:00+07:00`));
  } catch {
    return raw;
  }
}

export function CustomerManager({ customers, migrationPending }: Props) {
  const [search, setSearch] = useState("");
  const [workFilter, setWorkFilter] = useState<CustomerWorkStatus | "all">("all");
  const [paymentFilter, setPaymentFilter] = useState<CustomerPaymentStatus | "all">("all");
  const [editing, setEditing] = useState<CustomerWithCount | "new" | null>(null);
  const [deleting, setDeleting] = useState<CustomerWithCount | null>(null);
  const [notice, setNotice] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [saveState, saveAction, saving] = useActionState(
    async (prev: CustomerActionState, formData: FormData) => {
      const result = await saveCustomer(prev, formData);
      if (result.success) {
        setEditing(null);
        setNotice(result.message ?? "Data pelanggan tersimpan.");
      }
      return result;
    },
    {},
  );

  const [deleteState, deleteAction, deletingPending] = useActionState(
    async (prev: CustomerActionState, formData: FormData) => {
      const result = await deleteCustomer(prev, formData);
      if (result.success) {
        setDeleting(null);
        setNotice(result.message ?? "Pelanggan dihapus.");
      }
      return result;
    },
    {},
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (editing && !dialog.open) {
      dialog.showModal();
    } else if (!editing && dialog.open) {
      dialog.close();
    }
  }, [editing]);

  const query = search.trim().toLowerCase();
  const filtered = customers.filter((c) => {
    const wStatus = c.work_status ?? "new";
    const pStatus = c.payment_status ?? "unpaid";
    if (workFilter !== "all" && wStatus !== workFilter) return false;
    if (paymentFilter !== "all" && pStatus !== paymentFilter) return false;

    if (!query) return true;
    return (
      c.full_name.toLowerCase().includes(query) ||
      c.whatsapp_phone.toLowerCase().includes(query) ||
      (c.email ?? "").toLowerCase().includes(query) ||
      (c.notes ?? "").toLowerCase().includes(query) ||
      c.linkedInvitations.some(
        (inv) =>
          inv.slug.toLowerCase().includes(query) ||
          inv.coupleLabel.toLowerCase().includes(query),
      )
    );
  });

  const activeCustomer = editing && editing !== "new" ? editing : null;
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <section aria-label="Daftar pelanggan">
      <div className={styles.toolbar}>
        <label className={styles.searchInputWrap}>
          <AdminIcon name="search" />
          <input
            type="search"
            aria-label="Cari pelanggan"
            placeholder="Cari nama, WhatsApp, email, atau slug undangan..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}>
            <span className={styles.cellSub}>Pengerjaan:</span>
            <select
              aria-label="Filter status pengerjaan"
              value={workFilter}
              onChange={(e) => setWorkFilter(e.target.value as CustomerWorkStatus | "all")}
              style={{
                minHeight: 40,
                borderRadius: 10,
                padding: "0 10px",
                border: "1px solid var(--adm-border, rgba(0,0,0,0.14))",
                background: "var(--adm-surface, #fff)",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <option value="all">Semua Pengerjaan</option>
              {Object.entries(WORK_STATUS_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem" }}>
            <span className={styles.cellSub}>Pembayaran:</span>
            <select
              aria-label="Filter status pembayaran"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as CustomerPaymentStatus | "all")}
              style={{
                minHeight: 40,
                borderRadius: 10,
                padding: "0 10px",
                border: "1px solid var(--adm-border, rgba(0,0,0,0.14))",
                background: "var(--adm-surface, #fff)",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <option value="all">Semua Pembayaran</option>
              {Object.entries(PAYMENT_STATUS_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={styles.primaryBtn}
            disabled={migrationPending}
            onClick={() => {
              setNotice("");
              setEditing("new");
            }}
          >
            <AdminIcon name="plus" />
            <span>Tambah Pelanggan</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className={styles.successBanner} role="status">
          <AdminIcon name="check" />
          <span>{notice}</span>
        </div>
      )}

      {deleteState.error && (
        <div className={styles.errorBanner} role="alert">
          <AdminIcon name="alert" />
          <span>{deleteState.error}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className={styles.emptyBox}>
          <AdminIcon name="users" />
          <h3>
            {search || workFilter !== "all" || paymentFilter !== "all"
              ? "Tidak ada pelanggan yang cocok dengan filter"
              : "Belum ada data pelanggan"}
          </h3>
          <p>
            {search || workFilter !== "all" || paymentFilter !== "all"
              ? "Atur ulang filter pengerjaan, pembayaran, atau kata kunci pencarian."
              : "Tambahkan data pemesan pertama untuk mulai membuat undangan dinamis dari dashboard."}
          </p>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Pelanggan &amp; Kontak</th>
                <th>Pesanan &amp; Paket</th>
                <th>Status Order</th>
                <th>Daftar Undangan</th>
                <th>Catatan Internal</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((customer) => {
                const wStatus = customer.work_status ?? "new";
                const pStatus = customer.payment_status ?? "unpaid";
                const pkgLabel =
                  PLAN_TIER_LABELS[(customer.package_tier ?? "12_months") as PlanTier] ?? "1 Tahun";
                const orderedTpl = TEMPLATES.find((t) => t.slug === customer.ordered_template_slug);

                return (
                  <tr key={customer.id}>
                    <td>
                      <span className={styles.cellTitle}>{customer.full_name}</span>
                      <span className={styles.cellSub}>{customer.whatsapp_phone}</span>
                      {customer.email && <span className={styles.cellSub}>{customer.email}</span>}
                      <a
                        href={buildWaHref(customer.whatsapp_phone, customer.full_name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.panelLink}
                        style={{ marginTop: 4, display: "inline-flex" }}
                      >
                        Hubungi WhatsApp <AdminIcon name="external" />
                      </a>
                    </td>
                    <td>
                      <span className={styles.cellTitle}>
                        {orderedTpl ? orderedTpl.displayName : "Belum pilih template"}
                      </span>
                      <span className={styles.cellSub}>Paket: {pkgLabel}</span>
                      <span className={styles.cellSub}>
                        Tgl Order: {formatOrderDate(customer.order_date ?? customer.created_at)}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
                        <span className={styles.badge} data-tone={WORK_STATUS_TONES[wStatus]}>
                          {WORK_STATUS_LABELS[wStatus]}
                        </span>
                        <span className={styles.badge} data-tone={PAYMENT_STATUS_TONES[pStatus]}>
                          {PAYMENT_STATUS_LABELS[pStatus]}
                        </span>
                      </div>
                    </td>
                    <td>
                      {customer.linkedInvitations.length === 0 ? (
                        <span className={styles.cellSub}>Belum ada undangan</span>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {customer.linkedInvitations.map((inv) => (
                            <Link
                              key={inv.id}
                              href={`/admin/invitations/${inv.id}`}
                              className={styles.panelLink}
                              style={{ fontWeight: 600 }}
                            >
                              {inv.coupleLabel} (/{inv.slug})
                            </Link>
                          ))}
                        </div>
                      )}
                      <div style={{ marginTop: 6 }}>
                        <Link
                          href={`/admin/invitations/new?customerId=${customer.id}${customer.ordered_template_slug ? `&template=${customer.ordered_template_slug}` : ""}`}
                          className={styles.secondaryBtn}
                          style={{ padding: "5px 10px", minHeight: 34, fontSize: "0.78rem" }}
                        >
                          <AdminIcon name="plus" />
                          <span>Buat Undangan</span>
                        </Link>
                      </div>
                    </td>
                    <td>
                      <span className={styles.cellSub}>{customer.notes || "Tidak ada catatan"}</span>
                    </td>
                    <td>
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => {
                            setNotice("");
                            setEditing(customer);
                          }}
                        >
                          <AdminIcon name="edit" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          aria-label={`Hapus ${customer.full_name}`}
                          onClick={() => setDeleting(customer)}
                        >
                          <AdminIcon name="trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {deleting && (
        <div className={styles.warnBanner} role="alert" style={{ marginTop: 16 }}>
          <AdminIcon name="alert" />
          <div style={{ flex: 1 }}>
            <strong>Hapus pelanggan &ldquo;{deleting.full_name}&rdquo;?</strong>
            <div>
              Data undangan yang sudah terbit tidak ikut terhapus, namun relasi ke profil pelanggan ini akan dilepas.
            </div>
            <form action={deleteAction} style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <input type="hidden" name="customerId" value={deleting.id} />
              <button type="button" className={styles.secondaryBtn} onClick={() => setDeleting(null)}>
                Batal
              </button>
              <button type="submit" className={styles.dangerBtn} disabled={deletingPending}>
                {deletingPending ? "Menghapus..." : "Ya, hapus pelanggan"}
              </button>
            </form>
          </div>
        </div>
      )}

      <dialog
        ref={dialogRef}
        className={styles.modal}
        aria-labelledby="customer-modal-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!saving) setEditing(null);
        }}
      >
        <header className={styles.modalHeader}>
          <h2 id="customer-modal-title">
            {activeCustomer ? "Edit Data Pelanggan" : "Tambah Pelanggan Baru"}
          </h2>
          <button
            type="button"
            className={styles.ghostBtn}
            aria-label="Tutup form pelanggan"
            disabled={saving}
            onClick={() => setEditing(null)}
          >
            <AdminIcon name="close" />
          </button>
        </header>

        <form action={saveAction} key={activeCustomer?.id ?? "new"}>
          <input type="hidden" name="customerId" value={activeCustomer?.id ?? ""} />
          <div className={styles.modalBody}>
            <div className={styles.field}>
              <label htmlFor="customer-name">Nama Lengkap Pemesan</label>
              <input
                id="customer-name"
                name="fullName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                defaultValue={activeCustomer?.full_name ?? ""}
                placeholder="Ketik nama pemesan"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <div className={styles.field}>
                <label htmlFor="customer-wa">Nomor WhatsApp</label>
                <input
                  id="customer-wa"
                  name="whatsappPhone"
                  type="tel"
                  required
                  defaultValue={activeCustomer?.whatsapp_phone ?? ""}
                  placeholder="081234567890"
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="customer-email">Email (Opsional)</label>
                <input
                  id="customer-email"
                  name="email"
                  type="email"
                  defaultValue={activeCustomer?.email ?? ""}
                  placeholder="nama@email.com"
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <div className={styles.field}>
                <label htmlFor="customer-order-date">Tanggal Pemesanan</label>
                <input
                  id="customer-order-date"
                  name="orderDate"
                  type="date"
                  defaultValue={activeCustomer?.order_date?.slice(0, 10) ?? todayIso}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="customer-template">Template Dipesan</label>
                <select
                  id="customer-template"
                  name="orderedTemplateSlug"
                  defaultValue={activeCustomer?.ordered_template_slug ?? ""}
                >
                  <option value="">Belum ditentukan</option>
                  {TEMPLATES.map((tpl) => (
                    <option key={tpl.slug} value={tpl.slug}>
                      {tpl.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
              <div className={styles.field}>
                <label htmlFor="customer-package">Paket Undangan</label>
                <select
                  id="customer-package"
                  name="packageTier"
                  defaultValue={activeCustomer?.package_tier ?? "12_months"}
                >
                  {Object.entries(PLAN_TIER_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="customer-work-status">Status Pengerjaan</label>
                <select
                  id="customer-work-status"
                  name="workStatus"
                  defaultValue={activeCustomer?.work_status ?? "new"}
                >
                  {Object.entries(WORK_STATUS_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="customer-payment-status">Status Pembayaran</label>
                <select
                  id="customer-payment-status"
                  name="paymentStatus"
                  defaultValue={activeCustomer?.payment_status ?? "unpaid"}
                >
                  {Object.entries(PAYMENT_STATUS_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="customer-notes">Catatan Internal</label>
              <textarea
                id="customer-notes"
                name="notes"
                maxLength={2000}
                defaultValue={activeCustomer?.notes ?? ""}
                placeholder="Tulis catatan revisi, jadwal foto, atau kesepakatan khusus..."
              />
            </div>

            {saveState.error && (
              <div className={styles.errorBanner} role="alert" style={{ marginBottom: 0 }}>
                <AdminIcon name="alert" />
                <span>{saveState.error}</span>
              </div>
            )}
          </div>

          <footer className={styles.modalFooter}>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={saving}
              onClick={() => setEditing(null)}
            >
              Batal
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Menyimpan..." : activeCustomer ? "Simpan Perubahan" : "Simpan Pelanggan"}
            </button>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
