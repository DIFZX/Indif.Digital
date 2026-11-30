import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const difaId = "11111111-1111-4111-8111-111111111111";
const queentanId = "22222222-2222-4222-8222-222222222222";
const salesId = "33333333-3333-4333-8333-333333333333";

const LOCKED_CLIENTS = [
  {
    id: "4f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72",
    slug: "nisa-dan-catur",
    templateId: "00000000-0000-0000-0000-000000000001",
    token: "61111111-1111-4111-8111-111111111111",
    cover: "/media/client/Nisa & Catur/sampul.jpeg",
  },
  {
    id: "3f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72",
    slug: "james-dan-dina",
    templateId: "00000000-0000-0000-0000-000000000001",
    token: "62222222-2222-4222-8222-222222222222",
    cover: "/media/invitations/james-dan-dina/cover.webp",
  },
  {
    id: "2f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72",
    slug: "sari-dan-andi",
    templateId: "00000000-0000-0000-0000-000000000001",
    token: "63333333-3333-4333-8333-333333333333",
    cover: "/media/invitations/sari-dan-andi/cover.webp",
  },
  {
    id: "1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72",
    slug: "putri-dan-al",
    templateId: "00000000-0000-0000-0000-000000000017",
    token: "64444444-4444-4444-8444-444444444444",
    cover: "/media/invitations/putri-dan-al/galeri-01-sampul.webp",
  },
  {
    id: "a3096757-c977-4815-8f1a-e1414e31bea2",
    slug: "tania-dan-idil",
    templateId: "00000000-0000-0000-0000-000000000016",
    token: "65555555-5555-4555-8555-555555555555",
    cover: "r2://clients/tania-dan-idil/photos/cover-hero-2739bb5bf07e.webp",
  },
];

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

  // Seed production-like templates, 3 admin accounts, and first 4 legacy clients prior to Phase 1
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
      ('${salesId}', 'Difa56', 'sales');
  `);

  for (const client of LOCKED_CLIENTS.slice(0, 4)) {
    await db.query(
      `insert into public.invitations(
        id, template_id, slug, status, bride_name, bride_short_name, bride_parents,
        groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
        venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text
      ) values ($1, $2, $3, 'published', 'Mempelai Wanita', 'Wanita', 'Ortu W',
        'Mempelai Pria', 'Pria', 'Ortu P', '2026-12-20', '08.00 WIB', '11.00 WIB',
        'Gedung Acara', 'Jakarta', 'Pembuka', 'Ayat', 'QS. Ar-Rum: 21', $4, 'Penutup')`,
      [client.id, client.templateId, client.slug, client.cover],
    );
    await db.query(
      `insert into public.invitation_dashboard_access(invitation_id, access_token)
       values ($1, $2::uuid)
       on conflict (invitation_id) do update set access_token = excluded.access_token`,
      [client.id, client.token],
    );
  }

  // Apply Phase 1 -> Phase 4 migrations
  await db.exec(await migration("20261129120000_admin_dynamic_invitations_foundation"));
  await db.exec(await migration("20261129130000_assign_multi_owner_roles"));
  await db.exec(await migration("20261129140000_admin_dynamic_invitations_phase4"));

  // Seed Tania & Idil prior to Phase 4.1 hard-lock migration
  const tania = LOCKED_CLIENTS[4];
  await db.query(
    `insert into public.invitations(
      id, template_id, slug, status, lifecycle_stage, bride_name, bride_short_name, bride_parents,
      groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
      venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text
    ) values ($1, $2, $3, 'published', 'published', 'Titania Lovena A.Md.I.K', 'Tania', 'Ortu Tania',
      'Idil Fitri, SP', 'Idil', 'Ortu Idil', '2026-12-25', '08.00 WIB', '10.00 WIB',
      'Mesjid Baiturrahim Koto Tuo', 'Sijunjung', 'Assalamualaikum', 'Ayat', 'QS. Ar-Rum: 21', $4, 'Penutup')`,
    [tania.id, tania.templateId, tania.slug, tania.cover],
  );
  await db.query(
    `insert into public.invitation_dashboard_access(invitation_id, access_token)
     values ($1, $2::uuid)
     on conflict (invitation_id) do update set access_token = excluded.access_token`,
    [tania.id, tania.token],
  );

  // Apply Phase 4.1 + Phase 5 migrations (and verify Phase 5 is idempotent)
  await db.exec(await migration("20261130223000_admin_phase4_1_hardlock_tania_idil"));
  const phase5Sql = await migration("20261201010000_admin_phase5_security_hardening");
  await db.exec(phase5Sql);
  await db.exec(phase5Sql);
});

after(async () => {
  await db?.close();
});

test("Security helpers enforce CSRF Origin/Sec-Fetch-Site, rate limits, audit redaction, error sanitization, prod credential guard, and safe media URLs", async () => {
  const security = await loadTs("lib/admin-security.ts", {
    "server-only": {},
    "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
    "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
    "@supabase/supabase-js": { createClient: () => ({}) },
  });
  const audit = await loadTs("lib/admin-audit.ts", { "server-only": {} });
  const config = await loadTs("lib/media/config.ts", {});
  const manifestData = JSON.parse(await readFile(path.join(REPO_ROOT, "data", "r2-media-manifest.json"), "utf8"));
  const manifestMod = await loadTs("lib/media/manifest.ts", {
    "@/data/r2-media-manifest.json": manifestData,
    "../../data/r2-media-manifest.json": manifestData,
  });
  const resolver = await loadTs("lib/media/resolver.ts", {
    "./config": config,
    "./manifest": manifestMod,
  });

  // 1. CSRF checks
  assert.equal(
    security.verifySameOriginAdminRequest(
      new Request("https://inv.indifdigital.my.id/admin/api/invitations", {
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
      }),
    ).ok,
    false,
  );
  assert.equal(
    security.verifySameOriginAdminRequest(
      new Request("https://inv.indifdigital.my.id/admin/api/invitations", {
        method: "POST",
        headers: { origin: "https://evil.example", host: "inv.indifdigital.my.id" },
      }),
    ).ok,
    false,
  );
  assert.equal(
    security.verifySameOriginAdminRequest(
      new Request("https://inv.indifdigital.my.id/admin/api/invitations", {
        method: "POST",
        headers: { origin: "not a valid url", host: "inv.indifdigital.my.id" },
      }),
    ).ok,
    false,
  );
  assert.equal(
    security.verifySameOriginAdminRequest(
      new Request("https://inv.indifdigital.my.id/admin/api/invitations", {
        method: "POST",
        headers: { "sec-fetch-site": "same-origin", origin: "https://inv.indifdigital.my.id", host: "inv.indifdigital.my.id" },
      }),
    ).ok,
    true,
  );

  // 2. Burst rate limiting
  security.resetAdminActionRateLimitsForTests();
  assert.equal(security.consumeAdminActionRateLimit("qa-bucket", 2, 60_000).allowed, true);
  assert.equal(security.consumeAdminActionRateLimit("qa-bucket", 2, 60_000).allowed, true);
  const blockedRl = security.consumeAdminActionRateLimit("qa-bucket", 2, 60_000);
  assert.equal(blockedRl.allowed, false);
  assert.ok(blockedRl.retryAfterSeconds >= 1);
  security.resetAdminActionRateLimitsForTests();

  // 3. Audit metadata redaction & prototype pollution stripping
  const poisoned = JSON.parse('{"username":"Difa","password":"PlainPassword!","nested":{"access_token":"abc-123","signedUrl":"https://bucket.r2.cloudflarestorage.com/x?X-Amz-Signature=deadbeef","pe":"pe1.123.abc","jwt":"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig","sb":"sb_secret_xyz"},"__proto__":{"polluted":true}}');
  const cleanMeta = audit.sanitizeAuditMetadata(poisoned);
  assert.equal(cleanMeta.username, "Difa");
  assert.equal(cleanMeta.password, "[REDACTED]");
  assert.equal(cleanMeta.nested.access_token, "[REDACTED]");
  assert.equal(cleanMeta.nested.signedUrl, "[REDACTED]");
  assert.equal(cleanMeta.nested.pe, "[REDACTED]");
  assert.equal(cleanMeta.nested.jwt, "[REDACTED]");
  assert.equal(cleanMeta.nested.sb, "[REDACTED]");
  assert.equal(Object.prototype.hasOwnProperty.call(cleanMeta, "__proto__"), false);
  assert.equal(({}).polluted, undefined);

  // 4. Error sanitization strips Postgres/R2/network internals
  const fallback = "Operasi gagal. Silakan coba lagi.";
  assert.equal(
    security.sanitizeServerErrorMessage(new Error('relation "public.invitations" violates constraint "chk"'), fallback),
    fallback,
  );
  assert.equal(
    security.sanitizeServerErrorMessage(new Error("S3ServiceException: AccessDenied on indif.r2.cloudflarestorage.com"), fallback),
    fallback,
  );
  assert.equal(
    security.sanitizeServerErrorMessage(new Error("read ECONNRESET"), fallback),
    fallback,
  );
  assert.equal(
    security.sanitizeServerErrorMessage(new Error("File melebihi batas ukuran 5 MB."), fallback),
    "File melebihi batas ukuran 5 MB.",
  );

  // 5. Production test/sandbox credential guard
  assert.equal(
    security.isSandboxOrTestCredentialConfig({
      url: "http://127.0.0.1:54400",
      anonKey: "eyJreal",
      secretKey: "eyJreal",
      siteKey: "0x4AAAAAAA_real_site_key",
    }),
    true,
  );
  assert.equal(
    security.isSandboxOrTestCredentialConfig({
      url: "https://abcd1234.supabase.co",
      anonKey: "sandbox-isolated-anon-key",
      secretKey: "eyJreal",
      siteKey: "0x4AAAAAAA_real_site_key",
    }),
    true,
  );
  assert.equal(
    security.isSandboxOrTestCredentialConfig({
      url: "https://abcd1234.supabase.co",
      anonKey: "eyJreal",
      secretKey: "eyJreal",
      siteKey: "1x00000000000000000000AA",
    }),
    true,
  );
  assert.equal(
    security.isSandboxOrTestCredentialConfig({
      url: "https://abcd1234.supabase.co",
      anonKey: "eyJrealAnonKey",
      secretKey: "sb_secret_real_prod_key",
      siteKey: "0x4AAAAAAA_real_site_key",
    }),
    false,
  );

  // 6. Media resolver blocks XSS URLs & private draft leakage
  assert.equal(resolver.resolveMediaUrl("javascript:alert(1)"), "");
  assert.equal(resolver.resolveMediaUrl("vbscript:msgbox(1)"), "");
  assert.equal(resolver.resolveMediaUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(resolver.resolveMediaUrl("data:image/svg+xml,<svg onload=alert(1)>"), "");
  assert.equal(resolver.resolveMediaUrl("//evil.example/payload.jpg"), "");
  assert.equal(resolver.resolveMediaUrl("r2://drafts/qa-slug/photos/private-secret.webp"), "");
  assert.equal(
    resolver.resolveMediaUrl("r2://clients/qa-slug/photos/public-ok.webp"),
    "https://assets.indifdigital.my.id/clients/qa-slug/photos/public-ok.webp",
  );
});

test("DELETE /admin/api/media/[assetId] protects unpublished working_draft assets and blocks invalid UUID & cross-origin", async () => {
  const rules = await loadTs("lib/invitation-rules.ts", { "@/lib/types": {}, "@/lib/template-status": {} });
  const validation = await loadTs("lib/media/validation.ts", {
    "@/lib/invitation-rules": rules,
    "@/lib/template-capabilities": {},
  });
  const security = await loadTs("lib/admin-security.ts", {
    "server-only": {},
    "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
    "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
    "@supabase/supabase-js": { createClient: () => ({}) },
  });

  const targetAssetId = "40000000-0000-4000-8000-000000000099";
  const targetInvId = "30000000-0000-4000-8000-000000000099";
  let selectedInvCols = "";
  let r2DeleteCalled = 0;

  const mockSupabase = {
    from(table) {
      return {
        select(cols) {
          if (table === "invitations") selectedInvCols = cols;
          return this;
        },
        eq() { return this; },
        update() { return { eq: async () => ({ error: null }) }; },
        async maybeSingle() {
          if (table === "invitation_media_assets") {
            return {
              data: {
                id: targetAssetId,
                invitation_id: targetInvId,
                slot: "cover",
                kind: "photos",
                visibility: "private",
                r2_bucket: "indifdigital-media-private",
                r2_key: "drafts/qa-draft-guard/photos/unpublished-hero.webp",
                status: "uploaded_draft",
              },
              error: null,
            };
          }
          if (table === "invitations") {
            return {
              data: {
                id: targetInvId,
                slug: "qa-draft-guard",
                is_legacy_protected: false,
                cover_path: "r2://clients/qa-draft-guard/photos/live-old.webp",
                profile_path: null,
                bride_photo_path: null,
                groom_photo_path: null,
                story_image_path: null,
                music_path: null,
                gallery_paths: [],
                theme_overrides: {},
                working_draft: {
                  cover_path: "r2://drafts/qa-draft-guard/photos/unpublished-hero.webp",
                },
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        then(resolve) {
          resolve({ data: [], error: null });
        },
      };
    },
  };

  const deleteRoute = await loadTs("app/admin/api/media/[assetId]/route.ts", {
    "@/lib/admin-auth": {
      getOwnerAdmin: async () => ({
        status: "ok",
        admin: { supabase: mockSupabase, profile: { id: difaId, username: "Difa", role: "owner" } },
      }),
    },
    "@/lib/admin-audit": { recordAdminAudit: async () => true },
    "@/lib/admin-security": security,
    "@/lib/invitation-rules": rules,
    "@/lib/media/r2": {
      deleteMediaObjectFromBucket: async () => {
        r2DeleteCalled += 1;
      },
    },
    "@/lib/media/validation": validation,
  });

  // Cross-origin blocked (403)
  const crossRes = await deleteRoute.DELETE(
    new Request(`https://inv.indifdigital.my.id/admin/api/media/${targetAssetId}`, {
      method: "DELETE",
      headers: { origin: "https://attacker.invalid", host: "inv.indifdigital.my.id" },
    }),
    { params: Promise.resolve({ assetId: targetAssetId }) },
  );
  assert.equal(crossRes.status, 403);

  // Malformed UUID rejected (400)
  const badUuid = await deleteRoute.DELETE(
    new Request("https://inv.indifdigital.my.id/admin/api/media/not-a-uuid", { method: "DELETE" }),
    { params: Promise.resolve({ assetId: "not-a-uuid" }) },
  );
  assert.equal(badUuid.status, 400);

  // Asset referenced ONLY in unpublished working_draft MUST return 409 and NEVER delete R2!
  const draftProtected = await deleteRoute.DELETE(
    new Request(`https://inv.indifdigital.my.id/admin/api/media/${targetAssetId}`, { method: "DELETE" }),
    { params: Promise.resolve({ assetId: targetAssetId }) },
  );
  assert.equal(draftProtected.status, 409);
  assert.match(selectedInvCols, /working_draft/);
  assert.equal(r2DeleteCalled, 0);
});

