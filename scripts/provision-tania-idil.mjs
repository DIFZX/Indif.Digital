import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

nextEnv.loadEnvConfig(process.cwd());

const publish = process.argv.includes("--publish");
const domain = "https://inv.indifdigital.my.id";
const r2PublicBase = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL ||
  process.env.R2_PUBLIC_BASE_URL ||
  "https://assets.indifdigital.my.id"
).replace(/\/+$/, "");
const baseTemplateSlug = "majestic-minang";
const content = JSON.parse(await readFile("data/invitations/tania-dan-idil.json", "utf8"));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(url && key, "Konfigurasi Supabase server belum tersedia di .env.local.");

const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// 1. Collect and verify all public R2 media references (no draft/private signed URLs allowed)
const r2Uris = new Set();
function collectR2Uris(node) {
  if (typeof node === "string") {
    assert.ok(!node.startsWith("r2://drafts/"), `Draft R2 URI tidak boleh masuk production: ${node}`);
    assert.ok(!node.includes("r2.cloudflarestorage.com"), `Signed URL R2 tidak boleh masuk production: ${node}`);
    if (node.startsWith("r2://")) r2Uris.add(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectR2Uris(item);
    return;
  }
  if (node && typeof node === "object") {
    for (const val of Object.values(node)) collectR2Uris(val);
  }
}
collectR2Uris(content);
assert.equal(r2Uris.size, 28, `Expected 28 public R2 media objects, got ${r2Uris.size}`);

for (const uri of r2Uris) {
  const objectKey = uri.slice("r2://".length).replace(/^\/+/, "");
  assert.ok(objectKey.startsWith("clients/tania-dan-idil/"), `Namespace tidak valid: ${uri}`);
  const publicUrl = `${r2PublicBase}/${objectKey}`;
  const res = await fetch(publicUrl, { method: "HEAD" });
  assert.equal(res.status, 200, `Media publik R2 gagal diakses (HTTP ${res.status}): ${publicUrl}`);
}

// 2. Look up existing majestic-minang template ID (keeps custom variant out of public catalog & templates table)
const { data: template, error: templateError } = await client
  .from("templates")
  .select("id, slug")
  .eq("slug", baseTemplateSlug)
  .single();
assert.ok(!templateError && template, `Template ${baseTemplateSlug} tidak tersedia di Supabase.`);
assert.equal(
  content.theme_overrides?.template_variant,
  "majestic-minang-slide",
  "theme_overrides.template_variant wajib bernilai majestic-minang-slide.",
);

// 3. Provision isolated invitation row for Tania & Idil (never touches majestic-minang demo row)
const expected = { ...content, template_id: template.id };
const { data: existing, error: lookupError } = await client
  .from("invitations")
  .select("*")
  .eq("slug", content.slug)
  .maybeSingle();
assert.equal(lookupError, null, "Gagal memeriksa slug undangan.");

let invitation = existing;
if (!existing) {
  const { data: created, error: insertError } = await client
    .from("invitations")
    .insert({ ...expected, status: publish ? "published" : "draft" })
    .select("*")
    .single();
  assert.equal(insertError, null, `Gagal membuat undangan ${content.slug}: ${insertError?.message}`);
  invitation = created;
} else {
  const { data: updated, error: updateError } = await client
    .from("invitations")
    .update({ ...expected, status: publish ? "published" : existing.status })
    .eq("id", existing.id)
    .select("*")
    .single();
  assert.equal(updateError, null, `Gagal memperbarui ${content.slug}: ${updateError?.message}`);
  invitation = updated;
}

assert.ok(invitation?.id, "ID undangan Tania & Idil tidak tersedia.");
assert.notEqual(invitation.slug, baseTemplateSlug, "Slug client tidak boleh menimpa template demo.");

// 4. Verify isolated private dashboard access token
let { data: dashboard } = await client
  .from("invitation_dashboard_access")
  .select("access_token")
  .eq("invitation_id", invitation.id)
  .maybeSingle();

if (!dashboard?.access_token) {
  const { data: createdDash, error: dashError } = await client
    .from("invitation_dashboard_access")
    .insert({ invitation_id: invitation.id })
    .select("access_token")
    .single();
  assert.equal(dashError, null, `Gagal membuat token dashboard: ${dashError?.message}`);
  dashboard = createdDash;
}
assert.ok(dashboard?.access_token, "Token dashboard pribadi tidak tersedia.");

// 5. Confirm strict isolation from majestic-minang demo invitation & its dashboard key
const { data: demoInv } = await client
  .from("invitations")
  .select("id")
  .eq("slug", baseTemplateSlug)
  .maybeSingle();
assert.ok(!demoInv || demoInv.id !== invitation.id, "ID undangan Tania & Idil harus terpisah dari demo majestic-minang.");

const { data: demoDash } = demoInv
  ? await client
      .from("invitation_dashboard_access")
      .select("access_token")
      .eq("invitation_id", demoInv.id)
      .maybeSingle()
  : { data: null };
assert.ok(
  !demoDash?.access_token || demoDash.access_token !== dashboard.access_token,
  "Token dashboard Tania & Idil harus unik dan terpisah dari demo majestic-minang.",
);

const invitationUrl = `${domain}/${content.slug}?to=Tamu%20Undangan`;
const dashboardUrl = `${domain}/${content.slug}/dashboard/access?key=${encodeURIComponent(dashboard.access_token)}`;

const localDir = "scratch/tania-dan-idil";
await mkdir(localDir, { recursive: true });
await writeFile(
  `${localDir}/dashboard-access.txt`,
  `Undangan & Dashboard Pribadi Tania & Idil (Titania Lovena A.Md.I.K & Idil Fitri, SP)\n\nLink Undangan:\n${invitationUrl}\n\nLink Dashboard RSVP Pribadi (Rahasia untuk Pemilik Undangan):\n${dashboardUrl}\n`,
  { mode: 0o600 },
);

console.log(
  JSON.stringify(
    {
      slug: invitation.slug,
      invitationId: invitation.id,
      baseTemplateId: template.id,
      isolatedFromDemo: !demoInv || demoInv.id !== invitation.id,
      isolatedDashboardToken: !demoDash?.access_token || demoDash.access_token !== dashboard.access_token,
      status: invitation.status,
      invitationUrl,
      dashboardAccessSavedTo: `${localDir}/dashboard-access.txt`,
      r2PublicMediaVerified: r2Uris.size,
    },
    null,
    2,
  ),
);
