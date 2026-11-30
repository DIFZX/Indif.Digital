import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAdminAudit } from "@/lib/admin-audit";
import {
  computeExpiryDate,
  isInvitationRecordLocked,
  isPermanentLegacySlug,
  normalizeSlugInput,
  suggestSlugFromNames,
  validateMediaUri,
  validateNewInvitationSlug,
} from "@/lib/invitation-rules";
import { MAX_SHARE_MESSAGE_LENGTH } from "@/lib/invitation-share-message";
import { DEFAULT_R2_BUCKET_NAME, getR2ServerConfig } from "@/lib/media/config";
import {
  deleteMediaObjectFromBucket,
  listPrivateDraftObjects,
  promotePrivateAssetToPublic,
} from "@/lib/media/r2";
import {
  findMediaAssetReferences,
  MEDIA_LIMITS,
  type ManagedMediaKind,
} from "@/lib/media/validation";
import {
  rewritePhotoTransformsOnPublish,
  validatePhotoTransformsPayload,
  type PhotoTransformsMap,
} from "@/lib/photo-transforms";
import {
  getTemplateCapabilities,
  REGISTERED_TEMPLATE_SLUGS,
} from "@/lib/template-capabilities";
import {
  getTemplateContract,
  listCustomVariantsForBaseTemplate,
} from "@/lib/template-contract";
import type {
  AdminRole,
  GiftAccount,
  GiftInfo,
  InvitationLifecycleStage,
  PlanTier,
  StoryItem,
} from "@/lib/types";

export type CmsOwnerActor = {
  id: string;
  username: string;
  role: AdminRole;
};

export type CmsServiceResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; code?: string };

const UUID_REGEX = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function safeDomainErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (!msg) return fallback;
  if (
    /(r2\.cloudflarestorage\.com|supabase\.co|postgresql|pg_|sqlstate|relation "|column "|constraint "|violates |accesskey|secret|credential|econnrefused|enotfound|etimedout|socket hang up|s3service|aws)/i.test(
      msg,
    )
  ) {
    return fallback;
  }
  return msg.length <= 240 ? msg : fallback;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const safeOptionalUrlSchema = z
  .string()
  .trim()
  .max(1024)
  .refine((val) => val === "" || isSafeHttpUrl(val), "URL wajib diawali https:// atau http://.");

const storyItemSchema = z.object({
  year: z.string().trim().min(1, "Tahun/waktu cerita wajib diisi.").max(60),
  title: z.string().trim().min(1, "Judul cerita wajib diisi.").max(120),
  text: z.string().trim().min(1, "Deskripsi cerita wajib diisi.").max(1200),
});

const giftAccountSchema = z.object({
  bank: z.string().trim().max(80).optional().default(""),
  account_number: z.string().trim().max(80).optional().default(""),
  account_name: z.string().trim().max(120).optional().default(""),
});

const giftInfoSchema = z.object({
  bank: z.string().trim().max(80).optional().default(""),
  account_number: z.string().trim().max(80).optional().default(""),
  account_name: z.string().trim().max(120).optional().default(""),
  shipping_address: z.string().trim().max(500).optional(),
  recipient_name: z.string().trim().max(120).optional(),
  accounts: z.array(giftAccountSchema).max(6).optional(),
});

function validateTenantScopedMediaUri(
  uri: string,
  tenantSlug: string,
  options?: { allowDraftR2?: boolean; allowLocalFallback?: boolean },
): { valid: boolean; reason?: string } {
  const trimmed = uri.trim();
  const baseCheck = validateMediaUri(trimmed, {
    allowLocal: options?.allowLocalFallback ?? true,
    allowSvg: false,
  });
  if (!baseCheck.valid) return baseCheck;

  if (trimmed.startsWith("r2://")) {
    const key = trimmed.slice("r2://".length);
    const allowedSandboxAlias =
      process.env.NODE_ENV !== "production" && tenantSlug === "putri-dan-al"
        ? "qa-test-putri-dan-al"
        : null;
    if (key.startsWith("drafts/")) {
      if (!options?.allowDraftR2) {
        return { valid: false, reason: "Media draft privat belum dipromosikan ke bucket publik." };
      }
      if (
        !key.startsWith(`drafts/${tenantSlug}/`) &&
        (!allowedSandboxAlias || !key.startsWith(`drafts/${allowedSandboxAlias}/`))
      ) {
        return { valid: false, reason: "Akses media lintas pelanggan (cross-tenant draft) ditolak." };
      }
      return { valid: true };
    }
    if (key.startsWith("clients/")) {
      if (
        !key.startsWith(`clients/${tenantSlug}/`) &&
        (!allowedSandboxAlias || !key.startsWith(`clients/${allowedSandboxAlias}/`))
      ) {
        return { valid: false, reason: "Akses media lintas pelanggan (cross-tenant client) ditolak." };
      }
      return { valid: true };
    }
    if (key.startsWith("templates/") || key.startsWith("catalog/")) {
      return { valid: true };
    }
    return { valid: false, reason: "Namespace object key R2 tidak diizinkan." };
  }

  // Block referencing another legacy client's local folder (both /media/invitations/* and /media/client/*)
  if (trimmed.startsWith("/media/client/")) {
    return { valid: false, reason: "Tidak diizinkan menggunakan file media lokal private pelanggan lama." };
  }
  if (trimmed.startsWith("/media/invitations/") && !trimmed.startsWith(`/media/invitations/${tenantSlug}/`)) {
    return { valid: false, reason: "Tidak diizinkan menggunakan file media lokal milik pelanggan lain." };
  }
  return { valid: true };
}

function sanitizeThemeOverrides(
  rawOverrides: Record<string, unknown> | null | undefined,
  tenantSlug: string,
  allowDraftR2: boolean,
): { valid: true; overrides: Record<string, unknown> } | { valid: false; reason: string } {
  if (!rawOverrides || typeof rawOverrides !== "object" || Array.isArray(rawOverrides)) {
    return { valid: true, overrides: {} };
  }

  const out: Record<string, unknown> = {};
  const urlKeys = new Set(["reception_maps_url", "instagram_live_url", "youtube_live_url"]);
  const mediaKeys = new Set([
    "opening_video_path",
    "opening_video_mp4",
    "opening_video_webm",
    "opening_poster_path",
    "save_date_photo",
    "og_image_path",
    "closing_photo_path",
    "cover_photo_path",
  ]);

  for (const [key, rawVal] of Object.entries(rawOverrides)) {
    if (!/^[a-z0-9_]{1,64}$/i.test(key)) continue;
    if (rawVal === null || rawVal === undefined) continue;

    if (key === "photo_transforms") {
      const checked = validatePhotoTransformsPayload(rawVal);
      if (!checked.valid) {
        return { valid: false, reason: checked.reason };
      }
      if (Object.keys(checked.transforms).length > 0) {
        out.photo_transforms = checked.transforms;
      }
      continue;
    }

    if (key === "gallery_sets") {
      if (typeof rawVal !== "object" || Array.isArray(rawVal)) {
        return { valid: false, reason: 'Field "gallery_sets" wajib berupa objek daftar foto.' };
      }
      const cleanSets: Record<string, string[]> = {};
      for (const [setKey, setList] of Object.entries(rawVal as Record<string, unknown>)) {
        if (!/^set[1-5]$/i.test(setKey) || !Array.isArray(setList)) continue;
        const cleanItems: string[] = [];
        for (const rawItem of setList.slice(0, 12)) {
          const item = String(rawItem ?? "").trim();
          if (!item) continue;
          const check = validateTenantScopedMediaUri(item, tenantSlug, {
            allowDraftR2,
            allowLocalFallback: true,
          });
          if (!check.valid) {
            return { valid: false, reason: check.reason ?? `Path media pada gallery_sets.${setKey} tidak valid.` };
          }
          cleanItems.push(item);
        }
        cleanSets[setKey] = cleanItems;
      }
      out.gallery_sets = cleanSets;
      continue;
    }

    if (key === "salam_photo_paths") {
      if (!Array.isArray(rawVal)) {
        return { valid: false, reason: 'Field "salam_photo_paths" wajib berupa daftar foto.' };
      }
      const cleanSalam: string[] = [];
      for (const rawItem of rawVal.slice(0, 6)) {
        const item = String(rawItem ?? "").trim();
        if (!item) continue;
        const check = validateTenantScopedMediaUri(item, tenantSlug, {
          allowDraftR2,
          allowLocalFallback: true,
        });
        if (!check.valid) {
          return { valid: false, reason: check.reason ?? "Path media pada salam_photo_paths tidak valid." };
        }
        cleanSalam.push(item);
      }
      out.salam_photo_paths = cleanSalam;
      continue;
    }

    if (key === "bank_logos") {
      if (typeof rawVal !== "object" || Array.isArray(rawVal)) continue;
      const cleanLogos: Record<string, string> = {};
      for (const [bankName, logoPath] of Object.entries(rawVal as Record<string, unknown>).slice(0, 8)) {
        const cleanBank = bankName.trim().slice(0, 60);
        const cleanLogo = String(logoPath ?? "").trim();
        if (!cleanBank || !cleanLogo) continue;
        const check = validateTenantScopedMediaUri(cleanLogo, tenantSlug, {
          allowDraftR2,
          allowLocalFallback: true,
        });
        if (!check.valid) {
          return { valid: false, reason: check.reason ?? `Logo bank "${cleanBank}" tidak valid.` };
        }
        cleanLogos[cleanBank] = cleanLogo;
      }
      if (Object.keys(cleanLogos).length > 0) {
        out.bank_logos = cleanLogos;
      }
      continue;
    }

    if (urlKeys.has(key)) {
      const str = String(rawVal).trim();
      if (!str) continue;
      if (!isSafeHttpUrl(str)) {
        return { valid: false, reason: `Field "${key}" wajib menggunakan URL https:// atau http:// yang valid.` };
      }
      out[key] = str;
      continue;
    }

    if (mediaKeys.has(key)) {
      const str = String(rawVal).trim();
      if (!str) continue;
      const check = validateTenantScopedMediaUri(str, tenantSlug, {
        allowDraftR2,
        allowLocalFallback: true,
      });
      if (!check.valid) {
        return { valid: false, reason: check.reason ?? `Path media pada "${key}" tidak valid.` };
      }
      out[key] = str;
      continue;
    }

    if (typeof rawVal === "boolean" || typeof rawVal === "number") {
      out[key] = rawVal;
    } else if (typeof rawVal === "string") {
      out[key] = rawVal.trim().slice(0, 600);
    } else if (Array.isArray(rawVal)) {
      out[key] = rawVal
        .map((item) => String(item).trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 24);
    }
  }

  return { valid: true, overrides: out };
}