test("Full Phase 1-5 SQL migration chain hardens search_path & GUC bypass while preserving all 5 locked clients' guest RSVP, greetings, views & dashboard", async () => {
  // 1. Verify search_path = '' on all helper functions hardened in Phase 5
  const fnRows = (
    await db.query(`
      select proname, prosecdef, proconfig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and proname in (
          'is_valid_media_uri',
          'is_reserved_invitation_slug',
          'prevent_legacy_invitation_mutation',
          'commit_invitation_publish',
          'rollback_invitation_to_revision',
          'rotate_invitation_dashboard_key',
          'resolve_admin_login',
          'get_invitation_dashboard_data',
          'save_invitation_share_message'
        )
    `)
  ).rows;
  assert.equal(fnRows.length, 9);
  for (const row of fnRows) {
    const cfg = Array.isArray(row.proconfig) ? row.proconfig.join(",") : "";
    assert.ok(cfg.includes("search_path="), `Function ${row.proname} missing explicit search_path`);
  }

  // 2. Double Defense-in-Depth:
  //    Layer A: Owner (authenticated) CANNOT mutate/delete locked clients even by setting migration GUCs
  //    Layer B: Even service_role (bypassrls) WITHOUT migration flag is rejected by trigger (42501)
  for (const locked of LOCKED_CLIENTS) {
    const beforeRow = (await db.query("select bride_name, status from public.invitations where id = $1", [locked.id])).rows[0];

    await db.exec(
      `set role authenticated; select set_config('request.jwt.claim.sub', '${difaId}', false); select set_config('app.allow_legacy_migration', 'on', false); select set_config('app.allow_putri_al_conversion', 'on', false);`,
    );
    try {
      let updRows = 0;
      try {
        const res = await db.query(
          "update public.invitations set bride_name = 'Bypassed' where id = $1 returning id",
          [locked.id],
        );
        updRows = res.rows.length;
      } catch (err) {
        assert.match(String(err), /permanently locked|cannot be mutated|cannot be modified|protected|row-level security/i);
      }
      assert.equal(updRows, 0, `Authenticated UPDATE must never affect locked client ${locked.slug}`);

      let delRows = 0;
      try {
        const res = await db.query(
          "delete from public.invitations where id = $1 returning id",
          [locked.id],
        );
        delRows = res.rows.length;
      } catch (err) {
        assert.match(String(err), /permanently locked|cannot be deleted|cannot be mutated|protected|row-level security/i);
      }
      assert.equal(delRows, 0, `Authenticated DELETE must never affect locked client ${locked.slug}`);

      await assert.rejects(
        db.query("select public.rotate_invitation_dashboard_key($1::uuid)", [locked.id]),
        /locked|protected|terkunci/i,
      );
    } finally {
      await db.exec(
        "reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('app.allow_legacy_migration', '', false); select set_config('app.allow_putri_al_conversion', '', false);",
      );
    }

    // Layer B: service_role (bypassrls) without migration GUC hits trigger guard directly!
    await assert.rejects(
      asRole("service_role", null, "update public.invitations set bride_name = 'Bypassed' where id = $1", [locked.id]),
      /permanently locked|cannot be modified|protected/i,
    );
    await assert.rejects(
      asRole("service_role", null, "delete from public.invitations where id = $1", [locked.id]),
      /permanently locked|cannot be modified|protected/i,
    );

    const afterRow = (await db.query("select bride_name, status from public.invitations where id = $1", [locked.id])).rows[0];
    assert.deepEqual(afterRow, beforeRow);
  }

  // 3. ALL 5 locked production clients STILL accept legitimate guest RSVP, greetings, views, dashboard read, and share-message save!
  let visitorIdx = 1;
  for (const locked of LOCKED_CLIENTS) {
    // Note: anon intentionally has INSERT-only (no SELECT) on public.rsvps for guest privacy,
    // so INSERT must NOT use RETURNING (verified by reading back via get_invitation_dashboard_data).
    await asRole(
      "anon",
      null,
      `insert into public.rsvps(invitation_id, guest_name, attendance, guest_count)
       values ($1, 'Tamu Sah', 'attending', 2)`,
      [locked.id],
    );

    const greetRes = await asRole(
      "anon",
      null,
      `insert into public.greetings(invitation_id, guest_name, attendance, message, is_approved)
       values ($1, 'Tamu Sah', 'attending', 'Bahagia selalu!', true) returning id`,
      [locked.id],
    );
    assert.equal(greetRes.rows.length, 1);

    const visitorUuid = `70000000-0000-4000-8000-00000000000${visitorIdx++}`;
    await asRole(
      "anon",
      null,
      `select public.record_invitation_view($1::uuid, $2::uuid)`,
      [locked.id, visitorUuid],
    );

    const dash = await asRole(
      "anon",
      null,
      `select public.get_invitation_dashboard_data($1::uuid, $2) as payload`,
      [locked.id, locked.token],
    );
    assert.ok(dash.rows[0].payload, `Dashboard must load for locked client ${locked.slug}`);
    assert.equal(dash.rows[0].payload.rsvps.length, 1);
    assert.equal(dash.rows[0].payload.greetings.length, 1);
    assert.equal(dash.rows[0].payload.view_count, 1);

    // Wrong token MUST return null
    const wrongDash = await asRole(
      "anon",
      null,
      `select public.get_invitation_dashboard_data($1::uuid, '99999999-9999-4999-8999-999999999999') as payload`,
      [locked.id],
    );
    assert.equal(wrongDash.rows[0].payload, null);

    // Client share message save with valid token MUST still succeed for locked clients
    const savedShare = await asRole(
      "anon",
      null,
      `select public.save_invitation_share_message($1, $2, $3) as ok`,
      [locked.slug, locked.token, "Kepada Yth. [nama], silakan buka [link-undangan]"],
    );
    assert.equal(savedShare.rows[0].ok, true);
  }
});

