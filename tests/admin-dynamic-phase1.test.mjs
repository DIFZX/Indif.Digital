import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const require = createRequire(import.meta.url);
const salesId = "11111111-1111-4111-8111-111111111111";
const ownerId = "22222222-2222-4222-8222-222222222222";
const strangerId = "33333333-3333-4333-8333-333333333333";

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

  // Apply realistic baseline migrations mirroring production schema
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
    "20260822071249_allow_admin_invitation_creation",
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

  // Seed admin users + 4 legacy production client invitations
  await db.exec(`
    insert into auth.users(id, email, email_confirmed_at) values
      ('${salesId}', 'sales@example.invalid', now()),
      ('${ownerId}', 'owner@example.invalid', now()),
      ('${strangerId}', 'stranger@example.invalid', now());
    insert into admin_profiles(id, username, role) values
      ('${salesId}', 'queentan', 'sales'),
      ('${ownerId}', 'Difa56', 'owner');
    insert into templates(slug, name, is_active, catalog_status, category) values
      ('mustard-black', 'Mustard Black', true, 'available', 'minimalis'),
      ('java-vibes', 'Java Vibes', true, 'available', 'spesial'),
      ('blue-garden-v2', 'Blue Garden V2', true, 'available', 'animasi')
    on conflict (slug) do nothing;
    insert into invitations(
      template_id, slug, status, bride_name, bride_short_name, groom_name, groom_short_name,
      event_date, ceremony_time, reception_time, venue_name, venue_address, opening_text, cover_path
    )
    select (select id from templates where slug = t.tpl), t.slug, 'published',
      'Bride', 'Bride', 'Groom', 'Groom', '2026-11-22', '08:00', '11:00', 'Venue', 'Address', 'Opening', '/media/client/sample.webp'
    from (values
      ('mustard-black', 'nisa-dan-catur'),
      ('greeny-flowers', 'james-dan-dina'),
      ('java-vibes', 'sari-dan-andi'),
      ('blue-garden-v2', 'putri-dan-al')
    ) as t(tpl, slug);
  `);

  // Apply Fase 1 foundation migration TWICE to guarantee idempotency
  const phase1Sql = await migration("20261129120000_admin_dynamic_invitations_foundation");
  await db.exec(phase1Sql);
  await db.exec(phase1Sql);
});

after(async () => {
  await db?.close();
});

test("Fase 1 SQL marks all 4 legacy production invitations as hard-locked and preserves existing keys", async () => {
  const rows = (
    await db.query(
      "select slug, is_legacy_protected, plan_tier, expires_at from invitations where slug in ('nisa-dan-catur','james-dan-dina','sari-dan-andi','putri-dan-al') order by slug",
    )
  ).rows;
  assert.equal(rows.length, 4);
  for (const row of rows) {
    assert.equal(row.is_legacy_protected, true, row.slug);
    assert.equal(row.plan_tier, "lifetime", row.slug);
    assert.equal(row.expires_at, null, row.slug);
  }

  // Owner MUST NOT be able to UPDATE or DELETE any legacy protected invitation (RLS filters to 0 rows)
  const updateAttempt = await asRole(
    "authenticated",
    ownerId,
    "update invitations set venue_name = 'Tampered' where slug = 'putri-dan-al' returning id",
  );
  assert.equal(updateAttempt.rows.length, 0);
  const deleteAttempt = await asRole(
    "authenticated",
    ownerId,
    "delete from invitations where slug = 'nisa-dan-catur' returning id",
  );
  assert.equal(deleteAttempt.rows.length, 0);
  assert.equal(
    (await db.query("select venue_name from invitations where slug = 'putri-dan-al'")).rows[0].venue_name,
    "Venue",
  );
  // Even direct service/DB update without explicit app.allow_legacy_migration='on' is blocked by trigger
  await assert.rejects(
    db.query("update invitations set status = 'archived' where slug = 'james-dan-dina'"),
    /Legacy production invitation/,
  );
  await assert.rejects(
    db.query("delete from invitations where slug = 'nisa-dan-catur'"),
    /Legacy production invitation/,
  );
  // Rotating dashboard KEY on legacy invitation MUST be blocked
  const legacyId = (await db.query("select id from invitations where slug = 'sari-dan-andi'")).rows[0].id;
  await assert.rejects(
    asRole("authenticated", ownerId, `select rotate_invitation_dashboard_key('${legacyId}')`),
    /protected/,
  );
});

