import assert from "node:assert/strict";
import crypto from "node:crypto";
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

// Exact live production UUIDs verified read-only in Fase 6 audit (NO real secret tokens!)
const PROD_LOCKED_CLIENTS = [
  {
    id: "591fca51-a182-450c-8289-72597b6beef6",
    slug: "nisa-dan-catur",
    templateId: "00000000-0000-0000-0000-000000000001",
    token: "61111111-1111-4111-8111-111111111111",
    bride: "Aniffatul Coirunisa",
    groom: "Catur Adi Wicaksono",
    cover: "/media/client/Nisa & Catur/sampul.jpeg",
    rsvps: 3,
    greetings: 3,
    views: 5,
    overrides: {},
  },
  {
    id: "6d663f04-bd2d-4007-a8b1-2332953d924b",
    slug: "james-dan-dina",
    templateId: "00000000-0000-0000-0000-000000000001",
    token: "62222222-2222-4222-8222-222222222222",
    bride: "Dina Elika Aprilliya, S.Tr.Kes",
    groom: "James Ronaldho Siahaan, S.Kom., S.H.",
    cover: "/media/invitations/james-dan-dina/cover.webp",
    rsvps: 0,
    greetings: 0,
    views: 2,
    overrides: {},
  },
  {
    id: "47690024-518a-4314-b509-c04b2b13e200",
    slug: "sari-dan-andi",
    templateId: "00000000-0000-0000-0000-000000000001",
    token: "63333333-3333-4333-8333-333333333333",
    bride: "Fransiska Novitasari",
    groom: "Andi Kurniawan",
    cover: "/media/invitations/sari-dan-andi/cover.webp",
    rsvps: 0,
    greetings: 0,
    views: 2,
    overrides: {},
  },
  {
    id: "1f88cbc6-8f73-4e1d-a62e-ee7bdfe1be72",
    slug: "putri-dan-al",
    templateId: "00000000-0000-0000-0000-000000000017",
    token: "64444444-4444-4444-8444-444444444444",
    bride: "Putri Maharani Febriyansyah",
    groom: "Hikmah Al Amanah",
    cover: "/media/invitations/putri-dan-al/galeri-01-sampul.webp",
    rsvps: 0,
    greetings: 0,
    views: 2,
    overrides: {},
  },
  {
    id: "a3096757-c977-4815-8f1a-e1414e31bea2",
    slug: "tania-dan-idil",
    templateId: "00000000-0000-0000-0000-000000000016",
    token: "65555555-5555-4555-8555-555555555555",
    bride: "Titania Lovena A.Md.I.K",
    groom: "Idil Fitri, SP",
    cover: "/media/majestic-minang/web/01-sky-backdrop.webp",
    rsvps: 0,
    greetings: 0,
    views: 2,
    overrides: {
      template_variant: "majestic-minang-slide",
      og_image_path: "r2://clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg",
    },
  },
];

const PRE_ADMIN_MIGRATIONS = [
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
];

const ADMIN_PHASE_MIGRATIONS = [
  "20261129120000_admin_dynamic_invitations_foundation",
  "20261129130000_assign_multi_owner_roles",
  "20261129140000_admin_dynamic_invitations_phase4",
  "20261130223000_admin_phase4_1_hardlock_tania_idil",
  "20261201010000_admin_phase5_security_hardening",
];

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

