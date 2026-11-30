import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const require = createRequire(import.meta.url);
const difaId = "10000000-0000-4000-8000-000000000001";
const queentanId = "10000000-0000-4000-8000-000000000002";
const difa56Id = "10000000-0000-4000-8000-000000000003";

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

  // Mirror exact production admin accounts (all 3 initially 'sales')
  await db.exec(`
    insert into auth.users(id, email, email_confirmed_at) values
      ('${difaId}', 'difa@example.invalid', now()),
      ('${queentanId}', 'queentan@example.invalid', now()),
      ('${difa56Id}', 'difa56@example.invalid', now());
    insert into admin_profiles(id, username, role) values
      ('${difa56Id}', 'Difa56', 'sales'),
      ('${queentanId}', 'queentan', 'sales'),
      ('${difaId}', 'Difa', 'sales');
  `);

  await db.exec(await migration("20261129120000_admin_dynamic_invitations_foundation"));
  const roleMigration = await migration("20261129130000_assign_multi_owner_roles");
  await db.exec(roleMigration);
  await db.exec(roleMigration); // Idempotent verification
});

after(async () => {
  await db?.close();
});

test("Role assignment promotes Difa & queentan to equal Owners, keeps Difa56 as Sales, and creates zero duplicate accounts", async () => {
  const profiles = (
    await db.query("select username, role from admin_profiles order by username asc")
  ).rows;
  assert.deepEqual(profiles, [
    { username: "Difa", role: "owner" },
    { username: "Difa56", role: "sales" },
    { username: "queentan", role: "owner" },
  ]);

  // Both owners resolve via resolve_admin_login with identical 'owner' role
  const difaLogin = (await asRole("service_role", null, "select * from resolve_admin_login('difa')")).rows[0];
  const queentanLogin = (await asRole("service_role", null, "select * from resolve_admin_login('QUEENTAN')")).rows[0];
  const difa56Login = (await asRole("service_role", null, "select * from resolve_admin_login('Difa56')")).rows[0];

  assert.equal(difaLogin.role, "owner");
  assert.equal(queentanLogin.role, "owner");
  assert.equal(difa56Login.role, "sales");
});

test("Difa and queentan have identical equal Owner RLS permissions and separate audit attribution", async () => {
  const c1 = (
    await asRole(
      "authenticated",
      difaId,
      "insert into customers(full_name, whatsapp_phone, notes, created_by) values ('Klien Difa', '628111111111', 'Order 1', $1) returning id",
      [difaId],
    )
  ).rows[0];

  const c2 = (
    await asRole(
      "authenticated",
      queentanId,
      "insert into customers(full_name, whatsapp_phone, notes, created_by) values ('Klien Queentan', '628222222222', 'Order 2', $1) returning id",
      [queentanId],
    )
  ).rows[0];

  // Both owners see ALL customers equally (no hierarchy!)
  const difaView = (await asRole("authenticated", difaId, "select id from customers order by id")).rows;
  const queentanView = (await asRole("authenticated", queentanId, "select id from customers order by id")).rows;
  assert.equal(difaView.length, 2);
  assert.deepEqual(difaView, queentanView);

  // queentan can update customer created by Difa and vice versa
  const updatedByQueentan = await asRole(
    "authenticated",
    queentanId,
    "update customers set notes = 'Updated by queentan' where id = $1 returning id",
    [c1.id],
  );
  assert.equal(updatedByQueentan.rows.length, 1);

  // Both owners can append their own audit records and read each other's audit trail
  await asRole(
    "authenticated",
    difaId,
    "insert into admin_audit_logs(actor_id, actor_role, action, entity_type, entity_id, metadata) values ($1, 'owner', 'create_customer', 'customer', $2, '{\"username\":\"Difa\"}')",
    [difaId, c1.id],
  );
  await asRole(
    "authenticated",
    queentanId,
    "insert into admin_audit_logs(actor_id, actor_role, action, entity_type, entity_id, metadata) values ($1, 'owner', 'create_customer', 'customer', $2, '{\"username\":\"queentan\"}')",
    [queentanId, c2.id],
  );

  // Neither owner can spoof the other owner's actor_id in audit log!
  await assert.rejects(
    asRole(
      "authenticated",
      queentanId,
      "insert into admin_audit_logs(actor_id, actor_role, action, entity_type) values ($1, 'owner', 'spoofed', 'customer')",
      [difaId],
    ),
    /row-level security/,
  );

  // Sales (Difa56) sees 0 customers & 0 audit logs & cannot insert/update customers
  assert.equal((await asRole("authenticated", difa56Id, "select * from customers")).rows.length, 0);
  assert.equal((await asRole("authenticated", difa56Id, "select * from admin_audit_logs")).rows.length, 0);
  await assert.rejects(
    asRole(
      "authenticated",
      difa56Id,
      "insert into customers(full_name, whatsapp_phone) values ('Bypass', '628333333333')",
    ),
    /row-level security/,
  );
});