test("All 6 media path CHECK constraints accept both legacy /media/... and new r2://... while rejecting unsafe paths", async () => {
  const tplId = (await db.query("select id from templates where slug = 'blue-garden-v2'")).rows[0].id;
  const created = await asRole(
    "authenticated",
    ownerId,
    `insert into invitations(
      template_id, slug, status, bride_name, bride_short_name, groom_name, groom_short_name,
      event_date, ceremony_time, reception_time, venue_name, venue_address, opening_text,
      cover_path, profile_path, bride_photo_path, groom_photo_path, story_image_path, music_path, plan_tier
    ) values (
      $1, 'rina-dan-budi', 'draft', 'Rina Putri', 'Rina', 'Budi Santoso', 'Budi',
      '2027-02-14', '08:00 WIB', '11:00 WIB', 'Grand Ballroom', 'Jakarta', 'Dengan hormat...',
      'r2://clients/rina-dan-budi/photos/cover-a1b2c3d4.webp',
      'r2://clients/rina-dan-budi/photos/profile-a1b2c3d4.webp',
      'r2://clients/rina-dan-budi/photos/bride-a1b2c3d4.webp',
      'r2://clients/rina-dan-budi/photos/groom-a1b2c3d4.webp',
      'r2://clients/rina-dan-budi/photos/story-a1b2c3d4.webp',
      'r2://clients/rina-dan-budi/audio/bgm-a1b2c3d4.mp3',
      '12_months'
    ) returning id, slug, status`,
    [tplId],
  );
  assert.equal(created.rows.length, 1);
  assert.equal(created.rows[0].slug, "rina-dan-budi");

  // Unsafe URI or path traversal MUST fail CHECK constraint
  for (const badUri of [
    "https://evil.example/cover.jpg",
    "javascript:alert(1)",
    "r2://clients/rina-dan-budi/../secret.webp",
    "/media/../etc/passwd",
  ]) {
    await assert.rejects(
      asRole(
        "authenticated",
        ownerId,
        "update invitations set cover_path = $1 where slug = 'rina-dan-budi'",
        [badUri],
      ),
      /check constraint/,
      badUri,
    );
  }

  // System reserved slug MUST fail CHECK constraint
  await assert.rejects(
    asRole(
      "authenticated",
      ownerId,
      `insert into invitations(
        template_id, slug, status, bride_name, bride_short_name, groom_name, groom_short_name,
        event_date, ceremony_time, reception_time, venue_name, venue_address, opening_text, cover_path
      ) values ($1, 'admin', 'draft', 'A', 'A', 'B', 'B', '2027-01-01', '08:00', '10:00', 'V', 'A', 'O', 'r2://clients/x/photos/a.webp')`,
      [tplId],
    ),
    /check constraint/,
  );
});

