import type { Invitation, PlanTier } from "@/lib/types";
import type { TemplateStatus } from "@/lib/template-status";

/**
 * Enam pelanggan production yang terkunci PERMANEN tanpa mekanisme pembuka kunci aplikasi.
 */
export const PERMANENT_LEGACY_SLUGS = [
  "nisa-dan-catur",
  "james-dan-dina",
  "sari-dan-andi",
  "tania-dan-idil",
  "angga-dan-asyifa",
  "dina-dan-deden",
] as const;

export const PERMANENT_LEGACY_IDS = [
  "591fca51-a182-450c-8289-72597b6beef6",
  "6d663f04-bd2d-4007-a8b1-2332953d924b",
  "47690024-518a-4314-b509-c04b2b13e200",
  "a3096757-c977-4815-8f1a-e1414e31bea2",
  "f65d7e2c-d8b0-4ef4-837f-da197436a603",
  "9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93",
] as const;

/**
 * Seluruh 7 slug undangan production terproteksi (termasuk putri-dan-al yang tetap terkunci
 * sampai konversi eksplisit dijalankan oleh Owner).
 */
export const LEGACY_PROTECTED_SLUGS = [
  "nisa-dan-catur",
  "james-dan-dina",
  "sari-dan-andi",
  "putri-dan-al",
  "tania-dan-idil",
  "angga-dan-asyifa",
  "dina-dan-deden",
] as const;

export const SYSTEM_RESERVED_SLUGS = [
  "admin",
  "api",
  "auth",
  "assets",
  "dashboard",
  "expired",
  "favicon",
  "login",
  "logout",
  "media",
  "preview",
  "r2",
  "robots",
  "sitemap",
  "static",
  "_next",
] as const;

export const CATALOG_DEMO_SLUGS = [
  "greeny-flowers",
  "pink-vibes",
  "blue-garden",
  "blue-garden-v2",
  "netflix",
  "mustard-black",
  "java-vibes",
  "sunda-vibes",
  "royal-maroon",
  "blush-rose",
  "adventure-wedding-pixel",
  "champagne-ivory",
  "dusty-rose",
  "sage-botanical",
  "terracotta-warmth",
  "jade-pavilion",
  "majestic-minang",
  "royale-bugis",
  "ivory-mosque",
  "ivory-mosque-tanpa-foto",
  "intan-dan-difa",
  "dita-dan-fajar",
] as const;

const PERMANENT_LEGACY_SET = new Set<string>(PERMANENT_LEGACY_SLUGS);
const PERMANENT_LEGACY_ID_SET = new Set<string>(PERMANENT_LEGACY_IDS);
const LEGACY_SET = new Set<string>(LEGACY_PROTECTED_SLUGS);
const SYSTEM_RESERVED_SET = new Set<string>(SYSTEM_RESERVED_SLUGS);
const CATALOG_DEMO_SET = new Set<string>(CATALOG_DEMO_SLUGS);

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EXPIRING_SOON_DAYS = 14;

export function isPermanentLegacySlug(slug: string): boolean {
  return PERMANENT_LEGACY_SET.has(slug.trim().toLowerCase());
}

/**
 * Menentukan apakah suatu record undangan terkunci dari pengeditan dashboard:
 * - Empat klien production permanen (`sari-dan-andi`, `james-dan-dina`, `nisa-dan-catur`, `tania-dan-idil`) SELALU terkunci.
 * - `putri-dan-al` terkunci selama `is_legacy_protected !== false` (sebelum konversi eksplisit Owner).
 */
export function isInvitationRecordLocked(invitation: {
  id?: string | null;
  slug: string;
  is_legacy_protected?: boolean | null;
}): boolean {
  const normalizedId = typeof invitation.id === "string" ? invitation.id.trim().toLowerCase() : "";
  if (normalizedId && PERMANENT_LEGACY_ID_SET.has(normalizedId)) return true;
  const normalized = invitation.slug.trim().toLowerCase();
  if (PERMANENT_LEGACY_SET.has(normalized)) return true;
  if (invitation.is_legacy_protected === false) return false;
  return Boolean(invitation.is_legacy_protected) || LEGACY_SET.has(normalized);
}

export function suggestSlugFromNames(brideShort: string, groomShort: string): string {
  const a = normalizeSlugInput(brideShort);
  const b = normalizeSlugInput(groomShort);
  if (a && b) return `${a}-dan-${b}`.slice(0, 80);
  return (a || b).slice(0, 80);
}

export const PLAN_TIER_LABELS: Record<PlanTier, string> = {
  "3_months": "3 Bulan",
  "6_months": "6 Bulan",
  "12_months": "1 Tahun",
  lifetime: "Selamanya (Lifetime)",
  custom: "Kustom",
};