export type SanitizedInvitationPatch = {
  template_id?: string;
  customer_id?: string | null;
  slug?: string;
  plan_tier?: PlanTier;
  expires_at?: string | null;
  bride_name?: string;
  bride_short_name?: string;
  bride_parents?: string;
  bride_photo_path?: string | null;
  groom_name?: string;
  groom_short_name?: string;
  groom_parents?: string;
  groom_photo_path?: string | null;
  event_date?: string;
  ceremony_time?: string;
  reception_time?: string;
  venue_name?: string;
  venue_address?: string;
  maps_url?: string | null;
  opening_text?: string;
  quote_text?: string;
  quote_source?: string;
  story?: StoryItem[];
  story_image_path?: string | null;
  cover_path?: string;
  profile_path?: string | null;
  gallery_paths?: string[];
  music_path?: string | null;
  gift_info?: GiftInfo;
  theme_overrides?: Record<string, unknown>;
  closing_text?: string;
  closing_greeting?: string;
};

export function sanitizeInvitationDraftPatch(
  raw: Record<string, unknown>,
  options: { tenantSlug: string; allowDraftR2: boolean },
): { valid: true; patch: SanitizedInvitationPatch } | { valid: false; reason: string } {
  const patch: SanitizedInvitationPatch = {};

  if ("template_id" in raw && raw.template_id !== undefined) {
    const tid = String(raw.template_id).trim();
    if (!UUID_REGEX.test(tid)) return { valid: false, reason: "Template ID tidak valid." };
    patch.template_id = tid;
  }

  if ("customer_id" in raw) {
    const cid = raw.customer_id ? String(raw.customer_id).trim() : "";
    if (cid && !UUID_REGEX.test(cid)) return { valid: false, reason: "Customer ID tidak valid." };
    patch.customer_id = cid || null;
  }

  if ("plan_tier" in raw && raw.plan_tier !== undefined) {
    const pt = String(raw.plan_tier).trim() as PlanTier;
    if (!["3_months", "6_months", "12_months", "lifetime", "custom"].includes(pt)) {
      return { valid: false, reason: "Paket masa aktif tidak valid." };
    }
    patch.plan_tier = pt;
  }

  if ("expires_at" in raw) {
    const rawExp = raw.expires_at ? String(raw.expires_at).trim() : "";
    if (!rawExp) {
      patch.expires_at = null;
    } else {
      const ms = Date.parse(rawExp);
      if (!Number.isFinite(ms)) return { valid: false, reason: "Tanggal kedaluwarsa tidak valid." };
      patch.expires_at = new Date(ms).toISOString();
    }
  }

  const textFieldLimits: Array<[keyof SanitizedInvitationPatch, number]> = [
    ["bride_name", 160],
    ["bride_short_name", 60],
    ["bride_parents", 300],
    ["groom_name", 160],
    ["groom_short_name", 60],
    ["groom_parents", 300],
    ["ceremony_time", 80],
    ["reception_time", 80],
    ["venue_name", 200],
    ["venue_address", 500],
    ["opening_text", 1500],
    ["quote_text", 1200],
    ["quote_source", 160],
    ["closing_text", 1500],
    ["closing_greeting", 200],
  ];

  for (const [field, maxLen] of textFieldLimits) {
    if (field in raw && raw[field] !== undefined) {
      (patch as Record<string, unknown>)[field] = String(raw[field] ?? "").trim().slice(0, maxLen);
    }
  }

  if ("event_date" in raw && raw.event_date !== undefined) {
    const ed = String(raw.event_date).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ed) || !Number.isFinite(Date.parse(`${ed}T00:00:00Z`))) {
      return { valid: false, reason: "Format tanggal acara wajib YYYY-MM-DD." };
    }
    patch.event_date = ed;
  }

  if ("maps_url" in raw) {
    const mu = String(raw.maps_url ?? "").trim();
    const parsedMu = safeOptionalUrlSchema.safeParse(mu);
    if (!parsedMu.success) {
      return { valid: false, reason: parsedMu.error.issues[0]?.message ?? "Link Google Maps tidak valid." };
    }
    patch.maps_url = parsedMu.data || null;
  }

  const nullableMediaFields: Array<
    "bride_photo_path" | "groom_photo_path" | "story_image_path" | "profile_path" | "music_path"
  > = ["bride_photo_path", "groom_photo_path", "story_image_path", "profile_path", "music_path"];

  for (const field of nullableMediaFields) {
    if (field in raw) {
      const val = String(raw[field] ?? "").trim();
      if (!val) {
        patch[field] = null;
      } else {
        const check = validateTenantScopedMediaUri(val, options.tenantSlug, {
          allowDraftR2: options.allowDraftR2,
          allowLocalFallback: true,
        });
        if (!check.valid) return { valid: false, reason: `${field}: ${check.reason}` };
        patch[field] = val;
      }
    }
  }

  if ("cover_path" in raw && raw.cover_path !== undefined) {
    const cv = String(raw.cover_path ?? "").trim();
    if (!cv) return { valid: false, reason: "Foto sampul (cover) wajib tersedia." };
    const check = validateTenantScopedMediaUri(cv, options.tenantSlug, {
      allowDraftR2: options.allowDraftR2,
      allowLocalFallback: true,
    });
    if (!check.valid) return { valid: false, reason: `cover_path: ${check.reason}` };
    patch.cover_path = cv;
  }

  if ("gallery_paths" in raw && raw.gallery_paths !== undefined) {
    if (!Array.isArray(raw.gallery_paths)) {
      return { valid: false, reason: "Format galeri foto harus berupa array." };
    }
    const sanitizedGallery: string[] = [];
    for (const item of raw.gallery_paths.slice(0, 24)) {
      const s = String(item ?? "").trim();
      if (!s) continue;
      const check = validateTenantScopedMediaUri(s, options.tenantSlug, {
        allowDraftR2: options.allowDraftR2,
        allowLocalFallback: true,
      });
      if (!check.valid) return { valid: false, reason: `Galeri: ${check.reason}` };
      sanitizedGallery.push(s);
    }
    patch.gallery_paths = sanitizedGallery;
  }

  if ("story" in raw && raw.story !== undefined) {
    if (!Array.isArray(raw.story)) {
      return { valid: false, reason: "Format love story harus berupa array." };
    }
    const parsedStory = z.array(storyItemSchema).max(16).safeParse(raw.story);
    if (!parsedStory.success) {
      return { valid: false, reason: parsedStory.error.issues[0]?.message ?? "Data love story belum valid." };
    }
    patch.story = parsedStory.data;
  }

  if ("gift_info" in raw && raw.gift_info !== undefined) {
    const parsedGift = giftInfoSchema.safeParse(raw.gift_info);
    if (!parsedGift.success) {
      return { valid: false, reason: parsedGift.error.issues[0]?.message ?? "Data rekening hadiah belum valid." };
    }
    const cleanedAccounts: GiftAccount[] | undefined = parsedGift.data.accounts
      ?.filter((a) => a.account_number.trim().length > 0)
      .map((a) => ({
        bank: a.bank,
        account_number: a.account_number,
        account_name: a.account_name,
      }));
    const primary = cleanedAccounts?.[0];
    patch.gift_info = {
      bank: parsedGift.data.bank || primary?.bank || "",
      account_number: parsedGift.data.account_number || primary?.account_number || "",
      account_name: parsedGift.data.account_name || primary?.account_name || "",
      ...(parsedGift.data.shipping_address !== undefined
        ? { shipping_address: parsedGift.data.shipping_address }
        : {}),
      ...(parsedGift.data.recipient_name !== undefined
        ? { recipient_name: parsedGift.data.recipient_name }
        : {}),
      ...(cleanedAccounts && cleanedAccounts.length > 0 ? { accounts: cleanedAccounts } : {}),
    };
  }

  if ("theme_overrides" in raw && raw.theme_overrides !== undefined) {
    const ovCheck = sanitizeThemeOverrides(
      raw.theme_overrides as Record<string, unknown>,
      options.tenantSlug,
      options.allowDraftR2,
    );
    if (!ovCheck.valid) return { valid: false, reason: ovCheck.reason };
    patch.theme_overrides = ovCheck.overrides;
  }

  return { valid: true, patch };
}

