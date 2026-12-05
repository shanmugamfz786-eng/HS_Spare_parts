import "server-only";
import { and, eq, gte, lte, desc, asc, sql, count } from "drizzle-orm";
import { getDb, type DbClient } from "@/lib/db";
import {
  products,
  brands,
  categories,
  productImages,
  productVariants,
  productSpecifications,
  inventory,
} from "@/lib/db/schema/catalogue";
import {
  vehicleMakes,
  vehicleModels,
  vehicleVariants,
  productFitments,
} from "@/lib/db/schema/fitment";
import {
  productSearchQuerySchema,
  type RawProductSearchParams,
  type ValidatedProductSearchParams,
  type CatalogueSearchResponseDTO,
  type ProductCardDTO,
  type ProductDetailDTO,
  type ProductSpecificationDTO,
  type VehicleFitmentDTO,
  type FilterFacetsDTO,
  type ProductCondition,
} from "@/features/catalogue/schemas";
import { DEMO_FEATURED_PRODUCTS, POPULAR_VEHICLE_MAKES } from "@/lib/constants/demo-catalog";
import { getInMemoryCreatedProducts } from "@/server/catalogue/demo-state";
import { resolveCanonicalCategorySlug } from "@/lib/constants/approved-catalogue";

type ActiveDb = NonNullable<DbClient>;

interface ProductAttributes {
  fitmentHint?: string;
  oemReference?: string;
  isOem?: boolean;
  condition?: "new" | "used" | "unclassified";
  conditionGrade?: string;
  conditionNotes?: string;
  visibleWearOrDefects?: string;
  testedStatus?: string;
  warrantyDetails?: string;
  returnable?: boolean | null;
  returnWindowDays?: number | null;
  origin?: "genuine_oem" | "branded_aftermarket";
  partNumber?: string;
  oemNumber?: string;
  subcategoryId?: string;
  inspectionStatus?: "pending" | "inspected" | "failed";
  fitments?: Array<{
    make?: string;
    model?: string;
    variant?: string;
    yearStart?: number;
    yearEnd?: number | null;
    fuelType?: string;
    transmission?: string;
    engine?: string;
    notes?: string;
  }>;
  partPlacement?: string;
  dimensions?: string;
  colour?: string;
  carModel?: string;
  carVariant?: string;
  yearFrom?: number;
  yearTo?: number | null;
  fuelType?: string;
  transmission?: string;
  engineCapacity?: string;
}

export function parseProductCondition(raw?: unknown): ProductCondition {
  if (raw === "new") return "new";
  if (raw === "used") return "used";
  return "unclassified";
}

interface ProductDbRow {
  id: string;
  sku: string;
  slug: string;
  name: string;
  priceMinor: number;
  compareAtPriceMinor: number | null;
  attributes: unknown;
  brandName: string | null;
  brandSlug: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  primaryImageUrl?: string | null;
  availableQuantity?: number | null;
}

interface FitmentDbRow {
  id: string;
  notes: string | null;
  verifiedStatus: string;
  makeName: string;
  makeSlug: string;
  modelName: string;
  modelSlug: string;
  variantGeneration: string | null;
  variantEngine: string | null;
  variantFuel: string | null;
  yearStart: number;
  yearEnd: number | null;
}

interface ImageDbRow {
  id: string;
  url: string;
  altText: string;
  isPrimary: boolean;
  sortOrder: number;
}

interface VariantDbRow {
  id: string;
  sku: string;
  attributes: Record<string, string | number | boolean> | null;
  priceOverrideMinor: number | null;
  status: string;
}

interface SpecDbRow {
  name: string;
  value: string;
  sortOrder: number;
}

interface FacetCountDbRow {
  name: string;
  slug: string;
  count: number | string;
}

interface MakeDbRow {
  name: string;
  slug: string;
}

/**
 * HS Spare Parts — Server-Side Catalogue & Search Service
 *
 * Implements server-side searching, multi-faceted filtering, sorting,
 * vehicle fitment verification, and pagination.
 *
 * All database operations utilize parameterized Drizzle queries.
 * In environments where DATABASE_URL is unconfigured, falls back
 * safely to transparently labeled demo catalogue structures.
 */

function isExplicitDevOrTest(): boolean {
  return (
    process.env.NODE_ENV === "development" ||
    process.env.NODE_ENV === "test" ||
    process.env.NEXT_PUBLIC_ENABLE_DEMO_CATALOG === "true"
  );
}

function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

interface SearchCacheEntry {
  data: CatalogueSearchResponseDTO;
  timestamp: number;
}
const SEARCH_CACHE_TTL_MS = 120_000; // 2 minutes
const globalForSearchCache = globalThis as typeof globalThis & {
  __hsCatalogueSearchCache?: Map<string, SearchCacheEntry>;
};
const searchCache =
  globalForSearchCache.__hsCatalogueSearchCache ??
  (globalForSearchCache.__hsCatalogueSearchCache = new Map<string, SearchCacheEntry>());

export function invalidateCatalogueCache(): void {
  searchCache.clear();
  cachedDbFacets = null;
}

/**
 * Searches and filters products based on validated query parameters.
 */
export async function searchProducts(
  rawParams: RawProductSearchParams
): Promise<CatalogueSearchResponseDTO> {
  const params: ValidatedProductSearchParams = productSearchQuerySchema.parse(rawParams);

  const cacheKey = JSON.stringify(params);
  if (process.env.NODE_ENV === "production") {
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL_MS) {
      return cached.data;
    }
  }

  // When DATABASE_URL is configured, all operations MUST execute against PostgreSQL
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db) {
      // Configuration is present but pool initialization failed
      return createDatabaseUnavailableResponse(params);
    }
    try {
      const result = await searchProductsFromDatabase(db, params);
      if (process.env.NODE_ENV !== "test") {
        searchCache.set(cacheKey, { data: result, timestamp: Date.now() });
      }
      return result;
    } catch (error) {
      console.warn("[CatalogueService] Database query error, returning safe unavailable state:", error instanceof Error ? error.message : error);
      if (process.env.NODE_ENV === "development") {
        return searchProductsFromDemoCatalog(params);
      }
      // Fail closed with a safe database-unavailable state; NEVER fall back silently to demo products
      return createDatabaseUnavailableResponse(params);
    }
  }

  // DATABASE_URL is not configured: Demo fallback is strictly restricted to development/test environments
  if (isExplicitDevOrTest()) {
    const result = searchProductsFromDemoCatalog(params);
    if (process.env.NODE_ENV !== "test") {
      searchCache.set(cacheKey, { data: result, timestamp: Date.now() });
    }
    return result;
  }

  // In production or unknown environments without DATABASE_URL, fail closed
  return createDatabaseUnavailableResponse(params);
}

