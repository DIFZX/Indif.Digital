import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAdminLoginConfiguration, hasFreshAdminSession } from "@/lib/admin-security";
import type { AdminRole } from "@/lib/types";

export type AdminProfile = {
  id: string;
  username: string;
  role: AdminRole;
};

export type AdminSession = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: { id: string; email?: string | null };
  profile: AdminProfile;
};

export function isAdminRole(value: unknown): value is AdminRole {
  return value === "sales" || value === "owner";
}

/**
 * Resolves the live admin session and role directly from `public.admin_profiles`
 * on every server request. Any role promotion or demotion takes effect immediately
 * without locking out valid sessions or keeping stale elevated permissions.
 */
export async function getAdmin(): Promise<AdminSession | null> {
  if (!getAdminLoginConfiguration()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  if (!(await hasFreshAdminSession(user.id))) return null;

  const { data: profile } = await supabase
    .from("admin_profiles")
    .select("id, username, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !isAdminRole(profile.role)) return null;
  return {
    supabase,
    user,
    profile: {
      id: profile.id,
      username: profile.username,
      role: profile.role,
    },
  };
}

/**
 * Allows both `sales` and `owner` accounts (e.g., Katalog Template CMS & shared admin shell).
 */
export async function requireAdmin(): Promise<AdminSession> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/**
 * Server-side Owner-only page guard.
 * - Unauthenticated -> `/admin/login`
 * - Authenticated `sales` -> `/admin/catalog?denied=owner`
 */
export async function requireOwner(): Promise<AdminSession & { profile: AdminProfile & { role: "owner" } }> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.profile.role !== "owner") {
    redirect("/admin/catalog?denied=owner");
  }
  return admin as AdminSession & { profile: AdminProfile & { role: "owner" } };
}

/**
 * Server-side Owner-only guard for API Route Handlers and Server Actions
 * (returns structured authorization status instead of redirect).
 */
export async function getOwnerAdmin(): Promise<
  | { status: "ok"; admin: AdminSession & { profile: AdminProfile & { role: "owner" } } }
  | { status: "unauthenticated" }
  | { status: "forbidden"; role: AdminRole }
> {
  const admin = await getAdmin();
  if (!admin) return { status: "unauthenticated" };
  if (admin.profile.role !== "owner") {
    return { status: "forbidden", role: admin.profile.role };
  }
  return {
    status: "ok",
    admin: admin as AdminSession & { profile: AdminProfile & { role: "owner" } },
  };
}
