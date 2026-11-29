"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { consumeAdminLoginAttempt, getAdminLoginConfiguration, isAuthCaptchaEnforced, resolveAdminLogin, startAdminSession } from "@/lib/admin-security";
import { recordAdminAudit } from "@/lib/admin-audit";

const loginSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(1).max(256),
  captchaToken: z.string().min(1).max(2048),
});

export async function loginAdmin(formData: FormData) {
  const config = getAdminLoginConfiguration();
  if (!config) redirect("/admin/login?error=unavailable");
  const attempt = await consumeAdminLoginAttempt();
  if (attempt !== "allowed") redirect(`/admin/login?error=${attempt}`);

  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
    captchaToken: formData.get("captchaToken"),
  });
  if (!parsed.success) redirect("/admin/login?error=invalid");
  if (!(await isAuthCaptchaEnforced())) redirect("/admin/login?error=unavailable");
  const { username, password, captchaToken } = parsed.data;
  const identity = await resolveAdminLogin(username);
  if (identity.status === "unavailable") redirect("/admin/login?error=unavailable");

  const supabase = await createClient();
  // Both unknown usernames and wrong passwords follow the provider's CAPTCHA
  // verification and use the same error response (no username enumeration).
  const { data, error } = await supabase.auth.signInWithPassword({
    email: identity.status === "found" ? identity.email : `unknown-admin-${randomUUID()}@example.invalid`,
    password,
    options: { captchaToken },
  });
  if (error || !data.user) redirect("/admin/login?error=invalid");

  const { data: profile } = await supabase
    .from("admin_profiles")
    .select("id, username, role")
    .eq("id", data.user.id)
    .maybeSingle();

  const validRole = profile?.role === "sales" || profile?.role === "owner";
  if (
    identity.status !== "found" ||
    data.user.id !== identity.userId ||
    !profile ||
    !validRole ||
    profile.username.toLowerCase() !== username.toLowerCase()
  ) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/admin/login?error=invalid");
  }

  await startAdminSession(data.user.id);
  await recordAdminAudit(supabase, {
    actorId: data.user.id,
    actorRole: profile.role,
    action: "admin_login",
    entityType: "auth",
    entityId: data.user.id,
    metadata: { username: profile.username },
  });
  redirect("/admin");
}