/**
 * Executes a parameterized Drizzle query against the PostgreSQL database.
 */
async function searchProductsFromDatabase(
  db: ActiveDb,
  params: ValidatedProductSearchParams
): Promise<CatalogueSearchResponseDTO> {
  const conditions = [eq(products.status, "active")];

  // 1. Text search (Name, SKU, Slug, Description, OEM attributes)
  const searchQuery = params.q || params.partNumber;
  if (searchQuery) {
    const pattern = `%${searchQuery}%`;
    conditions.push(
      sql`(${products.name} ILIKE ${pattern} OR ${products.sku} ILIKE ${pattern} OR ${products.slug} ILIKE ${pattern} OR ${products.description} ILIKE ${pattern} OR ${products.attributes}->>'oemReference' ILIKE ${pattern})`
    );
  }

  // 2. Category filter
  if (params.category) {
    const canonCat = resolveCanonicalCategorySlug(params.category);
    conditions.push(
      sql`${products.categoryId} IN (
        SELECT id FROM ${categories} WHERE slug = ${params.category} OR slug = ${canonCat}
        UNION
        SELECT id FROM ${categories} WHERE parent_id IN (SELECT id FROM ${categories} WHERE slug = ${params.category} OR slug = ${canonCat})
      )`
    );
  }

  // 2b. Subcategory filter
  if (params.subcategory) {
    const sub = params.subcategory;
    const subClean = sub.toLowerCase().replace(/[^a-z0-9]/g, "");
    conditions.push(
      sql`(
        ${products.attributes}->>'subcategoryId' = ${sub}
        OR LOWER(COALESCE(${products.attributes}->>'subcategoryId', '')) = LOWER(${sub})
        OR LOWER(REGEXP_REPLACE(COALESCE(${products.attributes}->>'subcategoryId', ''), '[^a-zA-Z0-9]', '', 'g')) = ${subClean}
        OR ${products.categoryId} IN (SELECT id FROM ${categories} WHERE slug = ${sub})
      )`
    );
  }

  // 3. Brand filter
  if (params.brand && params.brand.length > 0) {
    conditions.push(
      sql`${products.brandId} IN (SELECT id FROM ${brands} WHERE slug IN ${params.brand} OR name IN ${params.brand})`
    );
  }

  // 4. Price range filters (in minor units / paise)
  if (params.minPrice !== undefined) {
    conditions.push(gte(products.priceMinor, params.minPrice * 100));
  }
  if (params.maxPrice !== undefined) {
    conditions.push(lte(products.priceMinor, params.maxPrice * 100));
  }

  // 5. Vehicle fitment filter (Supports relational fitments, JSONB fitments array, hint fallback, and universal items)
  if (params.make || params.model || params.year || params.variant) {
    const makePattern = params.make ? `%${params.make.replace(/-/g, "%")}%` : null;
    const modelPattern = params.model ? `%${params.model.replace(/-/g, "%")}%` : null;
    const variantPattern = params.variant ? `%${params.variant}%` : null;
    const targetYear = params.year ? Number(params.year) : null;

    conditions.push(
      sql`(
        -- 1. Relational product_fitments table (if populated)
        ${products.id} IN (
          SELECT pf.product_id
          FROM ${productFitments} pf
          JOIN ${vehicleVariants} vv ON pf.vehicle_variant_id = vv.id
          JOIN ${vehicleModels} vm ON vv.model_id = vm.id
          JOIN ${vehicleMakes} vmk ON vm.make_id = vmk.id
          WHERE (${params.make ? sql`vmk.slug = ${params.make} OR vmk.name ILIKE ${makePattern}` : sql`1=1`})
            AND (${params.model ? sql`vm.slug = ${params.model} OR vm.name ILIKE ${modelPattern}` : sql`1=1`})
            AND (${targetYear ? sql`vv.year_start <= ${targetYear} AND (vv.year_end IS NULL OR vv.year_end >= ${targetYear})` : sql`1=1`})
            AND (${variantPattern ? sql`(vv.generation ILIKE ${variantPattern} OR vv.id::text = ${params.variant})` : sql`1=1`})
        )
        -- 2. JSONB attributes fitments array
        OR EXISTS (
          SELECT 1 FROM jsonb_array_elements(
            CASE 
              WHEN jsonb_typeof(${products.attributes}->'fitments') = 'array' 
              THEN ${products.attributes}->'fitments' 
              ELSE '[]'::jsonb 
            END
          ) AS fitment
          WHERE (
            ${makePattern ? sql`(fitment->>'make' ILIKE ${makePattern} OR fitment->>'model' ILIKE ${makePattern})` : sql`1=1`}
            AND ${modelPattern ? sql`fitment->>'model' ILIKE ${modelPattern}` : sql`1=1`}
            AND ${targetYear ? sql`(
              (fitment->>'yearStart' IS NULL OR (fitment->>'yearStart')::int <= ${targetYear})
              AND (fitment->>'yearEnd' IS NULL OR (fitment->>'yearEnd')::int >= ${targetYear})
            )` : sql`1=1`}
            AND ${variantPattern ? sql`(fitment->>'variant' IS NULL OR fitment->>'variant' ILIKE ${variantPattern})` : sql`1=1`}
          )
        )
        -- 3. Fitment hint or brand fallback matching
        OR (
          ${makePattern ? sql`(${products.attributes}->>'fitmentHint' ILIKE ${makePattern} OR ${products.brandId} IN (SELECT id FROM ${brands} WHERE slug ILIKE ${makePattern} OR name ILIKE ${makePattern}))` : sql`1=1`}
          AND ${modelPattern ? sql`${products.attributes}->>'fitmentHint' ILIKE ${modelPattern}` : sql`1=1`}
        )
        -- 4. Universal fitment match (products with no fitment constraints or explicit universal hint)
        OR (
          COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(${products.attributes}->'fitments') = 'array' THEN ${products.attributes}->'fitments' ELSE '[]'::jsonb END), 0) = 0
          AND (${products.attributes}->>'fitmentHint' ILIKE '%universal%' OR ${products.attributes}->>'fitmentHint' IS NULL)
        )
      )`
    );
  }

  // 6. Stock availability filter (Only applied when actual inventory records exist)
  if (params.inStockOnly) {
    conditions.push(
      sql`${products.id} IN (
        SELECT inv.product_id
        FROM ${inventory} inv
        GROUP BY inv.product_id
        HAVING SUM(inv.quantity_on_hand - inv.quantity_reserved) > 0
      )`
    );
  }

  // 7. Product condition filter (New vs Pre-Owned/Used)
  // CRITICAL: Never silently classify unknown products as NEW.
  // Explicit condition = "new": include in New results.
  // Explicit condition = "used": include in Pre-Owned results.
  // Missing or invalid condition: classified as Unclassified, and excluded from New/Used results.
  if (params.condition === "new") {
    conditions.push(sql`${products.attributes}->>'condition' = 'new'`);
  } else if (params.condition === "used") {
    conditions.push(sql`${products.attributes}->>'condition' = 'used'`);
  }

  // 8. Product origin filter: Genuine OEM vs Branded Aftermarket
  if (params.origin) {
    conditions.push(
      sql`COALESCE(${products.attributes}->>'origin', CASE WHEN (${products.attributes}->>'isOem')::boolean = true THEN 'genuine_oem' ELSE 'branded_aftermarket' END) = ${params.origin}`
    );
  }

  // 10. Part number or OEM number direct search
  if (params.partNumber) {
    const pTerm = `%${params.partNumber}%`;
    conditions.push(
      sql`(${products.attributes}->>'partNumber' ILIKE ${pTerm} OR ${products.attributes}->>'oemNumber' ILIKE ${pTerm} OR ${products.attributes}->>'oemReference' ILIKE ${pTerm} OR ${products.sku} ILIKE ${pTerm})`
    );
  }

  const whereClause = and(...conditions);

  // Sorting logic
  let orderByClause;
  switch (params.sort) {
    case "price_asc":
      orderByClause = [asc(products.priceMinor), asc(products.id)];
      break;
    case "price_desc":
      orderByClause = [desc(products.priceMinor), asc(products.id)];
      break;
    case "newest":
      orderByClause = [desc(products.createdAt), asc(products.id)];
      break;
    case "relevance":
    default:
      orderByClause = [desc(products.createdAt), asc(products.id)];
      break;
  }

  // Pagination calculation
  const offset = (params.page - 1) * params.pageSize;

  // Execute Count, Product Rows, and Facets concurrently via Promise.all
  const [countResult, rows, facets] = await Promise.all([
    db.select({ total: count() }).from(products).where(whereClause),
    db
      .select({
        id: products.id,
        sku: products.sku,
        slug: products.slug,
        name: products.name,
        priceMinor: products.priceMinor,
        compareAtPriceMinor: products.compareAtPriceMinor,
        attributes: products.attributes,
        brandName: brands.name,
        brandSlug: brands.slug,
        categoryName: categories.name,
        categorySlug: categories.slug,
        primaryImageUrl: sql<string | null>`(
          SELECT pi.url FROM ${productImages} pi 
          WHERE pi.product_id = ${products.id} 
          ORDER BY pi.is_primary DESC, pi.sort_order ASC 
          LIMIT 1
        )`,
        availableQuantity: sql<number>`COALESCE((SELECT SUM(inv.quantity_on_hand - inv.quantity_reserved) FROM ${inventory} inv WHERE inv.product_id = ${products.id}), 0)`,
      })
      .from(products)
      .leftJoin(brands, eq(products.brandId, brands.id))
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(whereClause)
      .orderBy(...orderByClause)
      .limit(params.pageSize)
      .offset(offset),
    buildDatabaseFacets(db),
  ]);

  const totalCount = Number(countResult[0]?.total ?? 0);
  const totalPages = Math.ceil(totalCount / params.pageSize);

  // Map database rows to ProductCardDTOs
  const productDtos: ProductCardDTO[] = (rows as ProductDbRow[]).map((r) => {
    const attrs = r.attributes as ProductAttributes | null;
    const availableQty = Math.max(0, Number(r.availableQuantity ?? 0));
    const inStock = Number(r.availableQuantity ?? 0) > 0;
    return {
      id: r.id,
      sku: r.sku,
      slug: r.slug,
      name: r.name,
      brandName: r.brandName ?? "Unknown Brand",
      brandSlug: r.brandSlug ?? "unknown",
      categoryName: r.categoryName ?? "General",
      categorySlug: r.categorySlug ?? "general",
      priceMinor: r.priceMinor,
      compareAtPriceMinor: r.compareAtPriceMinor,
      primaryImageUrl: r.primaryImageUrl ?? null,
      fitmentHint: attrs?.fitmentHint ?? null,
      oemReference: attrs?.oemReference ?? null,
      condition: parseProductCondition(attrs?.condition),
      origin:
        attrs?.origin ??
        (Boolean(attrs?.isOem) ? "genuine_oem" : "branded_aftermarket"),
      partNumber: attrs?.partNumber ?? null,
      oemNumber: attrs?.oemNumber ?? attrs?.oemReference ?? null,
      isDemo: false,
      isOem: Boolean(attrs?.isOem),
      availableStock: availableQty,
      inStock,
    };
  });

  return {
    products: productDtos,
    totalCount,
    page: params.page,
    pageSize: params.pageSize,
    totalPages,
    hasNextPage: params.page < totalPages,
    hasPreviousPage: params.page > 1,
    activeFilters: {
      query: searchQuery,
      category: params.category,
      subcategory: params.subcategory,
      brand: params.brand,
      condition: params.condition,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      make: params.make,
      model: params.model,
      year: params.year,
      variant: params.variant,
      inStockOnly: params.inStockOnly,
      sort: params.sort,
    },
    facets,
    isDemoSource: false,
  };
}

