import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { adminCookieOptions } from "@/lib/supabase/admin-cookie-options";

export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
const SESSION_BOUNDARY_COOKIE = "indif-sales-session";

// In-process burst rate limiter for authenticated admin API endpoints.
// Complements DB-backed login rate limiting (`consume_admin_login_attempt`).
const adminRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function consumeAdminActionRateLimit(
  bucketKey: string,
  limit = 60,
  windowMs = 60_000,
): { allowed: true; remaining: number } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  if (adminRateBuckets.size > 2000) {
    for (const [k, entry] of adminRateBuckets.entries()) {
      if (entry.resetAt <= now) adminRateBuckets.delete(k);
    }
  }
  const existing = adminRateBuckets.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    adminRateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, limit - 1) };
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - existing.count) };
}

export function resetAdminActionRateLimitsForTests() {
  adminRateBuckets.clear();
}

/**
 * Verifies same-origin browser metadata (`Sec-Fetch-Site` + `Origin` vs `Host`)
 * on Admin API endpoints to defend against CSRF across both modern and legacy browsers.
 */
export function verifySameOriginAdminRequest(
  request: Request,
): { ok: true } | { ok: false; reason: string } {
  const fetchSite = (request.headers.get("sec-fetch-site") ?? "").trim().toLowerCase();
  const isMutating = !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());

  if (fetchSite === "cross-site") {
    return { ok: false, reason: "Permintaan lintas situs ditolak." };
  }
  if (isMutating && fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return { ok: false, reason: "Permintaan mutasi lintas origin ditolak." };
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    let originHost = "";
    try {
      originHost = new URL(originHeader).host.toLowerCase();
    } catch {
      return { ok: false, reason: "Header Origin tidak valid." };
    }

    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
    const hostHeader = request.headers.get("host")?.trim().toLowerCase();
    let requestUrlHost = "";
    try {
      requestUrlHost = new URL(request.url).host.toLowerCase();
    } catch {
      // ignore
    }

    const expectedHosts = new Set([forwardedHost, hostHeader, requestUrlHost].filter(Boolean));
    if (expectedHosts.size > 0 && !expectedHosts.has(originHost)) {
      return { ok: false, reason: "Origin permintaan tidak cocok dengan host server." };
    }
  }

  return { ok: true };
}

/**
 * Sanitizes unexpected backend/SDK/Postgres errors so internal credentials,
 * bucket URLs, SQL constraints, or stack details are never exposed to API callers.
 */
export function sanitizeServerErrorMessage(err: unknown, fallbackMessage: string): string {
  if (!(err instanceof Error)) return fallbackMessage;
  const msg = err.message.trim();
  if (!msg) return fallbackMessage;

  const sensitivePattern =
    /(r2\.cloudflarestorage\.com|supabase\.co|postgresql|pg_|pgrst|sqlstate|relation "|column "|constraint "|violates |accesskey|accessdenied|secret|sb_secret_|x-amz-signature|credential|econnrefused|econnreset|enotfound|etimedout|socket hang up|s3service|aws|stack)/i;
  if (sensitivePattern.test(msg)) {
    return fallbackMessage;
  }

  // Only allow short, clean Indonesian domain validation messages from our own modules
  if (msg.length <= 240 && /^[A-Za-z0-9\s.,:()'"/?!&%+-]+$/.test(msg)) {
    return msg;
  }
  return fallbackMessage;
}

export async function startAdminSession(userId: string) {
  const config = getAdminLoginConfiguration();
  if (!config) throw new Error("Admin login is not configured");
  const startedAt = String(Date.now());
  const signature = createHmac("sha256", config.secretKey).update(`${userId}:${startedAt}`).digest("hex");
  const { name: _name, ...options } = adminCookieOptions;
  (await cookies()).set(SESSION_BOUNDARY_COOKIE, `${startedAt}.${signature}`, options);
}

export async function hasFreshAdminSession(userId: string) {
  const config = getAdminLoginConfiguration();
  if (!config) return false;
  const value = (await cookies()).get(SESSION_BOUNDARY_COOKIE)?.value ?? "";
  const parts = /^(\d{13})\.([a-f0-9]{64})$/.exec(value);
  if (!parts) return false;
  const age = Date.now() - Number(parts[1]);
  if (age < 0 || age >= ADMIN_SESSION_SECONDS * 1_000) return false;
  const expected = createHmac("sha256", config.secretKey).update(`${userId}:${parts[1]}`).digest();
  return timingSafeEqual(expected, Buffer.from(parts[2], "hex"));
}

export async function clearAdminSession() {
  (await cookies()).set(SESSION_BOUNDARY_COOKIE, "", {
    path: "/admin",
    maxAge: 0,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
  });
}

export function isSandboxOrTestCredentialConfig(params: {
  url: string;
  anonKey: string;
  secretKey: string;
  siteKey: string;
}): boolean {
  if (/^[123]x0{20}/.test(params.siteKey)) return true;
  if (/^(sandbox-|unit-test-|dummy-|test-)/i.test(params.anonKey)) return true;
  if (/^(sandbox-|unit-test-|dummy-|test-)/i.test(params.secretKey)) return true;
  try {
    const parsed = new URL(params.url);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "0.0.0.0" ||
      parsed.hostname.endsWith(".local")
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function getAdminLoginConfiguration() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!url || !anonKey || !secretKey || !siteKey) return null;
  // Cloudflare test widgets and sandbox/localhost test credentials must never be usable in production.
  if (process.env.NODE_ENV === "production" && isSandboxOrTestCredentialConfig({ url, anonKey, secretKey, siteKey })) {
    return null;
  }
  return { url, anonKey, secretKey, siteKey };
}

function createAdminServiceClient(config: NonNullable<ReturnType<typeof getAdminLoginConfiguration>>) {
  return createClient(config.url, config.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(8_000), cache: "no-store" }) },
  });
}

