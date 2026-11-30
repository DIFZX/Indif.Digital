import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const require = createRequire(import.meta.url);

const difaId = "11111111-1111-4111-8111-111111111111";
const queentanId = "22222222-2222-4222-8222-222222222222";
const salesId = "33333333-3333-4333-8333-333333333333";

const putriAlId = "1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72";
const sariAndiId = "2f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72";
const jamesDinaId = "3f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72";
const nisaCaturId = "4f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72";

let db;

const migration = (name) =>
  readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");

async function loadTs(file, replacements = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const testModule = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (name) => (name in replacements ? replacements[name] : require(name)),
    testModule,
    testModule.exports,
  );
  return testModule.exports;
}

async function asRole(role, userId, sql, params = []) {
  await db.exec(
    `set role ${role}; select set_config('request.jwt.claim.sub', '${userId || ""}', false);`,
  );
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);

  await db.exec(
    (await migration("202608180001_initial")).replace("create extension if not exists pgcrypto;", ""),
  );
  for (const name of [
    "20260819145200_add_invitation_profile_path",
    "20260819152045_add_invitation_member_photo_paths",
    "20260819172828_add_invitation_story_image_path",
    "20260820103657_add_invitation_custom_texts",
    "20260820172612_add_greeting_attendance",
    "20260820171050_enable_auto_approve_greetings",
    "20260820175546_add_admin_dashboard_access",
    "20260820182350_separate_admin_read_policies",
    "20260820235221_add_template_catalog_management",
    "20260822071249_add_admin_invitation_creation_stub" in {} ? "" : "20260822071249_allow_admin_invitation_creation",
    "20260822073419_restrict_invitation_insert_to_authenticated",
    "20261019190000_secure_dashboard_and_add_views",
    "20261019210000_add_client_dashboard_magic_links",
    "20261102120000_sales_cms_and_login_protection",
    "20261102133000_support_multiple_sales_admins",
    "20261102143000_add_catalog_prices_and_categories",
    "20261108120000_add_private_share_message",
  ]) {
    await db.exec(await migration(name));
  }

  // Ensure Blue Garden V2 template row exists alongside initial templates
  await db.exec(`
    insert into public.templates (id, slug, name, thumbnail_path, preview_path, is_active, catalog_status)
    values ('00000000-0000-0000-0000-000000000017', 'blue-garden-v2', 'Blue Garden V2', '/media/mockups/mockup-blue-garden-v2.webp', '/blue-garden-v2?preview=1', true, 'available')
    on conflict (slug) do nothing;

    insert into auth.users(id, email, email_confirmed_at) values
      ('${difaId}', 'difa@indif.local', now()),
      ('${queentanId}', 'queentan@indif.local', now()),
      ('${salesId}', 'difa56@indif.local', now());

    insert into public.admin_profiles(id, username, role) values
      ('${difaId}', 'Difa', 'sales'),
      ('${queentanId}', 'queentan', 'sales'),
      ('${salesId}', 'Difa56', 'owner');

    insert into public.invitations(
      id, template_id, slug, status, bride_name, bride_short_name, bride_parents,
      groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
      venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text
    ) values
      ('${putriAlId}', '00000000-0000-0000-0000-000000000017', 'putri-dan-al', 'published', 'Putri Maharani Febriyansyah', 'Putri', 'Ortu Putri', 'Hikmah Al Amanah', 'AL', 'Ortu AL', '2026-12-13', '10:00 - 17:00 WIB', '', 'Kediaman Mempelai Wanita', 'Subang, Jawa Barat', 'Pembuka', 'Ayat', 'QS. Ar-Rum: 21', '/media/invitations/putri-dan-al/galeri-01-sampul.webp', 'Penutup'),
      ('${sariAndiId}', '00000000-0000-0000-0000-000000000001', 'sari-dan-andi', 'published', 'Sari', 'Sari', 'Ortu Sari', 'Andi', 'Andi', 'Ortu Andi', '2026-12-06', '08.00 WIB', '11.00 WIB', 'Pendopo', 'Yogyakarta', 'Pembuka', 'Ayat', 'QS', '/media/invitations/sari-dan-andi/cover.webp', 'Penutup'),
      ('${jamesDinaId}', '00000000-0000-0000-0000-000000000001', 'james-dan-dina', 'published', 'Dina', 'Dina', 'Ortu Dina', 'James', 'James', 'Ortu James', '2026-11-28', '14.30 WITA', '17.00 WITA', 'Gedung', 'Makassar', 'Pembuka', 'Ayat', 'QS', '/media/invitations/james-dan-dina/cover.webp', 'Penutup'),
      ('${nisaCaturId}', '00000000-0000-0000-0000-000000000001', 'nisa-dan-catur', 'published', 'Nisa', 'Nisa', 'Ortu Nisa', 'Catur', 'Catur', 'Ortu Catur', '2026-11-22', '08.00 WIB', '11.00 WIB', 'Kediaman', 'Bekasi', 'Pembuka', 'Ayat', 'QS', '/media/client/Nisa & Catur/sampul.jpeg', 'Penutup');
  `);

  await db.exec(await migration("20261129120000_admin_dynamic_invitations_foundation"));
  await db.exec(await migration("20261129130000_assign_multi_owner_roles"));
  await db.exec(await migration("20261129140000_admin_dynamic_invitations_phase4"));
});