/**
 * Searches and filters the demo catalogue when no database connection is active.
 * Guarantees every product is labeled with isDemo: true.
 */
function searchProductsFromDemoCatalog(
  params: ValidatedProductSearchParams
): CatalogueSearchResponseDTO {
  const createdDemoItems = getInMemoryCreatedProducts()
    .filter((p) => p.status === "active")
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      brand: p.brandName,
      categoryName: p.categoryName,
      categorySlug: p.categorySlug || p.categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      subcategoryId: p.subcategoryId,
      priceMinor: p.priceMinor,
      originalPriceMinor: p.compareAtPriceMinor ?? undefined,
      fitmentHint: p.fitmentHint || p.name,
      oemReference: p.oemReference || p.oemNumber || p.sku,
      description: p.description || p.fitmentHint || p.name,
      condition: parseProductCondition(p.condition),
      conditionGrade: undefined as string | undefined,
      conditionNotes: p.conditionNotes ?? undefined,
      visibleWearOrDefects: undefined as string | undefined,
      testedStatus: undefined as string | undefined,
      warrantyDetails: undefined as string | undefined,
      sampleRating: 4.8,
      sampleReviewCount: 0,
      isDemo: true as const,
      provisionalStockStatus: "In Stock",
      imagePlaceholderCategory: p.categorySlug || "accessories",
      imageUrl: p.imageUrl,
      stockQuantity: p.stockQuantity,
    }));

  let list: Array<(typeof DEMO_FEATURED_PRODUCTS)[number] & { imageUrl?: string; stockQuantity?: number }> = [
    ...createdDemoItems,
    ...DEMO_FEATURED_PRODUCTS,
  ];

  const query = params.q || params.partNumber;
  if (query) {
    const qLower = query.toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(qLower) ||
        p.brand.toLowerCase().includes(qLower) ||
        p.sku.toLowerCase().includes(qLower) ||
        p.oemReference.toLowerCase().includes(qLower) ||
        p.categoryName.toLowerCase().includes(qLower) ||
        p.description.toLowerCase().includes(qLower)
    );
  }

  // Category filter
  if (params.category) {
    const cat = params.category.toLowerCase();
    const canonCat = resolveCanonicalCategorySlug(cat).toLowerCase();
    list = list.filter((p) => {
      const pCat = p.categorySlug.toLowerCase();
      const pCanon = resolveCanonicalCategorySlug(pCat).toLowerCase();
      return (
        pCat === cat ||
        pCanon === canonCat ||
        pCat === canonCat ||
        cat === pCanon ||
        cat.includes(pCat) ||
        pCat.includes(cat)
      );
    });
  }

  // Subcategory filter
  if (params.subcategory) {
    const sub = params.subcategory.toLowerCase();
    list = list.filter((p) => {
      if (!p.subcategoryId) return true;
      const pSub = p.subcategoryId.toLowerCase();
      return pSub === sub || pSub.includes(sub) || sub.includes(pSub);
    });
  }

  // Brand filter
  if (params.brand && params.brand.length > 0) {
    const selectedBrands = params.brand.map((b) => b.toLowerCase());
    list = list.filter((p) => selectedBrands.includes(p.brand.toLowerCase()));
  }

  // Product condition filter (New vs Pre-Owned/Used)
  // CRITICAL: Unclassified or missing conditions must NOT appear in New or Pre-Owned filtered results
  if (params.condition === "new") {
    list = list.filter((p) => p.condition === "new");
  } else if (params.condition === "used") {
    list = list.filter((p) => p.condition === "used");
  }

  // Product origin filter (Genuine OEM vs Branded Aftermarket)
  if (params.origin) {
    list = list.filter((p) => {
      const pOrigin = p.origin || (p.isOem ? "genuine_oem" : "branded_aftermarket");
      return pOrigin === params.origin;
    });
  }

  // Price range filters
  if (params.minPrice !== undefined) {
    const minMinor = params.minPrice * 100;
    list = list.filter((p) => p.priceMinor >= minMinor);
  }
  if (params.maxPrice !== undefined) {
    const maxMinor = params.maxPrice * 100;
    list = list.filter((p) => p.priceMinor <= maxMinor);
  }

  // Vehicle filter matching on fitmentHint and vehicle catalog models
  if (params.make) {
    const makeSlug = params.make.toLowerCase();
    const makeObj = POPULAR_VEHICLE_MAKES.find(
      (m) => m.slug.toLowerCase() === makeSlug || m.id.toLowerCase() === makeSlug
    );
    const makeTerms = [makeSlug, makeSlug.replace(/-/g, " ")];
    if (makeObj) {
      makeTerms.push(makeObj.name.toLowerCase());
      makeObj.models.forEach((m) => {
        makeTerms.push(m.name.toLowerCase());
        makeTerms.push(m.slug.toLowerCase());
      });
    }
    list = list.filter((p) => {
      const hint = p.fitmentHint.toLowerCase();
      return makeTerms.some((term) => hint.includes(term));
    });
  }
  if (params.model) {
    const modelLower = params.model.toLowerCase();
    list = list.filter((p) => p.fitmentHint.toLowerCase().includes(modelLower));
  }

  // Sorting with stable secondary sort key
  switch (params.sort) {
    case "price_asc":
      list.sort((a, b) => a.priceMinor - b.priceMinor || a.id.localeCompare(b.id));
      break;
    case "price_desc":
      list.sort((a, b) => b.priceMinor - a.priceMinor || a.id.localeCompare(b.id));
      break;
    case "newest":
      list.sort((a, b) => b.id.localeCompare(a.id));
      break;
    case "relevance":
    default:
      list.sort((a, b) => a.id.localeCompare(b.id));
      break;
  }

  const totalCount = list.length;
  const totalPages = Math.ceil(totalCount / params.pageSize) || 1;
  const offset = (params.page - 1) * params.pageSize;
  const pagedItems = list.slice(offset, offset + params.pageSize);

  const productDtos: ProductCardDTO[] = pagedItems.map((p) => ({
    id: p.id,
    sku: p.sku,
    slug: p.sku.toLowerCase(),
    name: p.name,
    brandName: p.brand,
    brandSlug: p.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    categoryName: p.categoryName,
    categorySlug: p.categorySlug,
    priceMinor: p.priceMinor,
    compareAtPriceMinor: p.originalPriceMinor ?? null,
    primaryImageUrl: p.imageUrl ?? null,
    fitmentHint: p.fitmentHint,
    oemReference: p.oemReference,
    condition: parseProductCondition(p.condition),
    isDemo: true, // Explicitly marked as demo
    isOem: p.sku.startsWith("BOSCH") || p.sku.startsWith("VALEO"),
    availableStock: typeof p.stockQuantity === "number" ? p.stockQuantity : undefined,
    inStock: typeof p.stockQuantity === "number" ? p.stockQuantity > 0 : undefined,
  }));

  // Build facets from the demo data
  const facets = buildDemoFacets(DEMO_FEATURED_PRODUCTS);

  return {
    products: productDtos,
    totalCount,
    page: params.page,
    pageSize: params.pageSize,
    totalPages,
    hasNextPage: params.page < totalPages,
    hasPreviousPage: params.page > 1,
    activeFilters: {
      query,
      category: params.category,
      subcategory: params.subcategory,
      brand: params.brand,
      condition: params.condition,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      make: params.make,
      model: params.model,
      year: params.year,
      variant: params.variant,
      inStockOnly: params.inStockOnly,
      sort: params.sort,
    },
    facets,
    isDemoSource: true,
  };
}