test("Role demotion immediately revokes Owner access on active session; promotion never locks out session", async () => {
  let liveRole = "owner";
  const query = {
    select() { return this; },
    eq() { return this; },
    async maybeSingle() {
      return { data: { id: difaId, username: "Difa", role: liveRole } };
    },
  };
  const auth = await loadTs("lib/admin-auth.ts", {
    "server-only": {},
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "@/lib/admin-security": {
      getAdminLoginConfiguration: () => ({}),
      hasFreshAdminSession: async () => true,
    },
    "@/lib/supabase/server": {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: difaId } } }) },
        from: () => query,
      }),
    },
  });

  // Active owner session works
  assert.equal((await auth.getOwnerAdmin()).status, "ok");

  // Demote in DB -> IMMEDIATELY blocked on next request (zero stale elevated permissions)
  liveRole = "sales";
  assert.deepEqual(await auth.getOwnerAdmin(), { status: "forbidden", role: "sales" });
  await assert.rejects(auth.requireOwner(), /redirect:\/admin\/catalog\?denied=owner/);
  // Still NOT locked out of sales catalog!
  assert.equal((await auth.requireAdmin()).profile.role, "sales");

  // Promote back to owner -> IMMEDIATELY regains owner access without lockout
  liveRole = "owner";
  assert.equal((await auth.getOwnerAdmin()).status, "ok");
});

test("Owner API route (/admin/api/owner/customers) enforces 401/403/200 and blocks cross-site & sales", async () => {
  let authState = { status: "unauthenticated" };
  const security = await loadTs("lib/admin-security.ts", {
    "server-only": {},
    "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
    "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
    "@supabase/supabase-js": { createClient: () => ({}) },
  });
  const caps = await loadTs("lib/template-capabilities.ts", {});
  const contract = await loadTs("lib/template-contract.ts", {
    "@/lib/catalog-settings": { TEMPLATE_CATEGORY_IDS: ["spesial", "animasi", "minimalis", "interactive"] },
    "@/lib/template-capabilities": caps,
  });
  const route = await loadTs("app/admin/api/owner/customers/route.ts", {
    "@/lib/admin-auth": { getOwnerAdmin: async () => authState },
    "@/lib/admin-audit": { recordAdminAudit: async () => true },
    "@/lib/admin-security": security,
    "@/lib/template-contract": contract,
    "@/lib/template-capabilities": caps,
  });

  // Cross-site blocked
  const crossSite = await route.GET(
    new Request("https://indifdigital.my.id/admin/api/owner/customers", {
      headers: { "sec-fetch-site": "cross-site" },
    }),
  );
  assert.equal(crossSite.status, 403);

  // Anonymous -> 401
  const anonRes = await route.GET(new Request("https://indifdigital.my.id/admin/api/owner/customers"));
  assert.equal(anonRes.status, 401);

  // Sales (Difa56) -> 403 Forbidden
  authState = { status: "forbidden", role: "sales" };
  const salesRes = await route.GET(new Request("https://indifdigital.my.id/admin/api/owner/customers"));
  assert.equal(salesRes.status, 403);

  // Both Owners (Difa & queentan) -> 200 OK
  for (const [id, username] of [[difaId, "Difa"], [queentanId, "queentan"]]) {
    authState = {
      status: "ok",
      admin: {
        profile: { id, username, role: "owner" },
        supabase: {
          from: () => ({
            select: () => ({ order: async () => ({ data: [{ id: "c1", full_name: "Test" }], error: null }) }),
          }),
        },
      },
    };
    const ownerRes = await route.GET(new Request("https://indifdigital.my.id/admin/api/owner/customers"));
    assert.equal(ownerRes.status, 200);
    assert.equal(ownerRes.headers.get("cache-control"), "private, no-store");
    const body = await ownerRes.json();
    assert.equal(body.actor.username, username);
    assert.equal(body.customers.length, 1);
  }
});

