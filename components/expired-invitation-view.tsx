import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import styles from "./expired-invitation-view.module.css";

type ExpiredInvitationViewProps = {
  coupleNames: string;
  eventDate: string;
  slug: string;
};

function formatDateLabel(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${dateStr}T12:00:00+07:00`));
  } catch {
    return dateStr;
  }
}

export function ExpiredInvitationView({ coupleNames, eventDate, slug }: ExpiredInvitationViewProps) {
  const renewMessage = encodeURIComponent(
    `Halo Admin InDif Digital, saya ingin memperpanjang masa aktif undangan digital ${coupleNames} (/${slug}).`,
  );
  const whatsappHref = `${BRAND.whatsappUrl}?text=${renewMessage}`;

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="expired-invitation-heading">
        <div className={styles.brandRow}>
          <Image
            src={BRAND.logoPath}
            alt={BRAND.name}
            width={200}
            height={75}
            className={styles.logo}
            priority
          />
        </div>

        <span className={styles.statusTag}>Masa Tayang Berakhir</span>
        <h1 id="expired-invitation-heading" className={styles.title}>
          {coupleNames}
        </h1>
        <p className={styles.subtitle}>{formatDateLabel(eventDate)}</p>

        <div className={styles.divider} aria-hidden="true" />

        <p className={styles.message}>
          Masa aktif penayangan undangan pernikahan digital ini telah berakhir sesuai paket layanan yang dipilih.
          Seluruh data ucapan dan konfirmasi kehadiran tetap tersimpan dengan aman.
        </p>

        <div className={styles.actions}>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.primaryBtn}
          >
            Hubungi Admin untuk Perpanjangan
          </a>
          <Link href="/" className={styles.secondaryBtn}>
            Lihat Katalog Undangan InDif Digital
          </Link>
        </div>

        <p className={styles.footnote}>
          Terima kasih atas doa restu dan perhatian Bapak/Ibu/Saudara/i.
        </p>
      </section>
    </main>
  );
}