export async function checkInvitationSlugAvailability(
  supabase: SupabaseClient,
  rawSlug: string,
  options?: { excludeInvitationId?: string | null; brideShortName?: string; groomShortName?: string },
): Promise<{
  normalized: string;
  valid: boolean;
  available: boolean;
  reason?: string;
  suggestions: string[];
}> {
  const normalized = normalizeSlugInput(rawSlug);
  const baseSuggested = suggestSlugFromNames(
    options?.brideShortName ?? "",
    options?.groomShortName ?? "",
  );
  const allowQaPrefix = normalized.startsWith("qa-test-");

  const ruleCheck = allowQaPrefix
    ? normalized.length >= 3 && normalized.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)
      ? { valid: true, normalized }
      : { valid: false, normalized, reason: "Format slug pengujian tidak valid." }
    : validateNewInvitationSlug(normalized);

  if (!ruleCheck.valid) {
    const candidates = [
      baseSuggested ? `${baseSuggested}-wedding` : "",
      normalized && normalized.length >= 3 ? `pernikahan-${normalized}`.slice(0, 80) : "",
    ].filter((s) => s && validateNewInvitationSlug(s).valid);
    return {
      normalized,
      valid: false,
      available: false,
      reason: ruleCheck.reason,
      suggestions: [...new Set(candidates)],
    };
  }

  let query = supabase.from("invitations").select("id, slug").eq("slug", normalized);
  if (options?.excludeInvitationId && UUID_REGEX.test(options.excludeInvitationId)) {
    query = query.neq("id", options.excludeInvitationId);
  }
  const { data: existing } = await query.maybeSingle();

  if (!existing) {
    return {
      normalized,
      valid: true,
      available: true,
      suggestions: [],
    };
  }

  const year = new Date().getFullYear();
  const rawAlt = [
    `${normalized}-${year}`,
    `${normalized}-wedding`,
    `pernikahan-${normalized}`,
  ].map((s) => s.slice(0, 80));

  const { data: takenRows } = await supabase
    .from("invitations")
    .select("slug")
    .in("slug", rawAlt);
  const takenSet = new Set((takenRows ?? []).map((r) => r.slug));

  return {
    normalized,
    valid: true,
    available: false,
    reason: `Slug "/${normalized}" sudah digunakan oleh undangan lain.`,
    suggestions: rawAlt.filter((s) => !takenSet.has(s) && (s.startsWith("qa-test-") || validateNewInvitationSlug(s).valid)),
  };
}

export async function createDynamicInvitationDraft(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  input: {
    customerId?: string | null;
    templateSlug: string;
    templateVariant?: string | null;
    slug: string;
    brideName: string;
    brideShortName: string;
    groomName: string;
    groomShortName: string;
    eventDate?: string;
    planTier?: PlanTier;
  },
): Promise<CmsServiceResult<{ id: string; slug: string }>> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang dapat membuat undangan baru." };
  }

  const templateSlug = input.templateSlug.trim().toLowerCase();
  if (!REGISTERED_TEMPLATE_SLUGS.includes(templateSlug)) {
    return { ok: false, status: 400, error: "Template yang dipilih tidak terdaftar." };
  }

  const requestedVariant = input.templateVariant?.trim().toLowerCase() || "";
  if (requestedVariant) {
    const allowedVariants = listCustomVariantsForBaseTemplate(templateSlug);
    if (!allowedVariants.some((v) => v.slug === requestedVariant)) {
      return {
        ok: false,
        status: 400,
        error: `Custom variant "${requestedVariant}" tidak terdaftar untuk template dasar "${templateSlug}".`,
      };
    }
  }

  const slugResult = await checkInvitationSlugAvailability(supabase, input.slug, {
    brideShortName: input.brideShortName,
    groomShortName: input.groomShortName,
  });
  if (!slugResult.valid || !slugResult.available) {
    return {
      ok: false,
      status: slugResult.valid ? 409 : 400,
      error: slugResult.reason ?? "Slug undangan tidak tersedia.",
      code: slugResult.valid ? "SLUG_CONFLICT" : "INVALID_SLUG",
    };
  }

  const brideName = input.brideName.trim().slice(0, 160);
  const groomName = input.groomName.trim().slice(0, 160);
  const brideShort = (input.brideShortName.trim() || brideName.split(/\s+/)[0] || "").slice(0, 60);
  const groomShort = (input.groomShortName.trim() || groomName.split(/\s+/)[0] || "").slice(0, 60);
  if (brideName.length < 2 || groomName.length < 2 || !brideShort || !groomShort) {
    return { ok: false, status: 400, error: "Nama lengkap dan nama panggilan kedua mempelai wajib diisi." };
  }

  const { data: tplRow, error: tplErr } = await supabase
    .from("templates")
    .select("id, slug, name")
    .eq("slug", templateSlug)
    .maybeSingle();

  if (tplErr || !tplRow) {
    return { ok: false, status: 400, error: `Template "${templateSlug}" belum terdaftar di database.` };
  }

  const customerId = input.customerId && UUID_REGEX.test(input.customerId.trim()) ? input.customerId.trim() : null;
  if (customerId) {
    const { data: cust } = await supabase.from("customers").select("id, work_status").eq("id", customerId).maybeSingle();
    if (!cust) {
      return { ok: false, status: 400, error: "Data pelanggan yang dipilih tidak ditemukan." };
    }
  }

  const planTier: PlanTier = input.planTier ?? "12_months";
  const expiresAtDate = computeExpiryDate(planTier);
  const defaultEventDate =
    input.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(input.eventDate.trim())
      ? input.eventDate.trim()
      : new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);

  const initialOverrides = requestedVariant ? { template_variant: requestedVariant } : {};
  const cap = getTemplateCapabilities(requestedVariant || templateSlug);
  const contract = getTemplateContract(templateSlug, initialOverrides);
  const fallbackCover = contract.defaultConfig.defaultCoverPath || "/media/sunda-vibes/1.jpg";

  const insertPayload = {
    template_id: tplRow.id,
    customer_id: customerId,
    slug: slugResult.normalized,
    status: "draft" as const,
    lifecycle_stage: "draft" as InvitationLifecycleStage,
    is_legacy_protected: false,
    slug_locked: false,
    plan_tier: planTier,
    expires_at: expiresAtDate ? expiresAtDate.toISOString() : null,
    bride_name: brideName,
    bride_short_name: brideShort,
    bride_parents: "Putri dari Bapak ... & Ibu ...",
    groom_name: groomName,
    groom_short_name: groomShort,
    groom_parents: "Putra dari Bapak ... & Ibu ...",
    event_date: defaultEventDate,
    ceremony_time: "08.00 - 10.00 WIB",
    reception_time: "11.00 - 13.00 WIB",
    venue_name: "Nama Gedung / Lokasi Acara",
    venue_address: "Alamat lengkap lokasi acara pernikahan",
    maps_url: null,
    opening_text:
      "Dengan memohon rahmat dan ridho Tuhan Yang Maha Esa, kami bermaksud menyelenggarakan acara pernikahan putra-putri kami:",
    quote_text:
      "Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan hidup dari jenismu sendiri, supaya kamu cenderung dan merasa tenteram kepadanya.",
    quote_source: "QS. Ar-Rum: 21",
    story: [],
    cover_path: fallbackCover,
    profile_path: cap.mediaSlots.profile ? fallbackCover : null,
    bride_photo_path: fallbackCover,
    groom_photo_path: fallbackCover,
    story_image_path: cap.mediaSlots.storyImage ? fallbackCover : null,
    gallery_paths: [],
    music_path: cap.mediaSlots.music.defaultPath,
    gift_info: {
      bank: "",
      account_number: "",
      account_name: "",
    },
    theme_overrides: initialOverrides,
    closing_text:
      "Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu.",
    closing_greeting: "Kami yang berbahagia,",
  };

  const { data: created, error: insertErr } = await supabase
    .from("invitations")
    .insert(insertPayload)
    .select("id, slug")
    .single();

  if (insertErr || !created) {
    if (insertErr?.code === "23505") {
      return {
        ok: false,
        status: 409,
        error: `Slug "/${slugResult.normalized}" baru saja digunakan oleh proses lain. Silakan pilih slug lain.`,
        code: "SLUG_CONFLICT",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Gagal membuat draft undangan baru. Silakan coba kembali.",
    };
  }

  if (customerId) {
    await supabase
      .from("customers")
      .update({ work_status: "in_progress", ordered_template_slug: templateSlug, package_tier: planTier })
      .eq("id", customerId)
      .eq("work_status", "new");
  }

  await recordAdminAudit(supabase, {
    actorId: actor.id,
    actorRole: actor.role,
    action: "create_invitation_draft",
    entityType: "invitation",
    entityId: created.id,
    metadata: {
      username: actor.username,
      slug: created.slug,
      template_slug: templateSlug,
      customer_id: customerId,
    },
  });

  return { ok: true, status: 201, data: created };
}

