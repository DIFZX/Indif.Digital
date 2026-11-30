import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminRole } from "@/lib/types";

export type AdminAuditInput = {
  actorId: string;
  actorRole: AdminRole;
  action: string;
  entityType: "auth" | "template" | "customer" | "invitation" | "media" | "dashboard_key" | "rsvp";
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

const SENSITIVE_KEY_PATTERN =
  /(token|password|passwd|secret|access_key|private_key|api_key|service_role|authorization|cookie|credential|signature|petoken|dashboard_key|signedurl|uploadurl)/i;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SENSITIVE_VALUE_PATTERNS = [
  /^Bearer\s+/i,
  /^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./,
  /^pe1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+/i,
  /^sb_secret_/i,
  /X-Amz-Signature=/i,
];

function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (value === null || value === undefined) return value;
  if (typeof value === "boolean" || typeof value === "number") {
    return Number.isFinite(value as number) || typeof value === "boolean" ? value : null;
  }
  if (typeof value === "string") {
    for (const pat of SENSITIVE_VALUE_PATTERNS) {
      if (pat.test(value)) return "[REDACTED]";
    }
    return value.length > 500 ? `${value.slice(0, 500)}...` : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 32).map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = "[REDACTED]";
      } else {
        clean[key] = sanitizeAuditValue(nested, depth + 1);
      }
    }
    return clean;
  }
  return String(value).slice(0, 120);
}

/**
 * Recursively redacts secrets, tokens, passwords, signed URLs, and prototype-pollution
 * keys before persisting any metadata to `public.admin_audit_logs`.
 */
export function sanitizeAuditMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  return sanitizeAuditValue(metadata, 0) as Record<string, unknown>;
}

/**
 * Appends an immutable activity record to `public.admin_audit_logs`.
 * Designed to fail gracefully (never crashing primary user flows) if the Fase 1
 * SQL migration has not yet been applied in a staged environment.
 */
export async function recordAdminAudit(
  supabase: SupabaseClient,
  entry: AdminAuditInput,
): Promise<boolean> {
  try {
    const safeMetadata = sanitizeAuditMetadata(entry.metadata);
    const { error } = await supabase.from("admin_audit_logs").insert({
      actor_id: entry.actorId,
      actor_role: entry.actorRole,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: safeMetadata,
    });
    return !error;
  } catch {
    return false;
  }
}
