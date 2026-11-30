import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { consumeAdminActionRateLimit, verifySameOriginAdminRequest } from "@/lib/admin-security";
import {
  executePutriDanAlConversion,
  executePutriDanAlRollbackToLegacy,
  PUTRI_DAN_AL_EXCLUSIVE_FILES,
  PUTRI_DAN_AL_SHARED_TEMPLATE_DEPENDENCIES,
  stageAndPromotePutriDanAlMediaToR2,
  verifyPutriDanAlLocalFiles,
} from "@/lib/migrations/putri-dan-al";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("audit") }),
  z.object({
    action: z.literal("simulate_convert"),
    confirmSlug: z.string(),
    useR2SandboxUpload: z.boolean().optional().default(false),
  }),
  z.object({ action: z.literal("rollback_legacy") }),
]);

export async function POST(request: Request) {
  const originCheck = verifySameOriginAdminRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const auth = await getOwnerAdmin();
  if (auth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Autentikasi admin diperlukan." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (auth.status === "forbidden") {
    return NextResponse.json(
      { error: "Akses ditolak. Endpoint migrasi khusus role Owner." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const rl = consumeAdminActionRateLimit(`mig-putri:${auth.admin.profile.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan migrasi. Coba lagi sebentar." },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Payload migrasi tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { supabase, profile } = auth.admin;
  const actor = { id: profile.id, username: profile.username, role: profile.role };

  if (parsed.data.action === "audit") {
    const audit = verifyPutriDanAlLocalFiles();
    return NextResponse.json(
      {
        ...audit,
        exclusiveFileCount: PUTRI_DAN_AL_EXCLUSIVE_FILES.length,
        sharedDependencyCount: PUTRI_DAN_AL_SHARED_TEMPLATE_DEPENDENCIES.length,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  // Hard block running conversion against live production unless explicitly unlocked in future phase
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PUTRI_AL_PRODUCTION_CUTOVER !== "true"
  ) {
    return NextResponse.json(
      {
        error:
          "Cutover production Putri & AL dikunci pada Fase 4 sesuai instruksi pemilik proyek. Gunakan lingkungan pengujian terisolasi.",
      },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (parsed.data.action === "simulate_convert") {
    let r2MediaPatch: Record<string, unknown> | null = null;
    let promotedObjects: Awaited<
      ReturnType<typeof stageAndPromotePutriDanAlMediaToR2>
    >["promotedPublicObjects"] = [];

    if (parsed.data.useR2SandboxUpload && parsed.data.confirmSlug.trim().toLowerCase() === "putri-dan-al") {
      const staged = await stageAndPromotePutriDanAlMediaToR2({ mode: "sandbox_test" });
      r2MediaPatch = staged.r2MediaPatch;
      promotedObjects = staged.promotedPublicObjects;
    }

    const res = await executePutriDanAlConversion(supabase, actor, {
      confirmSlug: parsed.data.confirmSlug,
      r2MediaPatch,
      promotedObjects,
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error, code: res.code },
        { status: res.status, headers: NO_STORE_HEADERS },
      );
    }

    revalidatePath("/putri-dan-al");
    revalidatePath("/admin/invitations");
    return NextResponse.json(res.data, { status: 200, headers: NO_STORE_HEADERS });
  }

  const rbRes = await executePutriDanAlRollbackToLegacy(supabase, actor);
  if (!rbRes.ok) {
    return NextResponse.json({ error: rbRes.error }, { status: rbRes.status, headers: NO_STORE_HEADERS });
  }
  revalidatePath("/putri-dan-al");
  revalidatePath("/admin/invitations");
  return NextResponse.json(rbRes.data, { status: 200, headers: NO_STORE_HEADERS });
}