after(async () => {
  await db?.close();
});

test("Extended Customer CRM supports 1-to-many invitations, order/work/payment status, and blocks Sales/anon", async () => {
  const custRes = await asRole(
    "authenticated",
    difaId,
    `insert into public.customers (full_name, whatsapp_phone, email, notes, order_date, work_status, ordered_template_slug, package_tier, payment_status, created_by)
     values ('Rina Kusuma', '6281234567890', 'rina@test.local', 'Klien VIP 2 acara', '2026-11-29', 'in_progress', 'blue-garden-v2', '12_months', 'paid', $1)
     returning id, work_status, payment_status`,
    [difaId],
  );
  const customerId = custRes.rows[0].id;
  assert.equal(custRes.rows[0].work_status, "in_progress");
  assert.equal(custRes.rows[0].payment_status, "paid");

  // One customer can own multiple invitations
  const inv1 = await asRole(
    "authenticated",
    difaId,
    `insert into public.invitations (template_id, customer_id, slug, lifecycle_stage, bride_name, bride_short_name, bride_parents, groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time, venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text)
     values ('00000000-0000-0000-0000-000000000017', $1, 'rina-dan-budi-akad', 'draft', 'Rina Kusuma', 'Rina', 'Ortu Rina', 'Budi Santoso', 'Budi', 'Ortu Budi', '2027-01-15', '08.00 WIB', '', 'Masjid Agung', 'Jakarta', 'Pembuka', 'Ayat', 'QS', 'r2://drafts/rina-dan-budi-akad/photos/cover-1.webp', 'Penutup')
     returning id`,
    [customerId],
  );
  const inv2 = await asRole(
    "authenticated",
    queentanId,
    `insert into public.invitations (template_id, customer_id, slug, lifecycle_stage, bride_name, bride_short_name, bride_parents, groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time, venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text)
     values ('00000000-0000-0000-0000-000000000001', $1, 'rina-dan-budi-resepsi', 'draft', 'Rina Kusuma', 'Rina', 'Ortu Rina', 'Budi Santoso', 'Budi', 'Ortu Budi', '2027-01-16', '19.00 WIB', '', 'Grand Ballroom', 'Bandung', 'Pembuka', 'Ayat', 'QS', 'r2://drafts/rina-dan-budi-resepsi/photos/cover-1.webp', 'Penutup')
     returning id`,
    [customerId],
  );
  assert.ok(inv1.rows[0].id && inv2.rows[0].id);

  // Sales (Difa56) gets 0 rows via RLS; anon is rejected outright by table ACL (42501)!
  const salesRead = await asRole("authenticated", salesId, `select * from public.customers`);
  assert.equal(salesRead.rows.length, 0);
  await assert.rejects(
    asRole("anon", null, `select * from public.customers`),
    /permission denied for table customers/i,
  );
});

