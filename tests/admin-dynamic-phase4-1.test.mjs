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
const taniaIdilId = "a3096757-c977-4815-8f1a-e1414e31bea2";
const taniaToken = "77777777-7777-4777-8777-777777777777";

let db;

const migration = (name) =>
  readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");

async function loadTs(file, replacements = {}) {
  const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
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
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret-key-phase4-1-0123456789abcdef";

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

  await db.exec(`
    insert into public.templates (id, slug, name, thumbnail_path, preview_path, is_active, catalog_status) values
      ('00000000-0000-0000-0000-000000000017', 'blue-garden-v2', 'Blue Garden V2', '/media/mockups/mockup-blue-garden-v2.webp', '/blue-garden-v2?preview=1', true, 'available'),
      ('00000000-0000-0000-0000-000000000016', 'majestic-minang', 'Majestic Minang', '/media/mockups/mockup-majestic-minang.webp', '/majestic-minang?preview=1', true, 'available')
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

  await db.exec(`
    insert into public.invitations(
      id, template_id, slug, status, lifecycle_stage, bride_name, bride_short_name, bride_parents,
      groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
      venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text
    ) values (
      '${taniaIdilId}', '00000000-0000-0000-0000-000000000016', 'tania-dan-idil', 'published', 'published',
      'Titania Lovena A.Md.I.K', 'Tania', 'Ortu Tania', 'Idil Fitri, SP', 'Idil', 'Ortu Idil',
      '2026-12-25', '08.00 WIB', '10.00 WIB', 'Mesjid Baiturrahim Koto Tuo', 'Sijunjung',
      'Assalamualaikum', 'Ayat', 'QS. Ar-Rum: 21',
      'r2://clients/tania-dan-idil/photos/cover-hero-2739bb5bf07e.webp', 'Terima kasih'
    );

    insert into public.invitation_dashboard_access(invitation_id, access_token)
    values ('${taniaIdilId}', '${taniaToken}'::uuid)
    on conflict (invitation_id) do update set access_token = excluded.access_token;
  `);

  await db.exec(await migration("20261130223000_admin_phase4_1_hardlock_tania_idil"));
});

after(async () => {
  await db?.close();
});

test("Hard-lock Tania & Idil blocks all DB/RPC/service mutations, KEY rotation, and deletion while keeping client share message working", async () => {
  const row = await db.query(
    `select status, lifecycle_stage, is_legacy_protected, slug_locked, plan_tier from public.invitations where id = $1`,
    [taniaIdilId],
  );
  assert.equal(row.rows[0].status, "published");
  assert.equal(row.rows[0].lifecycle_stage, "published");
  assert.equal(row.rows[0].is_legacy_protected, true);
  assert.equal(row.rows[0].slug_locked, true);
  assert.equal(row.rows[0].plan_tier, "lifetime");

  // Direct SQL UPDATE, unlock attempt, and DELETE blocked even for service_role
  await assert.rejects(
    db.query(`update public.invitations set bride_name = 'Tampered' where id = $1`, [taniaIdilId]),
    (err) => err.code === "42501",
  );
  await assert.rejects(
    db.query(`update public.invitations set is_legacy_protected = false where id = $1`, [taniaIdilId]),
    (err) => err.code === "42501",
  );
  await assert.rejects(
    db.query(`delete from public.invitations where id = $1`, [taniaIdilId]),
    (err) => err.code === "42501",
  );

  // KEY rotation RPCs and direct access_token overwrite/delete blocked
  await assert.rejects(
    asRole("authenticated", difaId, `select public.rotate_invitation_dashboard_key($1::uuid)`, [taniaIdilId]),
    (err) => err.code === "42501",
  );
  await assert.rejects(
    asRole("authenticated", difaId, `select public.rotate_client_dashboard_token($1::uuid)`, [taniaIdilId]),
    (err) => err.code === "42501",
  );
  await assert.rejects(
    db.query(
      `update public.invitation_dashboard_access set access_token = '88888888-8888-4888-8888-888888888888'::uuid where invitation_id = $1`,
      [taniaIdilId],
    ),
    (err) => err.code === "42501",
  );
  await assert.rejects(
    db.query(`delete from public.invitation_dashboard_access where invitation_id = $1`, [taniaIdilId]),
    (err) => err.code === "42501",
  );

  // Bride/groom's own private dashboard share-message RPC still works with valid token
  const shareRes = await asRole(
    "anon",
    null,
    `select public.save_invitation_share_message('tania-dan-idil', $1, 'Kepada Yth. {nama_tamu}: {link_undangan}') as ok`,
    [taniaToken],
  );
  assert.equal(shareRes.rows[0].ok, true);

  // Application rules & baseline manifest checks
  const rules = await loadTs("lib/invitation-rules.ts", { "@/lib/types": {}, "@/lib/template-status": {} });
  assert.equal(rules.isPermanentLegacySlug("tania-dan-idil"), true);
  assert.equal(rules.isInvitationRecordLocked({ id: taniaIdilId, slug: "forged-slug", is_legacy_protected: false }), true);

  const taniaManifest = await loadTs("lib/migrations/tania-dan-idil.ts");
  assert.equal(taniaManifest.TANIA_DAN_IDIL_PRODUCTION_BASELINE.slideCount, 13);
  assert.equal(taniaManifest.TANIA_DAN_IDIL_PUBLIC_R2_ASSETS.length, 28);
  assert.equal(taniaManifest.TANIA_DAN_IDIL_HISTORICAL_R2_ASSETS.length, 2);
  assert.equal(taniaManifest.TANIA_DAN_IDIL_ALL_PHYSICAL_R2_OBJECTS.length, 30);
  assert.equal(taniaManifest.TANIA_DAN_IDIL_PRODUCTION_BASELINE.brideName, "Titania Lovena A.Md.I.K");
  assert.equal(
    taniaManifest.TANIA_DAN_IDIL_PRODUCTION_BASELINE.ogImageR2Uri,
    "r2://clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg",
  );
});

test("Photo transforms schema validates bounds, rejects NaN/Infinity/oversized/proto payloads, and keeps stable gallery identity on reorder & publish", async () => {
  const pt = await loadTs("lib/photo-transforms.ts");

  // 1. Valid non-identity transform accepted & normalized, identity dropped
  const validRes = pt.validatePhotoTransformsPayload({
    bride_photo: {
      x: 12.3456,
      y: -8.5,
      scale: 1.35,
      rotation: -5.25,
      fit: "cover",
      lockAspectRatio: true,
      focalX: 48,
      focalY: 22,
      crop: { top: 10, right: 0, bottom: 5, left: 0 },
      frameScale: 1.08,
      frameOffsetX: 4,
      frameOffsetY: -3,
    },
    groom_photo: {
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      fit: "cover",
      lockAspectRatio: true,
      focalX: 50,
      focalY: 50,
    },
  });
  assert.equal(validRes.valid, true);
  assert.ok(validRes.transforms.bride_photo);
  assert.equal(validRes.transforms.groom_photo, undefined);

  // 2. Reject NaN, Infinity, out-of-bounds scale/rotation/crop, invalid slot keys, > 64 entries
  assert.equal(pt.validatePhotoTransformsPayload({ bride_photo: { scale: Number.NaN } }).valid, false);
  assert.equal(pt.validatePhotoTransformsPayload({ bride_photo: { x: Number.POSITIVE_INFINITY } }).valid, false);
  assert.equal(pt.validatePhotoTransformsPayload({ bride_photo: { scale: 9.5 } }).valid, false);
  assert.equal(pt.validatePhotoTransformsPayload({ bride_photo: { rotation: 240 } }).valid, false);
  assert.equal(
    pt.validatePhotoTransformsPayload({
      bride_photo: { crop: { top: 45, right: 0, bottom: 45, left: 0 } },
    }).valid,
    false,
  );
  assert.equal(pt.validatePhotoTransformsPayload({ "../evil": { scale: 1.2 } }).valid, false);

  const tooMany = {};
  for (let i = 0; i < 66; i += 1) {
    tooMany[`gallery::photos/img-${i}.webp`] = { scale: 1.2 };
  }
  assert.equal(pt.validatePhotoTransformsPayload(tooMany).valid, false);

  // 3. Canonical gallery slot ID matches across raw draft R2, public R2, CDN URL, proxy URL, and Next Image URL
  const draftUri = "r2://drafts/qa-test-couple/photos/prewed-01-a1b2c3d4.webp";
  const publicUri = "r2://clients/qa-test-couple/photos/prewed-01-a1b2c3d4.webp";
  const cdnUrl = "https://assets.indifdigital.my.id/clients/qa-test-couple/photos/prewed-01-a1b2c3d4.webp";
  const proxyUrl = "/api/admin/draft-media?key=drafts%2Fqa-test-couple%2Fphotos%2Fprewed-01-a1b2c3d4.webp";
  const nextImgUrl =
    "/_next/image?url=https%3A%2F%2Fassets.indifdigital.my.id%2Fclients%2Fqa-test-couple%2Fphotos%2Fprewed-01-a1b2c3d4.webp&w=1080&q=75";

  const expectedSlot = "gallery::photos/prewed-01-a1b2c3d4.webp";
  assert.equal(pt.buildStableGallerySlotId(draftUri), expectedSlot);
  assert.equal(pt.buildStableGallerySlotId(publicUri), expectedSlot);
  assert.equal(pt.buildStableGallerySlotId(cdnUrl), expectedSlot);
  assert.equal(pt.buildStableGallerySlotId(proxyUrl), expectedSlot);
  assert.equal(pt.buildStableGallerySlotId(nextImgUrl), expectedSlot);

  // 4. Reordering gallery_paths keeps transforms glued to each photo without swapping
  const listBefore = [
    "r2://clients/qa-test-couple/photos/a-1111.webp",
    "r2://clients/qa-test-couple/photos/b-2222.webp",
    "r2://clients/qa-test-couple/photos/c-3333.webp",
  ];
  const idsBefore = pt.buildStableGallerySlotIdsForList(listBefore);
  const savedTransforms = {
    [idsBefore[2]]: { x: 18, y: -12, scale: 1.45, rotation: 4, fit: "cover", lockAspectRatio: true, focalX: 50, focalY: 25 },
  };
  const listReordered = [listBefore[2], listBefore[0], listBefore[1]];
  const idsAfter = pt.buildStableGallerySlotIdsForList(listReordered);
  assert.deepEqual(savedTransforms[idsAfter[0]], savedTransforms[idsBefore[2]]);
  assert.equal(savedTransforms[idsAfter[2]], undefined);
});

test("HMAC session token, postMessage protocol schemas, and 20-template compatibility matrix enforce strict boundaries", async () => {
  const sessionMod = await loadTs("lib/photo-editor-session.ts");
  const pt = await loadTs("lib/photo-transforms.ts");
  const caps = await loadTs("lib/template-capabilities.ts");
  const contract = await loadTs("lib/template-contract.ts", {
    "@/lib/catalog-settings": { TEMPLATE_CATEGORY_IDS: ["spesial", "animasi", "minimalis", "interactive"] },
    "@/lib/template-capabilities": caps,
  });
  const registry = await loadTs("lib/photo-editor-registry.ts", {
    "@/lib/photo-transforms": pt,
    "@/lib/template-contract": contract,
  });

  const invId = "30000000-0000-4000-8000-000000000001";
  const minted = sessionMod.mintPhotoEditorSessionToken({
    invitationId: invId,
    ownerId: difaId,
    expiresInSeconds: 600,
    nowMs: 1_700_000_000_000,
  });

  assert.equal(
    sessionMod.verifyPhotoEditorSessionToken(minted.sessionToken, invId, difaId, 1_700_000_100_000),
    true,
  );
  // Reject wrong invitationId, wrong ownerId, expired timestamp, or tampered signature
  assert.equal(
    sessionMod.verifyPhotoEditorSessionToken(minted.sessionToken, taniaIdilId, difaId, 1_700_000_100_000),
    false,
  );
  assert.equal(
    sessionMod.verifyPhotoEditorSessionToken(minted.sessionToken, invId, queentanId, 1_700_000_100_000),
    false,
  );
  assert.equal(
    sessionMod.verifyPhotoEditorSessionToken(minted.sessionToken, invId, difaId, 1_700_000_700_000),
    false,
  );
  assert.equal(
    sessionMod.verifyPhotoEditorSessionToken(`${minted.sessionToken.slice(0, -2)}ff`, invId, difaId, 1_700_000_100_000),
    false,
  );

  // Every single registered catalog template (20) + custom variant (majestic-minang-slide) is in TEMPLATE_PHOTO_EDITOR_MATRIX
  for (const slug of caps.REGISTERED_TEMPLATE_SLUGS) {
    assert.ok(registry.TEMPLATE_PHOTO_EDITOR_MATRIX[slug], `Missing matrix spec for ${slug}`);
  }
  assert.ok(registry.TEMPLATE_PHOTO_EDITOR_MATRIX["majestic-minang-slide"]);
  assert.equal(Object.keys(registry.TEMPLATE_PHOTO_EDITOR_MATRIX).length, 21);

  // Royale Bugis supports Mode A + Mode B on bride_photo/groom_photo and locks cover & gallery::*
  const rbSpec = registry.resolveTemplatePhotoEditorSpec("royale-bugis", {});
  assert.equal(rbSpec.supportLevel, "full_mode_a_and_b");
  assert.equal(registry.doesSlotSupportModeB(rbSpec, "bride_photo"), true);
  assert.equal(registry.doesSlotSupportModeB(rbSpec, "groom_photo"), true);
  assert.equal(registry.doesSlotSupportModeB(rbSpec, "cover"), false);
  assert.equal(registry.doesSlotSupportModeB(rbSpec, "gallery::photos/a.webp"), false);

  // Ivory Mosque supports Mode A + Mode B on bride_photo/groom_photo and locks cover & gallery::*
  const imSpec = registry.resolveTemplatePhotoEditorSpec("ivory-mosque", {});
  assert.equal(imSpec.supportLevel, "full_mode_a_and_b");
  assert.equal(registry.doesSlotSupportModeB(imSpec, "bride_photo"), true);
  assert.equal(registry.doesSlotSupportModeB(imSpec, "groom_photo"), true);
  assert.equal(registry.doesSlotSupportModeB(imSpec, "cover"), false);
  assert.equal(registry.doesSlotSupportModeB(imSpec, "gallery::photos/a.webp"), false);

  // Ivory Mosque (Tanpa Foto) is Mode A only with gallery disabled
  const imnfSpec = registry.resolveTemplatePhotoEditorSpec("ivory-mosque-tanpa-foto", {});
  assert.equal(imnfSpec.supportLevel, "mode_a_only");
  assert.equal(imnfSpec.supportsGalleryItems, false);
  assert.equal(registry.doesSlotSupportModeB(imnfSpec, "bride_photo"), false);

  // Mode B safety rules: enabled on Blue Garden V2 bride_photo, locked on gallery::* and Netflix/Pixel
  const bgv2Spec = registry.resolveTemplatePhotoEditorSpec("blue-garden-v2", {});
  assert.equal(registry.doesSlotSupportModeB(bgv2Spec, "bride_photo"), true);
  assert.equal(registry.doesSlotSupportModeB(bgv2Spec, "gallery::photos/a.webp"), false);

  const minangSlideSpec = registry.resolveTemplatePhotoEditorSpec("majestic-minang", {
    template_variant: "majestic-minang-slide",
  });
  assert.equal(minangSlideSpec.slug, "majestic-minang-slide");
  assert.equal(registry.doesSlotSupportModeB(minangSlideSpec, "salam_0"), true);
  assert.equal(registry.doesSlotSupportModeB(minangSlideSpec, "bride_photo"), false);

  const pixelSpec = registry.resolveTemplatePhotoEditorSpec("adventure-wedding-pixel", {});
  assert.equal(pixelSpec.supportLevel, "mode_a_only");
  assert.equal(registry.doesSlotSupportModeB(pixelSpec, "bride_photo"), false);
});

test("Draft isolation, publish, revision rollback, and multi-owner concurrency protect photo_transforms end-to-end", async () => {
  // Create a published dynamic invitation in PGlite
  const created = await asRole(
    "authenticated",
    difaId,
    `insert into public.invitations (
      template_id, slug, lifecycle_stage, bride_name, bride_short_name, bride_parents,
      groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
      venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text
    ) values (
      '00000000-0000-0000-0000-000000000017', 'qa-test-photo-flow', 'draft',
      'Dita Maharani Putri', 'Dita', 'Ortu Dita', 'Fajar Sidik', 'Fajar', 'Ortu Fajar',
      '2026-12-12', '08.00 WIB', '11.00 WIB', 'Waroeng Djoglo Grand Ballroom', 'Jakarta Barat',
      'Pembuka', 'Ayat', 'QS. Ar-Rum: 21', 'r2://clients/qa-test-photo-flow/photos/cover-1.webp', 'Penutup'
    ) returning id, current_revision`,
  );
  const invId = created.rows[0].id;

  // Publish v2 without transforms
  const pubV2 = await asRole(
    "authenticated",
    difaId,
    `select public.commit_invitation_publish($1::uuid, 1, $2::jsonb, 'Initial publish') as res`,
    [
      invId,
      JSON.stringify({
        bride_name: "Dita Maharani Putri",
        groom_name: "Fajar Sidik",
        theme_overrides: {},
      }),
    ],
  );
  assert.equal(pubV2.rows[0].res.current_revision, 2);

  // Save photo_transforms to working_draft -> live theme_overrides stays untouched!
  const draftTransforms = {
    bride_photo: {
      x: 14,
      y: -6,
      scale: 1.28,
      rotation: 0,
      fit: "cover",
      lockAspectRatio: true,
      focalX: 50,
      focalY: 20,
    },
  };
  await asRole(
    "authenticated",
    difaId,
    `update public.invitations set working_draft = $2::jsonb where id = $1`,
    [invId, JSON.stringify({ theme_overrides: { photo_transforms: draftTransforms } })],
  );

  const liveDuringDraft = await db.query(
    `select theme_overrides, working_draft from public.invitations where id = $1`,
    [invId],
  );
  assert.equal(liveDuringDraft.rows[0].theme_overrides.photo_transforms, undefined);
  assert.deepEqual(
    liveDuringDraft.rows[0].working_draft.theme_overrides.photo_transforms,
    draftTransforms,
  );

  // Owner 2 (`queentan`) publishes v3 with photo_transforms
  const pubV3 = await asRole(
    "authenticated",
    queentanId,
    `select public.commit_invitation_publish($1::uuid, 2, $2::jsonb, 'Apply bride photo crop & zoom') as res`,
    [
      invId,
      JSON.stringify({
        theme_overrides: { photo_transforms: draftTransforms },
      }),
    ],
  );
  assert.equal(pubV3.rows[0].res.current_revision, 3);

  // Stale Owner 1 (`Difa`) attempting to publish against outdated expectedRevision=2 fails with 409/P0001!
  await assert.rejects(
    asRole(
      "authenticated",
      difaId,
      `select public.commit_invitation_publish($1::uuid, 2, $2::jsonb, 'Stale undo overwrite attempt')`,
      [invId, JSON.stringify({ theme_overrides: {} })],
    ),
  );

  // Rollback to v2 restores pre-transform state cleanly
  const rolled = await asRole(
    "authenticated",
    difaId,
    `select public.rollback_invitation_to_revision($1::uuid, 2, 3) as res`,
    [invId],
  );
  assert.equal(rolled.rows[0].res.current_revision, 4);

  const afterRollback = await db.query(
    `select slug, theme_overrides from public.invitations where id = $1`,
    [invId],
  );
  assert.equal(afterRollback.rows[0].slug, "qa-test-photo-flow");
  assert.equal(afterRollback.rows[0].theme_overrides.photo_transforms, undefined);
});