/**
 * Fetches a single product by its UUID or unique slug.
 */
export async function getProductByIdOrSlug(
  idOrSlug: string
): Promise<ProductDetailDTO | null> {
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db) {
      return null;
    }
    try {
      return await getProductFromDatabase(db, idOrSlug);
    } catch (error) {
      console.warn("[CatalogueService] Error fetching product from database:", error instanceof Error ? error.message : error);
      if (process.env.NODE_ENV === "development") {
        return getProductFromDemoCatalog(idOrSlug);
      }
      return null;
    }
  }

  // Demo fallback is strictly restricted to explicit development/test environments
  if (isExplicitDevOrTest()) {
    return getProductFromDemoCatalog(idOrSlug);
  }

  return null;
}

async function getProductFromDatabase(
  db: ActiveDb,
  idOrSlug: string
): Promise<ProductDetailDTO | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    idOrSlug
  );

  const condition = isUuid
    ? eq(products.id, idOrSlug)
    : eq(products.slug, idOrSlug);

  const rows = await db
    .select({
      id: products.id,
      sku: products.sku,
      slug: products.slug,
      name: products.name,
      shortDescription: products.shortDescription,
      description: products.description,
      priceMinor: products.priceMinor,
      compareAtPriceMinor: products.compareAtPriceMinor,
      weightGrams: products.weightGrams,
      attributes: products.attributes,
      brandName: brands.name,
      brandSlug: brands.slug,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(products)
    .leftJoin(brands, eq(products.brandId, brands.id))
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(and(condition, eq(products.status, "active")))
    .limit(1);

  const p = rows[0];
  if (!p) {
    return null;
  }

  // Fetch images, variants, specs, fitments, and inventory concurrently via Promise.all
  const [images, variants, specs, fitmentRows, invRows] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, p.id))
      .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder)),
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, p.id)),
    db
      .select()
      .from(productSpecifications)
      .where(eq(productSpecifications.productId, p.id))
      .orderBy(asc(productSpecifications.sortOrder)),
    db
      .select({
        id: productFitments.id,
        notes: productFitments.notes,
        verifiedStatus: productFitments.verifiedStatus,
        makeName: vehicleMakes.name,
        makeSlug: vehicleMakes.slug,
        modelName: vehicleModels.name,
        modelSlug: vehicleModels.slug,
        variantGeneration: vehicleVariants.generation,
        variantEngine: vehicleVariants.engine,
        variantFuel: vehicleVariants.fuel,
        yearStart: vehicleVariants.yearStart,
        yearEnd: vehicleVariants.yearEnd,
      })
      .from(productFitments)
      .innerJoin(vehicleVariants, eq(productFitments.vehicleVariantId, vehicleVariants.id))
      .innerJoin(vehicleModels, eq(vehicleVariants.modelId, vehicleModels.id))
      .innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
      .where(eq(productFitments.productId, p.id)),
    db
      .select({
        quantityOnHand: inventory.quantityOnHand,
        quantityReserved: inventory.quantityReserved,
      })
      .from(inventory)
      .where(eq(inventory.productId, p.id)),
  ]);

  const totalAvailableStock = invRows.reduce(
    (sum, row) => sum + Math.max(0, (row.quantityOnHand ?? 0) - (row.quantityReserved ?? 0)),
    0
  );

  const fitmentsDto: VehicleFitmentDTO[] = (fitmentRows as FitmentDbRow[]).map((f) => ({
    id: f.id,
    makeName: f.makeName,
    makeSlug: f.makeSlug,
    modelName: f.modelName,
    modelSlug: f.modelSlug,
    variantGeneration: f.variantGeneration,
    variantEngine: f.variantEngine,
    variantFuel: f.variantFuel,
    yearStart: f.yearStart,
    yearEnd: f.yearEnd,
    notes: f.notes,
    verifiedStatus: f.verifiedStatus as "verified" | "unverified" | "oem_cross_ref",
  }));

  const pAttrs = p.attributes as ProductAttributes | null;

  // Build specifications directly from the exact attributes entered in Add/Edit product:
  const userSpecs: ProductSpecificationDTO[] = [];
  if (pAttrs?.partPlacement) {
    userSpecs.push({ name: "Fitting Position", value: pAttrs.partPlacement, sortOrder: 1 });
  }
  if (pAttrs?.dimensions) {
    userSpecs.push({ name: "Technical Dimensions / Size", value: pAttrs.dimensions, sortOrder: 2 });
  }
  if (pAttrs?.colour) {
    userSpecs.push({ name: "Colour / Finish", value: pAttrs.colour, sortOrder: 3 });
  }
  if (pAttrs?.oemNumber || pAttrs?.oemReference) {
    userSpecs.push({ name: "OEM Part Number", value: (pAttrs.oemNumber || pAttrs.oemReference)!, sortOrder: 4 });
  }
  if (pAttrs?.carModel) {
    userSpecs.push({
      name: "Compatible Vehicle",
      value: `${p.brandName || ""} ${pAttrs.carModel}${pAttrs.carVariant ? ` (${pAttrs.carVariant})` : ""}`.trim(),
      sortOrder: 5,
    });
  }
  if (pAttrs?.yearFrom) {
    userSpecs.push({
      name: "Model Years",
      value: `${pAttrs.yearFrom}${pAttrs.yearTo ? ` – ${pAttrs.yearTo}` : " Onwards"}`,
      sortOrder: 6,
    });
  }
  if (pAttrs?.fuelType) {
    userSpecs.push({ name: "Fuel Type", value: pAttrs.fuelType, sortOrder: 7 });
  }
  if (pAttrs?.transmission) {
    userSpecs.push({ name: "Transmission", value: pAttrs.transmission, sortOrder: 8 });
  }
  if (pAttrs?.engineCapacity) {
    userSpecs.push({ name: "Engine Capacity", value: pAttrs.engineCapacity, sortOrder: 9 });
  }
  if (pAttrs?.conditionGrade) {
    userSpecs.push({ name: "Condition Grade", value: `Grade ${pAttrs.conditionGrade}`, sortOrder: 10 });
  }

  // Combine user specs; only fallback if none are provided
  const combinedSpecs =
    userSpecs.length > 0
      ? userSpecs
      : (specs as SpecDbRow[]).map((s) => ({
          name: s.name,
          value: s.value,
          sortOrder: s.sortOrder,
        }));

  // Build fitments from user-entered attributes if relational fitments are empty:
  const rawFitments = Array.isArray(pAttrs?.fitments) ? pAttrs.fitments : [];
  const combinedFitments: VehicleFitmentDTO[] =
    fitmentsDto.length > 0
      ? fitmentsDto
      : rawFitments.map((rf, idx) => ({
          id: `fit-${p.id}-${idx}`,
          makeName: rf.make || p.brandName || "Maruti Suzuki",
          makeSlug: (rf.make || p.brandName || "maruti-suzuki").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          modelName: rf.model || pAttrs?.carModel || "All Models",
          modelSlug: (rf.model || pAttrs?.carModel || "all-models").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          variantGeneration: rf.variant || pAttrs?.carVariant || null,
          variantEngine: rf.engine || pAttrs?.engineCapacity || null,
          variantFuel: rf.fuelType || pAttrs?.fuelType || null,
          yearStart: rf.yearStart || pAttrs?.yearFrom || 2021,
          yearEnd: rf.yearEnd || pAttrs?.yearTo || null,
          notes: rf.notes || null,
          verifiedStatus: "verified" as const,
        }));

  return {
    id: p.id,
    sku: p.sku,
    slug: p.slug,
    name: p.name,
    brandName: p.brandName ?? "Unknown Brand",
    brandSlug: p.brandSlug ?? "unknown",
    categoryName: p.categoryName ?? "General",
    categorySlug: p.categorySlug ?? "general",
    priceMinor: p.priceMinor,
    compareAtPriceMinor: p.compareAtPriceMinor,
    shortDescription: p.shortDescription,
    description: p.description,
    weightGrams: p.weightGrams,
    primaryImageUrl: images[0]?.url ?? null,
    fitmentHint: pAttrs?.fitmentHint ?? null,
    oemReference: pAttrs?.oemReference ?? null,
    condition: parseProductCondition(pAttrs?.condition),
    origin:
      pAttrs?.origin ??
      (Boolean(pAttrs?.isOem) ? "genuine_oem" : "branded_aftermarket"),
    partNumber: pAttrs?.partNumber ?? null,
    oemNumber: pAttrs?.oemNumber ?? pAttrs?.oemReference ?? null,
    subcategoryId: pAttrs?.subcategoryId ?? null,
    inspectionStatus: pAttrs?.inspectionStatus ?? null,
    conditionGrade: pAttrs?.conditionGrade ?? null,
    conditionNotes: pAttrs?.conditionNotes ?? null,
    visibleWearOrDefects: pAttrs?.visibleWearOrDefects ?? null,
    testedStatus: pAttrs?.testedStatus ?? null,
    warrantyDetails: pAttrs?.warrantyDetails ?? null,
    returnable: pAttrs?.returnable === false ? false : true,
    returnWindowDays:
      pAttrs?.returnable === false
        ? null
        : typeof pAttrs?.returnWindowDays === "number"
        ? pAttrs.returnWindowDays
        : 7,
    isDemo: false,
    isOem: Boolean(pAttrs?.isOem),
    carModel: pAttrs?.carModel ?? null,
    carVariant: pAttrs?.carVariant ?? null,
    yearFrom: pAttrs?.yearFrom ?? null,
    yearTo: pAttrs?.yearTo ?? null,
    fuelType: pAttrs?.fuelType ?? null,
    transmission: pAttrs?.transmission ?? null,
    engineCapacity: pAttrs?.engineCapacity ?? null,
    partPlacement: pAttrs?.partPlacement ?? null,
    dimensions: pAttrs?.dimensions ?? null,
    colour: pAttrs?.colour ?? null,
    images: (images as ImageDbRow[]).map((img) => ({
      id: img.id,
      url: img.url,
      altText: img.altText,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    })),
    variants: (variants as VariantDbRow[]).map((v) => ({
      id: v.id,
      sku: v.sku,
      attributes: v.attributes ?? {},
      priceOverrideMinor: v.priceOverrideMinor,
      status: v.status,
    })),
    specifications: combinedSpecs,
    fitments: combinedFitments,
    availableStock: totalAvailableStock,
    inStock: totalAvailableStock > 0,
  };
}

