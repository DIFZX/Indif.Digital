"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { Customer } from "@/lib/types";
import { AdminIcon } from "../admin-icons";
import { deleteCustomer, saveCustomer, type CustomerActionState } from "./actions";
import styles from "../workspace.module.css";

export type CustomerWithCount = Customer & {
  invitationCount: number;
};

type Props = {
  customers: CustomerWithCount[];
  migrationPending: boolean;
};

function buildWaHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

export function CustomerManager({ customers, migrationPending }: Props) {
  const [search, setSearch] = useState("");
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
  const filtered = customers.filter(
    (c) =>
      c.full_name.toLowerCase().includes(query) ||
      c.whatsapp_phone.toLowerCase().includes(query) ||
      (c.email ?? "").toLowerCase().includes(query),
  );

  const activeCustomer = editing && editing !== "new" ? editing : null;

  return (
    <section aria-label="Daftar pelanggan">
      <div className={styles.toolbar}>
        <label className={styles.searchInputWrap}>
          <AdminIcon name="search" />
          <input
            type="search"
            aria-label="Cari pelanggan"
            placeholder="Cari nama, WhatsApp, atau email..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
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
          <h3>{search ? "Pelanggan tidak ditemukan" : "Belum ada data pelanggan"}</h3>
          <p>
            {search
              ? "Coba kata kunci nama atau nomor WhatsApp lain."
              : "Tambahkan data pemesan pertama untuk mulai mengelola undangan dinamis tanpa coding ulang."}
          </p>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Pelanggan</th>
                <th>WhatsApp</th>
                <th>Undangan</th>
                <th>Catatan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <span className={styles.cellTitle}>{customer.full_name}</span>
                    {customer.email && <span className={styles.cellSub}>{customer.email}</span>}
                  </td>
                  <td>
                    <span className={styles.cellTitle}>{customer.whatsapp_phone}</span>
                    <a
                      href={buildWaHref(customer.whatsapp_phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.panelLink}
                    >
                      Chat WhatsApp <AdminIcon name="external" />
                    </a>
                  </td>
                  <td>
                    <span className={styles.badge} data-tone={customer.invitationCount > 0 ? "success" : undefined}>
                      {customer.invitationCount} undangan
                    </span>
                  </td>
                  <td>
                    <span className={styles.cellSub}>{customer.notes || "—"}</span>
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      {deleting && (
        <div className={styles.warnBanner} role="alert" style={{ marginTop: 16 }}>
          <AdminIcon name="alert" />
          <div style={{ flex: 1 }}>
            <strong>Hapus pelanggan &ldquo;{deleting.full_name}&rdquo;?</strong>
            <div>Data undangan yang sudah terbit tidak ikut terhapus, namun tautan ke profil pelanggan akan dilepas.</div>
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
            {activeCustomer ? "Edit Pelanggan" : "Tambah Pelanggan Baru"}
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
                placeholder="Contoh: Rina Putri"
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="customer-wa">Nomor WhatsApp</label>
              <input
                id="customer-wa"
                name="whatsappPhone"
                type="tel"
                required
                defaultValue={activeCustomer?.whatsapp_phone ?? ""}
                placeholder="Contoh: 081234567890 atau 6281234567890"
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

            <div className={styles.field}>
              <label htmlFor="customer-notes">Catatan Order / Paket</label>
              <textarea
                id="customer-notes"
                name="notes"
                maxLength={2000}
                defaultValue={activeCustomer?.notes ?? ""}
                placeholder="Catatan paket, tanggal acara, permintaan khusus..."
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
