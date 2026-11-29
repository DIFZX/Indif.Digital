"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import type { AdminRole } from "@/lib/types";
import { logoutAdmin } from "./actions";
import { AdminIcon, type AdminIconName } from "./admin-icons";
import styles from "./workspace.module.css";

export type AdminNavKey = "overview" | "catalog" | "customers" | "invitations" | "storage" | "audit";

type NavItem = {
  key: AdminNavKey;
  href: string;
  label: string;
  icon: AdminIconName;
  ownerOnly?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { key: "overview", href: "/admin", label: "Dashboard Overview", icon: "home", ownerOnly: true },
      { key: "invitations", href: "/admin/invitations", label: "Undangan", icon: "mail", ownerOnly: true },
      { key: "customers", href: "/admin/customers", label: "Pelanggan", icon: "users", ownerOnly: true },
    ],
  },
  {
    label: "Penjualan",
    items: [{ key: "catalog", href: "/admin/catalog", label: "Katalog Template", icon: "grid" }],
  },
  {
    label: "Infrastruktur",
    items: [
      { key: "storage", href: "/admin/storage", label: "Storage R2", icon: "hardDrive", ownerOnly: true },
      { key: "audit", href: "/admin/audit", label: "Audit Log", icon: "shield", ownerOnly: true },
    ],
  },
];

type AdminShellProps = {
  activeNav: AdminNavKey;
  username: string;
  role: AdminRole;
  children: ReactNode;
};

export function AdminShell({ activeNav, username, role, children }: AdminShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const isOwner = role === "owner";
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.ownerOnly || isOwner),
  })).filter((group) => group.items.length > 0);

  return (
    <div className={styles.shell}>
      <header className={styles.mobileBar}>
        <div className={styles.mobileBrand}>
          <Link href={isOwner ? "/admin" : "/admin/catalog"} aria-label={BRAND.name}>
            <Image src={BRAND.logoPath} alt={BRAND.name} width={400} height={150} priority />
          </Link>
        </div>
        <button
          type="button"
          className={styles.menuButton}
          aria-label={drawerOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen((current) => !current)}
        >
          <AdminIcon name={drawerOpen ? "close" : "menu"} />
        </button>
      </header>

      <div
        className={styles.drawerBackdrop}
        data-open={drawerOpen}
        aria-hidden="true"
        onClick={() => setDrawerOpen(false)}
      />

      <aside className={styles.sidebar} data-open={drawerOpen} aria-label="Navigasi admin">
        <div className={styles.brandRow}>
          <Link
            href={isOwner ? "/admin" : "/admin/catalog"}
            className={styles.brand}
            onClick={() => setDrawerOpen(false)}
          >
            <Image src={BRAND.logoPath} alt={BRAND.name} width={400} height={150} priority />
          </Link>
        </div>
        <span className={styles.roleChip} data-role={role}>
          {isOwner ? "Owner Admin" : "Sales Admin"}
        </span>

        <nav aria-label="Menu utama dashboard">
          {visibleGroups.map((group) => (
            <div key={group.label} className={styles.navGroup}>
              <p className={styles.navGroupLabel}>{group.label}</p>
              <div className={styles.navList}>
                {group.items.map((item) => {
                  const href = !isOwner && item.key === "catalog" ? "/admin" : item.href;
                  return (
                    <Link
                      key={item.key}
                      href={href}
                      className={styles.navLink}
                      aria-current={activeNav === item.key ? "page" : undefined}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <AdminIcon name={item.icon} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          <div className={styles.navGroup}>
            <p className={styles.navGroupLabel}>Pintasan</p>
            <div className={styles.navList}>
              <Link
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.navLink}
                onClick={() => setDrawerOpen(false)}
              >
                <AdminIcon name="external" />
                <span>Website Penjualan</span>
              </Link>
            </div>
          </div>
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userCard}>
            <span className={styles.avatar}>{username.slice(0, 1).toUpperCase()}</span>
            <div className={styles.userMeta}>
              <strong>{username}</strong>
              <small>{isOwner ? "Akses penuh Owner" : "Akses Katalog Sales"}</small>
            </div>
          </div>
          <form action={logoutAdmin}>
            <button type="submit" className={styles.logoutButton} aria-label="Keluar dari Admin Dashboard">
              <AdminIcon name="logout" />
              <span>Keluar akun</span>
            </button>
          </form>
        </div>
      </aside>

      <div className={styles.mainColumn}>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