function getProductFromDemoCatalog(idOrSlug: string): ProductDetailDTO | null {
  const memProduct = getInMemoryCreatedProducts().find(
    (p) => p.id === idOrSlug || p.sku.toLowerCase() === idOrSlug.toLowerCase()
  );

  if (memProduct) {
    const mappedImages =
      memProduct.images && memProduct.images.length > 0
        ? memProduct.images.map((img, idx) => ({
            id: `${memProduct.id}-img-${idx}`,
            url: img.url,
            altText: img.altText || memProduct.name,
            isPrimary: Boolean(img.isPrimary ?? idx === 0),
            sortOrder: img.sortOrder ?? idx,
          }))
        : memProduct.imageUrl
        ? [
            {
              id: `${memProduct.id}-img-0`,
              url: memProduct.imageUrl,
              altText: memProduct.name,
              isPrimary: true,
              sortOrder: 0,
            },
          ]
        : [];

    const specs: ProductSpecificationDTO[] = [
      { name: "Brand", value: memProduct.brandName, sortOrder: 1 },
      { name: "SKU", value: memProduct.sku, sortOrder: 2 },
    ];
    if (memProduct.partNumber) {
      specs.push({ name: "Part Number", value: memProduct.partNumber, sortOrder: 3 });
    }
    if (memProduct.oemNumber || memProduct.oemReference) {
      specs.push({
        name: "OEM Number",
        value: memProduct.oemNumber || memProduct.oemReference || "",
        sortOrder: 4,
      });
    }

    return {
      id: memProduct.id,
      sku: memProduct.sku,
      slug: memProduct.sku.toLowerCase(),
      name: memProduct.name,
      brandName: memProduct.brandName,
      brandSlug: memProduct.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      categoryName: memProduct.categoryName,
      categorySlug:
        memProduct.categorySlug || memProduct.categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      priceMinor: memProduct.priceMinor,
      compareAtPriceMinor: memProduct.compareAtPriceMinor ?? null,
      shortDescription: memProduct.description || memProduct.fitmentHint || null,
      description: memProduct.description ?? null,
      weightGrams: 1200,
      primaryImageUrl: mappedImages.find((i) => i.isPrimary)?.url || mappedImages[0]?.url || memProduct.imageUrl || null,
      fitmentHint: memProduct.fitmentHint || null,
      oemReference: memProduct.oemReference ?? memProduct.oemNumber ?? null,
      condition: parseProductCondition(memProduct.condition),
      conditionGrade: memProduct.conditionGrade ?? null,
      conditionNotes: memProduct.conditionNotes ?? null,
      visibleWearOrDefects: memProduct.visibleWearOrDefects ?? null,
      testedStatus: memProduct.testedStatus ?? null,
      warrantyDetails: memProduct.warrantyDetails ?? null,
      returnable: memProduct.returnable ?? true,
      returnWindowDays: memProduct.returnWindowDays ?? 7,
      isDemo: true,
      isOem: memProduct.isOem ?? memProduct.origin === "genuine_oem",
      images: mappedImages,
      variants: [],
      specifications: specs,
      fitments: (memProduct.fitments || []).map((f, idx) => ({
        id: `${memProduct.id}-fit-${idx}`,
        makeName: f.make,
        makeSlug: f.make.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        modelName: f.model,
        modelSlug: f.model.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        variantGeneration: f.variant ?? null,
        variantEngine: f.engine ?? null,
        variantFuel: f.fuelType ?? null,
        yearStart: f.yearStart,
        yearEnd: f.yearEnd ?? null,
        notes: f.notes ?? null,
        verifiedStatus:
          (f.verifiedStatus as "unverified" | "verified" | "oem_cross_ref") || "verified",
      })),
      availableStock: memProduct.stockQuantity ?? 0,
      inStock: (memProduct.stockQuantity ?? 0) > 0,
    };
  }

  const demoProduct = DEMO_FEATURED_PRODUCTS.find(
    (p) => p.id === idOrSlug || p.sku.toLowerCase() === idOrSlug.toLowerCase()
  );

  if (!demoProduct) {
    return null;
  }

  return {
    id: demoProduct.id,
    sku: demoProduct.sku,
    slug: demoProduct.sku.toLowerCase(),
    name: demoProduct.name,
    brandName: demoProduct.brand,
    brandSlug: demoProduct.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    categoryName: demoProduct.categoryName,
    categorySlug: demoProduct.categorySlug,
    priceMinor: demoProduct.priceMinor,
    compareAtPriceMinor: demoProduct.originalPriceMinor ?? null,
    shortDescription: demoProduct.description,
    description: demoProduct.description,
    weightGrams: 1200,
    primaryImageUrl: null,
    fitmentHint: demoProduct.fitmentHint,
    oemReference: demoProduct.oemReference,
    condition: parseProductCondition(demoProduct.condition),
    conditionGrade: demoProduct.conditionGrade ?? null,
    conditionNotes: demoProduct.conditionNotes ?? null,
    visibleWearOrDefects: demoProduct.visibleWearOrDefects ?? null,
    testedStatus: demoProduct.testedStatus ?? null,
    warrantyDetails: demoProduct.warrantyDetails ?? null,
    returnable: true,
    returnWindowDays: 7,
    isDemo: true,
    isOem: true,
    images: [],
    variants: [
      {
        id: `${demoProduct.id}-var-std`,
        sku: `${demoProduct.sku}-STD`,
        attributes: { Position: "Front Axle", Package: "Set of 4" },
        priceOverrideMinor: null,
        status: "active",
      },
    ],
    specifications: [
      { name: "Brand", value: demoProduct.brand, sortOrder: 1 },
      { name: "Part Number / SKU", value: demoProduct.sku, sortOrder: 2 },
      { name: "OEM Reference", value: demoProduct.oemReference, sortOrder: 3 },
      { name: "Compatibility Scope", value: demoProduct.fitmentHint, sortOrder: 4 },
      { name: "Warranty Standard", value: "Manufacturer Standard OES Warranty", sortOrder: 5 },
    ],
    fitments: [
      {
        id: `fit-${demoProduct.id}-1`,
        makeName: "Maruti Suzuki",
        makeSlug: "maruti-suzuki",
        modelName: "Swift",
        modelSlug: "swift",
        variantGeneration: "Gen 3 (2018-2023)",
        variantEngine: "1.2L K12M Petrol",
        variantFuel: "Petrol",
        yearStart: 2018,
        yearEnd: 2023,
        notes: "OEM match confirmed for front axle brake callipers.",
        verifiedStatus: "verified",
      },
      {
        id: `fit-${demoProduct.id}-2`,
        makeName: "Hyundai",
        makeSlug: "hyundai",
        modelName: "i20",
        modelSlug: "i20",
        variantGeneration: "Gen 2 / Elite i20",
        variantEngine: "1.2L Kappa Petrol",
        variantFuel: "Petrol",
        yearStart: 2014,
        yearEnd: 2020,
        notes: "Direct cross-reference specification.",
        verifiedStatus: "oem_cross_ref",
      },
    ],
  };
}