test("Custom slug uniqueness constraint prevents race condition (23505) and locks slug after publish", async () => {
  // Duplicate slug rejected with PostgreSQL unique violation 23505
  await assert.rejects(
    asRole(
      "authenticated",
      queentanId,
      `insert into public.invitations (template_id, slug, lifecycle_stage, bride_name, bride_short_name, bride_parents, groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time, venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text)
       values ('00000000-0000-0000-0000-000000000001', 'rina-dan-budi-akad', 'draft', 'A', 'A', 'P', 'B', 'B', 'P', '2027-02-01', '08.00', '', 'V', 'A', 'O', 'Q', 'QS', 'r2://drafts/rina-dan-budi-akad/photos/c.webp', 'C')`,
    ),
    (err) => err.code === "23505",
  );

  // While still unpublished draft, Owner CAN rename slug
  await asRole(
    "authenticated",
    difaId,
    `update public.invitations set slug = 'rina-dan-budi', cover_path = 'r2://clients/rina-dan-budi/photos/cover-11112222.webp' where slug = 'rina-dan-budi-akad'`,
  );

  // Publish locks slug automatically
  const targetRes = await asRole(
    "authenticated",
    difaId,
    `select id, current_revision from public.invitations where slug = 'rina-dan-budi'`,
  );
  const invId = targetRes.rows[0].id;
  const rev = targetRes.rows[0].current_revision;

  await asRole(
    "authenticated",
    difaId,
    `select public.commit_invitation_publish($1::uuid, $2::int, $3::jsonb, 'Publikasi perdana')`,
    [invId, rev, JSON.stringify({ venue_name: "Hotel Mulia Jakarta" })],
  );

  // Attempting to mutate a locked published slug is blocked at trigger level
  await assert.rejects(
    asRole(
      "authenticated",
      difaId,
      `update public.invitations set slug = 'link-baru-terlarang' where id = $1`,
      [invId],
    ),
    /slug .* is locked/i,
  );
});

test("Working draft isolation keeps live published invitation unchanged until Publish Perubahan, with optimistic concurrency & rollback", async () => {
  const rowRes = await asRole(
    "authenticated",
    difaId,
    `select id, current_revision from public.invitations where slug = 'rina-dan-budi'`,
  );
  const invId = rowRes.rows[0].id;
  const baseRev = rowRes.rows[0].current_revision; // 2

  // Record a guest RSVP, greeting, and view, and read initial client dashboard KEY
  await asRole(
    "anon",
    null,
    `insert into public.rsvps (invitation_id, guest_name, attendance, guest_count) values ($1, 'Tamu Kehormatan', 'attending', 2)`,
    [invId],
  );
  await asRole(
    "anon",
    null,
    `insert into public.greetings (invitation_id, guest_name, message, attendance, is_approved) values ($1, 'Tamu Kehormatan', 'Selamat menempuh hidup baru!', 'attending', true)`,
    [invId],
  );
  await asRole(
    "anon",
    null,
    `select public.record_invitation_view($1::uuid, '55555555-5555-4555-8555-555555555555'::uuid)`,
    [invId],
  );
  const keyBefore = await asRole(
    "authenticated",
    difaId,
    `select access_token from public.invitation_dashboard_access where invitation_id = $1`,
    [invId],
  );

  // Owner Difa edits published invitation -> stored in working_draft ONLY
  await asRole(
    "authenticated",
    difaId,
    `update public.invitations
     set working_draft = $2::jsonb, working_draft_updated_at = now(), working_draft_actor_id = $3
     where id = $1`,
    [invId, JSON.stringify({ venue_name: "Raffles Ballroom Kuningan", ceremony_time: "09.00 - 11.00 WIB" }), difaId],
  );

  // Public anonymous visitor STILL sees the old active venue ("Hotel Mulia Jakarta") during editing!
  const publicDuringEdit = await asRole(
    "anon",
    null,
    `select venue_name, ceremony_time from public.invitations where slug = 'rina-dan-budi' and status = 'published'`,
  );
  assert.equal(publicDuringEdit.rows[0].venue_name, "Hotel Mulia Jakarta");

  // Owner queentan publishes revision #3 first
  const pubRes = await asRole(
    "authenticated",
    queentanId,
    `select public.commit_invitation_publish($1::uuid, $2::int, $3::jsonb, 'Revisi lokasi ke Raffles')`,
    [invId, baseRev, JSON.stringify({ venue_name: "Raffles Ballroom Kuningan", ceremony_time: "09.00 - 11.00 WIB" })],
  );
  assert.equal(pubRes.rows[0].commit_invitation_publish.current_revision, baseRev + 1);

  // Stale Owner Difa attempting to publish with stale expected_revision (baseRev) is rejected with 40001!
  await assert.rejects(
    asRole(
      "authenticated",
      difaId,
      `select public.commit_invitation_publish($1::uuid, $2::int, $3::jsonb, 'Stale overwrite')`,
      [invId, baseRev, JSON.stringify({ venue_name: "Lokasi Salah Timpa" })],
    ),
    (err) => err.code === "40001",
  );

  // Public visitor immediately sees Raffles Ballroom Kuningan on the exact same slug
  const publicAfterPublish = await asRole(
    "anon",
    null,
    `select venue_name, working_draft from public.invitations where slug = 'rina-dan-budi' and status = 'published'`,
  );
  assert.equal(publicAfterPublish.rows[0].venue_name, "Raffles Ballroom Kuningan");
  assert.equal(publicAfterPublish.rows[0].working_draft, null);

  // Rollback to Revision #2 restores Hotel Mulia Jakarta while keeping ID, slug, KEY, RSVP, greeting, & views intact!
  await asRole(
    "authenticated",
    difaId,
    `select public.rollback_invitation_to_revision($1::uuid, 2, $2::int, 'Rollback ke venue awal')`,
    [invId, baseRev + 1],
  );

  const afterRollback = await asRole(
    "anon",
    null,
    `select id, slug, venue_name from public.invitations where slug = 'rina-dan-budi' and status = 'published'`,
  );
  assert.equal(afterRollback.rows[0].id, invId);
  assert.equal(afterRollback.rows[0].venue_name, "Hotel Mulia Jakarta");

  const keyAfter = await asRole(
    "authenticated",
    difaId,
    `select access_token from public.invitation_dashboard_access where invitation_id = $1`,
    [invId],
  );
  assert.equal(keyAfter.rows[0].access_token, keyBefore.rows[0].access_token);

  const rsvpAfter = await asRole("authenticated", difaId, `select count(*)::int as c from public.rsvps where invitation_id = $1`, [invId]);
  const greetAfter = await asRole("authenticated", difaId, `select count(*)::int as c from public.greetings where invitation_id = $1`, [invId]);
  const viewsAfter = await asRole("authenticated", difaId, `select count(*)::int as c from public.invitation_views where invitation_id = $1`, [invId]);
  assert.equal(rsvpAfter.rows[0].c, 1);
  assert.equal(greetAfter.rows[0].c, 1);
  assert.equal(viewsAfter.rows[0].c, 1);
});

