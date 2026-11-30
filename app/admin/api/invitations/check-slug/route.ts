import { NextResponse } from "next/server";
import { getOwnerAdmin } from "@/lib/admin-auth";
import { verifySameOriginAdminRequest } from "@/lib/admin-security";
import { checkInvitationSlugAvailability } from "@/lib/invitation-cms-service";
import { suggestSlugFromNames } from "@/lib/invitation-rules";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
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
      { error: "Akses ditolak. Endpoint ini khusus role Owner." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const url = new URL(request.url);
  const rawSlug = url.searchParams.get("slug") ?? "";
  const excludeId = url.searchParams.get("excludeId");
  const brideShort = url.searchParams.get("brideShort") ?? "";
  const groomShort = url.searchParams.get("groomShort") ?? "";

  const candidateSlug = rawSlug.trim() || suggestSlugFromNames(brideShort, groomShort);
  const result = await checkInvitationSlugAvailability(auth.admin.supabase, candidateSlug, {
    excludeInvitationId: excludeId,
    brideShortName: brideShort,
    groomShortName: groomShort,
  });

  return NextResponse.json(
    {
      ...result,
      suggestedFromNames: suggestSlugFromNames(brideShort, groomShort),
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