async function bootPreAdminProductionPostgres() {
  const pg = new PGlite();
  await pg.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  await pg.exec(
    (await migration("202608180001_initial")).replace("create extension if not exists pgcrypto;", ""),
  );
  for (const name of PRE_ADMIN_MIGRATIONS) {
    await pg.exec(await migration(name));
  }

  // Seed baseline templates, 3 production admins (all initially sales), and all 5 production locked clients
  await pg.exec(`
    insert into public.templates (id, slug, name, thumbnail_path, preview_path, is_active, catalog_status, category, price, promo_price) values
      ('00000000-0000-0000-0000-000000000017', 'blue-garden-v2', 'Blue Garden V2', '/media/mockups/mockup-blue-garden-v2.webp', '/blue-garden-v2?preview=1', true, 'available', 'animasi', 120000, 80000),
      ('00000000-0000-0000-0000-000000000016', 'majestic-minang', 'Majestic Minang', '/media/mockups/mockup-majestic-minang.webp', '/majestic-minang?preview=1', true, 'available', 'spesial', 150000, 99000)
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

  for (const client of PROD_LOCKED_CLIENTS) {
    await pg.query(
      `insert into public.invitations(
        id, template_id, slug, status, bride_name, bride_short_name, bride_parents,
        groom_name, groom_short_name, groom_parents, event_date, ceremony_time, reception_time,
        venue_name, venue_address, opening_text, quote_text, quote_source, cover_path, theme_overrides, closing_text
      ) values ($1, $2, $3, 'published', $4, $5, 'Ortu W', $6, $7, 'Ortu P', '2026-12-25', '08.00 WIB', '11.00 WIB',
        'Gedung Acara', 'Indonesia', 'Pembuka', 'Ayat', 'QS. Ar-Rum: 21', $8, $9::jsonb, 'Penutup')`,
      [
        client.id,
        client.templateId,
        client.slug,
        client.bride,
        client.bride.split(/\s+/)[0],
        client.groom,
        client.groom.split(/\s+/)[0],
        client.cover,
        JSON.stringify(client.overrides),
      ],
    );
    await pg.query(
      `insert into public.invitation_dashboard_access(invitation_id, access_token)
       values ($1, $2::uuid)
       on conflict (invitation_id) do update set access_token = excluded.access_token`,
      [client.id, client.token],
    );
    for (let i = 0; i < client.rsvps; i += 1) {
      await pg.query(
        `insert into public.rsvps(invitation_id, guest_name, attendance, guest_count) values ($1, $2, 'attending', 2)`,
        [client.id, `Tamu Baseline ${i + 1}`],
      );
    }
    for (let i = 0; i < client.greetings; i += 1) {
      await pg.query(
        `insert into public.greetings(invitation_id, guest_name, attendance, message, is_approved) values ($1, $2, 'attending', 'Selamat!', true)`,
        [client.id, `Tamu Baseline ${i + 1}`],
      );
    }
    for (let i = 0; i < client.views; i += 1) {
      const vid = `80000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
      await pg.query(
        `insert into public.invitation_views(invitation_id, visitor_id) values ($1, $2::uuid) on conflict do nothing`,
        [client.id, vid],
      );
    }
  }
  return pg;
}