type AdminLoginIdentity =
  | { status: "found"; userId: string; email: string; role: "sales" | "owner" }
  | { status: "not-found" | "unavailable" };

export async function resolveAdminLogin(username: string): Promise<AdminLoginIdentity> {
  const config = getAdminLoginConfiguration();
  if (!config) return { status: "unavailable" };
  const service = createAdminServiceClient(config);

  try {
    const { data, error } = await service.rpc("resolve_admin_login", { login_username: username });
    if (!error && Array.isArray(data)) {
      if (data.length > 1) return { status: "unavailable" };
      if (data.length === 0) return { status: "not-found" };
      const row = data[0];
      if (
        typeof row.user_id !== "string" ||
        typeof row.email !== "string" ||
        (row.role !== "sales" && row.role !== "owner")
      ) {
        return { status: "unavailable" };
      }
      return { status: "found", userId: row.user_id, email: row.email, role: row.role };
    }

    // Graceful fallback before Fase 1 SQL migration is applied so existing admins are never locked out.
    const isMissingFunction =
      error?.code === "42883" ||
      error?.code === "PGRST202" ||
      /resolve_admin_login/i.test(error?.message ?? "");
    if (!isMissingFunction) return { status: "unavailable" };

    const legacy = await service.rpc("resolve_sales_admin_login", { login_username: username });
    if (legacy.error || !Array.isArray(legacy.data) || legacy.data.length > 1) {
      return { status: "unavailable" };
    }
    if (legacy.data.length === 0) return { status: "not-found" };
    if (typeof legacy.data[0].user_id !== "string" || typeof legacy.data[0].email !== "string") {
      return { status: "unavailable" };
    }
    return {
      status: "found",
      userId: legacy.data[0].user_id,
      email: legacy.data[0].email,
      role: "sales",
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function consumeAdminLoginAttempt() {
  const config = getAdminLoginConfiguration();
  if (!config) return "unavailable" as const;

  const requestHeaders = await headers();
  // Vercel overwrites this header. Never trust client-supplied X-Forwarded-For.
  const forwarded = process.env.VERCEL === "1" ? requestHeaders.get("x-vercel-forwarded-for")?.trim() : null;
  const ip = forwarded && isIP(forwarded) ? forwarded : "shared-untrusted-network";
  const ipHash = createHmac("sha256", config.secretKey).update(ip).digest("hex");
  const service = createAdminServiceClient(config);

  try {
    const { data, error } = await service.rpc("consume_admin_login_attempt", { ip_hash: ipHash });
    if (error || typeof data !== "boolean") return "unavailable" as const;
    return data ? "allowed" as const : "rate-limited" as const;
  } catch {
    return "unavailable" as const;
  }
}

export async function isAuthCaptchaEnforced() {
  const config = getAdminLoginConfiguration();
  if (!config) return false;
  // Fail closed if CAPTCHA was accidentally disabled in Supabase. No real
  // account or password is used, and the probe never creates a session.
  const probe = createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(8_000), cache: "no-store" }) },
  });
  try {
    const { error } = await probe.auth.signInWithPassword({
      email: `captcha-probe-${randomUUID()}@example.invalid`,
      password: randomUUID(),
      options: { captchaToken: "invalid-admin-captcha-probe" },
    });
    return error?.code === "captcha_failed";
  } catch {
    return false;
  }
}