export async function saveDynamicInvitationDraft(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  invitationId: string,
  input: {
    expectedRevision: number;
    patch: Record<string, unknown>;
    isAutosave?: boolean;
  },
): Promise<
  CmsServiceResult<{
    id: string;
    slug: string;
    currentRevision: number;
    savedToWorkingDraft: boolean;
    updatedAt: string;
  }>
> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang dapat mengedit undangan." };
  }
  if (!UUID_REGEX.test(invitationId)) {
    return { ok: false, status: 400, error: "ID undangan tidak valid." };
  }

  const { data: current, error: fetchErr } = await supabase
    .from("invitations")
    .select(
      "id, slug, status, lifecycle_stage, is_legacy_protected, slug_locked, current_revision, working_draft",
    )
    .eq("id", invitationId)
    .maybeSingle();

  if (fetchErr || !current) {
    return { ok: false, status: 404, error: "Undangan tidak ditemukan." };
  }

  if (isInvitationRecordLocked(current)) {
    return {
      ok: false,
      status: 403,
      error: "Undangan production lama terproteksi (Read-Only) dan tidak boleh dimodifikasi.",
      code: "LEGACY_LOCKED",
    };
  }

  if (current.current_revision !== input.expectedRevision) {
    return {
      ok: false,
      status: 409,
      error: `Konflik versi terdeteksi (versi lokal #${input.expectedRevision}, versi server #${current.current_revision}). Muat ulang editor agar perubahan Owner lain tidak tertimpa.`,
      code: "REVISION_CONFLICT",
    };
  }

  // Handle optional slug change ONLY if slug is not locked
  let nextSlug = current.slug;
  if ("slug" in input.patch && typeof input.patch.slug === "string") {
    const requestedSlug = normalizeSlugInput(input.patch.slug);
    if (requestedSlug !== current.slug) {
      if (current.slug_locked || current.status === "published") {
        return {
          ok: false,
          status: 403,
          error: "Slug undangan yang sudah pernah dipublikasikan telah dikunci agar link tamu tidak berubah.",
          code: "SLUG_LOCKED",
        };
      }
      const slugCheck = await checkInvitationSlugAvailability(supabase, requestedSlug, {
        excludeInvitationId: current.id,
      });
      if (!slugCheck.valid || !slugCheck.available) {
        return {
          ok: false,
          status: slugCheck.valid ? 409 : 400,
          error: slugCheck.reason ?? "Slug baru tidak valid atau sudah digunakan.",
          code: slugCheck.valid ? "SLUG_CONFLICT" : "INVALID_SLUG",
        };
      }
      nextSlug = slugCheck.normalized;
    }
  }

  const sanitized = sanitizeInvitationDraftPatch(input.patch, {
    tenantSlug: nextSlug,
    allowDraftR2: true,
  });
  if (!sanitized.valid) {
    return { ok: false, status: 400, error: sanitized.reason };
  }

  const nowIso = new Date().toISOString();
  const isCurrentlyPublished =
    current.lifecycle_stage === "published" || current.status === "published";

  if (isCurrentlyPublished) {
    // Store revision edits strictly inside `working_draft` so live published invitation stays 100% untouched!
    const existingWorking =
      current.working_draft && typeof current.working_draft === "object" && !Array.isArray(current.working_draft)
        ? (current.working_draft as Record<string, unknown>)
        : {};
    const mergedWorking = {
      ...existingWorking,
      ...sanitized.patch,
    };

    const { error: updErr } = await supabase
      .from("invitations")
      .update({
        working_draft: mergedWorking,
        working_draft_updated_at: nowIso,
        working_draft_actor_id: actor.id,
      })
      .eq("id", current.id)
      .eq("current_revision", input.expectedRevision);

    if (updErr) {
      return { ok: false, status: 500, error: "Gagal menyimpan draft revisi. Silakan coba kembali." };
    }

    if (!input.isAutosave) {
      await recordAdminAudit(supabase, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "save_working_draft",
        entityType: "invitation",
        entityId: current.id,
        metadata: { username: actor.username, slug: current.slug, base_revision: current.current_revision },
      });
    }

    return {
      ok: true,
      status: 200,
      data: {
        id: current.id,
        slug: current.slug,
        currentRevision: current.current_revision,
        savedToWorkingDraft: true,
        updatedAt: nowIso,
      },
    };
  }

  // Invitation is in draft or unpublished state: update draft columns directly
  const directUpdate: Record<string, unknown> = {
    ...sanitized.patch,
    ...(nextSlug !== current.slug ? { slug: nextSlug } : {}),
    working_draft: null,
    working_draft_updated_at: null,
    working_draft_actor_id: null,
  };

  const { error: directErr } = await supabase
    .from("invitations")
    .update(directUpdate)
    .eq("id", current.id)
    .eq("current_revision", input.expectedRevision);

  if (directErr) {
    if (directErr.code === "23505") {
      return { ok: false, status: 409, error: "Slug tersebut sudah digunakan oleh undangan lain.", code: "SLUG_CONFLICT" };
    }
    return { ok: false, status: 500, error: "Gagal menyimpan draft undangan. Silakan coba kembali." };
  }

  if (!input.isAutosave) {
    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "save_invitation_draft",
      entityType: "invitation",
      entityId: current.id,
      metadata: { username: actor.username, slug: nextSlug },
    });
  }

  return {
    ok: true,
    status: 200,
    data: {
      id: current.id,
      slug: nextSlug,
      currentRevision: current.current_revision,
      savedToWorkingDraft: false,
      updatedAt: nowIso,
    },
  };
}

