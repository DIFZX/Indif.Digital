import type { ReactNode } from "react";
import styles from "./royale-bugis.module.css";

export type BugisIconName =
  | "home"
  | "couple"
  | "calendar"
  | "gallery"
  | "gift"
  | "wishes"
  | "music"
  | "muted"
  | "map"
  | "copy"
  | "check"
  | "close"
  | "arrowDown"
  | "pause"
  | "chevronLeft"
  | "chevronRight"
  | "package"
  | "instagram";

export function BugisIcon({ name, size = 18 }: { name: BugisIconName; size?: number }) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "home":
      return (
        <svg {...props}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.5 9.5V20h13V9.5" />
          <path d="M9.5 20v-6h5v6" />
        </svg>
      );
    case "couple":
      return (
        <svg {...props}>
          <circle cx="9" cy="12" r="4.5" />
          <circle cx="15" cy="12" r="4.5" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      );
    case "gallery":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9.5" r="1.5" />
          <path d="m21 15.5-5-4.5-6.5 6-2.5-2-4 3.5" />
        </svg>
      );
    case "gift":
      return (
        <svg {...props}>
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
          <path d="M12 8H8.5a2 2 0 1 1 0-4C11 4 12 8 12 8Zm0 0h3.5a2 2 0 1 0 0-4C13 4 12 8 12 8Z" />
        </svg>
      );
    case "wishes":
      return (
        <svg {...props}>
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
        </svg>
      );
    case "music":
      return (
        <svg {...props}>
          <path d="M9 18V6l11-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="17.5" cy="16" r="2.5" />
        </svg>
      );
    case "muted":
      return (
        <svg {...props}>
          <path d="M9 18V6l11-2v10" />
          <circle cx="6.5" cy="18" r="2.5" />
          <path d="m3 3 18 18" />
        </svg>
      );
    case "map":
      return (
        <svg {...props}>
          <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
    case "copy":
      return (
        <svg {...props}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      );
    case "close":
      return (
        <svg {...props}>
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      );
    case "arrowDown":
      return (
        <svg {...props}>
          <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />
        </svg>
      );
    case "pause":
      return (
        <svg {...props}>
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </svg>
      );
    case "chevronLeft":
      return (
        <svg {...props}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case "chevronRight":
      return (
        <svg {...props}>
          <path d="m9 18 6-6-6-6" />
        </svg>
      );
    case "package":
      return (
        <svg {...props}>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="M12 12 4 7.5M12 12l8-4.5M12 12v9" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

/**
 * Carved Antique-Gold Timpa Laja (Stepped Bugis Palace Gable) Crest Divider.
 * Directly echoes the golden stepped gable and ruby-emerald diamond on 18-bugis-royal-arch-frame.webp.
 */
export function BugisTimpaCrest({
  tone = "dark",
  compact = false,
}: {
  tone?: "dark" | "light";
  compact?: boolean;
}) {
  const gold = tone === "light" ? "#F6DF9F" : "#C59638";
  const goldSoft = tone === "light" ? "#DFBA6A" : "#D6B265";
  const emerald = tone === "light" ? "#2E8A6A" : "#13523C";
  const ruby = "#7C1E32";

  return (
    <div
      className={`${styles.crestWrap} ${compact ? styles.crestCompact : ""}`}
      aria-hidden="true"
    >
      <svg
        width={compact ? 118 : 164}
        height={compact ? 24 : 32}
        viewBox="0 0 164 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d="M6 20 H53" stroke={goldSoft} strokeWidth="1" strokeLinecap="round" opacity="0.85" />
        <path d="M111 20 H158" stroke={goldSoft} strokeWidth="1" strokeLinecap="round" opacity="0.85" />
        {/* Side Sengkang filigree curls */}
        <path
          d="M36 20 C44 12, 53 12, 61 20 M103 20 C111 12, 120 12, 128 20"
          stroke={gold}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M52 24 C62 28, 72 28, 82 24 C92 28, 102 28, 112 24"
          stroke={goldSoft}
          strokeWidth="1"
          strokeLinecap="round"
        />
        {/* 3-tier golden Timpa Laja gable */}
        <path
          d="M61 20 L82 4 L103 20 Z"
          fill={tone === "light" ? "rgba(246, 223, 159, 0.22)" : "rgba(197, 150, 56, 0.14)"}
          stroke={gold}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M67 15.5 H97" stroke={gold} strokeWidth="1.05" />
        <path d="M73 11 H91" stroke={gold} strokeWidth="1.05" />
        {/* Center ruby-emerald ketupat jewel */}
        <path d="M82 9 L86 15.5 L82 22 L78 15.5 Z" fill={emerald} stroke={gold} strokeWidth="1.15" />
        <circle cx="82" cy="15.5" r="1.5" fill={ruby} />
        <circle cx="82" cy="3.5" r="1.8" fill={gold} />
        <circle cx="53" cy="20" r="1.8" fill={gold} />
        <circle cx="111" cy="20" r="1.8" fill={gold} />
      </svg>
    </div>
  );
}

export type BugisCardVariant = "plaque" | "ceremony" | "cartouche" | "emerald-privilege";

/**
 * Bespoke Royal Bugis Saoraja Ornamental Card Suite.
 * Shares the exact Gold + Sengkang Emerald + Burgundy triple-rail craft of 18-bugis-royal-arch-frame.webp
 * while giving each section its own distinct luxury silhouette (plaque, ceremony, cartouche, emerald-privilege).
 */
export function BugisSaorajaFrame({
  children,
  variant = "ceremony",
  className = "",
}: {
  children: ReactNode;
  variant?: BugisCardVariant;
  className?: string;
}) {
  const isEmerald = variant === "emerald-privilege";
  const strokeMain = isEmerald ? "#EED189" : "#C59638";
  const strokeSub = isEmerald ? "#C69D48" : "#14533D";
  const rubyFill = "#7C1E32";
  const gemFill = isEmerald ? "#1B6B4F" : "#124E39";

  const variantClass =
    variant === "plaque"
      ? styles.framePlaque
      : variant === "cartouche"
        ? styles.frameCartouche
        : variant === "emerald-privilege"
          ? styles.frameEmeraldPrivilege
          : styles.frameCeremony;

  return (
    <div className={`${styles.saorajaFrame} ${variantClass} ${className}`}>
      <span className={styles.frameInnerLine} aria-hidden="true" />
      {variant === "plaque" && <span className={styles.frameRubyThread} aria-hidden="true" />}

      {/* Top Carved Golden Timpa Laja Finial */}
      <span className={styles.frameTopFinial} aria-hidden="true">
        {variant === "cartouche" ? (
          <svg width="64" height="16" viewBox="0 0 64 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 9 C16 9, 24 6, 32 2 C40 6, 48 9, 58 9" stroke={strokeMain} strokeWidth="1.35" strokeLinecap="round" />
            <path d="M32 3.5 L36.5 9 L32 14.5 L27.5 9 Z" fill={gemFill} stroke={strokeMain} strokeWidth="1.25" />
            <circle cx="32" cy="9" r="1.4" fill={rubyFill} />
          </svg>
        ) : (
          <svg width="88" height="24" viewBox="0 0 88 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4 15 C18 15, 29 9, 44 3 C59 9, 70 15, 84 15" stroke={strokeMain} strokeWidth="1.5" strokeLinecap="round" />
            <path d="M22 15 L44 3 L66 15 Z" fill={isEmerald ? "#0C392A" : "#FCF7EA"} stroke={strokeMain} strokeWidth="1.35" strokeLinejoin="round" />
            <path d="M30 11.5 H58" stroke={strokeMain} strokeWidth="1" />
            <path d="M44 6 L48.5 13 L44 20 L39.5 13 Z" fill={gemFill} stroke={strokeMain} strokeWidth="1.25" />
            <circle cx="44" cy="13" r="1.6" fill={rubyFill} />
            <circle cx="44" cy="2.5" r="1.8" fill={strokeMain} />
          </svg>
        )}
      </span>

      {/* Bottom Diamond Clasp */}
      {variant !== "cartouche" && (
        <span className={styles.frameBottomClasp} aria-hidden="true">
          <svg width="64" height="14" viewBox="0 0 64 14" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 7 H58" stroke={strokeMain} strokeWidth="1.15" strokeLinecap="round" opacity="0.82" />
            <path d="M32 1.5 L37.5 7 L32 12.5 L26.5 7 Z" fill={gemFill} stroke={strokeMain} strokeWidth="1.2" />
            <circle cx="32" cy="7" r="1.4" fill={rubyFill} />
          </svg>
        </span>
      )}

      {/* 4 Lontara-Inspired Sculpted Corner Filigrees */}
      {variant !== "cartouche" && (
        <>
          <svg className={`${styles.frameCorner} ${styles.cornerTL}`} width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path d="M2 30 V12 C2 6, 6 2, 12 2 H30" stroke={strokeMain} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M7 24 C7 13, 13 7, 24 7" stroke={strokeSub} strokeWidth="1.15" strokeLinecap="round" opacity="0.72" />
            <path d="M10.5 6.5 L14 10 L10.5 13.5 L7 10 Z" fill={strokeMain} />
            <circle cx="10.5" cy="10" r="1.2" fill={rubyFill} />
          </svg>
          <svg className={`${styles.frameCorner} ${styles.cornerTR}`} width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path d="M30 30 V12 C30 6, 26 2, 20 2 H2" stroke={strokeMain} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M25 24 C25 13, 19 7, 8 7" stroke={strokeSub} strokeWidth="1.15" strokeLinecap="round" opacity="0.72" />
            <path d="M21.5 6.5 L25 10 L21.5 13.5 L18 10 Z" fill={strokeMain} />
            <circle cx="21.5" cy="10" r="1.2" fill={rubyFill} />
          </svg>
          <svg className={`${styles.frameCorner} ${styles.cornerBL}`} width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path d="M2 2 V20 C2 26, 6 30, 12 30 H30" stroke={strokeMain} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M7 8 C7 19, 13 25, 24 25" stroke={strokeSub} strokeWidth="1.15" strokeLinecap="round" opacity="0.72" />
            <path d="M10.5 18.5 L14 22 L10.5 25.5 L7 22 Z" fill={strokeMain} />
            <circle cx="10.5" cy="22" r="1.2" fill={rubyFill} />
          </svg>
          <svg className={`${styles.frameCorner} ${styles.cornerBR}`} width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path d="M30 2 V20 C30 26, 26 30, 20 30 H2" stroke={strokeMain} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M25 8 C25 19, 19 25, 8 25" stroke={strokeSub} strokeWidth="1.15" strokeLinecap="round" opacity="0.72" />
            <path d="M21.5 18.5 L25 22 L21.5 25.5 L18 22 Z" fill={strokeMain} />
            <circle cx="21.5" cy="22" r="1.2" fill={rubyFill} />
          </svg>
        </>
      )}

      <div className={styles.frameBody}>{children}</div>
    </div>
  );
}