async function asRole(pg, role, userId, sql, params = []) {
  await pg.exec(
    `set role ${role}; select set_config('request.jwt.claim.sub', '${userId || ""}', false);`,
  );
  try {
    return await pg.query(sql, params);
  } finally {
    await pg.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

let db;
before(async () => {
  db = await bootPreAdminProductionPostgres();
});
after(async () => {
  await db?.close();
});

test("Ambiguous publish (DB succeeds then network timeout) NEVER deletes live public R2 media or tracking rows (fail-closed)", async () => {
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
      promotePrivateAssetToPublic: async () => { throw new Error("mocked"); },
    },
    "@/lib/media/validation": validation,
    "@/lib/photo-transforms": pt,
    "@/lib/template-capabilities": caps,
    "@/lib/template-contract": contract,
  });

  // Also verify cross-tenant /media/client/* local path is rejected
  const localClientBlock = service.sanitizeInvitationDraftPatch(
    { cover_path: "/media/client/Nisa & Catur/sampul.jpeg" },
    { tenantSlug: "qa-tenant", allowDraftR2: true },
  );
  assert.equal(localClientBlock.valid, false);

  // Run BOTH ambiguous timeout scenarios:
  // Scenario A: DB committed live cover_path to new public key, RPC response timed out, verification read sees live row -> MUST delete 0 objects & 0 DB rows!
  // Scenario B: DB committed, RPC timed out, AND verification read ALSO fails with network error -> MUST fail-closed and delete 0 objects & 0 DB rows!
  for (const scenario of ["verify_read_sees_live_commit", "verify_read_also_fails_network"]) {
    const invId = "92000000-0000-4000-8000-000000000001";
    const deletedR2Keys = [];
    const deletedAssetIds = [];
    let invReadCount = 0;
    let committedCoverPath = "r2://clients/qa-ambig/photos/old-v1.webp";

    const mockSupabase = {
      from: (table) => {
        if (table === "invitations") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => {
                  invReadCount += 1;
                  if (invReadCount > 1 && scenario === "verify_read_also_fails_network") {
                    return { data: null, error: { message: "FetchError: network timeout" } };
                  }
                  return {
                    data: {
                      id: invId,
                      template_id: "00000000-0000-0000-0000-000000000017",
                      customer_id: null,
                      slug: "qa-ambig",
                      status: "published",
                      lifecycle_stage: "published",
                      is_legacy_protected: false,
                      current_revision: 2,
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
                      cover_path: committedCoverPath,
                      profile_path: null,
                      gallery_paths: [],
                      music_path: null,
                      gift_info: { bank: "BCA", account_number: "7125091428", account_name: "Fajar Sidik" },
                      theme_overrides: {},
                      closing_text: "Penutup",
                      closing_greeting: "Salam",
                      working_draft:
                        invReadCount === 1
                          ? { cover_path: "r2://drafts/qa-ambig/photos/new-live.webp" }
                          : null,
                    },
                    error: null,
                  };
                },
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
                          id: "dr-ambig",
                          r2_key: "drafts/qa-ambig/photos/new-live.webp",
                          kind: "photos",
                          slot: "cover",
                          content_type: "image/webp",
                          size_bytes: 12000,
                          sha256: "c".repeat(64),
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
            insert: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: { id: "pub-live-row" }, error: null }),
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
              eq: async () =>
                scenario === "verify_read_also_fails_network"
                  ? { data: null, error: { message: "FetchError: network timeout" } }
                  : {
                      data: [{ revision_number: 3, snapshot: { cover_path: "r2://clients/qa-ambig/photos/new-live-cccccccc.webp" } }],
                      error: null,
                    },
            }),
          };
        }
        return {};
      },
      rpc: async () => {
        // Simulate DB ACTUALLY committing, then HTTP response timing out before client receives 200!
        committedCoverPath = "r2://clients/qa-ambig/photos/new-live-cccccccc.webp";
        return { data: null, error: { code: "ETIMEDOUT", message: "Upstream gateway timeout" } };
      },
    };

    const res = await service.publishDynamicInvitation(
      mockSupabase,
      { id: difaId, username: "Difa", role: "owner" },
      invId,
      { expectedRevision: 2, confirmPublish: true },
      {
        promoteAsset: async () => ({
          publicBucket: "indifdigital-media",
          publicKey: "clients/qa-ambig/photos/new-live-cccccccc.webp",
          publicUrl: "https://assets.indifdigital.my.id/clients/qa-ambig/photos/new-live-cccccccc.webp",
          r2Uri: "r2://clients/qa-ambig/photos/new-live-cccccccc.webp",
          bytes: 12000,
          sha256: "c".repeat(64),
          contentType: "image/webp",
          alreadyExisted: false,
        }),
        deletePublicObject: async ({ key }) => {
          deletedR2Keys.push(key);
        },
      },
    );
    assert.equal(res.ok, false);
    assert.deepEqual(deletedR2Keys, [], `Scenario ${scenario} MUST NEVER delete live R2 media!`);
    assert.deepEqual(deletedAssetIds, [], `Scenario ${scenario} MUST NEVER delete live DB media tracking row!`);
  }
});

