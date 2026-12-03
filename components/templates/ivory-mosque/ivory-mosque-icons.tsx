export type IvoryMosqueIconName =
  | "pembuka"
  | "mempelai"
  | "acara"
  | "cerita"
  | "galeri"
  | "hadiah"
  | "ucapan"
  | "music"
  | "music-off"
  | "clock"
  | "pin"
  | "calendar"
  | "copy"
  | "check"
  | "envelope"
  | "instagram"
  | "tiktok";

export function IvoryMosqueIcon({
  name,
  size = 18,
  className,
}: {
  name: IvoryMosqueIconName;
  size?: number;
  className?: string;
}) {
  const shared = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.65,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "pembuka":
      return (
        <svg {...shared}>
          <path d="M12 3c2.4 2.2 5 4.2 5 7.5V20H7v-9.5C7 7.2 9.6 5.2 12 3Z" />
          <path d="M4 20h16" />
          <path d="M10.5 20v-4.2a1.5 1.5 0 0 1 3 0V20" />
          <path d="M12 1.7v1.3" />
        </svg>
      );
    case "mempelai":
      return (
        <svg {...shared}>
          <circle cx="9.2" cy="13.5" r="4.8" />
          <circle cx="14.8" cy="13.5" r="4.8" />
          <path d="M12 4.5 13.4 7h-2.8L12 4.5Z" />
        </svg>
      );
    case "acara":
      return (
        <svg {...shared}>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M8 3.2v3.2M16 3.2v3.2M3.5 9.8h17" />
          <circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case "cerita":
      return (
        <svg {...shared}>
          <path d="M12 20.2S4.5 15.1 4.5 9.6A4.2 4.2 0 0 1 12 6.8a4.2 4.2 0 0 1 7.5 2.8c0 5.5-7.5 10.6-7.5 10.6Z" />
        </svg>
      );
    case "galeri":
      return (
        <svg {...shared}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <circle cx="9" cy="9.5" r="1.5" />
          <path d="m20.5 15.5-4.6-4.5-6.4 6.5" />
          <path d="m12.8 17.5-3.2-3.2-4.6 4.7" />
        </svg>
      );
    case "hadiah":
      return (
        <svg {...shared}>
          <rect x="3.5" y="9" width="17" height="4" rx="1" />
          <path d="M5.5 13v6.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V13" />
          <path d="M12 9v12" />
          <path d="M12 9H8.8a2.1 2.1 0 1 1 0-4.2C11 4.8 12 9 12 9Z" />
          <path d="M12 9h3.2a2.1 2.1 0 1 0 0-4.2C13 4.8 12 9 12 9Z" />
        </svg>
      );
    case "ucapan":
      return (
        <svg {...shared}>
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9.8L5.2 19.6A.7.7 0 0 1 4 19V6.5Z" />
          <path d="M8.5 9.2h7M8.5 12.2h4.6" />
        </svg>
      );
    case "music":
      return (
        <svg {...shared}>
          <path d="M9 18V6.2l10-2V16" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="16" r="2.5" />
        </svg>
      );
    case "music-off":
      return (
        <svg {...shared}>
          <path d="M9 9.5V6.2l10-2V14" />
          <path d="M9 18v-4.2" />
          <circle cx="6.5" cy="18" r="2.5" />
          <path d="M3 3l18 18" />
        </svg>
      );
    case "clock":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
      );
    case "pin":
      return (
        <svg {...shared}>
          <path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.4 12 21 12 21Z" />
          <circle cx="12" cy="10.5" r="2.2" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...shared}>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M8 3v4M16 3v4M3.5 9.8h17" />
        </svg>
      );
    case "copy":
      return (
        <svg {...shared}>
          <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
          <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
        </svg>
      );
    case "check":
      return (
        <svg {...shared}>
          <path d="M5 12.5 9.8 17 19 7.5" />
        </svg>
      );
    case "envelope":
      return (
        <svg {...shared}>
          <rect x="3" y="5.5" width="18" height="13" rx="2.2" />
          <path d="m4.2 7 7.8 5.6L19.8 7" />
        </svg>
      );
    case "instagram":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 3 15.68 6.34 6.34 0 0 0 9.34 22a6.33 6.33 0 0 0 6.34-6.32V8.75a8.28 8.28 0 0 0 4.81 1.52V6.8a4.84 4.84 0 0 1-.9-.11z" />
        </svg>
      );
  }
}

/** Eight-point Rub el Hizb Islamic geometric ornament divider */
export function IslamicOrnamentDivider({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "12px", margin: "12px auto 0", maxWidth: "220px" }}>
      <span style={{ flex: 1, height: "1px", background: "linear-gradient(90deg, transparent, rgba(185, 148, 76, 0.72))" }} />
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)" stroke="#B9944C" strokeWidth="1.2" fill="#FFFFFF" />
        <rect x="6" y="6" width="12" height="12" stroke="#B9944C" strokeWidth="1.2" fill="rgba(255,255,255,0.6)" />
        <circle cx="12" cy="12" r="2.2" fill="#B9944C" />
      </svg>
      <span style={{ flex: 1, height: "1px", background: "linear-gradient(270deg, transparent, rgba(185, 148, 76, 0.72))" }} />
    </div>
  );
}

/** Delicate gold Islamic star finial perched above each pure-white couple portrait arch */
export function ArchCrownFinial({ className }: { className?: string }) {
  return (
    <svg width="34" height="22" viewBox="0 0 34 22" fill="none" className={className} aria-hidden="true">
      <path d="M17 1.5 21 8.5 17 15.5 13 8.5 17 1.5Z" fill="#FFFFFF" stroke="#B9944C" strokeWidth="1.25" />
      <circle cx="17" cy="8.5" r="2" fill="#B9944C" />
      <path d="M5 17.5C9.5 17.5 12.2 14.5 14 11.5M29 17.5C24.5 17.5 21.8 14.5 20 11.5" stroke="#B9944C" strokeWidth="1.15" strokeLinecap="round" />
      <circle cx="4.5" cy="17.5" r="1.4" fill="#D4B26A" />
      <circle cx="29.5" cy="17.5" r="1.4" fill="#D4B26A" />
    </svg>
  );
}