test("R2 failure compensation, retry recovery, double-publish concurrency, rollback media protection, and duplicate gallery transform stability", async () => {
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
  const pt = await loadTs("lib/photo-transforms.ts", {});
  const service = await loadTs("lib/invitation-cms-service.ts", {
    "@/lib/admin-audit": { recordAdminAudit: async () => true },
    "@/lib/admin-security": security,
    "@/lib/invitation-rules": rules,
    "@/lib/invitation-share-message": { MAX_SHARE_MESSAGE_LENGTH: 6000 },
    "@/lib/media/config": {
      DEFAULT_R2_BUCKET_NAME: "indifdigital-media",
      getR2ServerConfig: () => ({ bucketName: "indifdigital-media", privateBucketName: "indifdigital-media-private" }),
    },
    "@/lib/media/r2": {
      deleteMediaObjectFromBucket: async () => {},
      listPrivateDraftObjects: async () => [],
      promotePrivateAssetToPublic: async () => {
        throw new Error("should use injected promoteAsset");
      },
    },
    "@/lib/media/validation": validation,
    "@/lib/photo-transforms": pt,
    "@/lib/template-capabilities": caps,
    "@/lib/template-contract": contract,
  });

  // Case A: Mid-batch R2 outage compensates 1st copied R2 object AND 1st DB tracking row + sanitizes error
  const invId = "91000000-0000-4000-8000-000000000001";
  let serverRevision = 2;
  let dbRpcFailNext = false;
  const deletedKeys = [];
  const deletedAssetIds = [];
  const insertedAssets = [];
  const revisions = [
    { revision_number: 1, snapshot: { cover_path: "r2://clients/qa-retry/photos/old-v1.webp" } },
  ];

  const makeMockSupabase = () => ({
    from: (table) => {
      if (table === "invitations") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: invId,
                  template_id: "00000000-0000-0000-0000-000000000017",
                  customer_id: null,
                  slug: "qa-retry",
                  status: "published",
                  lifecycle_stage: "published",
                  is_legacy_protected: false,
                  current_revision: serverRevision,
                  plan_tier: "12_months",
                  expires_at: null,
                  bride_name: "Dita Maharani Putri",
                  bride_short_name: "Dita",
                  bride_parents: "Ortu Dita",
                  bride_photo_path: null,
                  groom_name: "Fajar Sidik",
                  groom_short_name: "Fajar",
                  groom_parents: "Ortu Fajar",
                  groom_photo_path: null,
                  event_date: "2027-02-14",
                  ceremony_time: "08.00 WIB",
                  reception_time: "11.00 WIB",
                  venue_name: "Waroeng Djoglo",
                  venue_address: "Jakarta Barat",
                  maps_url: null,
                  opening_text: "Pembuka",
                  quote_text: "Kutipan",
                  quote_source: "QS",
                  story: [],
                  story_image_path: null,
                  cover_path: "r2://clients/qa-retry/photos/old-v1.webp",
                  profile_path: null,
                  gallery_paths: [],
                  music_path: null,
                  gift_info: { bank: "BCA", account_number: "7125091428", account_name: "Fajar Sidik" },
                  theme_overrides: {},
                  closing_text: "Penutup",
                  closing_greeting: "Salam",
                  working_draft: {
                    cover_path: "r2://drafts/qa-retry/photos/draft-1.webp",
                    gallery_paths: ["r2://drafts/qa-retry/photos/draft-2.webp"],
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
                        id: "dr-1",
                        r2_key: "drafts/qa-retry/photos/draft-1.webp",
                        kind: "photos",
                        slot: "cover",
                        content_type: "image/webp",
                        size_bytes: 12000,
                        sha256: "a".repeat(64),
                        visibility: "private",
                        status: "uploaded_draft",
                      },
                      {
                        id: "dr-2",
                        r2_key: "drafts/qa-retry/photos/draft-2.webp",
                        kind: "photos",
                        slot: "gallery",
                        content_type: "image/webp",
                        size_bytes: 14000,
                        sha256: "b".repeat(64),
                        visibility: "private",
                        status: "uploaded_draft",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
          insert: (row) => ({
            select: () => ({
              maybeSingle: async () => {
                const newId = `pub-${insertedAssets.length + 1}`;
                insertedAssets.push({ id: newId, ...row });
                return { data: { id: newId }, error: null };
              },
            }),
          }),
          delete: () => ({
            in: (_col, ids) => ({
              eq: async () => {
                deletedAssetIds.push(...ids);
                return { error: null };
              },
            }),
          }),
        };
      }
      if (table === "invitation_revisions") {
        return {
          select: () => ({
            eq: async () => ({ data: revisions, error: null }),
          }),
        };
      }
      return {};
    },
    rpc: async (_fn, params) => {
      if (dbRpcFailNext) {
        return { data: null, error: { code: "XX000", message: "Simulated PG outage" } };
      }
      if (params.expected_revision !== serverRevision) {
        return { data: null, error: { code: "40001", message: "REVISION_CONFLICT" } };
      }
      serverRevision += 1;
      revisions.push({
        revision_number: serverRevision,
        snapshot: params.patch,
      });
      return {
        data: { id: invId, slug: "qa-retry", current_revision: serverRevision, published_at: new Date().toISOString() },
        error: null,
      };
    },
  });

  // A: 2nd R2 asset fails mid-batch
  let promoteCalls = 0;
  const r2FailRes = await service.publishDynamicInvitation(
    makeMockSupabase(),
    { id: difaId, username: "Difa", role: "owner" },
    invId,
    { expectedRevision: 2, confirmPublish: true },
    {
      promoteAsset: async ({ privateKey }) => {
        promoteCalls += 1;
        if (promoteCalls === 2) {
          throw new Error("socket hang up on indif.r2.cloudflarestorage.com");
        }
        return {
          publicBucket: "indifdigital-media",
          publicKey: `clients/qa-retry/photos/${path.basename(privateKey)}`,
          publicUrl: `https://assets.indifdigital.my.id/clients/qa-retry/photos/${path.basename(privateKey)}`,
          r2Uri: `r2://clients/qa-retry/photos/${path.basename(privateKey)}`,
          bytes: 12000,
          sha256: "a".repeat(64),
          contentType: "image/webp",
          alreadyExisted: false,
        };
      },
      deletePublicObject: async ({ key }) => {
        deletedKeys.push(key);
      },
    },
  );
  assert.equal(r2FailRes.ok, false);
  assert.equal(r2FailRes.code, "R2_PROMOTE_FAILED");
  assert.doesNotMatch(r2FailRes.error, /cloudflarestorage|socket hang up/i);
  assert.deepEqual(deletedKeys, ["clients/qa-retry/photos/draft-1.webp"]);
  assert.deepEqual(deletedAssetIds, ["pub-1"]);

  // B: R2 succeeds, DB fails -> compensates BOTH -> Retry succeeds cleanly!
  deletedKeys.length = 0;
  deletedAssetIds.length = 0;
  dbRpcFailNext = true;
  const okPromote = async ({ privateKey }) => ({
    publicBucket: "indifdigital-media",
    publicKey: `clients/qa-retry/photos/${path.basename(privateKey)}`,
    publicUrl: `https://assets.indifdigital.my.id/clients/qa-retry/photos/${path.basename(privateKey)}`,
    r2Uri: `r2://clients/qa-retry/photos/${path.basename(privateKey)}`,
    bytes: 12000,
    sha256: "a".repeat(64),
    contentType: "image/webp",
    alreadyExisted: false,
  });
  const dbFailRes = await service.publishDynamicInvitation(
    makeMockSupabase(),
    { id: difaId, username: "Difa", role: "owner" },
    invId,
    { expectedRevision: 2, confirmPublish: true },
    { promoteAsset: okPromote, deletePublicObject: async ({ key }) => { deletedKeys.push(key); } },
  );
  assert.equal(dbFailRes.ok, false);
  assert.equal(dbFailRes.code, "DB_PUBLISH_FAILED");
  assert.equal(deletedKeys.length, 2);
  assert.equal(deletedAssetIds.length, 2);

  // Retry succeeds!
  dbRpcFailNext = false;
  deletedKeys.length = 0;
  const retryOk = await service.publishDynamicInvitation(
    makeMockSupabase(),
    { id: difaId, username: "Difa", role: "owner" },
    invId,
    { expectedRevision: 2, confirmPublish: true },
    { promoteAsset: okPromote, deletePublicObject: async ({ key }) => { deletedKeys.push(key); } },
  );
  assert.equal(retryOk.ok, true);
  assert.equal(retryOk.data.currentRevision, 3);
  assert.equal(deletedKeys.length, 0);

  // C: Double publish with stale expectedRevision=2 returns 409 without deleting live media!
  const doublePub = await service.publishDynamicInvitation(
    makeMockSupabase(),
    { id: queentanId, username: "queentan", role: "owner" },
    invId,
    { expectedRevision: 2, confirmPublish: true },
    { promoteAsset: okPromote, deletePublicObject: async ({ key }) => { deletedKeys.push(key); } },
  );
  assert.equal(doublePub.ok, false);
  assert.equal(doublePub.status, 409);
  assert.equal(doublePub.code, "REVISION_CONFLICT");
  assert.equal(deletedKeys.length, 0);

  // D: Rollback to revision 1 still protects BOTH revision 3's new media AND revision 1's old media!
  const refNew = validation.findMediaAssetReferences({
    r2Key: "clients/qa-retry/photos/draft-1.webp",
    invitationRow: { cover_path: "r2://clients/qa-retry/photos/old-v1.webp" },
    revisionSnapshots: revisions,
  });
  assert.equal(refNew.canDelete, false);
  assert.ok(refNew.referencedByRevisions.includes(3));

  const refOld = validation.findMediaAssetReferences({
    r2Key: "clients/qa-retry/photos/old-v1.webp",
    invitationRow: { cover_path: "r2://clients/qa-retry/photos/old-v1.webp" },
    revisionSnapshots: revisions,
  });
  assert.equal(refOld.canDelete, false);
  assert.equal(refOld.referencedByActiveInvitation, true);

  // E: Duplicate gallery photo URL transforms survive draft -> public promotion cleanly
  const dupDraftUri = "r2://drafts/qa-dup/photos/same-11111111.webp";
  const dupPubUri = "r2://clients/qa-dup/photos/same-22222222.webp";
  const idsBefore = pt.buildStableGallerySlotIdsForList([dupDraftUri, dupDraftUri]);
  assert.equal(idsBefore[0], "gallery::photos/same-11111111.webp");
  assert.equal(idsBefore[1], "gallery::photos/same-11111111.webp#2");

  const rewritten = pt.rewritePhotoTransformsOnPublish(
    {
      [idsBefore[0]]: { zoom: 1.4, offsetX: 5, offsetY: -5, rotation: 0, fitMode: "cover", lockAspectRatio: true, focalX: 50, focalY: 50 },
      [idsBefore[1]]: { zoom: 1.9, offsetX: -10, offsetY: 12, rotation: 8, fitMode: "cover", lockAspectRatio: true, focalX: 50, focalY: 50 },
    },
    new Map([[dupDraftUri, dupPubUri]]),
  );
  const idsAfter = pt.buildStableGallerySlotIdsForList([dupPubUri, dupPubUri]);
  assert.equal(rewritten[idsAfter[0]]?.zoom, 1.4);
  assert.equal(rewritten[idsAfter[1]]?.zoom, 1.9);
  assert.equal(rewritten[idsAfter[1]]?.rotation, 8);
});

