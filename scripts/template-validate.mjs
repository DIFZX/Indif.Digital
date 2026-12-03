#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const tsCache = new Map();

function loadTsModule(relPath, aliasOverrides = {}) {
  const absPath = path.resolve(ROOT, relPath);
  if (tsCache.has(absPath)) return tsCache.get(absPath);
  const source = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  tsCache.set(absPath, mod.exports);
  const customRequire = (spec) => {
    if (spec in aliasOverrides) return aliasOverrides[spec];
    if (spec === "server-only") return {};
    if (spec.startsWith("@/")) {
      const targetBase = path.resolve(ROOT, spec.slice(2));
      for (const candidate of [`${targetBase}.ts`, `${targetBase}.tsx`, path.join(targetBase, "index.ts")]) {
        if (fs.existsSync(candidate)) {
          return loadTsModule(path.relative(ROOT, candidate), aliasOverrides);
        }
      }
    }
    if (spec.startsWith("./") || spec.startsWith("../")) {
      const targetBase = path.resolve(path.dirname(absPath), spec);
      if (targetBase.endsWith(".json") && fs.existsSync(targetBase)) {
        return JSON.parse(fs.readFileSync(targetBase, "utf8"));
      }
      for (const candidate of [`${targetBase}.ts`, `${targetBase}.tsx`, path.join(targetBase, "index.ts")]) {
        if (fs.existsSync(candidate)) {
          return loadTsModule(path.relative(ROOT, candidate), aliasOverrides);
        }
      }
    }
    return require(spec);
  };
  new Function("require", "module", "exports", outputText)(customRequire, mod, mod.exports);
  tsCache.set(absPath, mod.exports);
  return mod.exports;
}

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}
function warn(msg) {
  warnings.push(msg);
}

// Parse optional --fixture <jsonPath> [--root <fixtureRoot>]
const argv = process.argv.slice(2);
let fixturePath = null;
let fixtureRoot = ROOT;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--fixture") fixturePath = path.resolve(String(argv[++i] ?? ""));
  if (argv[i] === "--root") fixtureRoot = path.resolve(String(argv[++i] ?? ROOT));
}

const capabilitiesMod = loadTsModule("lib/template-capabilities.ts");
const contractMod = loadTsModule("lib/template-contract.ts");
const photoEditorMod = loadTsModule("lib/photo-editor-registry.ts");
const rulesMod = loadTsModule("lib/invitation-rules.ts");
const catalogMod = loadTsModule("lib/catalog-settings.ts");