test("RBAC isolates sales vs owner across customers, R2 assets, revisions, storage summary, key rotation, and audit logs", async () => {
  // Owner can create customer & attach invitation
  const customer = (
    await asRole(
      "authenticated",
      ownerId,
      "insert into customers(full_name, whatsapp_phone, notes) values ('Rina Putri', '6281234567890', 'Paket 1 tahun') returning id",
    )
  ).rows[0];
  assert.ok(customer.id);

  // Sales & stranger CANNOT read or insert customers
  assert.equal((await asRole("authenticated", salesId, "select * from customers")).rows.length, 0);
  await assert.rejects(
    asRole(
      "authenticated",
      salesId,
      "insert into customers(full_name, whatsapp_phone) values ('Illegal', '62811111111')",
    ),
    /row-level security/,
  );

  // Two-bucket R2 media asset tracking (private draft vs public published)
  const invId = (await db.query("select id from invitations where slug = 'rina-dan-budi'")).rows[0].id;
  await asRole(
    "authenticated",
    ownerId,
    `insert into invitation_media_assets(
      invitation_id, slot, kind, visibility, r2_bucket, r2_key, content_type, size_bytes, status, uploaded_by
    ) values
      ($1, 'cover', 'photos', 'private', 'indifdigital-media-private', 'drafts/rina-dan-budi/photos/cover-1111aaaa.webp', 'image/webp', 150000, 'draft', $2),
      ($1, 'cover', 'photos', 'public', 'indifdigital-media', 'clients/rina-dan-budi/photos/cover-1111aaaa.webp', 'image/webp', 150000, 'published', $2)`,
    [invId, ownerId],
  );

  // Mismatched bucket/visibility MUST fail constraint (cannot put private draft in public bucket!)
  await assert.rejects(
    asRole(
      "authenticated",
      ownerId,
      `insert into invitation_media_assets(
        invitation_id, slot, kind, visibility, r2_bucket, r2_key, content_type, size_bytes, status
      ) values ($1, 'music', 'audio', 'private', 'indifdigital-media', 'drafts/rina-dan-budi/audio/a.mp3', 'audio/mpeg', 100000, 'draft')`,
      [invId],
    ),
    /check constraint/,
  );

  // Owner can view R2 storage summary; sales CANNOT
  const summary = (await asRole("authenticated", ownerId, "select * from get_r2_storage_summary()")).rows;
  assert.equal(summary.length, 2);
  await assert.rejects(
    asRole("authenticated", salesId, "select * from get_r2_storage_summary()"),
    /Only owner admins/,
  );

  // Owner can rotate dashboard key on non-legacy invitation & audit log records it
  const oldKey = (
    await db.query("select access_token from invitation_dashboard_access where invitation_id = $1", [invId])
  ).rows[0].access_token;
  const newKey = (
    await asRole("authenticated", ownerId, `select rotate_invitation_dashboard_key('${invId}') as key`)
  ).rows[0].key;
  assert.notEqual(newKey, oldKey);

  // Sales CANNOT rotate key or read audit logs
  await assert.rejects(
    asRole("authenticated", salesId, `select rotate_invitation_dashboard_key('${invId}')`),
    /Only owner admins/,
  );
  assert.equal((await asRole("authenticated", salesId, "select * from admin_audit_logs")).rows.length, 0);

  // Audit logs are append-only: owner can read, CANNOT update or delete
  const logs = (await asRole("authenticated", ownerId, "select action, entity_type from admin_audit_logs")).rows;
  assert.ok(logs.some((l) => l.action === "rotate_dashboard_key"));
  await assert.rejects(
    asRole("authenticated", ownerId, "delete from admin_audit_logs"),
    /permission denied/,
  );
});

test("resolve_admin_login supports both sales and owner without replacing legacy auth", async () => {
  const ownerRow = (
    await asRole("service_role", null, "select user_id, role from resolve_admin_login('difa56')")
  ).rows[0];
  assert.equal(ownerRow.user_id, ownerId);
  assert.equal(ownerRow.role, "owner");

  const salesRow = (
    await asRole("service_role", null, "select user_id, role from resolve_admin_login('QUEENTAN')")
  ).rows[0];
  assert.equal(salesRow.user_id, salesId);
  assert.equal(salesRow.role, "sales");

  // Still service_role only
  await assert.rejects(
    asRole("authenticated", ownerId, "select * from resolve_admin_login('difa56')"),
    /permission denied/,
  );

  // Legacy resolve_sales_admin_login still returns sales only
  assert.equal(
    (await asRole("service_role", null, "select * from resolve_sales_admin_login('queentan')")).rows.length,
    1,
  );
  assert.equal(
    (await asRole("service_role", null, "select * from resolve_sales_admin_login('difa56')")).rows.length,
    0,
  );
});

test("Maintenance mode and catalog deactivation NEVER break published client invitations", async () => {
  await asRole(
    "authenticated",
    salesId,
    "update templates set catalog_status = 'maintenance', is_active = false where slug = 'blue-garden-v2'",
  );

  // Public storefront catalog query (is_active = true) hides it from new orders
  assert.equal(
    (await asRole("anon", null, "select slug from templates where slug = 'blue-garden-v2' and is_active")).rows
      .length,
    0,
  );

  // Published client invitation (putri-dan-al) STILL reads template join cleanly as anon
  const clientView = (
    await asRole(
      "anon",
      null,
      "select i.slug, t.slug as tpl, t.catalog_status from invitations i join templates t on t.id = i.template_id where i.slug = 'putri-dan-al' and i.status = 'published'",
    )
  ).rows;
  assert.equal(clientView.length, 1);
  assert.equal(clientView[0].tpl, "blue-garden-v2");
  assert.equal(clientView[0].catalog_status, "maintenance");
});

