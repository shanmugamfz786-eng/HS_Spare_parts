import type { MetadataRoute } from "next";
import { eq, desc } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { products } from "@/lib/db/schema/catalogue";
import { getAdminCategories } from "@/features/admin/service";
import {
  isCategoryDeleted,
  isSubcategoryDeleted,
  resolveCanonicalCategorySlug,
} from "@/lib/constants/navigation";

export const dynamic = "force-dynamic";

const SITE_URL = "https://www.hsspareparts.in";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const urlMap = new Map<string, MetadataRoute.Sitemap[number]>();

  const addEntry = (
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
    priority: number,
    lastModified: Date = now
  ) => {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const fullUrl = `${SITE_URL}${normalizedPath === "/" ? "" : normalizedPath}`;
    if (!urlMap.has(fullUrl)) {
      urlMap.set(fullUrl, {
        url: fullUrl,
        lastModified,
        changeFrequency,
        priority,
      });
    }
  };

  // 1. Core public pages
  addEntry("/", "daily", 1.0);
  addEntry("/products", "daily", 0.9);
  addEntry("/categories", "weekly", 0.9);
  addEntry("/search", "weekly", 0.7);
  addEntry("/track-order", "monthly", 0.5);

  // 2. Public legal & informational pages
  const policySlugs = [
    "privacy-policy",
    "return-refund-policy",
    "cancellation-policy",
    "terms",
    "grievance-redressal",
    "shipping-policy",
    "faq",
  ];
  for (const slug of policySlugs) {
    addEntry(`/pages/${slug}`, "monthly", 0.4);
  }

  // 3. Categories & subcategories
  try {
    const adminCats = await getAdminCategories(null, { allowPublic: true });
    for (const cat of adminCats) {
      if (!cat.isTopNav) continue;
      const canonical = resolveCanonicalCategorySlug(cat.slug);
      if (
        isCategoryDeleted(cat.slug) ||
        isCategoryDeleted(canonical) ||
        isCategoryDeleted(cat.name)
      ) {
        continue;
      }

      addEntry(`/categories/${cat.slug}`, "weekly", 0.8);

      for (const sub of cat.subcategories || []) {
        if (isSubcategoryDeleted(cat.slug, sub.slug) || isSubcategoryDeleted(canonical, sub.slug)) {
          continue;
        }
        addEntry(`/categories/${cat.slug}/${sub.slug}`, "weekly", 0.7);
      }
    }
  } catch {
    // Non-fatal fallback
  }

  // 4. Active database products
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const productRows = await db
          .select({
            id: products.id,
            updatedAt: products.updatedAt,
          })
          .from(products)
          .where(eq(products.status, "active"))
          .orderBy(desc(products.updatedAt))
          .limit(5000);

        for (const row of productRows) {
          addEntry(
            `/products/${row.id}`,
            "daily",
            0.8,
            row.updatedAt ? new Date(row.updatedAt) : now
          );
        }
      } catch {
        // Non-fatal if DB is temporarily unreachable
      }
    }
  }

  return Array.from(urlMap.values());
}