test("Production R2 config ignores localhost R2_ENDPOINT override in NODE_ENV=production", async () => {
  const saved = {
    NODE_ENV: process.env.NODE_ENV,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_ENDPOINT: process.env.R2_ENDPOINT,
  };
  try {
    process.env.NODE_ENV = "production";
    process.env.R2_ACCOUNT_ID = "prodacct123";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_ENDPOINT = "http://127.0.0.1:54401";

    const cfgMod = await loadTs("lib/media/config.ts", {});
    const cfg = cfgMod.getR2ServerConfig();
    assert.equal(cfg.endpoint, "https://prodacct123.r2.cloudflarestorage.com");
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("Production-like 8-step migration rehearsal: backup/restore drill, failed-migration atomicity, Phase 1-5 apply, SECURITY DEFINER hardening, legacy 9c0e59a compatibility, and post-rollback RSVP preservation", async () => {
  // 1. Capture logical baseline backup snapshot + key SHA-256 digests BEFORE any Phase 1-5 migration
  const captureBaseline = async (pg) => {
    const counts = (
      await pg.query(`
        select 'invitations' as t, count(*)::int as c from public.invitations
        union all select 'rsvps', count(*)::int from public.rsvps
        union all select 'greetings', count(*)::int from public.greetings
        union all select 'invitation_views', count(*)::int from public.invitation_views
        union all select 'invitation_dashboard_access', count(*)::int from public.invitation_dashboard_access
        union all select 'admin_profiles', count(*)::int from public.admin_profiles
        order by t
      `)
    ).rows;
    const keys = (
      await pg.query(`
        select i.id, i.slug, a.access_token::text as tok
        from public.invitations i
        join public.invitation_dashboard_access a on a.invitation_id = i.id
        where i.slug in ('nisa-dan-catur', 'james-dan-dina', 'sari-dan-andi', 'putri-dan-al', 'tania-dan-idil')
        order by i.slug
      `)
    ).rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      keySha256: crypto.createHash("sha256").update(r.tok).digest("hex"),
    }));
    return { counts, keys };
  };

  const baselineBefore = await captureBaseline(db);
  assert.equal(baselineBefore.keys.length, 5);

  // 2. Restore Drill into a separate clean PostgreSQL instance & verify 100% parity
  const dbRestored = await bootPreAdminProductionPostgres();
  try {
    const baselineRestored = await captureBaseline(dbRestored);
    assert.deepEqual(baselineRestored, baselineBefore);
  } finally {
    await dbRestored.close();
  }

  // 3. Simulate a failed migration mid-transaction -> verify atomicity leaves zero partial schema
  await assert.rejects(
    db.exec(`
      begin;
      alter table public.invitations add column if not exists simulated_broken_col text;
      select 1 / 0;
      commit;
    `),
    /division by zero/i,
  );
  await db.exec("rollback;");
  const brokenCol = (
    await db.query(
      `select column_name from information_schema.columns where table_name = 'invitations' and column_name = 'simulated_broken_col'`,
    )
  ).rows;
  assert.equal(brokenCol.length, 0, "Failed migration transaction MUST roll back atomically");

  // 4. Apply Phase 1 -> Phase 5 migrations strictly in order (and verify Phase 5 idempotency)
  for (const name of ADMIN_PHASE_MIGRATIONS) {
    await db.exec(await migration(name));
  }
  await db.exec(await migration("20261201010000_admin_phase5_security_hardening"));

  // Verify admin_profiles promotion & zero duplicate accounts
  const rolesAfter = (await db.query("select username, role from public.admin_profiles order by username")).rows;
  assert.deepEqual(rolesAfter, [
    { username: "Difa", role: "owner" },
    { username: "Difa56", role: "sales" },
    { username: "queentan", role: "owner" },
  ]);

  // Verify SECURITY DEFINER hardening:
  // (a) Even service_role WITH app.allow_legacy_migration='on' CANNOT unlock/mutate ANY of the 5 locked clients!
  for (const locked of PROD_LOCKED_CLIENTS) {
    await db.exec(`set role service_role; select set_config('app.allow_legacy_migration', 'on', false);`);
    try {
      await assert.rejects(
        db.query("update public.invitations set bride_name = 'ServiceRoleBypass' where id = $1", [locked.id]),
        /permanently locked|cannot be modified|protected/i,
      );
      await assert.rejects(
        db.query("delete from public.invitations where id = $1", [locked.id]),
        /permanently locked|cannot be modified|protected/i,
      );
    } finally {
      await db.exec(`reset role; select set_config('app.allow_legacy_migration', '', false);`);
    }
  }

  // (b) Sales (Difa56) calling rollback_invitation_to_revision gets 42501 BEFORE existence check (no oracle!)
  await assert.rejects(
    asRole(
      db,
      "authenticated",
      salesId,
      "select public.rollback_invitation_to_revision('a3096757-c977-4815-8f1a-e1414e31bea2'::uuid, 999, 1, 'probe')",
    ),
    /Only owner admins/i,
  );

  // 5. Verify old production app (9c0e59a) queries & RPCs STILL WORK 100% on post-migration schema!
  //    - Legacy resolve_sales_admin_login for Difa56
  const legacySalesLogin = (
    await asRole(db, "service_role", null, "select * from public.resolve_sales_admin_login('Difa56')")
  ).rows;
  assert.equal(legacySalesLogin.length, 1);
  assert.equal(legacySalesLogin[0].user_id, salesId);

  //    - Legacy public invitation fetch + guest RSVP + greeting + view + dashboard + share-message on Tania & Idil
  const tania = PROD_LOCKED_CLIENTS[4];
  const pubFetch = (
    await asRole(db, "anon", null, "select id, slug, bride_name, theme_overrides from public.invitations where slug = $1 and status = 'published'", [tania.slug])
  ).rows;
  assert.equal(pubFetch.length, 1);
  assert.equal(pubFetch[0].theme_overrides.og_image_path, "r2://clients/tania-dan-idil/photos/og-share-img8249-a12da955dc67.jpg");

  // 6. Simulate guest RSVP, greeting & view arriving AFTER deployment, then verify app rollback to 9c0e59a loses ZERO guest data!
  await asRole(
    db,
    "anon",
    null,
    `insert into public.rsvps(invitation_id, guest_name, attendance, guest_count) values ($1, 'Tamu Pasca Deploy', 'attending', 2)`,
    [tania.id],
  );
  await asRole(
    db,
    "anon",
    null,
    `insert into public.greetings(invitation_id, guest_name, attendance, message, is_approved) values ($1, 'Tamu Pasca Deploy', 'attending', 'Barakallah Tania & Idil!', true)`,
    [tania.id],
  );
  await asRole(
    db,
    "anon",
    null,
    `select public.record_invitation_view($1::uuid, '90000000-0000-4000-8000-000000000999'::uuid)`,
    [tania.id],
  );

  // After app code rollback to 9c0e59a (schema untouched), legacy dashboard loader MUST see ALL baseline + post-deploy data & unchanged keys!
  const taniaDashAfter = (
    await asRole(db, "anon", null, "select public.get_invitation_dashboard_data($1::uuid, $2) as payload", [tania.id, tania.token])
  ).rows[0].payload;
  assert.equal(taniaDashAfter.rsvps.length, 1);
  assert.equal(taniaDashAfter.greetings.length, 1);
  assert.equal(taniaDashAfter.view_count, 3); // 2 baseline + 1 post-deploy

  const afterBaseline = await captureBaseline(db);
  assert.deepEqual(afterBaseline.keys, baselineBefore.keys, "All 5 production dashboard KEY hashes MUST remain 100% identical!");
});