test("Expired invitations block new RSVPs, greetings, and views while active/lifetime invitations keep working", async () => {
  const invId = (await db.query("select id from invitations where slug = 'rina-dan-budi'")).rows[0].id;
  await asRole(
    "authenticated",
    ownerId,
    "update invitations set status = 'published', expires_at = now() - interval '1 day' where id = $1",
    [invId],
  );

  await assert.rejects(
    asRole(
      "anon",
      null,
      `insert into rsvps(invitation_id, guest_name, attendance, guest_count) values ('${invId}', 'Late Guest', 'attending', 1)`,
    ),
    /row-level security/,
  );
  await assert.rejects(
    asRole(
      "anon",
      null,
      `insert into greetings(invitation_id, guest_name, message, is_approved) values ('${invId}', 'Late Guest', 'Selamat', true)`,
    ),
    /row-level security/,
  );

  // Expired invitation also ignores record_invitation_view
  await asRole(
    "anon",
    null,
    `select record_invitation_view('${invId}', '99999999-9999-4999-8999-999999999991')`,
  );
  assert.equal(
    (await db.query("select count(*)::int as c from invitation_views where invitation_id = $1", [invId])).rows[0].c,
    0,
  );

  // Extend expiry -> RSVPs and views work immediately without deployment
  await asRole(
    "authenticated",
    ownerId,
    "update invitations set expires_at = now() + interval '30 days' where id = $1",
    [invId],
  );
  await asRole(
    "anon",
    null,
    `insert into rsvps(invitation_id, guest_name, attendance, guest_count) values ('${invId}', 'Active Guest', 'attending', 2)`,
  );
  assert.equal(
    (await db.query("select count(*)::int as c from rsvps where invitation_id = $1", [invId])).rows[0].c,
    1,
  );
  await asRole(
    "anon",
    null,
    `select record_invitation_view('${invId}', '99999999-9999-4999-8999-999999999991')`,
  );
  assert.equal(
    (await db.query("select count(*)::int as c from invitation_views where invitation_id = $1", [invId])).rows[0].c,
    1,
  );

  // Draft preview token verification works when valid and rejects expired tokens
  const token = "77777777-7777-4777-8777-777777777777";
  await asRole(
    "authenticated",
    ownerId,
    "update invitations set status = 'draft', preview_token = $1, preview_token_expires_at = now() + interval '2 days' where id = $2",
    [token, invId],
  );
  assert.equal(
    (await asRole("anon", null, `select verify_invitation_preview_token('rina-dan-budi', '${token}') as ok`)).rows[0].ok,
    true,
  );
  await asRole(
    "authenticated",
    ownerId,
    "update invitations set preview_token_expires_at = now() - interval '1 hour' where id = $1",
    [invId],
  );
  assert.equal(
    (await asRole("anon", null, `select verify_invitation_preview_token('rina-dan-budi', '${token}') as ok`)).rows[0].ok,
    false,
  );
});