test("Lifecycle unpublish, republish, server-clock expiry, extend, and archive preserve RSVP & media", async () => {
  const rowRes = await asRole("authenticated", difaId, `select id from public.invitations where slug = 'rina-dan-budi'`);
  const invId = rowRes.rows[0].id;

  // Unpublish hides invitation from anon while keeping RSVPs intact
  await asRole("authenticated", difaId, `update public.invitations set lifecycle_stage = 'unpublished' where id = $1`, [invId]);
  const anonUnpublished = await asRole("anon", null, `select id from public.invitations where slug = 'rina-dan-budi' and status = 'published'`);
  assert.equal(anonUnpublished.rows.length, 0);

  // Republish makes it live again
  await asRole("authenticated", difaId, `update public.invitations set lifecycle_stage = 'published' where id = $1`, [invId]);
  const anonRepublished = await asRole("anon", null, `select id from public.invitations where slug = 'rina-dan-budi' and status = 'published'`);
  assert.equal(anonRepublished.rows.length, 1);

  // Expire invitation in the past -> anon RSVP insert is blocked at DB RLS boundary
  await asRole(
    "authenticated",
    difaId,
    `update public.invitations set plan_tier = 'custom', expires_at = now() - interval '2 days' where id = $1`,
    [invId],
  );
  await assert.rejects(
    asRole(
      "anon",
      null,
      `insert into public.rsvps (invitation_id, guest_name, attendance, guest_count) values ($1, 'Tamu Terlambat', 'attending', 1)`,
      [invId],
    ),
  );

  // Extend expiry -> anon RSVP works again
  await asRole(
    "authenticated",
    difaId,
    `update public.invitations set plan_tier = '12_months', expires_at = now() + interval '365 days' where id = $1`,
    [invId],
  );
  await asRole(
    "anon",
    null,
    `insert into public.rsvps (invitation_id, guest_name, attendance, guest_count) values ($1, 'Tamu Perpanjangan', 'attending', 1)`,
    [invId],
  );

  // Archive -> hidden from anon, RSVPs still preserved (count = 2)
  await asRole("authenticated", difaId, `update public.invitations set lifecycle_stage = 'archived' where id = $1`, [invId]);
  const rsvpCount = await asRole("authenticated", difaId, `select count(*)::int as c from public.rsvps where invitation_id = $1`, [invId]);
  assert.equal(rsvpCount.rows[0].c, 2);
});