export type PublishMediaDeps = {
  promoteAsset?: typeof promotePrivateAssetToPublic;
  deletePublicObject?: (params: { key: string; tenantSlug: string }) => Promise<void>;
};

function inferMediaKindFromKey(key: string): ManagedMediaKind {
  if (key.includes("/video/") || /\.mp4$/i.test(key)) return "video";
  if (key.includes("/audio/") || /\.(mp3|m4a|ogg)$/i.test(key)) return "audio";
  return "photos";
}

function inferMimeFromKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".mp4")) return "video/mp4";
  return "application/octet-stream";
}

export async function publishDynamicInvitation(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  invitationId: string,
  input: {
    expectedRevision: number;
    confirmPublish: boolean;
    changeNote?: string;
    patch?: Record<string, unknown>;
    shareMessageTemplate?: string | null;
  },
  deps?: PublishMediaDeps,
): Promise<
  CmsServiceResult<{
    id: string;
    slug: string;
    publicUrl: string;
    currentRevision: number;
    promotedCount: number;
  }>
> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang dapat mempublikasikan undangan." };
  }
  if (!input.confirmPublish) {
    return { ok: false, status: 400, error: "Konfirmasi publikasi eksplisit diperlukan sebelum menayangkan undangan." };
  }
  if (!UUID_REGEX.test(invitationId)) {
    return { ok: false, status: 400, error: "ID undangan tidak valid." };
  }

  const { data: current, error: fetchErr } = await supabase
    .from("invitations")
    .select("*")
    .eq("id", invitationId)
    .maybeSingle();

  if (fetchErr || !current) {
    return { ok: false, status: 404, error: "Undangan tidak ditemukan." };
  }
  if (isInvitationRecordLocked(current)) {
    return {
      ok: false,
      status: 403,
      error: "Undangan production lama terproteksi dan tidak dapat dipublikasikan ulang lewat editor.",
      code: "LEGACY_LOCKED",
    };
  }
  if (current.current_revision !== input.expectedRevision) {
    return {
      ok: false,
      status: 409,
      error: `Konflik versi terdeteksi (versi editor #${input.expectedRevision}, versi server #${current.current_revision}). Muat ulang halaman sebelum publish.`,
      code: "REVISION_CONFLICT",
    };
  }

  const workingDraft =
    current.working_draft && typeof current.working_draft === "object" && !Array.isArray(current.working_draft)
      ? (current.working_draft as Record<string, unknown>)
      : {};

  const mergedCandidate: Record<string, unknown> = {
    template_id: current.template_id,
    customer_id: current.customer_id,
    plan_tier: current.plan_tier,
    expires_at: current.expires_at,
    bride_name: current.bride_name,
    bride_short_name: current.bride_short_name,
    bride_parents: current.bride_parents,
    bride_photo_path: current.bride_photo_path,
    groom_name: current.groom_name,
    groom_short_name: current.groom_short_name,
    groom_parents: current.groom_parents,
    groom_photo_path: current.groom_photo_path,
    event_date: current.event_date,
    ceremony_time: current.ceremony_time,
    reception_time: current.reception_time,
    venue_name: current.venue_name,
    venue_address: current.venue_address,
    maps_url: current.maps_url,
    opening_text: current.opening_text,
    quote_text: current.quote_text,
    quote_source: current.quote_source,
    story: current.story,
    story_image_path: current.story_image_path,
    cover_path: current.cover_path,
    profile_path: current.profile_path,
    gallery_paths: current.gallery_paths,
    music_path: current.music_path,
    gift_info: current.gift_info,
    theme_overrides: current.theme_overrides,
    closing_text: current.closing_text,
    closing_greeting: current.closing_greeting,
    ...workingDraft,
    ...(input.patch ?? {}),
  };

  const tenantSlug = current.slug;
  const sanitized = sanitizeInvitationDraftPatch(mergedCandidate, {
    tenantSlug,
    allowDraftR2: true,
  });
  if (!sanitized.valid) {
    return { ok: false, status: 400, error: sanitized.reason };
  }

  const p = sanitized.patch;
  if (!p.bride_name || p.bride_name.length < 2 || !p.groom_name || p.groom_name.length < 2) {
    return { ok: false, status: 400, error: "Nama lengkap kedua mempelai wajib diisi sebelum publish." };
  }
  if (!p.bride_short_name || !p.groom_short_name) {
    return { ok: false, status: 400, error: "Nama panggilan kedua mempelai wajib diisi sebelum publish." };
  }
  if (!p.event_date || !p.ceremony_time) {
    return { ok: false, status: 400, error: "Tanggal dan waktu acara utama wajib diisi sebelum publish." };
  }
  if (!p.venue_name || !p.venue_address) {
    return { ok: false, status: 400, error: "Nama lokasi dan alamat acara wajib diisi sebelum publish." };
  }
  if (!p.cover_path) {
    return { ok: false, status: 400, error: "Foto sampul (cover) wajib tersedia sebelum publish." };
  }

  // Collect all private draft URIs (`r2://drafts/<slug>/...`) that must be promoted to `r2://clients/<slug>/...`
  const draftUris = new Set<string>();
  const singleKeys: Array<keyof SanitizedInvitationPatch> = [
    "cover_path",
    "profile_path",
    "bride_photo_path",
    "groom_photo_path",
    "story_image_path",
    "music_path",
  ];
  for (const k of singleKeys) {
    const v = p[k];
    if (typeof v === "string" && v.startsWith("r2://drafts/")) draftUris.add(v);
  }
  for (const g of p.gallery_paths ?? []) {
    if (g.startsWith("r2://drafts/")) draftUris.add(g);
  }
  for (const mk of [
    "opening_video_path",
    "opening_video_mp4",
    "opening_video_webm",
    "opening_poster_path",
    "save_date_photo",
    "og_image_path",
    "closing_photo_path",
    "cover_photo_path",
  ]) {
    const ov = p.theme_overrides?.[mk];
    if (typeof ov === "string" && ov.startsWith("r2://drafts/")) draftUris.add(ov);
  }
  const rawSalamPhotos = p.theme_overrides?.salam_photo_paths;
  if (Array.isArray(rawSalamPhotos)) {
    for (const item of rawSalamPhotos) {
      if (typeof item === "string" && item.startsWith("r2://drafts/")) draftUris.add(item);
    }
  }
  const rawBankLogos = p.theme_overrides?.bank_logos;
  if (rawBankLogos && typeof rawBankLogos === "object" && !Array.isArray(rawBankLogos)) {
    for (const logoVal of Object.values(rawBankLogos as Record<string, unknown>)) {
      if (typeof logoVal === "string" && logoVal.startsWith("r2://drafts/")) draftUris.add(logoVal);
    }
  }
  const rawGallerySets = p.theme_overrides?.gallery_sets;
  if (rawGallerySets && typeof rawGallerySets === "object" && !Array.isArray(rawGallerySets)) {
    for (const setArr of Object.values(rawGallerySets as Record<string, unknown>)) {
      if (Array.isArray(setArr)) {
        for (const item of setArr) {
          if (typeof item === "string" && item.startsWith("r2://drafts/")) draftUris.add(item);
        }
      }
    }
  }

  const promoteFn = deps?.promoteAsset ?? promotePrivateAssetToPublic;
  const deletePublicFn =
    deps?.deletePublicObject ??
    (async ({ key, tenantSlug: slug }) => {
      const cfg = getR2ServerConfig();
      await deleteMediaObjectFromBucket(
        {
          bucket: cfg.bucketName,
          key,
          requiredPrefix: `clients/${slug}`,
        },
        cfg,
      );
    });

  const promotedUriMap = new Map<string, string>();
  const newlyCopiedPublicKeys: string[] = [];
  const newlyInsertedPublicAssets: Array<{ id: string; key: string }> = [];

  async function compensateNewlyCopiedPublicObjects() {
    if (newlyCopiedPublicKeys.length === 0 && newlyInsertedPublicAssets.length === 0) return;

    // FAIL-CLOSED SAFETY GUARD (Ambiguous Publish Protection):
    // If commit_invitation_publish succeeded in PostgreSQL right before a network timeout,
    // and this verification read also fails or returns null, we MUST NOT delete any copied
    // public object or DB tracking row because live published media might already reference it.
    let latestInv: Record<string, unknown> | null = null;
    let revRows: Array<{ revision_number: number; snapshot: Record<string, unknown> }> | null = null;
    try {
      const [invRes, revRes] = await Promise.all([
        supabase.from("invitations").select("*").eq("id", invitationId).maybeSingle(),
        supabase
          .from("invitation_revisions")
          .select("revision_number, snapshot")
          .eq("invitation_id", invitationId),
      ]);
      if (invRes.error || !invRes.data || revRes.error || !Array.isArray(revRes.data)) {
        return;
      }
      latestInv = invRes.data as Record<string, unknown>;
      revRows = revRes.data as Array<{ revision_number: number; snapshot: Record<string, unknown> }>;
    } catch {
      return;
    }

    const safeToDeleteKeys = new Set<string>();
    const allCandidateKeys = new Set<string>([
      ...newlyCopiedPublicKeys,
      ...newlyInsertedPublicAssets.map((a) => a.key),
    ]);

    for (const pubKey of allCandidateKeys) {
      const refCheck = findMediaAssetReferences({
        r2Key: pubKey,
        invitationRow: latestInv,
        revisionSnapshots: revRows,
      });
      if (refCheck.canDelete) {
        safeToDeleteKeys.add(pubKey);
      }
    }

    for (const pubKey of newlyCopiedPublicKeys) {
      if (!safeToDeleteKeys.has(pubKey)) continue;
      try {
        await deletePublicFn({ key: pubKey, tenantSlug });
      } catch {
        // Best-effort cleanup of unreferenced staged public object; orphan audit can inspect later
      }
    }

    const safeAssetIdsToDelete = newlyInsertedPublicAssets
      .filter((entry) => safeToDeleteKeys.has(entry.key))
      .map((entry) => entry.id);

    if (safeAssetIdsToDelete.length > 0) {
      try {
        await supabase
          .from("invitation_media_assets")
          .delete()
          .in("id", safeAssetIdsToDelete)
          .eq("invitation_id", invitationId);
      } catch {
        // Best-effort DB tracking cleanup
      }
    }
  }

  if (draftUris.size > 0) {
    const draftKeys = [...draftUris].map((u) => u.slice("r2://".length));
    const { data: privateAssetRows } = await supabase
      .from("invitation_media_assets")
      .select("id, r2_key, kind, slot, content_type, size_bytes, sha256, visibility, status")
      .eq("invitation_id", invitationId)
      .eq("visibility", "private")
      .neq("status", "deleted")
      .in("r2_key", draftKeys);

    const assetByKey = new Map((privateAssetRows ?? []).map((row) => [row.r2_key as string, row]));
    const allowTestPrefix = tenantSlug.startsWith("qa-test-");
    const allowConvertedPutriAl = tenantSlug === "putri-dan-al" && current.is_legacy_protected === false;

    try {
      for (const draftUri of draftUris) {
        const privateKey = draftUri.slice("r2://".length);
        const recorded = assetByKey.get(privateKey);
        if (!recorded || !recorded.sha256) {
          throw new Error(
            `Media draft "${privateKey}" belum melalui verifikasi integritas (/confirm). Silakan unggah ulang file tersebut.`,
          );
        }
        const kind = (recorded.kind as ManagedMediaKind) || inferMediaKindFromKey(privateKey);
        const mime = (recorded.content_type as string) || inferMimeFromKey(privateKey);
        const promoted = await promoteFn({
          privateKey,
          customerSlug: tenantSlug,
          kind,
          expectedContentType: mime,
          maxBytes: MEDIA_LIMITS[kind].maxBytes,
          expectedSha256: recorded.sha256 as string,
          expectedBytes: Number(recorded.size_bytes),
          allowTestPrefix,
          allowConvertedPutriAl,
        });

        promotedUriMap.set(draftUri, promoted.r2Uri);
        if (!promoted.alreadyExisted) {
          newlyCopiedPublicKeys.push(promoted.publicKey);
        }

        const { data: existingPub } = await supabase
          .from("invitation_media_assets")
          .select("id")
          .eq("r2_key", promoted.publicKey)
          .eq("invitation_id", invitationId)
          .maybeSingle();

        if (!existingPub) {
          const { data: insertedPub } = await supabase
            .from("invitation_media_assets")
            .insert({
              invitation_id: invitationId,
              slot: recorded.slot ?? "gallery",
              kind,
              visibility: "public",
              r2_bucket: DEFAULT_R2_BUCKET_NAME,
              r2_key: promoted.publicKey,
              content_type: promoted.contentType,
              size_bytes: promoted.bytes,
              sha256: promoted.sha256,
              status: "published",
              uploaded_by: actor.id,
            })
            .select("id")
            .maybeSingle();
          if (insertedPub?.id && !promoted.alreadyExisted) {
            newlyInsertedPublicAssets.push({
              id: insertedPub.id as string,
              key: promoted.publicKey,
            });
          }
        }
      }
    } catch (promoteError) {
      await compensateNewlyCopiedPublicObjects();
      return {
        ok: false,
        status: 502,
        error: safeDomainErrorMessage(
          promoteError,
          "Promosi media dari bucket privat ke publik gagal. Undangan aktif sebelumnya tetap aman.",
        ),
        code: "R2_PROMOTE_FAILED",
      };
    }
  }

  const rewriteUri = <T extends string | null | undefined>(val: T): T => {
    if (typeof val !== "string") return val;
    return (promotedUriMap.get(val) ?? val) as T;
  };

  const finalOverrides: Record<string, unknown> = { ...(p.theme_overrides ?? {}) };
  for (const mk of [
    "opening_video_path",
    "opening_video_mp4",
    "opening_video_webm",
    "opening_poster_path",
    "save_date_photo",
    "og_image_path",
    "closing_photo_path",
    "cover_photo_path",
  ]) {
    if (typeof finalOverrides[mk] === "string") {
      finalOverrides[mk] = rewriteUri(finalOverrides[mk] as string);
    }
  }
  if (Array.isArray(finalOverrides.salam_photo_paths)) {
    finalOverrides.salam_photo_paths = finalOverrides.salam_photo_paths.map((item) =>
      rewriteUri(String(item)),
    );
  }
  if (
    finalOverrides.bank_logos &&
    typeof finalOverrides.bank_logos === "object" &&
    !Array.isArray(finalOverrides.bank_logos)
  ) {
    const rewrittenLogos: Record<string, string> = {};
    for (const [bank, logo] of Object.entries(finalOverrides.bank_logos as Record<string, unknown>)) {
      rewrittenLogos[bank] = rewriteUri(String(logo));
    }
    finalOverrides.bank_logos = rewrittenLogos;
  }
  if (finalOverrides.gallery_sets && typeof finalOverrides.gallery_sets === "object") {
    const rewrittenSets: Record<string, string[]> = {};
    for (const [sk, sv] of Object.entries(finalOverrides.gallery_sets as Record<string, unknown>)) {
      if (Array.isArray(sv)) {
        rewrittenSets[sk] = sv.map((item) => rewriteUri(String(item)));
      }
    }
    finalOverrides.gallery_sets = rewrittenSets;
  }
  if (finalOverrides.photo_transforms && typeof finalOverrides.photo_transforms === "object") {
    finalOverrides.photo_transforms = rewritePhotoTransformsOnPublish(
      finalOverrides.photo_transforms as PhotoTransformsMap,
      promotedUriMap,
    );
  }

  const finalPatch: SanitizedInvitationPatch = {
    ...p,
    cover_path: rewriteUri(p.cover_path),
    profile_path: rewriteUri(p.profile_path),
    bride_photo_path: rewriteUri(p.bride_photo_path),
    groom_photo_path: rewriteUri(p.groom_photo_path),
    story_image_path: rewriteUri(p.story_image_path),
    music_path: rewriteUri(p.music_path),
    gallery_paths: (p.gallery_paths ?? []).map((item) => rewriteUri(item)),
    theme_overrides: finalOverrides,
  };

  // Double-check zero remaining private draft URIs across ALL fields & overrides before DB commit
  const remainingDraftUris = [
    ...singleKeys.map((k) => finalPatch[k]),
    ...(finalPatch.gallery_paths ?? []),
    ...Object.values(finalOverrides).flatMap((v) =>
      typeof v === "string"
        ? [v]
        : Array.isArray(v)
          ? v.filter((x): x is string => typeof x === "string")
          : v && typeof v === "object"
            ? Object.values(v as Record<string, unknown>).flatMap((sub) =>
                typeof sub === "string" ? [sub] : Array.isArray(sub) ? sub.filter((x): x is string => typeof x === "string") : [],
              )
            : [],
    ),
  ].filter((v): v is string => typeof v === "string" && v.startsWith("r2://drafts/"));

  if (remainingDraftUris.length > 0) {
    await compensateNewlyCopiedPublicObjects();
    return { ok: false, status: 400, error: "Terdapat media draft yang belum terpromosikan ke bucket publik." };
  }

  const { data: rpcRes, error: rpcErr } = await supabase.rpc("commit_invitation_publish", {
    target_invitation_id: invitationId,
    expected_revision: input.expectedRevision,
    patch: finalPatch,
    change_note:
      input.changeNote?.trim() ||
      (current.current_revision === 0 ? "Publikasi perdana undangan" : "Publikasi perubahan undangan"),
  });

  if (rpcErr || !rpcRes) {
    await compensateNewlyCopiedPublicObjects();
    if (rpcErr?.code === "40001") {
      return {
        ok: false,
        status: 409,
        error: "Konflik publikasi bersamaan: Owner lain baru saja menyimpan perubahan terbaru. Muat ulang halaman.",
        code: "REVISION_CONFLICT",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Transaksi publikasi database gagal. Versi undangan sebelumnya tetap aktif dan aman.",
      code: "DB_PUBLISH_FAILED",
    };
  }

  if (typeof input.shareMessageTemplate === "string") {
    const trimmedMsg = input.shareMessageTemplate.trim().slice(0, MAX_SHARE_MESSAGE_LENGTH);
    if (trimmedMsg) {
      await supabase
        .from("invitation_dashboard_access")
        .update({ share_message_template: trimmedMsg })
        .eq("invitation_id", invitationId);
    }
  }

  if (finalPatch.customer_id) {
    await supabase
      .from("customers")
      .update({ work_status: "published" })
      .eq("id", finalPatch.customer_id)
      .in("work_status", ["new", "in_progress", "review"]);
  }

  const resultObj = rpcRes as { id: string; slug: string; current_revision: number };
  return {
    ok: true,
    status: 200,
    data: {
      id: resultObj.id,
      slug: resultObj.slug,
      publicUrl: `https://inv.indifdigital.my.id/${resultObj.slug}`,
      currentRevision: resultObj.current_revision,
      promotedCount: promotedUriMap.size,
    },
  };
}