test("Template Capability Registry covers all 20 templates with distinct adaptive structures", async () => {
  const caps = await loadTs("lib/template-capabilities.ts", { "@/lib/catalog-settings": {} });
  assert.equal(caps.REGISTERED_TEMPLATE_SLUGS.length, 20);

  // Royale Bugis is r2-native cultural special with opening video, Bugis music, dual venues, multi-bank & shipping gift
  const rb = caps.getTemplateCapabilities("royale-bugis");
  assert.equal(rb.category, "spesial");
  assert.equal(rb.engineFamily, "cultural-special");
  assert.equal(rb.mediaSlots.openingVideo.supported, true);
  assert.ok(String(rb.mediaSlots.openingVideo.defaultPath).startsWith("r2://templates/royale-bugis/"));
  assert.ok(String(rb.mediaSlots.music.defaultPath).startsWith("r2://templates/royale-bugis/"));
  assert.equal(rb.features.dualEventVenues, true);
  assert.equal(rb.features.multiBankAccounts, true);
  assert.equal(rb.features.shippingGiftAddress, true);

  // Ivory Mosque is r2-native Islamic luxury special with opening video, dual venues, coupleOrderSwitch, multi-bank & shipping gift
  const im = caps.getTemplateCapabilities("ivory-mosque");
  assert.equal(im.category, "spesial");
  assert.equal(im.engineFamily, "cultural-special");
  assert.equal(im.mediaSlots.openingVideo.supported, true);
  assert.ok(String(im.mediaSlots.openingVideo.defaultPath).startsWith("r2://templates/ivory-mosque/"));
  assert.ok(String(im.mediaSlots.music.defaultPath).startsWith("r2://templates/ivory-mosque/"));
  assert.equal(im.features.dualEventVenues, true);
  assert.equal(im.features.coupleOrderSwitch, true);
  assert.equal(im.features.multiBankAccounts, true);
  assert.equal(im.features.shippingGiftAddress, true);

  // Ivory Mosque (Tanpa Foto) omits gallery and uses transparent avatars with opening video & Arabic nasheed
  const imnf = caps.getTemplateCapabilities("ivory-mosque-tanpa-foto");
  assert.equal(imnf.category, "spesial");
  assert.equal(imnf.sections.gallery, false);
  assert.equal(imnf.mediaSlots.gallery.enabled, false);
  assert.equal(imnf.mediaSlots.openingVideo.supported, true);
  assert.ok(String(imnf.mediaSlots.music.defaultPath).startsWith("r2://templates/ivory-mosque/"));

  // Pixel template has interactive world and omits profile_path, story_image, opening_video
  const pixel = caps.getTemplateCapabilities("adventure-wedding-pixel");
  assert.equal(pixel.features.interactivePixelWorld, true);
  assert.equal(pixel.mediaSlots.profile, false);
  assert.equal(pixel.mediaSlots.storyImage, false);
  assert.equal(pixel.mediaSlots.openingVideo.supported, false);

  // Blue Garden V2 supports opening video, focal positions, hide cover photo, multi-bank
  const bgv2 = caps.getTemplateCapabilities("blue-garden-v2");
  assert.equal(bgv2.mediaSlots.openingVideo.supported, true);
  assert.equal(bgv2.features.photoFocalPositions, true);
  assert.equal(bgv2.features.hideCoverPhotoOption, true);
  assert.equal(bgv2.mediaSlots.profile, false);

  // Mustard Black supports live streaming & portrait-grid gallery
  const mb = caps.getTemplateCapabilities("mustard-black");
  assert.equal(mb.sections.liveStream, true);
  assert.equal(mb.features.multiBankAccounts, true);

  // Greeny Flowers supports dual venues & vendor list
  const gf = caps.getTemplateCapabilities("greeny-flowers");
  assert.equal(gf.features.dualEventVenues, true);
  assert.equal(gf.sections.vendors, true);
});

test("Invitation business rules enforce reserved slugs, R2 URIs, expiry states, and maintenance isolation", async () => {
  const rules = await loadTs("lib/invitation-rules.ts", { "@/lib/types": {}, "@/lib/template-status": {} });

  assert.equal(rules.validateNewInvitationSlug("rina-dan-budi").valid, true);
  assert.equal(rules.validateNewInvitationSlug("admin").valid, false);
  assert.equal(rules.validateNewInvitationSlug("blue-garden-v2").valid, false);
  assert.equal(rules.validateNewInvitationSlug("royale-bugis").valid, false);
  assert.equal(rules.validateNewInvitationSlug("ivory-mosque").valid, false);
  assert.equal(rules.validateNewInvitationSlug("ivory-mosque-tanpa-foto").valid, false);
  assert.equal(rules.validateNewInvitationSlug("putri-dan-al").valid, false);
  assert.equal(rules.validateNewInvitationSlug("Rina & Budi").valid, false);

  assert.equal(rules.validateMediaUri("r2://clients/rina-dan-budi/photos/cover-1234abcd.webp").valid, true);
  assert.equal(rules.validateMediaUri("r2://clients/rina/photos/icon.svg").valid, false);
  assert.equal(rules.validateMediaUri("/media/client/x.jpg").valid, false);
  assert.equal(rules.validateMediaUri("/media/client/x.jpg", { allowLocal: true }).valid, true);

  assert.equal(rules.canOrderTemplate({ is_active: true, catalog_status: "available" }), true);
  assert.equal(rules.canOrderTemplate({ is_active: true, catalog_status: "maintenance" }), false);
  assert.equal(
    rules.canPublicVisitInvitation({ status: "published", expires_at: null }).allowed,
    true,
  );
  assert.equal(
    rules.canPublicVisitInvitation({ status: "published", expires_at: "2020-01-01T00:00:00Z" }).reason,
    "expired",
  );
});