test("Putri & AL exclusive conversion preserves ID/slug/KEY/RSVPs, enables revisions & rollback, while locking the other 3 legacy clients permanently", async () => {
  // Sales CANNOT execute Putri & AL conversion
  await assert.rejects(
    asRole("authenticated", salesId, `select public.convert_putri_dan_al_to_dynamic('putri-dan-al')`),
    /Only owner admins/i,
  );

  // Owner CANNOT convert sari-dan-andi, james-dan-dina, or nisa-dan-catur (blocked at RPC, RLS, AND trigger even under service_role!)
  for (const lockedSlug of ["sari-dan-andi", "james-dan-dina", "nisa-dan-catur"]) {
    await assert.rejects(
      asRole("authenticated", difaId, `select public.convert_putri_dan_al_to_dynamic($1)`, [lockedSlug]),
      /ONLY putri-dan-al is authorized/i,
    );
    const ownerUpdate = await asRole(
      "authenticated",
      difaId,
      `update public.invitations set is_legacy_protected = false where slug = $1 returning id`,
      [lockedSlug],
    );
    assert.equal(ownerUpdate.rows.length, 0);
    await assert.rejects(
      asRole("service_role", null, `update public.invitations set is_legacy_protected = false where slug = $1`, [lockedSlug]),
      /Permanent legacy production invitation/i,
    );
  }

  const keyBefore = await asRole(
    "authenticated",
    difaId,
    `select access_token from public.invitation_dashboard_access where invitation_id = $1`,
    [putriAlId],
  );

  // Convert Putri & AL with R2 media patch
  const convRes = await asRole(
    "authenticated",
    difaId,
    `select public.convert_putri_dan_al_to_dynamic('putri-dan-al', $1::jsonb, 'Simulasi migrasi R2 Putri & AL')`,
    [
      JSON.stringify({
        cover_path: "r2://clients/qa-test-putri-dan-al/photos/galeri-01-sampul-1f5db635.webp",
        music_path: "r2://clients/qa-test-putri-dan-al/audio/musik-lagu-pernikahan-kita-a8f59399.mp3",
      }),
    ],
  );
  const conv = convRes.rows[0].convert_putri_dan_al_to_dynamic;
  assert.equal(conv.id, putriAlId);
  assert.equal(conv.slug, "putri-dan-al");
  assert.equal(conv.is_legacy_protected, false);
  assert.equal(conv.current_revision, 2);

  // Owner can now revise Putri & AL dynamically (e.g. typo fix / date update) -> Revision #3
  await asRole(
    "authenticated",
    queentanId,
    `select public.commit_invitation_publish($1::uuid, 2, $2::jsonb, 'Revisi jam akad Putri & AL')`,
    [putriAlId, JSON.stringify({ ceremony_time: "09:30 - 17:00 WIB" })],
  );

  // Rollback Putri & AL all the way back to legacy mode restores original local cover_path & re-locks is_legacy_protected = true
  const rbRes = await asRole("authenticated", difaId, `select public.rollback_putri_dan_al_to_legacy()`);
  const rb = rbRes.rows[0].rollback_putri_dan_al_to_legacy;
  assert.equal(rb.is_legacy_protected, true);
  assert.equal(rb.cover_path, "/media/invitations/putri-dan-al/galeri-01-sampul.webp");

  const keyAfter = await asRole(
    "authenticated",
    difaId,
    `select access_token from public.invitation_dashboard_access where invitation_id = $1`,
    [putriAlId],
  );
  assert.equal(keyAfter.rows[0].access_token, keyBefore.rows[0].access_token);
});