export const PLAN_TIER_MONTHS: Partial<Record<PlanTier, number>> = {
  "3_months": 3,
  "6_months": 6,
  "12_months": 12,
};

export function isLegacyProtectedSlug(slug: string): boolean {
  return LEGACY_SET.has(slug.trim().toLowerCase());
}

export function isReservedNewInvitationSlug(slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  return (
    SYSTEM_RESERVED_SET.has(normalized) ||
    CATALOG_DEMO_SET.has(normalized) ||
    LEGACY_SET.has(normalized)
  );
}

export function normalizeSlugInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function validateNewInvitationSlug(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 80) {
    return {
      valid: false,
      normalized,
      reason: "Slug harus terdiri dari 3 hingga 80 karakter.",
    };
  }
  if (!SLUG_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Slug hanya boleh menggunakan huruf kecil, angka, dan tanda hubung (-).",
    };
  }
  if (SYSTEM_RESERVED_SET.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Slug ini dicadangkan oleh sistem dan tidak dapat digunakan.",
    };
  }
  if (CATALOG_DEMO_SET.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Slug ini digunakan oleh demo katalog template.",
    };
  }
  if (LEGACY_SET.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Slug ini milik undangan production lama yang terproteksi.",
    };
  }
  return { valid: true, normalized };
}

export function validateMediaUri(
  raw: string,
  options?: { allowLocal?: boolean; allowSvg?: boolean; requiredR2Prefix?: "clients/" | "drafts/" },
): { valid: boolean; reason?: string } {
  const value = raw.trim();
  if (!value || value.length < 8 || value.length > 1024) {
    return { valid: false, reason: "Path media tidak valid." };
  }
  if (value.includes("..") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) {
    return { valid: false, reason: "Path media mengandung karakter terlarang." };
  }
  if (!options?.allowSvg && /\.svg(?:[?#]|$)/i.test(value)) {
    return { valid: false, reason: "File SVG tidak diizinkan untuk media pelanggan." };
  }
  if (value.startsWith("r2://")) {
    const key = value.slice("r2://".length);
    if (options?.requiredR2Prefix && !key.startsWith(options.requiredR2Prefix)) {
      return { valid: false, reason: `Object key R2 wajib berada di prefix ${options.requiredR2Prefix}.` };
    }
    if (!/^(clients|drafts|templates|catalog)\/[a-z0-9][a-z0-9/._-]*$/i.test(key)) {
      return { valid: false, reason: "Format object key R2 tidak valid." };
    }
    return { valid: true };
  }
  if (options?.allowLocal && value.startsWith("/media/")) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: options?.allowLocal
      ? "Path media harus diawali /media/ atau r2://."
      : "Media pelanggan baru wajib menggunakan Cloudflare R2 (r2://).",
  };
}

export type InvitationExpiryState = "lifetime" | "active" | "expiring_soon" | "expired";

export function computeExpiryDate(planTier: PlanTier, from: Date = new Date()): Date | null {
  if (planTier === "lifetime") return null;
  const months = PLAN_TIER_MONTHS[planTier];
  if (!months) return null;
  const target = new Date(from.getTime());
  target.setUTCMonth(target.getUTCMonth() + months);
  return target;
}

export function getInvitationExpiryState(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): InvitationExpiryState {
  if (!expiresAt) return "lifetime";
  const expiryMs = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
  if (!Number.isFinite(expiryMs)) return "lifetime";
  const diffMs = expiryMs - now.getTime();
  if (diffMs <= 0) return "expired";
  if (diffMs <= EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000) return "expiring_soon";
  return "active";
}

/**
 * Aturan akses publik undangan:
 * - Hanya bergantung pada status undangan & masa aktif (expires_at).
 * - TIDAK PERNAH terpengaruh oleh template.catalog_status === 'maintenance' atau template.is_active === false.
 */
export function canPublicVisitInvitation(
  invitation: Pick<Invitation, "status" | "expires_at">,
  now: Date = new Date(),
): { allowed: boolean; reason: "ok" | "not_published" | "expired" } {
  if (invitation.status !== "published") {
    return { allowed: false, reason: "not_published" };
  }
  if (getInvitationExpiryState(invitation.expires_at, now) === "expired") {
    return { allowed: false, reason: "expired" };
  }
  return { allowed: true, reason: "ok" };
}

/**
 * Mode maintenance hanya membatasi pemesanan baru di storefront,
 * tidak pernah mengganggu undangan pelanggan yang sudah aktif.
 */
export function canOrderTemplate(template: {
  is_active: boolean;
  catalog_status: TemplateStatus;
}): boolean {
  return template.is_active && template.catalog_status === "available";
}