/**
 * Checks vehicle fitment compatibility for a given product and vehicle variant.
 * Enforces the invariant: Never claims a product fits without a matching record.
 */
export async function checkProductFitment(
  productId: string,
  vehicleVariantId: string
): Promise<{
  isCompatible: boolean;
  status: "verified" | "unverified" | "oem_cross_ref" | "incompatible";
  notes: string | null;
}> {
  const db = getDb();
  if (!db) {
    return {
      isCompatible: false,
      status: "incompatible",
      notes: "Database fitment records are unavailable in demo mode.",
    };
  }

  const result = await db
    .select({
      status: productFitments.verifiedStatus,
      notes: productFitments.notes,
    })
    .from(productFitments)
    .where(
      and(
        eq(productFitments.productId, productId),
        eq(productFitments.vehicleVariantId, vehicleVariantId)
      )
    )
    .limit(1);

  const first = result[0];
  if (!first) {
    return {
      isCompatible: false,
      status: "incompatible",
      notes: "No verified fitment record found for this vehicle variant.",
    };
  }

  return {
    isCompatible: true,
    status: first.status as "verified" | "unverified" | "oem_cross_ref",
    notes: first.notes,
  };
}

/**
 * Returns available vehicle makes for cascading selection.
 */
export async function getVehicleMakes() {
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        return await db.select().from(vehicleMakes).orderBy(asc(vehicleMakes.name));
      } catch (error) {
        console.warn("[CatalogueService] Error fetching vehicle makes from database:", error instanceof Error ? error.message : error);
        return [];
      }
    }
    return [];
  }

  if (isExplicitDevOrTest()) {
    return POPULAR_VEHICLE_MAKES.map((m) => ({
      id: m.id,
      name: m.name,
      slug: m.slug,
    }));
  }

  return [];
}

