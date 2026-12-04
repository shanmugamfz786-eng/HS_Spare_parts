import { NextResponse } from "next/server";
import { getAdminCategories } from "@/features/admin/service";
import {
  NAVBAR_CATEGORIES,
  ensureStockClearanceAtEnd,
  resolveCanonicalCategorySlug,
  isCategoryDeleted,
  isSubcategoryDeleted,
} from "@/lib/constants/navigation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const adminCats = await getAdminCategories(null, { allowPublic: true });

    const navCategories = adminCats
      .filter(
        (c) =>
          c.isTopNav &&
          !isCategoryDeleted(c.slug) &&
          !isCategoryDeleted(resolveCanonicalCategorySlug(c.slug)) &&
          !isCategoryDeleted(c.name)
      )
      .map((c) => {
        const canonical = resolveCanonicalCategorySlug(c.slug).toLowerCase();
        const navMatch = NAVBAR_CATEGORIES.find(
          (n) =>
            n.slug.toLowerCase() === c.slug.toLowerCase() ||
            resolveCanonicalCategorySlug(n.slug).toLowerCase() === canonical
        );

        const subMap = new Map<string, { name: string; slug: string }>();
        for (const s of (c.subcategories || [])) {
          if (!isSubcategoryDeleted(c.slug, s.slug) && !isSubcategoryDeleted(canonical, s.slug)) {
            subMap.set(s.slug.toLowerCase(), s);
          }
        }
        for (const s of (navMatch?.subcategories || [])) {
          if (!isSubcategoryDeleted(c.slug, s.slug) && !isSubcategoryDeleted(canonical, s.slug)) {
            if (!subMap.has(s.slug.toLowerCase())) {
              subMap.set(s.slug.toLowerCase(), s);
            }
          }
        }
        const combinedSubs = Array.from(subMap.values());
        combinedSubs.sort((a, b) => {
          if (a.name.toLowerCase() === "others") return 1;
          if (b.name.toLowerCase() === "others") return -1;
          return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        });

        return {
          id: c.slug,
          name: c.name,
          slug: c.slug,
          href: navMatch?.href || `/categories/${c.slug}`,
          isDirectLink: navMatch?.isDirectLink,
          badge: navMatch?.badge,
          subcategories: combinedSubs,
        };
      });

    return NextResponse.json(ensureStockClearanceAtEnd(navCategories));
  } catch {
    return NextResponse.json(ensureStockClearanceAtEnd(NAVBAR_CATEGORIES));
  }
}