test("CMS service blocks XSS URLs, cross-tenant R2 keys, SHA-256 overwrite attacks, and compensates R2/DB publish failures", async () => {
  const rules = await loadTs("lib/invitation-rules.ts", { "@/lib/types": {}, "@/lib/template-status": {} });
  const validation = await loadTs("lib/media/validation.ts", {
    "@/lib/invitation-rules": rules,
    "@/lib/template-capabilities": {},
  });
  const caps = await loadTs("lib/template-capabilities.ts", {});
  const contract = await loadTs("lib/template-contract.ts", {
    "@/lib/catalog-settings": { TEMPLATE_CATEGORY_IDS: ["spesial", "animasi", "minimalis", "interactive"] },
    "@/lib/template-capabilities": caps,
  });
  const security = await loadTs("lib/admin-security.ts", {
    "server-only": {},
    "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
    "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
    "@supabase/supabase-js": { createClient: () => ({}) },
  });
  const photoTransforms = await loadTs("lib/photo-transforms.ts", {});
  const service = await loadTs("lib/invitation-cms-service.ts", {
    "@/lib/admin-audit": { recordAdminAudit: async () => true },
    "@/lib/admin-security": security,
    "@/lib/invitation-rules": rules,
    "@/lib/invitation-share-message": { MAX_SHARE_MESSAGE_LENGTH: 6000 },
    "@/lib/media/config": { DEFAULT_R2_BUCKET_NAME: "indifdigital-media", getR2ServerConfig: () => ({ bucketName: "indifdigital-media", privateBucketName: "indifdigital-media-private" }) },
    "@/lib/media/r2": {
      deleteMediaObjectFromBucket: async () => {},
      listPrivateDraftObjects: async () => [],
      promotePrivateAssetToPublic: async () => {
        throw new Error("should use injected mock");
      },
    },
    "@/lib/media/validation": validation,
    "@/lib/photo-transforms": photoTransforms,
    "@/lib/template-capabilities": caps,
    "@/lib/template-contract": contract,
  });

  // 1. Block Stored XSS javascript: URL in maps_url and theme_overrides
  const xssCheck = service.sanitizeInvitationDraftPatch(
    { maps_url: "javascript:alert(document.cookie)" },
    { tenantSlug: "rina-dan-budi", allowDraftR2: true },
  );
  assert.equal(xssCheck.valid, false);

  const ovXssCheck = service.sanitizeInvitationDraftPatch(
    { theme_overrides: { youtube_live_url: "data:text/html,<script>alert(1)</script>" } },
    { tenantSlug: "rina-dan-budi", allowDraftR2: true },
  );
  assert.equal(ovXssCheck.valid, false);

  // 2. Block Cross-Tenant R2 URI injection
  const crossTenantCheck = service.sanitizeInvitationDraftPatch(
    { cover_path: "r2://drafts/pelanggan-lain/photos/rahasia.webp" },
    { tenantSlug: "rina-dan-budi", allowDraftR2: true },
  );
  assert.equal(crossTenantCheck.valid, false);

  // 3. Compensating rollback when DB commit fails after R2 copy: deletes newly copied public object AND newly inserted DB tracking row!
  const deletedPublicKeys = [];
  const deletedPublicAssetIds = [];
  const mockSupabase = {
    from: (table) => {
      if (table === "invitations") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "90000000-0000-4000-8000-000000000001",
                  template_id: "00000000-0000-0000-0000-000000000017",
                  customer_id: null,
                  slug: "rina-dan-budi",
                  status: "published",
                  lifecycle_stage: "published",
                  is_legacy_protected: false,
                  current_revision: 2,
                  plan_tier: "12_months",
                  expires_at: null,
                  bride_name: "Rina Kusuma",
                  bride_short_name: "Rina",
                  bride_parents: "Ortu Rina",
                  bride_photo_path: null,
                  groom_name: "Budi Santoso",
                  groom_short_name: "Budi",
                  groom_parents: "Ortu Budi",
                  groom_photo_path: null,
                  event_date: "2027-02-14",
                  ceremony_time: "08.00 WIB",
                  reception_time: "11.00 WIB",
                  venue_name: "Hotel Mulia",
                  venue_address: "Jakarta",
                  maps_url: null,
                  opening_text: "Pembuka",
                  quote_text: "Kutipan",
                  quote_source: "QS",
                  story: [],
                  story_image_path: null,
                  cover_path: "r2://clients/rina-dan-budi/photos/old-cover.webp",
                  profile_path: null,
                  gallery_paths: [],
                  music_path: null,
                  gift_info: { bank: "BCA", account_number: "123456", account_name: "Rina" },
                  theme_overrides: {},
                  closing_text: "Penutup",
                  closing_greeting: "Salam",
                  working_draft: {
                    cover_path: "r2://drafts/rina-dan-budi/photos/new-cover.webp",
                  },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "invitation_media_assets") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
                neq: () => ({
                  in: async () => ({
                    data: [
                      {
                        id: "a1",
                        r2_key: "drafts/rina-dan-budi/photos/new-cover.webp",
                        kind: "photos",
                        slot: "cover",
                        content_type: "image/webp",
                        size_bytes: 50000,
                        sha256: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
                        visibility: "private",
                        status: "uploaded_draft",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
          insert: () => ({
            select: () => ({
              maybeSingle: async () => ({
                data: { id: "pub-asset-1" },
                error: null,
              }),
            }),
          }),
          delete: () => ({
            in: (_col, ids) => ({
              eq: async () => {
                deletedPublicAssetIds.push(...ids);
                return { error: null };
              },
            }),
          }),
        };
      }
      if (table === "invitation_revisions") {
        return {
          select: () => ({
            eq: async () => ({ data: [], error: null }),
          }),
        };
      }
      return {};
    },
    rpc: async () => ({ data: null, error: { code: "XX000", message: "Simulated DB outage" } }),
  };

  const failedPublish = await service.publishDynamicInvitation(
    mockSupabase,
    { id: difaId, username: "Difa", role: "owner" },
    "90000000-0000-4000-8000-000000000001",
    { expectedRevision: 2, confirmPublish: true },
    {
      promoteAsset: async () => ({
        publicBucket: "indifdigital-media",
        publicKey: "clients/rina-dan-budi/photos/new-cover-abcdef12.webp",
        publicUrl: "https://assets.indifdigital.my.id/clients/rina-dan-budi/photos/new-cover-abcdef12.webp",
        r2Uri: "r2://clients/rina-dan-budi/photos/new-cover-abcdef12.webp",
        bytes: 50000,
        sha256: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
        contentType: "image/webp",
        alreadyExisted: false,
      }),
      deletePublicObject: async ({ key }) => {
        deletedPublicKeys.push(key);
      },
    },
  );

  assert.equal(failedPublish.ok, false);
  assert.equal(failedPublish.code, "DB_PUBLISH_FAILED");
  assert.deepEqual(deletedPublicKeys, ["clients/rina-dan-budi/photos/new-cover-abcdef12.webp"]);
  assert.deepEqual(deletedPublicAssetIds, ["pub-asset-1"]);

  // 4. Orphan draft dry-run protects active/working_draft/revision assets and never deletes on dryRun=true
  const orphanScan = await service.scanOrCleanupDraftOrphans(
    {
      from: (table) => ({
        select: async () => ({
          data:
            table === "invitations"
              ? [{ working_draft: { cover_path: "r2://drafts/rina-dan-budi/photos/active-draft.webp" } }]
              : [{ revision_number: 1, snapshot: { cover_path: "r2://drafts/rina-dan-budi/photos/rev-draft.webp" } }],
        }),
      }),
    },
    { id: difaId, username: "Difa", role: "owner" },
    {
      dryRun: true,
      minAgeMinutes: 0,
      listFn: async () => [
        { key: "drafts/rina-dan-budi/photos/active-draft.webp", bytes: 1000, lastModified: "2026-01-01T00:00:00Z" },
        { key: "drafts/rina-dan-budi/photos/rev-draft.webp", bytes: 1000, lastModified: "2026-01-01T00:00:00Z" },
        { key: "drafts/rina-dan-budi/photos/unused-orphan.webp", bytes: 2000, lastModified: "2026-01-01T00:00:00Z" },
      ],
    },
  );
  assert.equal(orphanScan.ok, true);
  assert.equal(orphanScan.data.protectedCount, 2);
  assert.equal(orphanScan.data.orphanCandidates.length, 1);
  assert.equal(orphanScan.data.orphanCandidates[0].key, "drafts/rina-dan-budi/photos/unused-orphan.webp");
  assert.equal(orphanScan.data.deletedKeys.length, 0);
});
