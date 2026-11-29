import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { requireAdmin } from "@/lib/admin-auth";
import { isTemplateCategory } from "@/lib/catalog-settings";
import { AdminCatalogView } from "../catalog-view";

export const metadata: Metadata = {
  title: `Katalog Template | ${BRAND.name}`,
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; category?: string; denied?: string }>;
}) {
  const admin = await requireAdmin();
  const query = await searchParams;
  const archived = query.view === "archived";
  const category = isTemplateCategory(query.category) ? query.category : "all";

  return (
    <AdminCatalogView
      admin={admin}
      archived={archived}
      category={category}
      basePath="/admin/catalog"
      deniedOwner={query.denied === "owner"}
    />
  );
}
