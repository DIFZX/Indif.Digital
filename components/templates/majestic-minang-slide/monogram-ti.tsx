"use client";

import { useId } from "react";
import type { SlideId } from "./slide-config";

/**
 * Original bespoke intertwined calligraphy/serif monogram SVG for InDif Digital
 * Defaulting to artistic T & I interlock in lustrous Majestic Minang gold.
 */
export function CoupleMonogram({
  first = "T",
  second = "I",
  tone = "gold",
  size = 64,
}: {
  first?: string;
  second?: string;
  tone?: "gold" | "maroon";
  size?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `mm-mono-${tone}-${uid}`;
  const isGold = tone === "gold";

  return (
    <svg
      width={size}
      height={Math.round(size * 0.86)}
      viewBox="0 0 120 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Monogram ${first}${second}`}
    >
      <defs>
        <linearGradient id={gradId} x1="18" y1="8" x2="104" y2="96" gradientUnits="userSpaceOnUse">
          {isGold ? (
            <>
              <stop offset="0%" stopColor="#FFF2C6" />
              <stop offset="48%" stopColor="#DFB660" />
              <stop offset="100%" stopColor="#B88732" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#7C2636" />
              <stop offset="55%" stopColor="#5A1926" />
              <stop offset="100%" stopColor="#3B0E17" />
            </>
          )}
        </linearGradient>
      </defs>

      {/* Subtle Minang filigree flourish above & below */}
      <path
        d="M36 12 C48 4, 72 4, 84 12"
        stroke={`url(#${gradId})`}
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.72"
      />
      <circle cx="60" cy="7.5" r="2" fill={`url(#${gradId})`} opacity="0.88" />

      {/* Intertwined Serif Calligraphy Initials */}
      <text
        x="45"
        y="68"
        textAnchor="middle"
        fontFamily="var(--font-minang-display), Georgia, serif"
        fontStyle="italic"
        fontWeight="600"
        fontSize="60"
        fill={`url(#${gradId})`}
      >
        {first}
      </text>
      <text
        x="76"
        y="80"
        textAnchor="middle"
        fontFamily="var(--font-minang-display), Georgia, serif"
        fontStyle="italic"
        fontWeight="500"
        fontSize="58"
        fill={`url(#${gradId})`}
      >
        {second}
      </text>

      {/* Delicate interlocking hairline arc */}
      <path
        d="M28 84 C46 96, 74 96, 92 84"
        stroke={`url(#${gradId})`}
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M60 88 L63.5 92.5 L60 97 L56.5 92.5 Z"
        fill={`url(#${gradId})`}
        opacity="0.82"
      />
    </svg>
  );
}

/**
 * Vintage scalloped baroque gold oval lace frame SVG
 * Inspired by customer opening oval reference, crafted in Majestic Minang gold.
 */
export function OrnateOvalFrameSvg({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `mm-oval-gold-${uid}`;
  return (
    <svg
      className={className}
      viewBox="0 0 260 340"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="20" y1="10" x2="240" y2="330" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0C2" />
          <stop offset="45%" stopColor="#DFB660" />
          <stop offset="100%" stopColor="#9C6F22" />
        </linearGradient>
      </defs>

      {/* Outer ornamental lace halo (dashed beaded scallop) */}
      <ellipse
        cx="130"
        cy="170"
        rx="121"
        ry="158"
        stroke={`url(#${gradId})`}
        strokeWidth="2.4"
        strokeDasharray="3 5.5"
        strokeLinecap="round"
        opacity="0.92"
      />
      {/* Mid sculpted gold border */}
      <ellipse
        cx="130"
        cy="170"
        rx="114"
        ry="150"
        stroke={`url(#${gradId})`}
        strokeWidth="3.2"
      />
      {/* Inner fine beaded filigree */}
      <ellipse
        cx="130"
        cy="170"
        rx="107"
        ry="143"
        stroke="#F6E0A8"
        strokeWidth="1.15"
        opacity="0.86"
      />

      {/* Crown top floral crest */}
      <path
        d="M104 20 C114 8, 123 6, 130 2 C137 6, 146 8, 156 20"
        stroke={`url(#${gradId})`}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M130 6 L134.5 13 L130 20 L125.5 13 Z"
        fill="#7C1B2C"
        stroke="#F6E0A8"
        strokeWidth="1.2"
      />

      {/* Bottom counter-balanced floral jewel */}
      <path
        d="M108 322 C118 332, 125 334, 130 338 C135 334, 142 332, 152 322"
        stroke={`url(#${gradId})`}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="130" cy="328" r="3" fill="#F6E0A8" />
    </svg>
  );
}

/**
 * Crisp typographic bank logo badge for BNI, BCA, and fallback banks.
 */
export function BankLogoBadge({ bank }: { bank: string }) {
  const normalized = bank.trim().toUpperCase();

  if (normalized === "BNI") {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 82,
          height: 44,
          padding: "0 12px",
          borderRadius: 10,
          background: "#FFFFFF",
          border: "1px solid rgba(216, 178, 97, 0.45)",
          boxShadow: "0 4px 12px -6px rgba(18, 4, 8, 0.45)",
        }}
        aria-label="Logo Bank BNI"
      >
        <svg width="64" height="22" viewBox="0 0 80 28" fill="none" aria-hidden="true">
          <path d="M4 21 C8 11, 14 7, 20 11 C15 11, 12 15, 10 21 Z" fill="#F15A23" />
          <text
            x="22"
            y="21"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontSize="19"
            letterSpacing="0.5"
            fill="#005E6A"
          >
            BNI
          </text>
        </svg>
      </div>
    );
  }

  if (normalized === "BCA") {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 82,
          height: 44,
          padding: "0 12px",
          borderRadius: 10,
          background: "#FFFFFF",
          border: "1px solid rgba(216, 178, 97, 0.45)",
          boxShadow: "0 4px 12px -6px rgba(18, 4, 8, 0.45)",
        }}
        aria-label="Logo Bank BCA"
      >
        <svg width="64" height="22" viewBox="0 0 80 28" fill="none" aria-hidden="true">
          <circle cx="11" cy="14" r="7" stroke="#0060AF" strokeWidth="2.2" />
          <path d="M8 14 C10 10, 14 10, 14 14 C14 18, 10 18, 8 14 Z" fill="#0060AF" />
          <text
            x="22"
            y="21"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontStyle="italic"
            fontSize="19"
            letterSpacing="0.3"
            fill="#0060AF"
          >
            BCA
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 82,
        height: 44,
        padding: "0 12px",
        borderRadius: 10,
        background: "#FFFFFF",
        border: "1px solid rgba(216, 178, 97, 0.45)",
        color: "#4B1A24",
        fontWeight: 800,
        fontSize: "0.85rem",
        letterSpacing: "0.08em",
      }}
    >
      {normalized}
    </div>
  );
}