test("Customer server actions block Sales before touching DB and record Owner audit entries", async () => {
  let dbCalls = 0;
  const auditEvents = [];
  let authState = { status: "forbidden", role: "sales" };

  const security = await loadTs("lib/admin-security.ts", {
    "server-only": {},
    "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
    "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
    "@supabase/supabase-js": { createClient: () => ({}) },
  });
  const caps = await loadTs("lib/template-capabilities.ts", {});
  const contract = await loadTs("lib/template-contract.ts", {
    "@/lib/catalog-settings": { TEMPLATE_CATEGORY_IDS: ["spesial", "animasi", "minimalis", "interactive"] },
    "@/lib/template-capabilities": caps,
  });
  const actions = await loadTs("app/admin/customers/actions.ts", {
    "next/cache": { revalidatePath: () => {} },
    "@/lib/admin-auth": { getOwnerAdmin: async () => authState },
    "@/lib/admin-security": security,
    "@/lib/template-contract": contract,
    "@/lib/template-capabilities": caps,
    "@/lib/admin-audit": {
      recordAdminAudit: async (_sb, entry) => {
        auditEvents.push(entry);
        return true;
      },
    },
  });

  const form = new FormData();
  form.set("fullName", "Putri Rahmawati");
  form.set("whatsappPhone", "081234567890");
  form.set("email", "putri@example.com");
  form.set("notes", "Paket 1 Tahun");

  // Sales blocked
  const salesAttempt = await actions.saveCustomer({}, form);
  assert.match(salesAttempt.error, /Owner/i);
  assert.equal(dbCalls, 0);

  // Owner (queentan) succeeds & writes audit log
  authState = {
    status: "ok",
    admin: {
      profile: { id: queentanId, username: "queentan", role: "owner" },
      supabase: {
        from: () => ({
          insert: () => {
            dbCalls++;
            return { select: () => ({ single: async () => ({ data: { id: "99999999-9999-4999-8999-999999999999" }, error: null }) }) };
          },
        }),
      },
    },
  };
  const ownerAttempt = await actions.saveCustomer({}, form);
  assert.equal(ownerAttempt.success, true);
  assert.equal(dbCalls, 1);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].actorId, queentanId);
  assert.equal(auditEvents[0].action, "create_customer");
});

test("resolveAdminLogin gracefully falls back to legacy resolve_sales_admin_login before Fase 1 SQL is applied", async () => {
  const keys = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    Object.assign(process.env, {
      NEXT_PUBLIC_SUPABASE_URL: "https://qa.invalid",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "qa",
      SUPABASE_SECRET_KEY: "qa-secret",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0xQA",
    });
    const security = await loadTs("lib/admin-security.ts", {
      "server-only": {},
      "@/lib/supabase/admin-cookie-options": { adminCookieOptions: {} },
      "next/headers": { cookies: async () => ({}), headers: async () => new Headers() },
      "@supabase/supabase-js": {
        createClient: () => ({
          rpc: async (fnName) => {
            if (fnName === "resolve_admin_login") {
              return { data: null, error: { code: "PGRST202", message: "Could not find function resolve_admin_login" } };
            }
            if (fnName === "resolve_sales_admin_login") {
              return { data: [{ user_id: difa56Id, email: "difa56@example.invalid" }], error: null };
            }
            return { data: null, error: { message: "unexpected" } };
          },
        }),
      },
    });
    const resolved = await security.resolveAdminLogin("Difa56");
    assert.deepEqual(resolved, {
      status: "found",
      userId: difa56Id,
      email: "difa56@example.invalid",
      role: "sales",
    });
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});
