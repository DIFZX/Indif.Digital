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
    const { error } = await supabase.from("admin_audit_logs").insert({
      actor_id: entry.actorId,
      actor_role: entry.actorRole,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    });
    return !error;
  } catch {
    return false;
  }
}