// -----------------------------------------------------------------------------
// Helper functions
// -----------------------------------------------------------------------------

function createEmptyResponse(params: ValidatedProductSearchParams): CatalogueSearchResponseDTO {
  return {
    products: [],
    totalCount: 0,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
    activeFilters: {
      query: params.q || params.partNumber,
      category: params.category,
      subcategory: params.subcategory,
      brand: params.brand,
      condition: params.condition,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      make: params.make,
      model: params.model,
      year: params.year,
      variant: params.variant,
      inStockOnly: params.inStockOnly,
      sort: params.sort,
    },
    facets: {
      categories: [],
      brands: [],
      vehicleMakes: [],
      conditions: [],
      priceRange: { min: 0, max: 0 },
    },
    isDemoSource: false,
  };
}

function createDatabaseUnavailableResponse(
  params: ValidatedProductSearchParams
): CatalogueSearchResponseDTO {
  return {
    ...createEmptyResponse(params),
    isDatabaseUnavailable: true,
  };
}

function buildDemoFacets(demoProducts: typeof DEMO_FEATURED_PRODUCTS): FilterFacetsDTO {
  const brandCountMap = new Map<string, number>();
  const categoryCountMap = new Map<string, number>();
  let newCount = 0;
  let usedCount = 0;
  let minPrice = Infinity;
  let maxPrice = -Infinity;

  for (const p of demoProducts) {
    brandCountMap.set(p.brand, (brandCountMap.get(p.brand) ?? 0) + 1);
    categoryCountMap.set(p.categoryName, (categoryCountMap.get(p.categoryName) ?? 0) + 1);
    if (p.condition === "new") {
      newCount++;
    } else if (p.condition === "used") {
      usedCount++;
    }
    if (p.priceMinor < minPrice) minPrice = p.priceMinor;
    if (p.priceMinor > maxPrice) maxPrice = p.priceMinor;
  }

  const brandsFacet = Array.from(brandCountMap.entries()).map(([name, count]) => ({
    label: name,
    value: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    count,
  }));

  const categoriesFacet = Array.from(categoryCountMap.entries()).map(([name, count]) => ({
    label: name,
    value: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    count,
  }));

  const vehicleMakesFacet = POPULAR_VEHICLE_MAKES.map((m) => ({
    label: m.name,
    value: m.slug,
    count: 4,
  }));

  const conditionsFacet = [
    { label: "New Spare Parts", value: "new", count: newCount },
    { label: "Pre-Owned Spare Parts", value: "used", count: usedCount },
  ];

  return {
    categories: categoriesFacet,
    brands: brandsFacet,
    vehicleMakes: vehicleMakesFacet,
    conditions: conditionsFacet,
    origins: [
      { label: "Genuine OEM", value: "genuine_oem", count: demoProducts.filter((p) => p.isOem).length },
      { label: "Branded Aftermarket", value: "branded_aftermarket", count: demoProducts.filter((p) => !p.isOem).length },
    ],
    priceRange: {
      min: Math.floor(minPrice / 100),
      max: Math.ceil(maxPrice / 100),
    },
  };
}