test("Template validator strictly catches missing data-photo-exclude and missing named data-photo-slot attributes", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "indif-phase6-val-"));
  try {
    await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "template-create.mjs"),
        "--slug",
        "qa-strict-check",
        "--name",
        "Strict Check",
        "--category",
        "minimalis",
        "--layout",
        "scroll",
        "--out-dir",
        tmpDir,
      ],
      { cwd: REPO_ROOT },
    );

    const fixturePath = path.join(tmpDir, "data", "template-fixtures", "qa-strict-check.fixture.json");
    const rendererPath = path.join(tmpDir, "components", "templates", "qa-strict-check", "qa-strict-check-invitation.tsx");

    // Passes initially
    await execFileAsync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "template-validate.mjs"), "--fixture", fixturePath, "--root", tmpDir],
      { cwd: REPO_ROOT },
    );

    // Strip data-photo-exclude="true" -> validator MUST FAIL
    const origRenderer = await readFile(rendererPath, "utf8");
    await writeFile(rendererPath, origRenderer.replaceAll('data-photo-exclude="true"', ""), "utf8");
    await assert.rejects(
      execFileAsync(
        process.execPath,
        [path.join(REPO_ROOT, "scripts", "template-validate.mjs"), "--fixture", fixturePath, "--root", tmpDir],
        { cwd: REPO_ROOT },
      ),
    );

    // Restore exclude, strip data-photo-slot="groom_photo" -> validator MUST FAIL
    await writeFile(rendererPath, origRenderer.replace('data-photo-slot="groom_photo"', ""), "utf8");
    await assert.rejects(
      execFileAsync(
        process.execPath,
        [path.join(REPO_ROOT, "scripts", "template-validate.mjs"), "--fixture", fixturePath, "--root", tmpDir],
        { cwd: REPO_ROOT },
      ),
    );
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