test("Automated template pipeline (template:create + template:validate) scaffolds, validates, rejects broken fixtures, and integrates isolated template in sandbox DB", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "indif-phase5-tpl-"));
  try {
    // 1. Scaffold a brand-new catalog template into isolated tmpDir
    const createOk = await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "template-create.mjs"),
        "--slug",
        "qa-golden-lotus",
        "--name",
        "Golden Lotus",
        "--category",
        "minimalis",
        "--layout",
        "scroll",
        "--out-dir",
        tmpDir,
      ],
      { cwd: REPO_ROOT },
    );
    assert.match(createOk.stdout, /\[CREATED\]/);

    // 2. Validate generated fixture against isolated tmpDir -> MUST PASS (exit 0)
    const fixturePath = path.join(tmpDir, "data", "template-fixtures", "qa-golden-lotus.fixture.json");
    const validateOk = await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "template-validate.mjs"),
        "--fixture",
        fixturePath,
        "--root",
        tmpDir,
      ],
      { cwd: REPO_ROOT },
    );
    assert.match(validateOk.stdout, /FIXTURE VALIDATION OK/);

    // 3. Scaffold a custom private variant and validate
    await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "template-create.mjs"),
        "--slug",
        "qa-minang-vip",
        "--name",
        "Minang VIP Custom",
        "--category",
        "spesial",
        "--layout",
        "slide",
        "--variant",
        "--base",
        "majestic-minang",
        "--out-dir",
        tmpDir,
      ],
      { cwd: REPO_ROOT },
    );
    const variantFixturePath = path.join(tmpDir, "data", "template-fixtures", "qa-minang-vip.fixture.json");
    const variantFixture = JSON.parse(await readFile(variantFixturePath, "utf8"));
    assert.equal(variantFixture.contract.visibility, "custom_private");
    assert.equal(variantFixture.contract.defaultConfig.previewPath, null);
    assert.equal(variantFixture.contract.defaultConfig.thumbnailPath, null);
    assert.equal(variantFixture.contract.baseTemplateSlug, "majestic-minang");

    const validateVariant = await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "template-validate.mjs"),
        "--fixture",
        variantFixturePath,
        "--root",
        tmpDir,
      ],
      { cwd: REPO_ROOT },
    );
    assert.match(validateVariant.stdout, /FIXTURE VALIDATION OK/);

    // 4. Reject locked production slug in template:create
    await assert.rejects(
      execFileAsync(
        process.execPath,
        [
          path.join(REPO_ROOT, "scripts", "template-create.mjs"),
          "--slug",
          "tania-dan-idil",
          "--name",
          "Illegal Override",
          "--out-dir",
          tmpDir,
        ],
        { cwd: REPO_ROOT },
      ),
    );

    // 5. Broken fixture (WebP OG image + Mode B on gallery) MUST fail template:validate
    const brokenFixture = JSON.parse(await readFile(fixturePath, "utf8"));
    brokenFixture.demoData.theme_overrides.og_image_path = "r2://templates/qa-golden-lotus/photos/og.webp";
    brokenFixture.contract.photoEditor.modeBAllowedSlots = ["gallery::illegal"];
    const brokenPath = path.join(tmpDir, "broken.fixture.json");
    await writeFile(brokenPath, JSON.stringify(brokenFixture, null, 2), "utf8");
    await assert.rejects(
      execFileAsync(
        process.execPath,
        [
          path.join(REPO_ROOT, "scripts", "template-validate.mjs"),
          "--fixture",
          brokenPath,
          "--root",
          tmpDir,
        ],
        { cwd: REPO_ROOT },
      ),
    );

    // 6. Isolated sandbox DB registration + draft + edit + photo_transforms + publish + rollback proof
    const tplId = "00000000-0000-4000-8000-000000000999";
    await db.query(
      `insert into public.templates (id, slug, name, thumbnail_path, preview_path, is_active, catalog_status, category, price, promo_price)
       values ($1, 'qa-golden-lotus', 'Golden Lotus', 'r2://templates/qa-golden-lotus/photos/mockup.webp', '/qa-golden-lotus?preview=1', true, 'available', 'minimalis', 90000, 50000)`,
      [tplId],
    );

    const createdInv = await asRole(
      "authenticated",
      difaId,
      `insert into public.invitations (
        template_id, slug, lifecycle_stage, bride_name, bride_short_name, bride_parents,
        groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
        venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, closing_text, theme_overrides
      ) values (
        $1, 'qa-lotus-dita-fajar', 'draft', 'Dita Maharani Putri', 'Dita', 'Ortu Dita',
        'Fajar Sidik', 'Fajar', 'Ortu Fajar', '2026-12-12', '08.00 WIB', '11.00 WIB',
        'Waroeng Djoglo Grand Ballroom', 'Jakarta Barat', 'Pembuka', 'Ayat', 'QS. Ar-Rum: 21',
        'r2://templates/qa-golden-lotus/photos/cover.webp', 'Penutup',
        '{"og_image_path":"r2://templates/qa-golden-lotus/photos/og-share-1080x1080.jpg"}'::jsonb
      ) returning id, current_revision`,
      [tplId],
    );
    const invId = createdInv.rows[0].id;

    // Publish revision 2 with photo_transforms
    const pub = await asRole(
      "authenticated",
      difaId,
      `select public.commit_invitation_publish($1::uuid, 1, $2::jsonb, 'Publish Golden Lotus') as res`,
      [
        invId,
        JSON.stringify({
          bride_name: "Dita Maharani Putri, S.Psi",
          theme_overrides: {
            og_image_path: "r2://templates/qa-golden-lotus/photos/og-share-1080x1080.jpg",
            photo_transforms: {
              cover: { zoom: 1.25, offsetX: 4, offsetY: -6, rotation: 0, fitMode: "cover", lockAspectRatio: true, focalX: 50, focalY: 45 },
            },
          },
        }),
      ],
    );
    assert.equal(pub.rows[0].res.current_revision, 2);

    // Publish revision 3 so revision 2 exists as rollback snapshot, then rollback to revision 2
    const pub3 = await asRole(
      "authenticated",
      difaId,
      `select public.commit_invitation_publish($1::uuid, 2, $2::jsonb, 'Revisi Golden Lotus') as res`,
      [
        invId,
        JSON.stringify({
          bride_name: "Dita Maharani Putri, M.Psi",
          theme_overrides: {
            og_image_path: "r2://templates/qa-golden-lotus/photos/og-share-1080x1080.jpg",
          },
        }),
      ],
    );
    assert.equal(pub3.rows[0].res.current_revision, 3);

    // Rollback from revision 3 back to revision 2 & verify bride_name and all 5 locked clients remain intact
    await asRole(
      "authenticated",
      queentanId,
      `select public.rollback_invitation_to_revision($1::uuid, 2, 3, 'Rollback test')`,
      [invId],
    );
    const rolledRow = (
      await db.query(`select bride_name, current_revision from public.invitations where id = $1`, [invId])
    ).rows[0];
    assert.equal(rolledRow.bride_name, "Dita Maharani Putri, S.Psi");
    assert.equal(rolledRow.current_revision, 4);
    const lockedCount = (
      await db.query(
        `select count(*)::int as c from public.invitations where is_legacy_protected = true and status = 'published'`,
      )
    ).rows[0].c;
    assert.equal(lockedCount, 5);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("Public guest invitation renderer isolates PhotoEditorRuntime strictly inside Owner preview route", async () => {
  const invViewSource = await readFile(path.join(REPO_ROOT, "components", "invitation-view.tsx"), "utf8");
  assert.match(invViewSource, /PhotoTransformApplier/);
  assert.doesNotMatch(invViewSource, /photo-editor-runtime/);
  assert.doesNotMatch(invViewSource, /import[^\n]*PhotoEditorRuntime/);
  assert.doesNotMatch(invViewSource, /photo-editor\.module\.css/);

  const previewPageSource = await readFile(
    path.join(REPO_ROOT, "app", "admin", "invitations", "[id]", "preview", "page.tsx"),
    "utf8",
  );
  assert.match(previewPageSource, /PhotoEditorRuntime/);
  assert.match(previewPageSource, /verifyPhotoEditorSessionToken/);
  assert.match(previewPageSource, /getOwnerAdmin/);
});