export type LifecycleActionInput =
  | { action: "unpublish" }
  | { action: "archive" }
  | { action: "discard_working_draft" }
  | { action: "extend_expiry"; planTier: PlanTier; customExpiresAt?: string | null }
  | { action: "rollback_revision"; targetRevisionNumber: number; expectedCurrentRevision: number; note?: string }
  | { action: "rotate_key"; confirmRotate: boolean }
  | { action: "save_share_message"; shareMessageTemplate: string };

export async function executeInvitationLifecycleAction(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  invitationId: string,
  input: LifecycleActionInput,
): Promise<CmsServiceResult<Record<string, unknown>>> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang dapat menjalankan tindakan ini." };
  }
  if (!UUID_REGEX.test(invitationId)) {
    return { ok: false, status: 400, error: "ID undangan tidak valid." };
  }

  const { data: current, error: fetchErr } = await supabase
    .from("invitations")
    .select("id, slug, status, lifecycle_stage, is_legacy_protected, current_revision, expires_at")
    .eq("id", invitationId)
    .maybeSingle();

  if (fetchErr || !current) {
    return { ok: false, status: 404, error: "Undangan tidak ditemukan." };
  }
  if (isInvitationRecordLocked(current)) {
    return {
      ok: false,
      status: 403,
      error: "Undangan production lama terkunci permanen dan tidak boleh diubah.",
      code: "LEGACY_LOCKED",
    };
  }

  if (input.action === "unpublish") {
    const { error } = await supabase
      .from("invitations")
      .update({ lifecycle_stage: "unpublished" })
      .eq("id", invitationId);
    if (error) return { ok: false, status: 500, error: "Gagal menonaktifkan undangan. Silakan coba kembali." };

    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "unpublish_invitation",
      entityType: "invitation",
      entityId: invitationId,
      metadata: { username: actor.username, slug: current.slug },
    });

    return {
      ok: true,
      status: 200,
      data: {
        id: current.id,
        slug: current.slug,
        lifecycle_stage: "unpublished",
        publicMediaNote:
          "Halaman undangan telah dinonaktifkan dari akses publik, sementara data RSVP dan objek media tetap utuh. Catatan: URL CDN objek R2 yang pernah dipublikasikan tidak otomatis menjadi privat tanpa penghapusan eksplisit.",
      },
    };
  }

  if (input.action === "archive") {
    const { error } = await supabase
      .from("invitations")
      .update({ lifecycle_stage: "archived" })
      .eq("id", invitationId);
    if (error) return { ok: false, status: 500, error: "Gagal menonaktifkan undangan. Silakan coba kembali." };

    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "archive_invitation",
      entityType: "invitation",
      entityId: invitationId,
      metadata: { username: actor.username, slug: current.slug },
    });

    return {
      ok: true,
      status: 200,
      data: { id: current.id, slug: current.slug, lifecycle_stage: "archived" },
    };
  }

  if (input.action === "discard_working_draft") {
    const { error } = await supabase
      .from("invitations")
      .update({
        working_draft: null,
        working_draft_updated_at: null,
        working_draft_actor_id: null,
      })
      .eq("id", invitationId);
    if (error) return { ok: false, status: 500, error: "Gagal menonaktifkan undangan. Silakan coba kembali." };

    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "discard_working_draft",
      entityType: "invitation",
      entityId: invitationId,
      metadata: { username: actor.username, slug: current.slug },
    });

    return { ok: true, status: 200, data: { id: current.id, discarded: true } };
  }

  if (input.action === "extend_expiry") {
    if (!["3_months", "6_months", "12_months", "lifetime", "custom"].includes(input.planTier)) {
      return { ok: false, status: 400, error: "Paket masa aktif tidak valid." };
    }
    let nextExpiresIso: string | null = null;
    if (input.planTier === "lifetime") {
      nextExpiresIso = null;
    } else if (input.planTier === "custom") {
      if (!input.customExpiresAt || !Number.isFinite(Date.parse(input.customExpiresAt))) {
        return { ok: false, status: 400, error: "Tanggal kedaluwarsa kustom wajib valid." };
      }
      nextExpiresIso = new Date(Date.parse(input.customExpiresAt)).toISOString();
    } else {
      const currentExpMs = current.expires_at ? Date.parse(current.expires_at) : NaN;
      const baseDate =
        Number.isFinite(currentExpMs) && currentExpMs > Date.now()
          ? new Date(currentExpMs)
          : new Date();
      const computed = computeExpiryDate(input.planTier, baseDate);
      nextExpiresIso = computed ? computed.toISOString() : null;
    }

    const { error } = await supabase
      .from("invitations")
      .update({ plan_tier: input.planTier, expires_at: nextExpiresIso })
      .eq("id", invitationId);
    if (error) return { ok: false, status: 500, error: "Gagal menonaktifkan undangan. Silakan coba kembali." };

    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "update_invitation_expiry",
      entityType: "invitation",
      entityId: invitationId,
      metadata: {
        username: actor.username,
        slug: current.slug,
        plan_tier: input.planTier,
        expires_at: nextExpiresIso,
      },
    });

    return {
      ok: true,
      status: 200,
      data: { id: current.id, plan_tier: input.planTier, expires_at: nextExpiresIso },
    };
  }

  if (input.action === "rollback_revision") {
    const { data: rbData, error: rbErr } = await supabase.rpc("rollback_invitation_to_revision", {
      target_invitation_id: invitationId,
      target_revision_number: input.targetRevisionNumber,
      expected_current_revision: input.expectedCurrentRevision,
      rollback_note: input.note ?? "",
    });
    if (rbErr || !rbData) {
      if (rbErr?.code === "40001") {
        return {
          ok: false,
          status: 409,
          error: "Konflik versi saat rollback: Owner lain baru saja memperbarui undangan ini.",
          code: "REVISION_CONFLICT",
        };
      }
      return { ok: false, status: 400, error: "Revisi target tidak ditemukan atau rollback tidak dapat diproses." };
    }
    return { ok: true, status: 200, data: rbData as Record<string, unknown> };
  }

  if (input.action === "rotate_key") {
    if (!input.confirmRotate) {
      return { ok: false, status: 400, error: "Konfirmasi eksplisit diperlukan sebelum merotasi KEY dashboard." };
    }
    const { data: newToken, error: rotErr } = await supabase.rpc("rotate_client_dashboard_token", {
      target_invitation_id: invitationId,
    });
    if (rotErr || !newToken) {
      return { ok: false, status: 500, error: "Gagal merotasi KEY dashboard pelanggan. Silakan coba kembali." };
    }
    return {
      ok: true,
      status: 200,
      data: {
        id: current.id,
        slug: current.slug,
        accessToken: String(newToken),
        rotated: true,
      },
    };
  }

  if (input.action === "save_share_message") {
    const trimmed = input.shareMessageTemplate.trim();
    if (!trimmed || trimmed.length > MAX_SHARE_MESSAGE_LENGTH) {
      return {
        ok: false,
        status: 400,
        error: `Template pesan WhatsApp wajib diisi dan maksimal ${MAX_SHARE_MESSAGE_LENGTH} karakter.`,
      };
    }
    const { error } = await supabase
      .from("invitation_dashboard_access")
      .update({ share_message_template: trimmed })
      .eq("invitation_id", invitationId);
    if (error) return { ok: false, status: 500, error: "Gagal menonaktifkan undangan. Silakan coba kembali." };

    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "update_share_message_template",
      entityType: "invitation",
      entityId: invitationId,
      metadata: { username: actor.username, slug: current.slug },
    });

    return { ok: true, status: 200, data: { id: current.id, saved: true } };
  }

  return { ok: false, status: 400, error: "Aksi tidak dikenali." };
}