if (fixturePath) {
  if (!fs.existsSync(fixturePath)) {
    console.error(`ERROR: Fixture file tidak ditemukan: ${fixturePath}`);
    process.exit(1);
  }
  const rawFixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  const check = contractMod.validateTemplateContract(rawFixture.contract);
  if (!check.valid) {
    for (const err of check.errors) fail(`Fixture contract error: ${err}`);
  } else {
    const c = check.contract;
    const rendererFull = path.resolve(fixtureRoot, c.rendererPath);
    if (!fs.existsSync(rendererFull)) {
      fail(`Fixture rendererPath tidak ditemukan: ${rendererFull}`);
    } else {
      const rendererSrc = fs.readFileSync(rendererFull, "utf8");
      if (!rendererSrc.includes(c.rendererKey)) {
        fail(`Fixture renderer tidak mengekspor komponen "${c.rendererKey}".`);
      }
      if (!rendererSrc.includes("resolveMediaUrl")) {
        fail(`Fixture renderer "${c.slug}" wajib menggunakan resolveMediaUrl.`);
      }
      if (!rendererSrc.includes("data-photo-slot")) {
        fail(`Fixture renderer "${c.slug}" wajib menandai slot foto dengan data-photo-slot.`);
      }
      if (!rendererSrc.includes('data-photo-exclude="true"') && !rendererSrc.includes("data-photo-exclude={'true'}")) {
        fail(`Fixture renderer "${c.slug}" wajib memberi data-photo-exclude="true" pada elemen dekoratif.`);
      }
      for (const namedSlot of c.photoSlots.namedSlots) {
        if (!rendererSrc.includes(`data-photo-slot="${namedSlot}"`)) {
          fail(`Fixture renderer "${c.slug}" belum memiliki atribut data-photo-slot="${namedSlot}" sesuai deklarasi kontrak.`);
        }
      }
    }
    if (c.photoEditor.modeBAllowedSlots.some((s) => s.startsWith("gallery::") || s === "gallery")) {
      fail(`Fixture "${c.slug}" tidak boleh mengaktifkan Mode B pada slot galeri.`);
    }
    const ogPath = rawFixture.demoData?.theme_overrides?.og_image_path ?? "";
    if (!/\.jpe?g$/i.test(String(ogPath))) {
      fail(`Fixture demoData.theme_overrides.og_image_path wajib berformat JPEG (.jpg/.jpeg).`);
    }
    if (!String(ogPath).startsWith("r2://templates/")) {
      fail(`Fixture og_image_path baru wajib menggunakan URI Cloudflare R2 (r2://templates/...).`);
    }
    if (rulesMod.LEGACY_PROTECTED_SLUGS.includes(c.slug)) {
      fail(`Fixture slug "${c.slug}" menabrak pelanggan production terkunci!`);
    }
  }

  if (errors.length > 0) {
    console.error(`[TEMPLATE FIXTURE VALIDATION FAILED] ${errors.length} error:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`[TEMPLATE FIXTURE VALIDATION OK] Fixture "${rawFixture.contract.slug}" memenuhi seluruh kontrak.`);
  process.exit(0);
}

// Full repository contract & parity validation
const contracts = Object.values(contractMod.TEMPLATE_CONTRACTS);
const publicCapSlugs = new Set(Object.keys(capabilitiesMod.TEMPLATE_CAPABILITIES));
const variantCapSlugs = new Set(Object.keys(capabilitiesMod.CUSTOM_TEMPLATE_VARIANT_CAPABILITIES));
const allCapSlugs = new Set([...publicCapSlugs, ...variantCapSlugs]);
const photoMatrixSlugs = new Set(Object.keys(photoEditorMod.TEMPLATE_PHOTO_EDITOR_MATRIX));

const invitationViewSrc = fs.readFileSync(path.join(ROOT, "components/invitation-view.tsx"), "utf8");
const catalogSettingsSrc = fs.readFileSync(path.join(ROOT, "lib/catalog-settings.ts"), "utf8");
const slugPageSrc = fs.readFileSync(path.join(ROOT, "app/[slug]/page.tsx"), "utf8");

// 1. Validate every contract entry against Zod schema and cross-check disk & dispatcher
const seenSlugs = new Set();
for (const contract of contracts) {
  if (seenSlugs.has(contract.slug)) {
    fail(`Slug duplikat pada TEMPLATE_CONTRACTS: "${contract.slug}".`);
  }
  seenSlugs.add(contract.slug);

  const schemaRes = contractMod.validateTemplateContract(contract);
  if (!schemaRes.valid) {
    for (const err of schemaRes.errors) {
      fail(`[${contract.slug}] Contract schema error: ${err}`);
    }
  }

  // Check renderer file exists and exports rendererKey
  const rendererFull = path.join(ROOT, contract.rendererPath);
  if (!fs.existsSync(rendererFull)) {
    fail(`[${contract.slug}] Renderer file tidak ditemukan: ${contract.rendererPath}`);
  } else {
    const rendererSrc = fs.readFileSync(rendererFull, "utf8");
    if (!rendererSrc.includes(contract.rendererKey)) {
      fail(`[${contract.slug}] Renderer file ${contract.rendererPath} tidak mendefinisikan "${contract.rendererKey}".`);
    }
  }

  // Check dispatcher wiring in components/invitation-view.tsx
  if (!invitationViewSrc.includes(contract.rendererKey)) {
    fail(`[${contract.slug}] Renderer "${contract.rendererKey}" belum didaftarkan di components/invitation-view.tsx.`);
  }
  if (contract.slug !== "greeny-flowers" && !invitationViewSrc.includes(`"${contract.slug}"`)) {
    fail(`[${contract.slug}] Slug belum dipetakan pada renderSelectedInvitationTemplate di components/invitation-view.tsx.`);
  }

  // Check capability registry parity & catalog visibility isolation
  if (contract.visibility === "public_catalog") {
    if (!publicCapSlugs.has(contract.slug)) {
      fail(`[${contract.slug}] Template public_catalog hilang dari TEMPLATE_CAPABILITIES.`);
    }
    if (!catalogSettingsSrc.includes(`"${contract.slug}"`) && !catalogSettingsSrc.includes(`${contract.slug}:`)) {
      fail(`[${contract.slug}] Template public_catalog belum memiliki mapping thumbnail di lib/catalog-settings.ts.`);
    }
  } else {
    if (publicCapSlugs.has(contract.slug)) {
      fail(`[${contract.slug}] Variant custom_private TIDAK BOLEH masuk ke TEMPLATE_CAPABILITIES (katalog publik).`);
    }
    if (!variantCapSlugs.has(contract.slug)) {
      fail(`[${contract.slug}] Variant custom_private hilang dari CUSTOM_TEMPLATE_VARIANT_CAPABILITIES.`);
    }
    if (!contract.baseTemplateSlug || !publicCapSlugs.has(contract.baseTemplateSlug)) {
      fail(`[${contract.slug}] baseTemplateSlug "${contract.baseTemplateSlug}" tidak terdaftar di katalog.`);
    }
    const resolvedCap = capabilitiesMod.resolveEffectiveTemplateCapabilities(contract.baseTemplateSlug, {
      template_variant: contract.slug,
    });
    if (resolvedCap.slug !== contract.slug) {
      fail(`[${contract.slug}] resolveEffectiveTemplateCapabilities gagal mengenali variant.`);
    }
    const resolvedPe = photoEditorMod.resolveTemplatePhotoEditorSpec(contract.baseTemplateSlug, {
      template_variant: contract.slug,
    });
    if (resolvedPe.slug !== contract.slug) {
      fail(`[${contract.slug}] resolveTemplatePhotoEditorSpec gagal mengenali variant.`);
    }
  }

  // Check Photo Editor matrix parity & Mode B gallery safety
  if (!photoMatrixSlugs.has(contract.slug)) {
    fail(`[${contract.slug}] Hilang dari TEMPLATE_PHOTO_EDITOR_MATRIX.`);
  }
  if (contract.photoEditor.modeBAllowedSlots.some((s) => s.startsWith("gallery::") || s === "gallery")) {
    fail(`[${contract.slug}] Kontrak tidak boleh mengaktifkan Mode B pada slot galeri.`);
  }
  if (contract.assetManifest.storageMode === "r2_native") {
    const rendererFullR2 = path.join(ROOT, contract.rendererPath);
    if (fs.existsSync(rendererFullR2)) {
      const rSrc = fs.readFileSync(rendererFullR2, "utf8");
      if (!rSrc.includes("data-photo-slot")) {
        fail(`[${contract.slug}] Template r2_native baru wajib mendeklarasikan data-photo-slot di renderer.`);
      }
      if (!rSrc.includes("data-photo-exclude")) {
        fail(`[${contract.slug}] Template r2_native baru wajib menandai ornamen dekoratif dengan data-photo-exclude.`);
      }
    }
  }

  // Check category validity
  if (!catalogMod.isTemplateCategory(contract.category)) {
    fail(`[${contract.slug}] Kategori "${contract.category}" tidak valid.`);
  }
}

// 2. Check no capability or photo editor entry is orphaned outside TEMPLATE_CONTRACTS
for (const slug of allCapSlugs) {
  if (!seenSlugs.has(slug)) {
    fail(`Template "${slug}" ada di lib/template-capabilities.ts tetapi belum memiliki kontrak di lib/template-contract.ts.`);
  }
}
for (const slug of photoMatrixSlugs) {
  if (!seenSlugs.has(slug)) {
    fail(`Template "${slug}" ada di lib/photo-editor-registry.ts tetapi belum memiliki kontrak di lib/template-contract.ts.`);
  }
}

// 3. Check every folder inside components/templates/ is accounted for (only `prewedding` is allowed as shared engine)
const SHARED_TEMPLATE_ENGINE_DIRS = new Set(["prewedding"]);
const templateDirs = fs
  .readdirSync(path.join(ROOT, "components/templates"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

for (const dirName of templateDirs) {
  if (SHARED_TEMPLATE_ENGINE_DIRS.has(dirName)) continue;
  if (!seenSlugs.has(dirName)) {
    fail(`Folder components/templates/${dirName} belum terdaftar pada TEMPLATE_CONTRACTS!`);
  }
}

// 4. Verify 7 locked production clients remain protected in invitation-rules.ts
const expectedLocked = [
  "nisa-dan-catur",
  "james-dan-dina",
  "sari-dan-andi",
  "putri-dan-al",
  "tania-dan-idil",
  "angga-dan-asyifa",
  "dina-dan-deden",
];
for (const slug of expectedLocked) {
  if (!rulesMod.LEGACY_PROTECTED_SLUGS.includes(slug)) {
    fail(`Pelanggan production terkunci "${slug}" hilang dari LEGACY_PROTECTED_SLUGS!`);
  }
}
if (!rulesMod.PERMANENT_LEGACY_IDS.includes("a3096757-c977-4815-8f1a-e1414e31bea2")) {
  fail(`ID Tania & Idil hilang dari PERMANENT_LEGACY_IDS!`);
}
if (!rulesMod.PERMANENT_LEGACY_IDS.includes("f65d7e2c-d8b0-4ef4-837f-da197436a603")) {
  fail(`ID Angga & Asyifa hilang dari PERMANENT_LEGACY_IDS!`);
}
if (!rulesMod.PERMANENT_LEGACY_IDS.includes("9fe9e96d-8d4d-4a0d-aa19-fc146edf4f93")) {
  fail(`ID Dina & Deden hilang dari PERMANENT_LEGACY_IDS!`);
}

// 5. Verify Open Graph metadata support in app/[slug]/page.tsx
if (!slugPageSrc.includes("og_image_path") || !slugPageSrc.includes("openGraph")) {
  fail("app/[slug]/page.tsx wajib mempertahankan dukungan Open Graph (og_image_path).");
}

// 6. Verify exact 13-slide baseline of majestic-minang-slide without touching production renderer
const slideConfigMod = loadTsModule("components/templates/majestic-minang-slide/slide-config.ts");
if (!Array.isArray(slideConfigMod.MAJESTIC_MINANG_SLIDES) || slideConfigMod.MAJESTIC_MINANG_SLIDES.length !== 13) {
  fail(
    `Jumlah slide aktual MAJESTIC_MINANG_SLIDES tidak sesuai ekspektasi 13 (ditemukan ${slideConfigMod.MAJESTIC_MINANG_SLIDES?.length}).`,
  );
}

const publicCount = contracts.filter((c) => c.visibility === "public_catalog").length;
const privateCount = contracts.filter((c) => c.visibility === "custom_private").length;

if (warnings.length > 0) {
  for (const w of warnings) console.warn(`[WARN] ${w}`);
}

if (errors.length > 0) {
  console.error(`[TEMPLATE VALIDATION FAILED] ${errors.length} pelanggaran ditemukan:`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `[TEMPLATE VALIDATION OK] ${contracts.length} kontrak lolos (${publicCount} katalog publik + ${privateCount} custom private variant, 1 shared engine: prewedding, 7 pelanggan production terkunci, 13 slide majestic-minang-slide terverifikasi).`,
);