export type SlideActionIconName =
  | SlideId
  | "prev"
  | "next"
  | "music"
  | "muted"
  | "copy"
  | "check"
  | "mapPin"
  | "calendar"
  | "close"
  | "instagram"
  | "arrowDown";

export function SlideIcon({
  name,
  size = 18,
}: {
  name: SlideActionIconName;
  size?: number;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "opening":
      return (
        <svg {...props}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.5 9.5V20h13V9.5" />
          <path d="M9.5 20v-6h5v6" />
        </svg>
      );
    case "salam":
      return (
        <svg {...props}>
          <rect x="4" y="3" width="16" height="18" rx="3" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
      );
    case "quotes":
      return (
        <svg {...props}>
          <path d="M12 3c-2.5 2.5-6 3.5-6 8.5V20h12v-8.5C18 6.5 14.5 5.5 12 3Z" />
          <path d="M9 20v-4a3 3 0 0 1 6 0v4" />
        </svg>
      );
    case "couple":
      return (
        <svg {...props}>
          <circle cx="9" cy="12" r="4.5" />
          <circle cx="15" cy="12" r="4.5" />
        </svg>
      );
    case "akad":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="16" rx="2.5" />
          <path d="M8 3v4M16 3v4M3 10h18" />
          <path d="m9.5 15 2 2 3.5-3.5" />
        </svg>
      );
    case "resepsi":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="16" rx="2.5" />
          <path d="M8 3v4M16 3v4M3 10h18" />
          <circle cx="12" cy="15.5" r="2" />
        </svg>
      );
    case "maps":
    case "mapPin":
      return (
        <svg {...props}>
          <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
    case "rsvp":
      return (
        <svg {...props}>
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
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
    case "gallery-1":
    case "gallery-2":
    case "gallery-3":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <circle cx="8.5" cy="9.5" r="1.5" />
          <path d="m21 15.5-5-4.5-6.5 6-2.5-2-4 3.5" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "arrowDown":
      return (
        <svg {...props}>
          <path d="M12 5v14M6 13l6 6 6-6" />
        </svg>
      );
    case "thanks":
      return (
        <svg {...props}>
          <path d="M12 20s-7-4.4-9-8.8C1.4 7.7 4 4.5 7.4 4.5c2 0 3.6 1 4.6 2.6 1-1.6 2.6-2.6 4.6-2.6 3.4 0 6 3.2 4.4 6.7C19 15.6 12 20 12 20Z" />
        </svg>
      );
    case "prev":
      return (
        <svg {...props}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case "next":
      return (
        <svg {...props}>
          <path d="m9 18 6-6-6-6" />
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
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="16" rx="2.5" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      );
    case "close":
      return (
        <svg {...props}>
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      );
  }
}