export async function scanOrCleanupDraftOrphans(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  options: {
    tenantSlug?: string;
    minAgeMinutes?: number;
    dryRun?: boolean;
    confirmDelete?: boolean;
    listFn?: typeof listPrivateDraftObjects;
    deleteFn?: (key: string, tenantSlug: string) => Promise<void>;
  },
): Promise<
  CmsServiceResult<{
    dryRun: boolean;
    scannedCount: number;
    protectedCount: number;
    orphanCandidates: Array<{ key: string; bytes: number; lastModified: string | null }>;
    deletedKeys: string[];
  }>
> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang dapat memeriksa orphan draft R2." };
  }

  const dryRun = options.dryRun !== false;
  if (!dryRun && !options.confirmDelete) {
    return {
      ok: false,
      status: 400,
      error: "Penghapusan orphan draft memerlukan confirmDelete=true setelah meninjau hasil dry-run.",
    };
  }

  const slugFilter = options.tenantSlug ? normalizeSlugInput(options.tenantSlug) : "";
  if (slugFilter && isPermanentLegacySlug(slugFilter)) {
    return { ok: false, status: 403, error: "Slug pelanggan legacy permanen tidak memiliki draft R2." };
  }

  const prefix = slugFilter ? `drafts/${slugFilter}/` : "drafts/";
  const listFn = options.listFn ?? listPrivateDraftObjects;
  const objects = await listFn(prefix, 500);

  const [{ data: invRows }, { data: revRows }] = await Promise.all([
    supabase.from("invitations").select("*"),
    supabase.from("invitation_revisions").select("revision_number, snapshot"),
  ]);

  const minAgeMs = Math.max(0, options.minAgeMinutes ?? 60) * 60_000;
  const nowMs = Date.now();

  let protectedCount = 0;
  const orphanCandidates: Array<{ key: string; bytes: number; lastModified: string | null }> = [];

  for (const obj of objects) {
    if (!obj.key || !obj.key.startsWith("drafts/")) continue;
    const modMs = obj.lastModified ? Date.parse(obj.lastModified) : nowMs;
    if (Number.isFinite(modMs) && nowMs - modMs < minAgeMs) {
      protectedCount += 1;
      continue;
    }

    let isReferenced = false;
    for (const inv of invRows ?? []) {
      const check = findMediaAssetReferences({
        r2Key: obj.key,
        invitationRow: inv as Record<string, unknown>,
        revisionSnapshots: [],
      });
      if (!check.canDelete) {
        isReferenced = true;
        break;
      }
    }
    if (!isReferenced) {
      const revCheck = findMediaAssetReferences({
        r2Key: obj.key,
        invitationRow: null,
        revisionSnapshots: ((revRows ?? []) as Array<{
          revision_number: number;
          snapshot: Record<string, unknown>;
        }>),
      });
      if (!revCheck.canDelete) isReferenced = true;
    }

    if (isReferenced) {
      protectedCount += 1;
    } else {
      orphanCandidates.push(obj);
    }
  }

  const deletedKeys: string[] = [];
  if (!dryRun && options.confirmDelete) {
    const deleteFn =
      options.deleteFn ??
      (async (key: string, slug: string) => {
        const cfg = getR2ServerConfig();
        await deleteMediaObjectFromBucket(
          {
            bucket: cfg.privateBucketName,
            key,
            requiredPrefix: `drafts/${slug}`,
          },
          cfg,
        );
      });

    for (const cand of orphanCandidates) {
      const parts = cand.key.split("/");
      const slug = parts[1] ?? "";
      if (!slug || isPermanentLegacySlug(slug)) continue;
      await deleteFn(cand.key, slug);
      await supabase
        .from("invitation_media_assets")
        .update({ status: "deleted" })
        .eq("visibility", "private")
        .eq("r2_key", cand.key);
      deletedKeys.push(cand.key);
    }

    await recordAdminAudit(supabase, {
      actorId: actor.id,
      actorRole: actor.role,
      action: "cleanup_orphan_drafts",
      entityType: "media",
      entityId: slugFilter || "all-drafts",
      metadata: {
        username: actor.username,
        deleted_count: deletedKeys.length,
      },
    });
  }

  return {
    ok: true,
    status: 200,
    data: {
      dryRun,
      scannedCount: objects.length,
      protectedCount,
      orphanCandidates,
      deletedKeys,
    },
  };
}