interface FacetsCacheEntry {
  data: FilterFacetsDTO;
  timestamp: number;
}
let cachedDbFacets: FacetsCacheEntry | null = null;
const FACETS_CACHE_TTL_MS = 60_000; // 60s in-memory cache for ultra-fast taxonomy navigation

async function buildDatabaseFacets(db: ActiveDb): Promise<FilterFacetsDTO> {
  if (process.env.NODE_ENV !== "test" && cachedDbFacets && Date.now() - cachedDbFacets.timestamp < FACETS_CACHE_TTL_MS) {
    return cachedDbFacets.data;
  }

  try {
    const [brandRows, categoryRows, makeRows, conditionRows] = await Promise.all([
      db
        .select({
          name: brands.name,
          slug: brands.slug,
          count: count(products.id),
        })
        .from(brands)
        .leftJoin(products, eq(brands.id, products.brandId))
        .groupBy(brands.id, brands.name, brands.slug)
        .limit(20),
      db
        .select({
          name: categories.name,
          slug: categories.slug,
          count: count(products.id),
        })
        .from(categories)
        .leftJoin(products, eq(categories.id, products.categoryId))
        .groupBy(categories.id, categories.name, categories.slug)
        .limit(20),
      db
        .select({
          name: vehicleMakes.name,
          slug: vehicleMakes.slug,
        })
        .from(vehicleMakes)
        .limit(10),
      db
        .select({
          condition: sql<string>`${products.attributes}->>'condition'`,
          count: count(products.id),
        })
        .from(products)
        .groupBy(sql`${products.attributes}->>'condition'`),
    ]);

    const conditionCountMap = new Map<string, number>();
    for (const row of conditionRows) {
      if (row.condition) {
        conditionCountMap.set(row.condition, Number(row.count));
      }
    }

    const facetsResult: FilterFacetsDTO = {
      brands: (brandRows as FacetCountDbRow[]).map((b) => ({
        label: b.name,
        value: b.slug,
        count: Number(b.count),
      })),
      categories: (categoryRows as FacetCountDbRow[]).map((c) => ({
        label: c.name,
        value: c.slug,
        count: Number(c.count),
      })),
      vehicleMakes: (makeRows as MakeDbRow[]).map((m) => ({
        label: m.name,
        value: m.slug,
        count: 0,
      })),
      conditions: [
        {
          label: "New Spare Parts",
          value: "new",
          count: conditionCountMap.get("new") ?? 0,
        },
        {
          label: "Pre-Owned Spare Parts",
          value: "used",
          count: conditionCountMap.get("used") ?? 0,
        },
      ],
      origins: [
        { label: "Genuine OEM", value: "genuine_oem", count: 0 },
        { label: "Branded Aftermarket", value: "branded_aftermarket", count: 0 },
      ],
      priceRange: { min: 100, max: 50000 },
    };

    if (process.env.NODE_ENV !== "test") {
      cachedDbFacets = { data: facetsResult, timestamp: Date.now() };
    }
    return facetsResult;
  } catch {
    return {
      categories: [],
      brands: [],
      vehicleMakes: [],
      conditions: [
        { label: "New Spare Parts", value: "new", count: 0 },
        { label: "Pre-Owned Spare Parts", value: "used", count: 0 },
      ],
      origins: [
        { label: "Genuine OEM", value: "genuine_oem", count: 0 },
        { label: "Branded Aftermarket", value: "branded_aftermarket", count: 0 },
      ],
      priceRange: { min: 0, max: 0 },
    };
  }
}