export async function deleteDynamicInvitationDraft(
  supabase: SupabaseClient,
  actor: CmsOwnerActor,
  invitationId: string,
): Promise<CmsServiceResult<{ id: string; slug: string; deleted: true }>> {
  if (actor.role !== "owner") {
    return { ok: false, status: 403, error: "Hanya akun Owner yang dapat menghapus draft undangan." };
  }
  if (!UUID_REGEX.test(invitationId)) {
    return { ok: false, status: 400, error: "ID undangan tidak valid." };
  }

  const { data: current, error: fetchErr } = await supabase
    .from("invitations")
    .select("*")
    .eq("id", invitationId)
    .maybeSingle();

  if (fetchErr || !current) {
    return { ok: false, status: 404, error: "Undangan tidak ditemukan." };
  }
  if (isInvitationRecordLocked(current)) {
    return {
      ok: false,
      status: 403,
      error: "Undangan production lama terproteksi dan tidak dapat dihapus lewat dashboard.",
      code: "LEGACY_LOCKED",
    };
  }
  if (current.is_published || Number(current.current_revision ?? 0) > 0) {
    return {
      ok: false,
      status: 409,
      error:
        "Undangan yang sudah pernah dipublikasikan tidak dapat dihapus permanen. Gunakan fitur Arsipkan agar histori dan media tetap aman.",
      code: "PUBLISHED_CANNOT_DELETE",
    };
  }

  const { error: delErr } = await supabase.from("invitations").delete().eq("id", invitationId);
  if (delErr) {
    return { ok: false, status: 500, error: delErr.message };
  }

  await recordAdminAudit(supabase, {
    actorId: actor.id,
    actorRole: actor.role,
    action: "delete_draft_invitation",
    entityType: "invitation",
    entityId: invitationId,
    metadata: { username: actor.username, slug: current.slug },
  });

  return {
    ok: true,
    status: 200,
    data: { id: current.id, slug: current.slug, deleted: true },
  };
}
