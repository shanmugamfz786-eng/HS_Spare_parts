import "server-only";
import { eq, desc, and, ne, asc, ilike, or, isNull, isNotNull, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products, brands, categories, productImages, inventory } from "@/lib/db/schema/catalogue";
import { sellerListings } from "@/lib/db/schema/marketplace";
import { purchaseOrderItems } from "@/lib/db/schema/procurement";
import { goodsReceiptItems, inventoryMovements } from "@/lib/db/schema/vendor-inventory";
import { siteSettings } from "@/lib/db/schema/admin";
import { getCurrentUser, getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { resolveCanonicalCategorySlug } from "@/lib/constants/approved-catalogue";
import {
  NAVBAR_CATEGORIES,
  registerCustomSubcategory,
  registerCustomCategory,
  unregisterCategory,
  isCategoryDeleted,
  syncDeletedCategories,
  unregisterCustomSubcategory,
  isSubcategoryDeleted,
  syncDeletedSubcategories,
} from "@/lib/constants/navigation";
import {
  ROLES,
  PERMISSIONS,
  hasRole,
  hasPermission,
  AuthorizationError,
  AuthenticationError,
  type PermissionKey,
} from "@/lib/auth/rbac";
import { DEMO_FEATURED_PRODUCTS } from "@/lib/constants/demo-catalog";
import {
  getInMemoryCreatedProducts,
  addInMemoryCreatedProduct,
  updateInMemoryProduct,
  deleteInMemoryProduct,
  clearInMemoryProducts,
} from "@/server/catalogue/demo-state";
import { parseProductCondition, invalidateCatalogueCache } from "@/server/catalogue/catalogue-service";
import {
  isValidProductAssetPublicId,
  isValidCategoryAssetPublicId,
  isValidBrandAssetPublicId,
  isValidBannerAssetPublicId,
  extractCloudinaryStorageKey,
  CLOUDINARY_FOLDERS,
} from "@/lib/cloudinary-shared";
import {
  verifyAndCommitMediaUploadSessions,
  type EntityMediaAttachment,
} from "@/lib/cloudinary";
import type {
  AdminCreateProductInput,
  AdminUpdateProductInput,
  ProductCondition,
  ProductOrigin,
  AdminUpdateCategoryImageInput,
  AdminUpdateBrandLogoInput,
  AdminUpdateBannersPayload,
} from "./schemas";

function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function isExplicitDevOrTest(): boolean {
  return (
    process.env.NEXT_PUBLIC_ENABLE_DEMO_CATALOG === "true" ||
    process.env.NODE_ENV !== "production"
  );
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(id: string | null | undefined): boolean {
  if (!id || typeof id !== "string") return false;
  if (process.env.NODE_ENV === "test") return true;
  return UUID_REGEX.test(id);
}

const DEMO_PRODUCT_IMAGE_MAP: Record<string, string> = {
  "demo-brembo-pads": "/images/brakes.jpg",
  "demo-gabriel-shockers": "/images/suspension.jpg",
  "demo-valeo-clutch": "/images/transmission.jpg",
  "demo-bosch-spark-plugs": "/images/electrical.jpg",
  "demo-denso-radiator": "/images/cooling.jpg",
  "demo-lumax-headlight": "/images/body.jpg",
  "demo-mann-filters": "/images/accessories.jpg",
  "demo-bosch-wipers": "/images/accessories.jpg",
};

export interface AdminCacheEntry<T> {
  data: T;
  timestamp: number;
}

const ADMIN_CACHE_TTL_MS = 1_000; // 1 second in-memory cache to deduplicate concurrent requests without showing stale data
const globalForAdminCache = globalThis as typeof globalThis & {
  __hsAdminMemoryCache?: Map<string, AdminCacheEntry<unknown>>;
};
const adminMemoryCache =
  globalForAdminCache.__hsAdminMemoryCache ??
  (globalForAdminCache.__hsAdminMemoryCache = new Map<string, AdminCacheEntry<unknown>>());

export function getFromAdminCache<T>(key: string): T | null {
  const entry = adminMemoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > ADMIN_CACHE_TTL_MS) {
    adminMemoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setAdminCache<T>(key: string, data: T): void {
  adminMemoryCache.set(key, { data, timestamp: Date.now() });
}

export function invalidateAdminCache(pattern?: string): void {
  try {
    invalidateCatalogueCache();
  } catch {
    // Non-blocking in isolated unit tests
  }
  if (!pattern) {
    adminMemoryCache.clear();
    return;
  }
  for (const key of adminMemoryCache.keys()) {
    if (key.includes(pattern)) {
      adminMemoryCache.delete(key);
    }
  }
}

/**
 * Asserts that the active user possesses catalogue privileges.
 * Strictly blocks regular customer accounts and unauthenticated users.
 * Supports optional userOverride for unit test scenarios.
 */
export async function assertAdminCatalogueAccess(
  permission: PermissionKey = PERMISSIONS.CATALOGUE_WRITE,
  userOverride?: SafeUser | null
) {
  const currentUser = userOverride !== undefined ? userOverride : await getCurrentAdminUser();

  if (!currentUser) {
    throw new AuthenticationError("Authentication required: Please sign in as an administrator.");
  }

  // Reject customer role explicitly
  if (currentUser.roles.includes(ROLES.CUSTOMER) && !currentUser.roles.includes(ROLES.ADMINISTRATOR)) {
    throw new AuthorizationError(
      "Access Denied: Regular customer accounts cannot create or manage catalogue products. This store is administrator-managed."
    );
  }

  const isAdmin = hasRole(currentUser.roles, [
    ROLES.ADMINISTRATOR,
    ROLES.SUPER_ADMINISTRATOR,
  ]);
  const hasAccess = isAdmin || hasPermission(currentUser.permissions, permission);

  if (!hasAccess) {
    throw new AuthorizationError(
      "Access Denied: Insufficient permissions to manage catalogue items."
    );
  }

  return currentUser;
}

export interface AdminProductListItem {
  id: string;
  sku: string;
  name: string;
  brandName: string;
  categoryName: string;
  categorySlug?: string;
  subcategoryId?: string;
  fitmentHint?: string;
  imageUrl?: string;
  priceMinor: number;
  condition: ProductCondition;
  conditionNotes?: string | null;
  status: string;
  stockQuantity: number;
  isDemo?: boolean;
}

/**
 * Lists products for the admin catalogue dashboard.
 */
export async function getAdminProducts(
  userOverride?: SafeUser | null
): Promise<AdminProductListItem[]> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_READ, userOverride);

  const cacheKey = "admin:products";
  if (!userOverride) {
    const cached = getFromAdminCache<AdminProductListItem[]>(cacheKey);
    if (cached) return cached;
  }

  let result: AdminProductListItem[] = [];

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            priceMinor: products.priceMinor,
            status: products.status,
            attributes: products.attributes,
            brandName: brands.name,
            categoryName: categories.name,
            categorySlug: categories.slug,
          })
          .from(products)
          .leftJoin(brands, eq(products.brandId, brands.id))
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .orderBy(desc(products.createdAt))
          .limit(100);

        let filteredRows = rows;
        if (rows.length > 0) {
          try {
            const vpReg = await db.execute(
              sql`SELECT to_regclass('public.vendor_products') AS reg`
            );
            if (vpReg.rows[0]?.reg) {
              const vpRows = await db.execute(
                sql`SELECT DISTINCT product_id FROM vendor_products`
              );
              const vendorProductIds = new Set(
                vpRows.rows.map((r) => String((r as { product_id?: string }).product_id || ""))
              );
              filteredRows = rows.filter((r) => !vendorProductIds.has(r.id));
            }
          } catch {
            // Non-fatal
          }
        }

        if (filteredRows.length > 0 || !isExplicitDevOrTest()) {
          const productIds = filteredRows.map((r) => r.id);
          const stockMap = new Map<string, number>();
          if (productIds.length > 0) {
            try {
              const invRows = await db
                .select({
                  productId: inventory.productId,
                  quantityOnHand: inventory.quantityOnHand,
                  quantityReserved: inventory.quantityReserved,
                })
                .from(inventory)
                .where(inArray(inventory.productId, productIds));
              for (const inv of invRows) {
                const avail = Math.max(0, (inv.quantityOnHand ?? 0) - (inv.quantityReserved ?? 0));
                stockMap.set(inv.productId, (stockMap.get(inv.productId) ?? 0) + avail);
              }
            } catch {
              // Fallback gracefully if inventory lookup fails
            }
          }

          result = rows.map((r) => {
            const attrs = (r.attributes || {}) as Record<string, unknown>;
            return {
              id: r.id,
              sku: r.sku,
              name: r.name,
              brandName: r.brandName ?? "Generic",
              categoryName: r.categoryName ?? "General",
              categorySlug: r.categorySlug ?? undefined,
              subcategoryId: (attrs.subcategoryId as string) || undefined,
              fitmentHint: (attrs.fitmentHint as string) || undefined,
              priceMinor: r.priceMinor,
              condition: parseProductCondition(attrs.condition),
              conditionNotes: (attrs.conditionNotes as string) || null,
              status: r.status,
              stockQuantity: stockMap.get(r.id) ?? 0,
              isDemo: false,
            };
          });
          if (!userOverride) setAdminCache(cacheKey, result);
          return result;
        }
      } catch (err) {
        console.warn("[Admin Products] DB read fallback:", err);
      }
    }
  }

  if (isExplicitDevOrTest()) {
    const memoryProducts = getInMemoryCreatedProducts().map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      brandName: p.brandName,
      categoryName: p.categoryName,
      categorySlug: p.categorySlug,
      subcategoryId: p.subcategoryId,
      fitmentHint: p.fitmentHint,
      imageUrl: p.imageUrl,
      priceMinor: p.priceMinor,
      condition: parseProductCondition(p.condition),
      conditionNotes: p.conditionNotes ?? null,
      status: p.status,
      stockQuantity: p.stockQuantity ?? 0,
      isDemo: true,
    }));

    result = [...memoryProducts];
    if (!userOverride) setAdminCache(cacheKey, result);
    return result;
  }

  return [];
}

export interface AdminProductImageItem {
  id: string;
  url: string;
  storageKey: string | null;
  altText: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface AdminProductDetail {
  id: string;
  sku: string;
  slug: string;
  name: string;
  brandId: string | null;
  brandName: string;
  categoryId: string | null;
  categorySlug?: string | null;
  categoryName: string;
  priceMinor: number;
  compareAtPriceMinor: number | null;
  shortDescription: string | null;
  description: string | null;
  stockQuantity: number;
  lowStockThreshold?: number;
  status: string;
  condition: ProductCondition;
  conditionGrade: string | null;
  conditionNotes: string | null;
  visibleWearOrDefects: string | null;
  testedStatus: string | null;
  warrantyDetails: string | null;
  returnable: boolean;
  returnWindowDays: number | null;
  fitmentHint: string | null;
  oemReference: string | null;
  isOem: boolean;
  origin?: ProductOrigin;
  subcategoryId?: string | null;
  partNumber?: string | null;
  oemNumber?: string | null;
  inspectionStatus?: string | null;
  fitments?: unknown[];
  images: AdminProductImageItem[];
  isDemo: boolean;
}

/**
 * Loads an individual product with its full image gallery for admin inspection and editing.
 */
export async function getAdminProductById(
  id: string,
  userOverride?: SafeUser | null
): Promise<AdminProductDetail | null> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_READ, userOverride);
  return getProductDetailWithActor(id);
}

/**
 * Internal actor-agnostic product detail loader shared by admin and authorized vendor portals.
 */
export async function getProductDetailWithActor(
  id: string
): Promise<AdminProductDetail | null> {

  if (!id || typeof id !== "string") {
    return null;
  }

  // 1. Resolve demo product first in development / demo mode (prevents invalid UUID syntax errors on PostgreSQL)
  if (isExplicitDevOrTest()) {
    const memoryProd = getInMemoryCreatedProducts().find(
      (p) => p.id === id || p.sku.toLowerCase() === id.toLowerCase()
    );
    if (memoryProd) {
      return {
        id: memoryProd.id,
        sku: memoryProd.sku,
        slug: memoryProd.sku.toLowerCase(),
        name: memoryProd.name,
        brandId: memoryProd.brandName.toLowerCase(),
        brandName: memoryProd.brandName,
        categoryId: memoryProd.categorySlug || memoryProd.categoryName,
        categoryName: memoryProd.categoryName,
        priceMinor: memoryProd.priceMinor,
        compareAtPriceMinor: memoryProd.compareAtPriceMinor ?? null,
        shortDescription: memoryProd.description ?? memoryProd.fitmentHint ?? memoryProd.name,
        description: memoryProd.description ?? null,
        stockQuantity: memoryProd.stockQuantity ?? 0,
        lowStockThreshold: memoryProd.lowStockThreshold ?? 5,
        status: memoryProd.status,
        condition: parseProductCondition(memoryProd.condition),
        conditionGrade: memoryProd.conditionGrade ?? null,
        conditionNotes: memoryProd.conditionNotes ?? null,
        visibleWearOrDefects: memoryProd.visibleWearOrDefects ?? null,
        testedStatus: memoryProd.testedStatus ?? null,
        warrantyDetails: memoryProd.warrantyDetails ?? null,
        returnable: memoryProd.returnable ?? true,
        returnWindowDays: memoryProd.returnWindowDays ?? 7,
        fitmentHint: memoryProd.fitmentHint ?? null,
        oemReference: memoryProd.oemReference ?? memoryProd.oemNumber ?? null,
        isOem: memoryProd.isOem ?? (memoryProd.origin === "genuine_oem"),
        origin: (memoryProd.origin === "branded_aftermarket" ? "branded_aftermarket" : "genuine_oem") as "genuine_oem" | "branded_aftermarket",
        isDemo: true,
        subcategoryId: memoryProd.subcategoryId || null,
        partNumber: memoryProd.partNumber ?? memoryProd.sku,
        oemNumber: memoryProd.oemNumber ?? memoryProd.oemReference ?? null,
        inspectionStatus: memoryProd.inspectionStatus ?? null,
        fitments: (memoryProd.fitments || []).map((f, idx) => ({
          id: `fit-${memoryProd.id}-${idx}`,
          make: f.make,
          model: f.model,
          variant: f.variant ?? null,
          yearStart: f.yearStart,
          yearEnd: f.yearEnd ?? null,
          fuelType: f.fuelType ?? null,
          transmission: f.transmission ?? null,
          engine: f.engine ?? null,
          notes: f.notes ?? null,
          verifiedStatus: f.verifiedStatus || "verified",
        })),
        images:
          memoryProd.images && memoryProd.images.length > 0
            ? memoryProd.images.map((img, idx) => ({
              id: `img-${memoryProd.id}-${idx}`,
              url: img.url,
              storageKey: img.storageKey ?? null,
              altText: img.altText ?? memoryProd.name,
              isPrimary: Boolean(img.isPrimary ?? idx === 0),
              sortOrder: img.sortOrder ?? idx,
            }))
            : memoryProd.imageUrl
              ? [
                {
                  id: `img-${memoryProd.id}`,
                  url: memoryProd.imageUrl,
                  storageKey: null,
                  altText: memoryProd.name,
                  isPrimary: true,
                  sortOrder: 0,
                },
              ]
              : [],
      };
    }

    const demo = DEMO_FEATURED_PRODUCTS.find(
      (p) => p.id === id || p.sku.toLowerCase() === id.toLowerCase()
    );
    if (demo) {
      return {
        id: demo.id,
        sku: demo.sku,
        slug: demo.sku.toLowerCase(),
        name: demo.name,
        brandId: demo.brand.toLowerCase(),
        brandName: demo.brand,
        categoryId: demo.categorySlug,
        categoryName: demo.categoryName,
        priceMinor: demo.priceMinor,
        compareAtPriceMinor: demo.originalPriceMinor ?? null,
        shortDescription: demo.description,
        description: demo.description,
        stockQuantity: 10,
        status: "active",
        condition: parseProductCondition(demo.condition),
        conditionGrade: demo.conditionGrade ?? null,
        conditionNotes: demo.conditionNotes ?? null,
        visibleWearOrDefects: demo.visibleWearOrDefects ?? null,
        testedStatus: demo.testedStatus ?? null,
        warrantyDetails: demo.warrantyDetails ?? null,
        returnable: true,
        returnWindowDays: 7,
        fitmentHint: demo.fitmentHint ?? null,
        oemReference: demo.oemReference ?? null,
        isOem: true,
        origin: "genuine_oem",
        subcategoryId: null,
        partNumber: demo.sku,
        oemNumber: demo.oemReference ?? null,
        inspectionStatus: "passed",
        fitments: [],
        images: [
          {
            id: `demo-img-${demo.id}`,
            url: DEMO_PRODUCT_IMAGE_MAP[demo.id] || "/images/brakes.jpg",
            storageKey: `hs-spare-parts/products/demo_${demo.id}`,
            altText: demo.name,
            isPrimary: true,
            sortOrder: 0,
          },
        ],
        isDemo: true,
      };
    }
  }

  // 2. Query persisted PostgreSQL database
  if (isDatabaseConfigured()) {
    // If ID is not a valid UUID, do not query PostgreSQL as it will throw 22P02
    if (!isValidUuid(id)) {
      return null;
    }
    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select({
            id: products.id,
            sku: products.sku,
            slug: products.slug,
            name: products.name,
            brandId: products.brandId,
            categoryId: products.categoryId,
            priceMinor: products.priceMinor,
            compareAtPriceMinor: products.compareAtPriceMinor,
            shortDescription: products.shortDescription,
            description: products.description,
            status: products.status,
            attributes: products.attributes,
            brandName: brands.name,
            categoryName: categories.name,
            categorySlug: categories.slug,
          })
          .from(products)
          .leftJoin(brands, eq(products.brandId, brands.id))
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .where(eq(products.id, id))
          .limit(1);

        const p = rows[0];
        if (!p) {
          return null;
        }

        // Query normalized images
        const images = await db
          .select({
            id: productImages.id,
            url: productImages.url,
            storageKey: productImages.storageKey,
            altText: productImages.altText,
            isPrimary: productImages.isPrimary,
            sortOrder: productImages.sortOrder,
          })
          .from(productImages)
          .where(eq(productImages.productId, p.id))
          .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));

        // Query inventory stock quantity and reorder level if available
        let stockQuantity = 1;
        let lowStockThreshold = 2;
        try {
          const invRows = await db
            .select({
              quantityOnHand: inventory.quantityOnHand,
              reorderLevel: inventory.reorderLevel,
            })
            .from(inventory)
            .where(eq(inventory.productId, p.id))
            .limit(1);
          if (invRows[0]?.quantityOnHand !== undefined && invRows[0].quantityOnHand !== null) {
            stockQuantity = invRows[0].quantityOnHand;
          }
          if (invRows[0]?.reorderLevel !== undefined && invRows[0].reorderLevel !== null) {
            lowStockThreshold = invRows[0].reorderLevel;
          }
        } catch {
          // Fallback to default
        }

        const attrs = (p.attributes || {}) as Record<string, unknown>;

        return {
          id: p.id,
          sku: p.sku,
          slug: p.slug,
          name: p.name,
          brandId: p.brandId,
          brandName: p.brandName ?? "Generic",
          categoryId: p.categoryId,
          categorySlug: p.categorySlug ?? null,
          categoryName: p.categoryName ?? "General",
          priceMinor: p.priceMinor,
          compareAtPriceMinor: p.compareAtPriceMinor,
          shortDescription: p.shortDescription,
          description: p.description,
          stockQuantity,
          lowStockThreshold,
          status: p.status,
          condition: parseProductCondition(attrs.condition),
          conditionGrade: (attrs.conditionGrade as string) || null,
          conditionNotes: (attrs.conditionNotes as string) || null,
          visibleWearOrDefects: (attrs.visibleWearOrDefects as string) || null,
          testedStatus: (attrs.testedStatus as string) || null,
          warrantyDetails: (attrs.warrantyDetails as string) || null,
          returnable: attrs.returnable === false ? false : true,
          returnWindowDays:
            typeof attrs.returnWindowDays === "number"
              ? attrs.returnWindowDays
              : attrs.returnable === false
                ? null
                : 7,
          fitmentHint: (attrs.fitmentHint as string) || null,
          oemReference: (attrs.oemReference as string) || null,
          isOem: Boolean(attrs.isOem),
          origin:
            (attrs.origin as ProductOrigin) ||
            (Boolean(attrs.isOem) ? "genuine_oem" : "branded_aftermarket"),
          subcategoryId: (attrs.subcategoryId as string) || null,
          partNumber: (attrs.partNumber as string) || null,
          oemNumber: (attrs.oemNumber as string) || (attrs.oemReference as string) || null,
          inspectionStatus: (attrs.inspectionStatus as string) || null,
          fitments: Array.isArray(attrs.fitments) ? attrs.fitments : [],
          images: images.map((img) => ({
            id: img.id,
            url: img.url,
            storageKey: img.storageKey,
            altText: img.altText,
            isPrimary: img.isPrimary,
            sortOrder: img.sortOrder,
          })),
          isDemo: false,
        };
      } catch (err) {
        console.error("[getAdminProductById] DB query error:", err);
        return null;
      }
    }
  }

  return null;
}

/**
 * Verifies upload receipts for any newly introduced images.
 * Persisted images (already associated with the product in database) do not require new receipts.
 */
export async function verifyProductImageReceipts(
  images: Array<{ storageKey?: string | null; uploadReceipt?: string | null }>,
  adminUser: SafeUser,
  options?: {
    persistedKeys?: Set<string>;
    requireReceipt?: boolean;
  }
): Promise<{ valid: boolean; error?: string }> {
  const { verifyCloudinaryUploadReceipt, inspectCloudinaryUploadReceipt } = await import("@/lib/cloudinary");

  for (const img of images) {
    if (!img.storageKey) continue;

    // Skip verification if this asset is already persisted for this product
    if (options?.persistedKeys && options.persistedKeys.has(img.storageKey)) {
      continue;
    }

    if (!img.uploadReceipt) {
      if (options?.requireReceipt) {
        return {
          valid: false,
          error: `Upload receipt is required for new asset '${img.storageKey}'.`,
        };
      }
      continue;
    }

    // Inspect token: Stage C strictly rejects Receipt v1
    const inspection = inspectCloudinaryUploadReceipt(img.uploadReceipt);
    if (!inspection.valid) {
      return {
        valid: false,
        error: `Invalid upload receipt: ${inspection.error}`,
      };
    }

    if (inspection.version !== 2 || !inspection.payload || !("sid" in inspection.payload)) {
      return {
        valid: false,
        error: "RECEIPT_VERSION_FORBIDDEN: Only Receipt v2 is permitted for entity media attachment. Receipt v1 is strictly rejected.",
      };
    }

    const res = verifyCloudinaryUploadReceipt(img.uploadReceipt, {
      publicId: img.storageKey,
      adminId: adminUser.id,
      sessionId: (inspection.payload as { sid: string }).sid,
      folder: CLOUDINARY_FOLDERS.products,
      resourceType: "image",
    });
    if (!res.valid) {
      return res;
    }
  }
  return { valid: true };
}

/**
 * Resolves a brand input (UUID, slug, or name) to a valid UUID in the brands table.
 * If the brand does not exist in the database, it creates it in the brands table.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveBrandUuid(tx: any, brandInput: string): Promise<string> {
  const trimmed = brandInput.trim();
  if (process.env.NODE_ENV === "test") return trimmed;

  // If already a valid UUID format, verify existence in DB
  if (UUID_REGEX.test(trimmed)) {
    const existing = await tx
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.id, trimmed))
      .limit(1);
    if (existing[0]?.id) return existing[0].id;
  }

  // Look up by exact name, slug, or clean slug (case-insensitive)
  const slugified = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const found = await tx
    .select({ id: brands.id })
    .from(brands)
    .where(
      or(
        ilike(brands.name, trimmed),
        ilike(brands.slug, trimmed),
        ilike(brands.slug, slugified),
        ilike(brands.name, `%${trimmed}%`)
      )
    )
    .limit(1);

  if (found[0]?.id) {
    return found[0].id;
  }

  // Not found in brands table -> auto-create the brand
  const [created] = await tx
    .insert(brands)
    .values({
      name: trimmed,
      slug: `${slugified || "brand"}-${Date.now().toString(36)}`,
      status: "active",
    })
    .returning({ id: brands.id });

  return created.id;
}

/**
 * Resolves a category input (UUID, slug, or name) to a valid UUID in the categories table.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveCategoryUuid(tx: any, categoryInput: string): Promise<string> {
  const trimmed = categoryInput.trim();
  if (process.env.NODE_ENV === "test") return trimmed;

  if (UUID_REGEX.test(trimmed)) {
    const existing = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, trimmed))
      .limit(1);
    if (existing[0]?.id) return existing[0].id;
  }

  const canonSlug = resolveCanonicalCategorySlug(trimmed);
  const found = await tx
    .select({ id: categories.id })
    .from(categories)
    .where(
      or(
        ilike(categories.slug, trimmed),
        ilike(categories.slug, canonSlug),
        ilike(categories.name, trimmed),
        ilike(categories.name, trimmed.replace(/-/g, " ")),
        ilike(categories.slug, `%${canonSlug}%`)
      )
    )
    .limit(1);

  if (found[0]?.id) {
    return found[0].id;
  }

  // Auto-insert category into database if not yet present
  const nav = NAVBAR_CATEGORIES.find((c) => c.slug === trimmed || c.slug === canonSlug);
  const catName = nav?.name || trimmed.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const [created] = await tx
    .insert(categories)
    .values({
      name: catName,
      slug: canonSlug || trimmed,
      status: "active",
      isTopNav: true,
    })
    .returning({ id: categories.id });

  return created.id;
}

/**
 * Creates a new product in the catalogue with condition metadata.
 */
function isDbConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: string }).code;
  if (code && ["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN", "ECONNRESET"].includes(code)) {
    return true;
  }
  const msg = err.message.toLowerCase();
  return (
    msg.includes("enotfound") ||
    msg.includes("econnrefused") ||
    msg.includes("etimedout") ||
    msg.includes("connection terminated") ||
    msg.includes("database_unavailable")
  );
}

export async function createAdminProduct(
  input: AdminCreateProductInput,
  userOverride?: SafeUser | null,
  options?: { status?: "draft" | "active" }
) {
  const user = await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);
  return createProductWithActor(input, user, options);
}

/**
 * Shared catalogue product creation helper used by both Admin and active Vendor workflows.
 * Callers MUST enforce authorization before invoking.
 */
export async function createProductWithActor(
  input: AdminCreateProductInput,
  user: SafeUser,
  options?: { status?: "draft" | "active" }
) {
  const targetStatus = options?.status === "draft" ? "draft" : "active";

  // Invariant: Failed inspection on used parts must never permit active publishing
  if (
    input.condition === "used" &&
    input.inspectionStatus === "failed" &&
    targetStatus === "active"
  ) {
    throw new Error(
      "VALIDATION_ERROR: Cannot publish pre-owned product with failed inspection status as active. Save as draft or archived."
    );
  }

  // 1. Enforce unique storage keys across incoming image metadata
  if (input.images && input.images.length > 0) {
    const seenStorageKeys = new Set<string>();
    for (const img of input.images) {
      if (img.storageKey) {
        if (seenStorageKeys.has(img.storageKey)) {
          throw new Error(
            `VALIDATION_ERROR: Duplicate image storage key '${img.storageKey}' in product images.`
          );
        }
        seenStorageKeys.add(img.storageKey);
      }
    }
  }

  // 2. Validate receipts on any submitted images if present
  if (input.images && input.images.length > 0) {
    const receiptCheck = await verifyProductImageReceipts(input.images, user);
    if (!receiptCheck.valid) {
      throw new Error(`SECURITY_ERROR: ${receiptCheck.error}`);
    }
  }

  const attributesPayload = {
    origin: input.origin || (input.isOem ? "genuine_oem" : "branded_aftermarket"),
    condition: input.condition,
    conditionGrade: input.conditionGrade || null,
    conditionNotes: input.conditionNotes || null,
    visibleWearOrDefects: input.visibleWearOrDefects || null,
    testedStatus: input.testedStatus || null,
    inspectionStatus: input.inspectionStatus || null,
    warrantyDetails: input.warrantyDetails || null,
    returnable: input.returnable === false ? false : true,
    returnWindowDays:
      input.returnable === false
        ? null
        : typeof input.returnWindowDays === "number"
          ? input.returnWindowDays
          : 7,
    partNumber: input.partNumber || null,
    oemNumber: input.oemNumber || input.oemReference || null,
    subcategoryId: input.subcategoryId || null,
    fitmentHint: input.fitmentHint || null,
    oemReference: input.oemReference || input.oemNumber || null,
    isOem: Boolean(input.isOem || input.origin === "genuine_oem"),
    fitments: input.fitments || [],
  };

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db && !isExplicitDevOrTest()) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    if (db) {
      let createdProduct: typeof products.$inferSelect;
      try {
        await db.transaction(async (tx) => {
          // Check whether incoming image storage keys are already associated with any existing product
          if (input.images && input.images.length > 0) {
            for (const img of input.images) {
              if (img.storageKey) {
                const existingAsset = await tx
                  .select({ id: productImages.id, productId: productImages.productId })
                  .from(productImages)
                  .where(eq(productImages.storageKey, img.storageKey))
                  .limit(1);

                const firstExisting = existingAsset[0];
                if (firstExisting) {
                  throw new Error(
                    `SECURITY_ERROR: Asset '${img.storageKey}' is already associated with an existing product (${firstExisting.productId}). Upload receipts cannot be reused across products.`
                  );
                }
              }
            }
          }

          const slug = input.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");

          const finalBrandId = await resolveBrandUuid(tx, input.brandId);
          const finalCategoryId = await resolveCategoryUuid(tx, input.categoryId);

          const [created] = await tx
            .insert(products)
            .values({
              sku: input.sku.trim().toUpperCase(),
              slug: `${slug}-${Date.now().toString(36)}`,
              name: input.name.trim(),
              brandId: finalBrandId,
              categoryId: finalCategoryId,
              priceMinor: input.priceMinor,
              compareAtPriceMinor: input.compareAtPriceMinor,
              shortDescription: input.shortDescription,
              description: input.description,
              status: targetStatus,
              attributes: attributesPayload,
            })
            .returning();

          if (!created) {
            throw new Error("Failed to insert product record into database.");
          }

          createdProduct = created;

          // Seed initial warehouse inventory record if stock provided
          if (typeof input.stockQuantity === "number") {
            try {
              await tx.insert(inventory).values({
                productId: created.id,
                quantityOnHand: input.stockQuantity,
                reorderLevel: input.lowStockThreshold ?? 2,
              });
            } catch {
              // Non-blocking in mock/fallback environments
            }
          }

          // Persist normalized product images in productImages table
          if (input.images && input.images.length > 0) {
            const imageRecords = input.images.map((img, idx) => ({
              productId: created.id,
              storageKey: img.storageKey || null,
              url: img.url,
              altText: img.altText || input.name || "Automotive spare part",
              sortOrder: typeof img.sortOrder === "number" ? img.sortOrder : idx,
              isPrimary: Boolean(img.isPrimary ?? (idx === 0)),
            }));

            await tx.insert(productImages).values(imageRecords);

            // Stage C: Verify and commit media upload sessions in the same transaction
            const attachments: EntityMediaAttachment[] = input.images
              .filter((img): img is typeof img & { storageKey: string } => Boolean(img.storageKey))
              .map((img) => ({
                storageKey: img.storageKey,
                uploadReceipt: img.uploadReceipt,
                fieldName: "gallery",
              }));

            if (attachments.length > 0) {
              await verifyAndCommitMediaUploadSessions({
                tx,
                attachments,
                entityType: "product",
                entityId: created.id,
                actorId: user.id,
                expectedFolder: CLOUDINARY_FOLDERS.products,
              });
            }
          } else if (input.primaryImageUrl) {
            await tx.insert(productImages).values({
              productId: created.id,
              storageKey: null,
              url: input.primaryImageUrl,
              altText: input.name || "Automotive spare part",
              sortOrder: 0,
              isPrimary: true,
            });
          }
        });

        invalidateAdminCache("products");
        return {
          success: true,
          productId: createdProduct!.id,
          status: targetStatus,
          message:
            targetStatus === "draft"
              ? `Product "${createdProduct!.name}" saved successfully as draft (unpublished).`
              : `Product "${createdProduct!.name}" created successfully with condition: ${input.condition.toUpperCase()}.`,
          imagesCount: input.images?.length || (input.primaryImageUrl ? 1 : 0),
        };
      } catch (dbErr) {
        if (!isExplicitDevOrTest() || !isDbConnectionError(dbErr)) {
          throw dbErr;
        }
        console.warn("[Admin Products] DB unreachable on create, using dev in-memory fallback:", dbErr instanceof Error ? dbErr.message : dbErr);
      }
    }
  }

  // Demo fallback
  const demoProductId = `demo-${Date.now()}`;
  const primaryImg = input.images?.[0]?.url || input.primaryImageUrl || undefined;
  addInMemoryCreatedProduct({
    id: demoProductId,
    sku: input.sku.trim().toUpperCase(),
    name: input.name.trim(),
    brandName: input.brandId,
    categoryName: input.categoryId,
    categorySlug: input.categoryId,
    subcategoryId: input.subcategoryId || undefined,
    fitmentHint: input.fitmentHint || undefined,
    imageUrl: primaryImg,
    priceMinor: input.priceMinor,
    compareAtPriceMinor: input.compareAtPriceMinor ?? null,
    description: input.description || null,
    stockQuantity: input.stockQuantity ?? 0,
    lowStockThreshold: input.lowStockThreshold ?? 5,
    condition: input.condition,
    conditionGrade: input.conditionGrade || null,
    conditionNotes: input.conditionNotes || null,
    visibleWearOrDefects: input.visibleWearOrDefects || null,
    testedStatus: input.testedStatus || null,
    warrantyDetails: input.warrantyDetails || null,
    inspectionStatus: input.inspectionStatus || null,
    returnable: input.returnable === false ? false : true,
    returnWindowDays:
      input.returnable === false
        ? null
        : typeof input.returnWindowDays === "number"
          ? input.returnWindowDays
          : 7,
    partNumber: input.partNumber || null,
    oemNumber: input.oemNumber || input.oemReference || null,
    oemReference: input.oemReference || input.oemNumber || null,
    origin: input.origin || (input.isOem ? "genuine_oem" : "branded_aftermarket"),
    isOem: Boolean(input.isOem || input.origin === "genuine_oem"),
    fitments: input.fitments || [],
    images: input.images || (primaryImg ? [{ url: primaryImg, isPrimary: true, sortOrder: 0 }] : []),
    status: targetStatus,
    isDemo: true,
  });

  if (input.images && input.images.length > 0) {
    const attachments: EntityMediaAttachment[] = input.images
      .filter((img): img is typeof img & { storageKey: string } => Boolean(img.storageKey))
      .map((img) => ({
        storageKey: img.storageKey,
        uploadReceipt: img.uploadReceipt,
        fieldName: "gallery",
      }));

    if (attachments.length > 0) {
      await verifyAndCommitMediaUploadSessions({
        tx: null,
        attachments,
        entityType: "product",
        entityId: demoProductId,
        actorId: user.id,
        expectedFolder: CLOUDINARY_FOLDERS.products,
      });
    }
  }

  invalidateAdminCache("products");
  return {
    success: true,
    productId: demoProductId,
    status: targetStatus,
    isDemo: true,
    message:
      targetStatus === "draft"
        ? `[Demo Mode] Admin created draft product "${input.name}" (unpublished, simulated).`
        : `[Demo Mode] Admin created product "${input.name}" with condition: ${input.condition.toUpperCase()} (simulated).`,
    imagesCount: input.images?.length || (input.primaryImageUrl ? 1 : 0),
  };
}

/**
 * Updates an existing catalogue product while preserving existing condition and disclosures.
 */
export async function updateAdminProduct(
  input: AdminUpdateProductInput,
  userOverride?: SafeUser | null
) {
  const user = await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);
  return updateProductWithActor(input, user);
}

/**
 * Internal actor-agnostic product updater shared by admin and authorized vendor portals.
 */
export async function updateProductWithActor(
  input: AdminUpdateProductInput,
  user: SafeUser
) {

  // 1. Enforce unique storage keys across incoming image metadata
  if (input.images && input.images.length > 0) {
    const seenStorageKeys = new Set<string>();
    for (const img of input.images) {
      if (img.storageKey) {
        if (seenStorageKeys.has(img.storageKey)) {
          throw new Error(
            `VALIDATION_ERROR: Duplicate image storage key '${img.storageKey}' in product images.`
          );
        }
        seenStorageKeys.add(img.storageKey);
      }
    }
  }

  const retainedIncomingKeys = new Set(
    (input.images || [])
      .map((img) => img.storageKey)
      .filter((k): k is string => Boolean(k))
  );

  const isDemoProduct = input.id.startsWith("demo-") || DEMO_FEATURED_PRODUCTS.some((p) => p.id === input.id);

  if (isDatabaseConfigured() && !isDemoProduct && isValidUuid(input.id)) {
    const db = getDb();
    if (!db && !isExplicitDevOrTest()) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    if (db) {
      let updatedProduct: typeof products.$inferSelect;
      const verifiedKeysToDelete: string[] = [];

      try {
        await db.transaction(async (tx) => {
          const existing = await tx.query.products.findFirst({
            where: eq(products.id, input.id),
          });

          if (!existing) {
            throw new Error(`Product not found with ID: ${input.id}`);
          }

          // 1. Fetch current persisted images for this exact product inside transaction
          const currentImages = await tx
            .select()
            .from(productImages)
            .where(eq(productImages.productId, input.id));

          const currentStorageKeys = new Set(
            currentImages
              .map((img) => img.storageKey)
              .filter((k): k is string => Boolean(k))
          );

          // 2. Receipt verification & unauthorized reuse check for newly introduced images
          if (input.images && input.images.length > 0) {
            for (const img of input.images) {
              if (img.storageKey) {
                const conflict = await tx
                  .select({ id: productImages.id, productId: productImages.productId })
                  .from(productImages)
                  .where(
                    and(
                      eq(productImages.storageKey, img.storageKey),
                      ne(productImages.productId, input.id)
                    )
                  )
                  .limit(1);

                const firstConflict = conflict[0];
                if (firstConflict) {
                  throw new Error(
                    `SECURITY_ERROR: Asset '${img.storageKey}' is already associated with another product (${firstConflict.productId}). Upload receipts cannot be reused across products.`
                  );
                }
              }
            }

            const receiptCheck = await verifyProductImageReceipts(input.images, user, {
              persistedKeys: currentStorageKeys,
            });
            if (!receiptCheck.valid) {
              throw new Error(`SECURITY_ERROR: ${receiptCheck.error}`);
            }
          }

          // 3. Ownership and cross-product verification for staged deletions
          if (input.stagedDeletedStorageKeys && input.stagedDeletedStorageKeys.length > 0) {
            // Deduplicate requested keys
            const requestedKeys = Array.from(new Set(input.stagedDeletedStorageKeys));

            for (const reqKey of requestedKeys) {
              // Reject if not valid format
              if (!isValidProductAssetPublicId(reqKey)) {
                continue;
              }

              // Rule 1: If key remains in updated image list, it MUST NOT be deleted from Cloudinary
              if (retainedIncomingKeys.has(reqKey)) {
                continue;
              }

              // Rule 2: Reject if not currently associated with this exact product
              if (!currentStorageKeys.has(reqKey)) {
                continue;
              }

              // Rule: Check if key is still referenced by another product
              const otherReferences = await tx
                .select({ id: productImages.id })
                .from(productImages)
                .where(
                  and(
                    eq(productImages.storageKey, reqKey),
                    ne(productImages.productId, input.id)
                  )
                )
                .limit(1);

              if (otherReferences.length > 0) {
                // Still referenced by another product: do NOT delete from Cloudinary
                continue;
              }

              verifiedKeysToDelete.push(reqKey);
            }
          }

          const currentAttrs = (existing.attributes || {}) as Record<string, unknown>;

          // Safely merge attributes preserving existing condition/disclosures
          const mergedAttrs = {
            ...currentAttrs,
            ...(input.origin !== undefined ? { origin: input.origin } : {}),
            ...(input.condition !== undefined ? { condition: input.condition } : {}),
            ...(input.conditionGrade !== undefined ? { conditionGrade: input.conditionGrade } : {}),
            ...(input.conditionNotes !== undefined ? { conditionNotes: input.conditionNotes } : {}),
            ...(input.visibleWearOrDefects !== undefined ? { visibleWearOrDefects: input.visibleWearOrDefects } : {}),
            ...(input.testedStatus !== undefined ? { testedStatus: input.testedStatus } : {}),
            ...(input.inspectionStatus !== undefined ? { inspectionStatus: input.inspectionStatus } : {}),
            ...(input.warrantyDetails !== undefined ? { warrantyDetails: input.warrantyDetails } : {}),
            ...(typeof input.returnable === "boolean" ? { returnable: input.returnable } : {}),
            ...(input.returnWindowDays !== undefined
              ? { returnWindowDays: input.returnable === false ? null : input.returnWindowDays }
              : {}),
            ...(input.partNumber !== undefined ? { partNumber: input.partNumber } : {}),
            ...(input.oemNumber !== undefined ? { oemNumber: input.oemNumber } : {}),
            ...(input.subcategoryId !== undefined ? { subcategoryId: input.subcategoryId } : {}),
            ...(input.fitmentHint !== undefined ? { fitmentHint: input.fitmentHint } : {}),
            ...(input.oemReference !== undefined ? { oemReference: input.oemReference } : {}),
            ...(input.isOem !== undefined ? { isOem: input.isOem } : {}),
            ...(input.fitments !== undefined ? { fitments: input.fitments } : {}),
          };

          const updateFields: Record<string, unknown> = {
            attributes: mergedAttrs,
            updatedAt: new Date(),
          };

          if (input.name !== undefined) updateFields.name = input.name.trim();
          if (input.sku !== undefined) updateFields.sku = input.sku.trim().toUpperCase();
          if (input.categoryId !== undefined) {
            updateFields.categoryId = await resolveCategoryUuid(tx, input.categoryId);
          }
          if (input.brandId !== undefined) {
            updateFields.brandId = await resolveBrandUuid(tx, input.brandId);
          }
          if (input.priceMinor !== undefined) updateFields.priceMinor = input.priceMinor;
          if (input.compareAtPriceMinor !== undefined) updateFields.compareAtPriceMinor = input.compareAtPriceMinor;
          if (input.shortDescription !== undefined) updateFields.shortDescription = input.shortDescription;
          if (input.description !== undefined) updateFields.description = input.description;
          if (input.status !== undefined) {
            if (input.status === "active") {
              const targetCondition =
                input.condition !== undefined
                  ? input.condition
                  : parseProductCondition(currentAttrs.condition);
              if (targetCondition === "unclassified" || !targetCondition) {
                throw new Error(
                  "PUBLISHING_BLOCKED: Product condition (New or Pre-Owned) is mandatory before publishing."
                );
              }
            }
            updateFields.status = input.status;
          }

          // Invariant: Failed inspection on used parts must never permit active publishing
          const resultingStatus = input.status !== undefined ? input.status : existing.status;
          const resultingCondition =
            input.condition !== undefined
              ? input.condition
              : parseProductCondition(currentAttrs.condition);
          const resultingInspection =
            input.inspectionStatus !== undefined
              ? input.inspectionStatus
              : (currentAttrs.inspectionStatus as string | undefined);

          if (
            resultingStatus === "active" &&
            resultingCondition === "used" &&
            resultingInspection === "failed"
          ) {
            throw new Error(
              "VALIDATION_ERROR: Cannot publish pre-owned product with failed inspection status as active. Save as draft or archived."
            );
          }

          const [updated] = await tx
            .update(products)
            .set(updateFields)
            .where(eq(products.id, input.id))
            .returning();

          if (!updated) {
            throw new Error(`Failed to update product with ID: ${input.id}`);
          }

          updatedProduct = updated;

          // Update normalized images in productImages if provided
          if (input.images !== undefined) {
            await tx.delete(productImages).where(eq(productImages.productId, input.id));

            if (input.images && input.images.length > 0) {
              const imageRecords = input.images.map((img, idx) => ({
                productId: input.id,
                storageKey: img.storageKey || null,
                url: img.url,
                altText: img.altText || updated.name || "Automotive spare part",
                sortOrder: typeof img.sortOrder === "number" ? img.sortOrder : idx,
                isPrimary: Boolean(img.isPrimary ?? (idx === 0)),
              }));
              await tx.insert(productImages).values(imageRecords);

              // Stage C: Verify and commit media upload sessions in the same transaction
              const attachments: EntityMediaAttachment[] = input.images
                .filter((img): img is typeof img & { storageKey: string } => Boolean(img.storageKey))
                .map((img) => ({
                  storageKey: img.storageKey,
                  uploadReceipt: img.uploadReceipt,
                  fieldName: "gallery",
                }));

              if (attachments.length > 0) {
                await verifyAndCommitMediaUploadSessions({
                  tx,
                  attachments,
                  entityType: "product",
                  entityId: input.id,
                  actorId: user.id,
                  expectedFolder: CLOUDINARY_FOLDERS.products,
                });
              }
            }
          }

          // Update inventory stock quantity and/or alert threshold if provided
          if (input.stockQuantity !== undefined || input.lowStockThreshold !== undefined) {
            try {
              const existingInv = await tx
                .select({ id: inventory.id })
                .from(inventory)
                .where(eq(inventory.productId, input.id))
                .limit(1);

              if (existingInv.length > 0) {
                await tx
                  .update(inventory)
                  .set({
                    ...(input.stockQuantity !== undefined ? { quantityOnHand: input.stockQuantity } : {}),
                    ...(input.lowStockThreshold !== undefined ? { reorderLevel: input.lowStockThreshold } : {}),
                    updatedAt: new Date(),
                  })
                  .where(eq(inventory.productId, input.id));
              } else {
                await tx.insert(inventory).values({
                  productId: input.id,
                  quantityOnHand: input.stockQuantity ?? 1,
                  quantityReserved: 0,
                  reorderLevel: input.lowStockThreshold ?? 2,
                });
              }
            } catch {
              // Non-blocking in mock/fallback environments
            }
          }
        });

        // Cloudinary deletion runs ONLY AFTER the database transaction has successfully committed
        const failedDeletions: Array<{ storageKey: string; error: string }> = [];
        const successfulDeletions: string[] = [];

        if (verifiedKeysToDelete.length > 0) {
          const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
          for (const storageKey of verifiedKeysToDelete) {
            try {
              const delRes = await deleteCloudinaryAsset(storageKey, { userOverride: user });
              if (delRes.success) {
                successfulDeletions.push(storageKey);
              } else {
                const errStr = delRes.error || "Unknown deletion error";
                failedDeletions.push({ storageKey, error: errStr });
                console.warn(
                  `[Cloudinary Cleanup] Post-update deletion failed for asset '${storageKey}': ${errStr}`
                );
              }
            } catch (delErr) {
              const errStr = delErr instanceof Error ? delErr.message : "Deletion error";
              failedDeletions.push({ storageKey, error: errStr });
              console.warn(
                `[Cloudinary Cleanup] Post-update deletion exception for asset '${storageKey}': ${errStr}`
              );
            }
          }
        }

        invalidateAdminCache("products");
        const hasCleanupWarnings = failedDeletions.length > 0;
        return {
          success: true,
          productId: updatedProduct!.id,
          status: updatedProduct!.status,
          message: hasCleanupWarnings
            ? `Product "${updatedProduct!.name}" updated successfully. Note: ${failedDeletions.length} unreferenced media asset(s) could not be removed from Cloudinary.`
            : `Product "${updatedProduct!.name}" updated successfully.`,
          cleanup: {
            attemptedCount: verifiedKeysToDelete.length,
            deletedCount: successfulDeletions.length,
            failedCount: failedDeletions.length,
            failedKeys: failedDeletions,
            hasFailures: hasCleanupWarnings,
            warning: hasCleanupWarnings
              ? `Database update succeeded, but Cloudinary asset cleanup encountered failures for: ${failedDeletions.map((f) => f.storageKey).join(", ")}.`
              : undefined,
          },
        };
      } catch (dbErr) {
        if (!isExplicitDevOrTest() || !isDbConnectionError(dbErr)) {
          throw dbErr;
        }
        console.warn("[Admin Products] DB unreachable on update, using dev in-memory fallback:", dbErr instanceof Error ? dbErr.message : dbErr);
      }
    }
  }

  // Demo fallback
  if (input.status !== undefined && input.status === "active") {
    if ((input.condition as string) === "unclassified") {
      throw new Error(
        "PUBLISHING_BLOCKED: Product condition (New or Pre-Owned) is mandatory before publishing."
      );
    }
    if (input.condition === "used" && input.inspectionStatus === "failed") {
      throw new Error(
        "VALIDATION_ERROR: Cannot publish pre-owned product with failed inspection status as active. Save as draft or archived."
      );
    }
  }

  if (input.images && input.images.length > 0) {
    const receiptCheck = await verifyProductImageReceipts(input.images, user);
    if (!receiptCheck.valid) {
      throw new Error(`SECURITY_ERROR: ${receiptCheck.error}`);
    }

    const attachments: EntityMediaAttachment[] = input.images
      .filter((img): img is typeof img & { storageKey: string } => Boolean(img.storageKey))
      .map((img) => ({
        storageKey: img.storageKey,
        uploadReceipt: img.uploadReceipt,
        fieldName: "gallery",
      }));

    if (attachments.length > 0) {
      await verifyAndCommitMediaUploadSessions({
        tx: null,
        attachments,
        entityType: "product",
        entityId: input.id,
        actorId: user.id,
        expectedFolder: CLOUDINARY_FOLDERS.products,
      });
    }
  }

  const verifiedKeysToDelete: string[] = [];
  if (input.stagedDeletedStorageKeys && input.stagedDeletedStorageKeys.length > 0) {
    const requestedKeys = Array.from(new Set(input.stagedDeletedStorageKeys));
    for (const reqKey of requestedKeys) {
      if (retainedIncomingKeys.has(reqKey)) {
        continue;
      }
      if (isValidProductAssetPublicId(reqKey)) {
        verifiedKeysToDelete.push(reqKey);
      }
    }
  }

  const failedDeletions: Array<{ storageKey: string; error: string }> = [];
  const successfulDeletions: string[] = [];

  if (verifiedKeysToDelete.length > 0) {
    const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
    for (const storageKey of verifiedKeysToDelete) {
      try {
        const delRes = await deleteCloudinaryAsset(storageKey, { userOverride: user });
        if (delRes.success) {
          successfulDeletions.push(storageKey);
        } else {
          failedDeletions.push({ storageKey, error: delRes.error || "Deletion failed" });
        }
      } catch (delErr) {
        failedDeletions.push({
          storageKey,
          error: delErr instanceof Error ? delErr.message : "Deletion error",
        });
      }
    }
  }

  updateInMemoryProduct(input.id, {
    ...(input.name ? { name: input.name.trim() } : {}),
    ...(input.sku ? { sku: input.sku.trim().toUpperCase() } : {}),
    ...(input.brandId ? { brandName: input.brandId } : {}),
    ...(input.categoryId ? { categoryName: input.categoryId, categorySlug: input.categoryId } : {}),
    ...(input.priceMinor ? { priceMinor: input.priceMinor } : {}),
    ...(input.compareAtPriceMinor !== undefined ? { compareAtPriceMinor: input.compareAtPriceMinor } : {}),
    ...(input.description !== undefined ? { description: input.description || null } : {}),
    ...(typeof input.stockQuantity === "number" ? { stockQuantity: input.stockQuantity } : {}),
    ...(typeof input.lowStockThreshold === "number" ? { lowStockThreshold: input.lowStockThreshold } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.condition ? { condition: input.condition } : {}),
    ...(input.conditionGrade !== undefined ? { conditionGrade: input.conditionGrade || null } : {}),
    ...(input.conditionNotes !== undefined ? { conditionNotes: input.conditionNotes || null } : {}),
    ...(input.visibleWearOrDefects !== undefined ? { visibleWearOrDefects: input.visibleWearOrDefects || null } : {}),
    ...(input.testedStatus !== undefined ? { testedStatus: input.testedStatus || null } : {}),
    ...(input.warrantyDetails !== undefined ? { warrantyDetails: input.warrantyDetails || null } : {}),
    ...(input.inspectionStatus !== undefined ? { inspectionStatus: input.inspectionStatus || null } : {}),
    ...(typeof input.returnable === "boolean" ? { returnable: input.returnable } : {}),
    ...(input.returnWindowDays !== undefined ? { returnWindowDays: input.returnWindowDays } : {}),
    ...(input.partNumber !== undefined ? { partNumber: input.partNumber || null } : {}),
    ...(input.oemNumber !== undefined ? { oemNumber: input.oemNumber || null } : {}),
    ...(input.oemReference !== undefined ? { oemReference: input.oemReference || null } : {}),
    ...(input.origin !== undefined ? { origin: input.origin } : {}),
    ...(input.isOem !== undefined ? { isOem: input.isOem } : {}),
    ...(input.fitments !== undefined ? { fitments: input.fitments } : {}),
    ...(input.subcategoryId !== undefined ? { subcategoryId: input.subcategoryId || undefined } : {}),
    ...(input.fitmentHint !== undefined ? { fitmentHint: input.fitmentHint || undefined } : {}),
    ...(input.images !== undefined ? { images: input.images, imageUrl: input.images[0]?.url } : {}),
  });

  invalidateAdminCache("products");
  const hasCleanupWarnings = failedDeletions.length > 0;
  return {
    success: true,
    productId: input.id,
    status: input.status,
    isDemo: true,
    message: hasCleanupWarnings
      ? `[Demo Mode] Product "${input.name || input.id}" updated successfully. Note: ${failedDeletions.length} unreferenced media asset(s) could not be removed from Cloudinary.`
      : `[Demo Mode] Product "${input.name || input.id}" updated successfully (simulated).`,
    cleanup: {
      attemptedCount: verifiedKeysToDelete.length,
      deletedCount: successfulDeletions.length,
      failedCount: failedDeletions.length,
      failedKeys: failedDeletions,
      hasFailures: hasCleanupWarnings,
      warning: hasCleanupWarnings
        ? `Database update succeeded, but Cloudinary asset cleanup encountered failures for: ${failedDeletions.map((f) => f.storageKey).join(", ")}.`
        : undefined,
    },
  };
}

/**
 * Publishes or changes the status of a catalogue product.
 * Requires mandatory explicit condition (New or Pre-Owned) before publishing.
 */
export async function publishAdminProduct(
  id: string,
  status: "active" | "draft" | "archived" = "active",
  userOverride?: SafeUser | null
) {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  const isDemoProduct = id.startsWith("demo-") || DEMO_FEATURED_PRODUCTS.some((p) => p.id === id);

  if (isDatabaseConfigured() && !isDemoProduct && isValidUuid(id)) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    const existing = await db.query.products.findFirst({
      where: eq(products.id, id),
    });

    if (!existing) {
      throw new Error(`Product not found with ID: ${id}`);
    }

    const attrs = (existing.attributes || {}) as Record<string, unknown>;
    const condition = parseProductCondition(attrs.condition);

    if (status === "active" && (condition === "unclassified" || !attrs.condition)) {
      throw new Error(
        "PUBLISHING_BLOCKED: Product condition (New or Pre-Owned) is mandatory before publishing."
      );
    }

    if (status === "active" && condition === "used" && attrs.inspectionStatus === "failed") {
      throw new Error(
        "VALIDATION_ERROR: Cannot publish pre-owned product with failed inspection status as active. Save as draft or archived."
      );
    }

    const [updated] = await db
      .update(products)
      .set({ status, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();

    if (!updated) {
      throw new Error(`Failed to update status for product ID: ${id}`);
    }

    invalidateAdminCache("products");
    return {
      success: true,
      productId: updated.id,
      status: updated.status,
      message: `Product "${updated.name}" status changed to ${status}.`,
    };
  }

  // Demo fallback
  if (status === "active") {
    const demoProd = DEMO_FEATURED_PRODUCTS.find((p) => p.id === id);
    if (demoProd) {
      if (demoProd.condition === "used" && demoProd.inspectionStatus === "failed") {
        throw new Error(
          "VALIDATION_ERROR: Cannot publish pre-owned product with failed inspection status as active. Save as draft or archived."
        );
      }
    }
  }

  updateInMemoryProduct(id, { status });

  invalidateAdminCache("products");
  return {
    success: true,
    productId: id,
    status,
    isDemo: true,
    message: `[Demo Mode] Product status changed to ${status} (simulated).`,
  };
}

/**
 * Deletes a product from the catalogue.
 * Requires CATALOGUE_DELETE permission.
 */
export async function deleteAdminProduct(
  id: string,
  userOverride?: SafeUser | null
) {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_DELETE, userOverride);

  const isDemoProduct = id.startsWith("demo-") || DEMO_FEATURED_PRODUCTS.some((p) => p.id === id);

  if (isDatabaseConfigured() && !isDemoProduct && isValidUuid(id)) {
    const db = getDb();
    if (!db && !isExplicitDevOrTest()) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    if (db) {
      try {
        const deleted = await db.transaction(async (tx) => {
          // Remove dependent rows with RESTRICT foreign keys before deleting the product
          const regCheck = await tx.execute(sql`
            SELECT
              to_regclass('public.seller_listings') AS seller_listings,
              to_regclass('public.goods_receipt_items') AS goods_receipt_items,
              to_regclass('public.purchase_order_items') AS purchase_order_items,
              to_regclass('public.inventory_movements') AS inventory_movements
          `);
          const regs = regCheck.rows[0] ?? {};
          if (regs.seller_listings) {
            await tx.delete(sellerListings).where(eq(sellerListings.productId, id));
          }
          if (regs.goods_receipt_items) {
            await tx.delete(goodsReceiptItems).where(eq(goodsReceiptItems.productId, id));
          }
          if (regs.purchase_order_items) {
            await tx.delete(purchaseOrderItems).where(eq(purchaseOrderItems.productId, id));
          }
          if (regs.inventory_movements) {
            await tx.delete(inventoryMovements).where(eq(inventoryMovements.productId, id));
          }

          const [removed] = await tx
            .delete(products)
            .where(eq(products.id, id))
            .returning();

          return removed;
        });

        if (!deleted) {
          throw new Error(`Product not found or already deleted: ${id}`);
        }

        invalidateAdminCache();
        return {
          success: true,
          productId: deleted.id,
          message: `Product "${deleted.name}" deleted successfully.`,
        };
      } catch (dbErr) {
        if (!isExplicitDevOrTest() || !isDbConnectionError(dbErr)) {
          throw dbErr;
        }
        console.warn("[Admin Products] DB unreachable on delete, using dev in-memory fallback:", dbErr instanceof Error ? dbErr.message : dbErr);
      }
    }
  }

  // In-memory / demo fallback
  deleteInMemoryProduct(id);
  invalidateAdminCache();
  return {
    success: true,
    productId: id,
    isDemo: true,
    message: `Product ${id} deleted successfully.`,
  };
}

export async function deleteAllAdminProducts(
  userOverride?: SafeUser | null
) {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_DELETE, userOverride);

  let deletedCount = 0;

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const deletedRows = await db.transaction(async (tx) => {
          const regCheck = await tx.execute(sql`
            SELECT
              to_regclass('public.seller_listings') AS seller_listings,
              to_regclass('public.goods_receipt_items') AS goods_receipt_items,
              to_regclass('public.purchase_order_items') AS purchase_order_items,
              to_regclass('public.inventory_movements') AS inventory_movements
          `);
          const regs = regCheck.rows[0] ?? {};
          if (regs.seller_listings) {
            await tx.delete(sellerListings);
          }
          if (regs.goods_receipt_items) {
            await tx.delete(goodsReceiptItems);
          }
          if (regs.purchase_order_items) {
            await tx.delete(purchaseOrderItems);
          }
          if (regs.inventory_movements) {
            await tx.delete(inventoryMovements);
          }
          return tx.delete(products).returning({ id: products.id });
        });
        deletedCount = deletedRows.length;
      } catch (err) {
        console.warn("[Admin Products] DB delete-all fallback:", err);
      }
    }
  }

  clearInMemoryProducts();
  invalidateAdminCache();
  return {
    success: true,
    deletedCount,
    message: "All products removed successfully.",
  };
}

// ==============================================================================
// Phase C3: Category, Brand & Promotional Banner Image Management
// ==============================================================================

export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  storageKey: string | null;
  status: string;
  sortOrder: number;
  isTopNav: boolean;
  subcategories?: Array<{ name: string; slug: string; description?: string }>;
}

export interface AdminBrandItem {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  storageKey: string | null;
  status: string;
}

export interface AdminBannerItem {
  id: string;
  title: string;
  subtitle?: string | null;
  desktopImageUrl: string;
  desktopStorageKey?: string | null;
  desktopUploadReceipt?: string | null;
  mobileImageUrl?: string | null;
  mobileStorageKey?: string | null;
  mobileUploadReceipt?: string | null;
  altText: string;
  linkUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
}

import {
  INITIAL_DEMO_CATEGORIES,
  INITIAL_DEMO_BRANDS,
  INITIAL_DEMO_BANNERS,
  getInMemoryCategories,
  getInMemoryCategoryById,
  setInMemoryCategory,
  getInMemoryBrands,
  getInMemoryBrandById,
  setInMemoryBrand,
  deleteInMemoryBrand,
  getInMemoryBanners,
  setInMemoryBanners,
} from "@/server/catalogue/demo-state";

export const DEMO_ADMIN_CATEGORIES: AdminCategoryItem[] = INITIAL_DEMO_CATEGORIES;
export const DEMO_ADMIN_BRANDS: AdminBrandItem[] = INITIAL_DEMO_BRANDS;
export const DEMO_ADMIN_BANNERS: AdminBannerItem[] = INITIAL_DEMO_BANNERS;

/**
 * Loads categories for administrative management.
 */
export async function getAdminCategories(
  userOverride?: SafeUser | null,
  options?: { allowPublic?: boolean }
): Promise<AdminCategoryItem[]> {
  if (!options?.allowPublic) {
    try {
      await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_READ, userOverride);
    } catch (err) {
      if (!userOverride) {
        // Public storefront read allowed
      } else {
        throw err;
      }
    }
  }

  const cacheKey = "admin:categories";
  // Sync deleted categories and subcategories from siteSettings if database is configured
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const deletedSettings = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "deleted_category_slugs"))
          .limit(1);

        if (Array.isArray(deletedSettings[0]?.value)) {
          syncDeletedCategories(deletedSettings[0].value as string[]);
        }
      } catch (err) {
        // non-fatal
      }

      try {
        const delSubSetting = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "deleted_subcategory_slugs"))
          .limit(1);
        if (Array.isArray(delSubSetting[0]?.value)) {
          syncDeletedSubcategories(delSubSetting[0].value as Array<{ categorySlug: string; slug: string }>);
        }
      } catch {
        // non-fatal
      }
    }
  }

  if (!userOverride) {
    const cached = getFromAdminCache<AdminCategoryItem[]>(cacheKey);
    if (cached) {
      return cached
        .filter(
          (c) =>
            !isCategoryDeleted(c.slug) &&
            !isCategoryDeleted(resolveCanonicalCategorySlug(c.slug)) &&
            !isCategoryDeleted(c.name)
        )
        .map((c) => ({
          ...c,
          subcategories: (c.subcategories || []).filter(
            (s) =>
              !isSubcategoryDeleted(c.slug, s.slug) &&
              !isSubcategoryDeleted(resolveCanonicalCategorySlug(c.slug), s.slug)
          ),
        }));
    }
  }

  // Sourced directly from User Storefront taxonomy (NAVBAR_CATEGORIES)
  const userStorefrontCategories: AdminCategoryItem[] = NAVBAR_CATEGORIES
    .filter(
      (c) =>
        !isCategoryDeleted(c.slug) &&
        !isCategoryDeleted(resolveCanonicalCategorySlug(c.slug)) &&
        !isCategoryDeleted(c.name)
    )
    .map((c, idx) => ({
      id: c.id || c.slug,
      name: c.name,
      slug: c.slug,
      description: c.description || `${c.name} automotive replacement parts and catalogue components.`,
      imageUrl: null,
      storageKey: null,
      status: "active",
      sortOrder: (idx + 1) * 10,
      isTopNav: true,
      subcategories: (c.subcategories || []).filter(
        (s) =>
          !isSubcategoryDeleted(c.slug, s.slug) &&
          !isSubcategoryDeleted(resolveCanonicalCategorySlug(c.slug), s.slug)
      ),
    }));

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    try {
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          imageUrl: categories.imageUrl,
          status: categories.status,
          sortOrder: categories.sortOrder,
          isTopNav: categories.isTopNav,
        })
        .from(categories)
        .where(isNull(categories.parentId))
        .orderBy(asc(categories.sortOrder), asc(categories.name));

      const merged = [...userStorefrontCategories];

      for (const row of rows) {
        const rowSlugLower = row.slug.toLowerCase();
        const rowNameLower = row.name.toLowerCase();
        if (
          isCategoryDeleted(row.slug) ||
          isCategoryDeleted(rowSlugLower) ||
          isCategoryDeleted(row.name) ||
          isCategoryDeleted(rowNameLower)
        )
          continue;

        const canonical = resolveCanonicalCategorySlug(row.slug).toLowerCase();
        if (isCategoryDeleted(canonical)) continue;

        const matchIdx = merged.findIndex(
          (m) =>
            m.slug.toLowerCase() === row.slug.toLowerCase() ||
            m.slug.toLowerCase() === canonical.toLowerCase() ||
            m.name.toLowerCase() === row.name.toLowerCase()
        );

        if (matchIdx !== -1 && merged[matchIdx]) {
          const existing = merged[matchIdx]!;
          merged[matchIdx] = {
            id: row.id,
            name: existing.name,
            slug: existing.slug,
            description: row.description || existing.description,
            imageUrl: row.imageUrl,
            storageKey: extractCloudinaryStorageKey(row.imageUrl),
            status: existing.status,
            sortOrder: existing.sortOrder,
            isTopNav: row.isTopNav,
            subcategories: existing.subcategories || [],
          };
        } else {
          merged.push({
            id: row.id,
            name: row.name,
            slug: row.slug,
            description: row.description,
            imageUrl: row.imageUrl,
            storageKey: extractCloudinaryStorageKey(row.imageUrl),
            status: row.status,
            sortOrder: row.sortOrder,
            isTopNav: row.isTopNav,
            subcategories: [],
          });
        }
      }

      // Load custom_categories from siteSettings for cross-session hydration
      try {
        const catSetting = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "custom_categories"))
          .limit(1);

        if (Array.isArray(catSetting[0]?.value)) {
          const customCats = catSetting[0].value as Array<{
            name: string;
            slug: string;
            description?: string;
          }>;
          for (const cc of customCats) {
            if (!cc.name || !cc.slug) continue;
            const ccSlug = cc.slug.toLowerCase();
            if (isCategoryDeleted(cc.slug) || isCategoryDeleted(ccSlug) || isCategoryDeleted(cc.name)) continue;

            const existingIdx = merged.findIndex(
              (m) =>
                m.slug.toLowerCase() === ccSlug ||
                m.name.toLowerCase() === cc.name.toLowerCase()
            );
            if (existingIdx === -1) {
              merged.push({
                id: cc.slug,
                name: cc.name,
                slug: cc.slug,
                description: cc.description || `${cc.name} automotive replacement parts.`,
                imageUrl: null,
                storageKey: null,
                status: "active",
                sortOrder: 15,
                isTopNav: true,
                subcategories: [],
              });
            }
          }
        }
      } catch (err) {
        // non-fatal
      }

      // Load all subcategories from DB (child categories + siteSettings)
      try {
        const subRows = await db
          .select({
            id: categories.id,
            name: categories.name,
            slug: categories.slug,
            parentId: categories.parentId,
            description: categories.description,
          })
          .from(categories)
          .where(isNotNull(categories.parentId))
          .orderBy(asc(categories.name));

        let customSubSettings: Array<{ categorySlug: string; name: string; slug: string }> = [];
        try {
          const subSetting = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "custom_subcategories"))
            .limit(1);
          if (Array.isArray(subSetting[0]?.value)) {
            customSubSettings = subSetting[0].value as typeof customSubSettings;
          }
        } catch {
          // non-fatal
        }

        try {
          const delSubSetting = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "deleted_subcategory_slugs"))
            .limit(1);
          if (Array.isArray(delSubSetting[0]?.value)) {
            syncDeletedSubcategories(delSubSetting[0].value as Array<{ categorySlug: string; slug: string }>);
          }
        } catch {
          // non-fatal
        }

        for (const cat of merged) {
          let catSubs = cat.subcategories ? [...cat.subcategories] : [];

          // 1. match subRows where parentId === cat.id
          const matchingSubRows = subRows.filter((r) => r.parentId === cat.id);
          for (const sub of matchingSubRows) {
            if (!catSubs.some((s) => s.slug.toLowerCase() === sub.slug.toLowerCase())) {
              catSubs.push({
                name: sub.name,
                slug: sub.slug,
                description: sub.description || undefined,
              });
            }
          }

          // 2. match customSubSettings where categorySlug matches cat.slug
          const matchingSettings = customSubSettings.filter(
            (s) =>
              s.categorySlug.toLowerCase() === cat.slug.toLowerCase() ||
              resolveCanonicalCategorySlug(s.categorySlug).toLowerCase() ===
              resolveCanonicalCategorySlug(cat.slug).toLowerCase()
          );
          for (const sub of matchingSettings) {
            if (!catSubs.some((s) => s.slug.toLowerCase() === sub.slug.toLowerCase())) {
              catSubs.push({
                name: sub.name,
                slug: sub.slug,
              });
            }
          }

          // Exclude any subcategories marked as deleted
          catSubs = catSubs.filter((s) => !isSubcategoryDeleted(cat.slug, s.slug));

          cat.subcategories = catSubs;

          // Also register into in-memory NAVBAR_CATEGORIES
          registerCustomCategory({
            name: cat.name,
            slug: cat.slug,
            description: cat.description || undefined,
          });
          for (const s of catSubs) {
            registerCustomSubcategory(cat.slug, s);
          }
        }

        // 3. Extract distinct subcategories from existing products in DB
        try {
          const productRows = await db
            .select({
              categoryId: products.categoryId,
              attributes: products.attributes,
            })
            .from(products);

          for (const p of productRows) {
            const attrs = (p.attributes as Record<string, unknown>) || {};
            const subId = (attrs.subcategoryId as string) || (attrs.subcategory as string);
            if (!subId || typeof subId !== "string" || !subId.trim()) continue;

            const cleanSubSlug = subId.trim().toLowerCase().replace(/\s+/g, "-");
            const cleanSubName = subId
              .trim()
              .replace(/-/g, " ")
              .replace(/\b\w/g, (l) => l.toUpperCase());

            const targetCat = merged.find(
              (m) =>
                m.id === p.categoryId ||
                m.slug.toLowerCase() === p.categoryId?.toLowerCase()
            );

            if (targetCat) {
              if (!targetCat.subcategories) targetCat.subcategories = [];
              if (
                !targetCat.subcategories.some(
                  (s) => s.slug.toLowerCase() === cleanSubSlug
                ) &&
                !isSubcategoryDeleted(targetCat.slug, cleanSubSlug)
              ) {
                targetCat.subcategories.push({
                  name: cleanSubName,
                  slug: cleanSubSlug,
                });
                registerCustomSubcategory(targetCat.slug, {
                  name: cleanSubName,
                  slug: cleanSubSlug,
                });
              }
            }
          }
        } catch {
          // non-fatal
        }

        // 4. In-memory created products
        try {
          const inMemory = getInMemoryCreatedProducts();
          for (const imp of inMemory) {
            if (!imp.subcategoryId) continue;
            const cleanSubSlug = imp.subcategoryId.trim().toLowerCase().replace(/\s+/g, "-");
            const cleanSubName = imp.subcategoryId
              .trim()
              .replace(/-/g, " ")
              .replace(/\b\w/g, (l) => l.toUpperCase());
            const targetCat = merged.find(
              (m) =>
                m.slug.toLowerCase() === imp.categorySlug?.toLowerCase() ||
                m.id === imp.categorySlug ||
                m.name.toLowerCase() === imp.categoryName?.toLowerCase()
            );
            if (targetCat) {
              if (!targetCat.subcategories) targetCat.subcategories = [];
              if (
                !targetCat.subcategories.some(
                  (s) => s.slug.toLowerCase() === cleanSubSlug
                ) &&
                !isSubcategoryDeleted(targetCat.slug, cleanSubSlug)
              ) {
                targetCat.subcategories.push({
                  name: cleanSubName,
                  slug: cleanSubSlug,
                });
                registerCustomSubcategory(targetCat.slug, {
                  name: cleanSubName,
                  slug: cleanSubSlug,
                });
              }
            }
          }
        } catch {
          // non-fatal
        }
      } catch (err) {
        console.warn("[Admin Categories] Subcategories read fallback:", err);
      }

      // Ensure all merged categories have strictly filtered subcategories
      for (const cat of merged) {
        if (cat.subcategories) {
          cat.subcategories = cat.subcategories.filter((s) => !isSubcategoryDeleted(cat.slug, s.slug));
        }
      }

      if (!userOverride) setAdminCache(cacheKey, merged);
      return merged;
    } catch (err) {
      console.warn("[Admin Categories] DB read fallback:", err);
    }
  }

  if (!userOverride) setAdminCache(cacheKey, userStorefrontCategories);
  return userStorefrontCategories;
}

/**
 * Loads a single category by ID.
 */
export async function getAdminCategoryById(
  id: string,
  userOverride?: SafeUser | null
): Promise<AdminCategoryItem | null> {
  const cats = await getAdminCategories(userOverride);
  return cats.find((c) => c.id === id) || null;
}

export interface AdminCreateCategoryInput {
  name: string;
  slug?: string;
  description?: string | null;
  imageUrl?: string | null;
  storageKey?: string | null;
  isTopNav?: boolean;
  uploadReceipt?: string | null;
}

/**
 * Creates a new category in the catalogue or demo in-memory storage.
 */
export async function createAdminCategory(
  input: AdminCreateCategoryInput,
  userOverride?: SafeUser | null
): Promise<{ success: boolean; category: AdminCategoryItem; isDemo?: boolean }> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!input.name || input.name.trim().length === 0) {
    throw new Error("Category name is required.");
  }

  const cleanName = input.name.trim();
  const cleanSlug =
    input.slug?.trim() ||
    cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    `cat-${Date.now()}`;

  registerCustomCategory({
    name: cleanName,
    slug: cleanSlug,
    description: input.description?.trim(),
  });

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const existingCat = await db
          .select({ id: categories.id })
          .from(categories)
          .where(ilike(categories.slug, cleanSlug))
          .limit(1);

        let created;
        if (existingCat[0]?.id) {
          const [updated] = await db
            .update(categories)
            .set({
              name: cleanName,
              description: input.description?.trim() || null,
              imageUrl: input.imageUrl?.trim() || null,
              isTopNav: input.isTopNav !== undefined ? Boolean(input.isTopNav) : true,
              status: "active",
              updatedAt: new Date(),
            })
            .where(eq(categories.id, existingCat[0].id))
            .returning();
          created = updated;
        } else {
          const [inserted] = await db
            .insert(categories)
            .values({
              name: cleanName,
              slug: cleanSlug,
              description: input.description?.trim() || null,
              imageUrl: input.imageUrl?.trim() || null,
              isTopNav: input.isTopNav !== undefined ? Boolean(input.isTopNav) : true,
              status: "active",
              sortOrder: 10,
            })
            .returning();
          created = inserted;
        }

        // Also persist in siteSettings custom_categories for cross-session hydration
        try {
          const existingSetting = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "custom_categories"))
            .limit(1);

          const currentCustomCats: Array<{ name: string; slug: string; description?: string }> =
            Array.isArray(existingSetting[0]?.value)
              ? (existingSetting[0].value as Array<{ name: string; slug: string; description?: string }>)
              : [];

          const catIdx = currentCustomCats.findIndex(
            (c) => c.slug.toLowerCase() === cleanSlug.toLowerCase()
          );
          if (catIdx !== -1 && currentCustomCats[catIdx]) {
            currentCustomCats[catIdx] = {
              name: cleanName,
              slug: cleanSlug,
              description: input.description?.trim(),
            };
          } else {
            currentCustomCats.push({
              name: cleanName,
              slug: cleanSlug,
              description: input.description?.trim(),
            });
          }

          if (existingSetting[0]) {
            await db
              .update(siteSettings)
              .set({
                value: currentCustomCats,
                updatedAt: new Date(),
              })
              .where(eq(siteSettings.key, "custom_categories"));
          } else {
            await db.insert(siteSettings).values({
              key: "custom_categories",
              value: currentCustomCats,
              updatedAt: new Date(),
            });
          }
        } catch (settingsErr) {
          console.warn("[Admin Category] siteSettings persistence non-fatal:", settingsErr);
        }

        // Remove from deleted_category_slugs in siteSettings if present
        try {
          const delSetting = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "deleted_category_slugs"))
            .limit(1);

          if (Array.isArray(delSetting[0]?.value)) {
            const canonClean = resolveCanonicalCategorySlug(cleanSlug).toLowerCase();
            const filteredDeleted = (delSetting[0].value as string[]).filter(
              (s) =>
                s.toLowerCase() !== cleanSlug.toLowerCase() &&
                s.toLowerCase() !== canonClean &&
                s.toLowerCase() !== cleanName.toLowerCase()
            );
            await db
              .update(siteSettings)
              .set({ value: filteredDeleted, updatedAt: new Date() })
              .where(eq(siteSettings.key, "deleted_category_slugs"));
          }
        } catch {
          // non-fatal
        }

        if (created) {
          invalidateAdminCache();
          return {
            success: true,
            category: {
              id: created.id,
              name: created.name,
              slug: created.slug,
              description: created.description,
              imageUrl: created.imageUrl,
              storageKey: extractCloudinaryStorageKey(created.imageUrl),
              status: created.status,
              sortOrder: created.sortOrder,
              isTopNav: created.isTopNav,
            },
          };
        }
      } catch (dbErr) {
        console.warn("[Admin Category] DB insert fallback to memory:", dbErr);
      }
    }
  }

  // Demo fallback
  const newCatId = `cat-${Date.now()}`;
  const newCat: AdminCategoryItem = {
    id: newCatId,
    name: cleanName,
    slug: cleanSlug,
    description: input.description?.trim() || null,
    imageUrl: input.imageUrl?.trim() || null,
    storageKey: input.storageKey?.trim() || extractCloudinaryStorageKey(input.imageUrl),
    status: "active",
    sortOrder: 10,
    isTopNav: input.isTopNav !== undefined ? Boolean(input.isTopNav) : true,
  };
  setInMemoryCategory(newCatId, newCat);
  invalidateAdminCache("categories");
  return {
    success: true,
    category: newCat,
    isDemo: true,
  };
}

export interface AdminCreateSubcategoryInput {
  categorySlug: string;
  name: string;
  slug?: string;
  description?: string;
}

/**
 * Creates a new subcategory under an existing parent category.
 * Dynamically registers into NAVBAR_CATEGORIES and persists to PostgreSQL / siteSettings.
 */
export async function createAdminSubcategory(
  input: AdminCreateSubcategoryInput,
  userOverride?: SafeUser | null
): Promise<{ success: boolean; name: string; slug: string; categorySlug: string }> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!input.name || input.name.trim().length === 0) {
    throw new Error("Subcategory name is required.");
  }
  if (!input.categorySlug || input.categorySlug.trim().length === 0) {
    throw new Error("Parent category slug is required.");
  }

  const cleanName = input.name.trim();
  const cleanSlug =
    input.slug?.trim() ||
    cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  registerCustomSubcategory(input.categorySlug, {
    name: cleanName,
    slug: cleanSlug,
    description: input.description?.trim(),
  });

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const parentId = await resolveCategoryUuid(db, input.categorySlug);

        // Check if subcategory row already exists in DB
        const existing = await db
          .select({ id: categories.id, parentId: categories.parentId })
          .from(categories)
          .where(ilike(categories.slug, cleanSlug))
          .limit(1);

        if (!existing[0]?.id) {
          await db.insert(categories).values({
            name: cleanName,
            slug: cleanSlug,
            parentId,
            description: input.description?.trim() || null,
            status: "active",
            sortOrder: 50,
          });
        } else {
          // If already exists, update parentId to current category and ensure status is active
          await db
            .update(categories)
            .set({
              name: cleanName,
              parentId,
              status: "active",
              updatedAt: new Date(),
            })
            .where(eq(categories.id, existing[0].id));
        }

        // Persist in siteSettings custom_subcategories for cross-session hydration
        const existingSetting = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "custom_subcategories"))
          .limit(1);

        const currentList = Array.isArray(existingSetting[0]?.value)
          ? (existingSetting[0].value as Array<{ categorySlug: string; name: string; slug: string }>)
          : [];

        const subIdx = currentList.findIndex(
          (s) => s.slug.toLowerCase() === cleanSlug.toLowerCase()
        );
        if (subIdx !== -1 && currentList[subIdx]) {
          currentList[subIdx] = {
            categorySlug: input.categorySlug,
            name: cleanName,
            slug: cleanSlug,
          };
        } else {
          currentList.push({
            categorySlug: input.categorySlug,
            name: cleanName,
            slug: cleanSlug,
          });
        }

        if (existingSetting[0]) {
          await db
            .update(siteSettings)
            .set({ value: currentList, updatedAt: new Date() })
            .where(eq(siteSettings.key, "custom_subcategories"));
        } else {
          await db.insert(siteSettings).values({
            key: "custom_subcategories",
            value: currentList,
          });
        }
        // Remove from deleted_subcategory_slugs in siteSettings if present
        try {
          const delSubSetting = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "deleted_subcategory_slugs"))
            .limit(1);

          if (Array.isArray(delSubSetting[0]?.value)) {
            const catClean = input.categorySlug.trim().toLowerCase();
            const subClean = cleanSlug.toLowerCase();
            const canonCat = resolveCanonicalCategorySlug(catClean).toLowerCase();

            const filteredDeleted = (
              delSubSetting[0].value as Array<{ categorySlug: string; slug: string }>
            ).filter(
              (s) =>
                !(
                  (s.categorySlug.toLowerCase() === catClean ||
                    s.categorySlug.toLowerCase() === canonCat) &&
                  s.slug.toLowerCase() === subClean
                )
            );

            await db
              .update(siteSettings)
              .set({ value: filteredDeleted, updatedAt: new Date() })
              .where(eq(siteSettings.key, "deleted_subcategory_slugs"));
          }
        } catch {
          // non-fatal
        }
      } catch (err) {
        console.warn("[Admin Subcategory] DB persistence notice:", err);
      }
    }
  }

  invalidateAdminCache();
  return {
    success: true,
    name: cleanName,
    slug: cleanSlug,
    categorySlug: input.categorySlug,
  };
}

/**
 * Deletes a subcategory under an existing parent category.
 * Dynamically unregisters from NAVBAR_CATEGORIES and persists to PostgreSQL / siteSettings.
 */
export async function deleteAdminSubcategory(
  categorySlug: string,
  subcategorySlug: string,
  userOverride?: SafeUser | null
): Promise<{ success: boolean; categorySlug: string; subcategorySlug: string }> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!categorySlug || !subcategorySlug) {
    throw new Error("Both category slug and subcategory slug are required for deletion.");
  }

  const catRaw = categorySlug.trim();
  const subRaw = subcategorySlug.trim();
  const catClean = catRaw.toLowerCase();
  const subClean = subRaw.toLowerCase();
  const canon = resolveCanonicalCategorySlug(catClean).toLowerCase();

  // 1. Remove from in-memory NAVBAR_CATEGORIES & record as deleted
  unregisterCustomSubcategory(catClean, subClean);
  unregisterCustomSubcategory(canon, subClean);

  // 2. Neon PostgreSQL DB updates
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const isCatUuid = UUID_REGEX.test(catRaw);
        const parentRows = await db
          .select({ id: categories.id })
          .from(categories)
          .where(
            isCatUuid
              ? or(
                ilike(categories.slug, catClean),
                ilike(categories.slug, canon),
                ilike(categories.slug, catRaw),
                ilike(categories.name, catRaw),
                eq(categories.id, catRaw)
              )
              : or(
                ilike(categories.slug, catClean),
                ilike(categories.slug, canon),
                ilike(categories.slug, catRaw),
                ilike(categories.name, catRaw)
              )
          );

        const parentIds = parentRows.map((r) => r.id);

        // Find and delete subcategory row in DB if exists
        const subWhere = parentIds.length > 0
          ? and(
            or(
              ilike(categories.slug, subClean),
              ilike(categories.slug, subRaw),
              ilike(categories.name, subRaw)
            ),
            inArray(categories.parentId, parentIds)
          )
          : and(
            or(
              ilike(categories.slug, subClean),
              ilike(categories.slug, subRaw),
              ilike(categories.name, subRaw)
            ),
            isNotNull(categories.parentId)
          );

        const subRows = await db
          .select({ id: categories.id })
          .from(categories)
          .where(subWhere);

        const subIds = subRows.map((r) => r.id);

        if (subIds.length > 0) {
          // Detach any products assigned to this subcategory
          await db
            .update(products)
            .set({ categoryId: parentIds[0] || null })
            .where(inArray(products.categoryId, subIds));

          // Delete from categories table
          await db.delete(categories).where(inArray(categories.id, subIds));
        }

        // 3. Remove from siteSettings custom_subcategories
        try {
          const existingSetting = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "custom_subcategories"))
            .limit(1);

          if (Array.isArray(existingSetting[0]?.value)) {
            const currentList = existingSetting[0].value as Array<{
              categorySlug: string;
              name: string;
              slug: string;
            }>;
            const filtered = currentList.filter(
              (s) =>
                !(
                  s.slug.toLowerCase() === subClean &&
                  (s.categorySlug.toLowerCase() === catClean ||
                    resolveCanonicalCategorySlug(s.categorySlug).toLowerCase() === canon)
                )
            );
            await db
              .update(siteSettings)
              .set({ value: filtered, updatedAt: new Date() })
              .where(eq(siteSettings.key, "custom_subcategories"));
          }
        } catch (settingsErr) {
          console.warn("[Admin Subcategory] siteSettings custom_subcategories update warning:", settingsErr);
        }

        // 4. Persist in siteSettings deleted_subcategory_slugs
        try {
          const existingDeleted = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "deleted_subcategory_slugs"))
            .limit(1);

          const currentDeleted = Array.isArray(existingDeleted[0]?.value)
            ? (existingDeleted[0].value as Array<{ categorySlug: string; slug: string }>)
            : [];

          let changed = false;
          const targetKeys = [
            { categorySlug: catClean, slug: subClean },
            { categorySlug: canon, slug: subClean },
            { categorySlug: catRaw.toLowerCase(), slug: subRaw.toLowerCase() },
          ];

          for (const target of targetKeys) {
            if (
              !currentDeleted.some(
                (d) =>
                  d.slug.toLowerCase() === target.slug.toLowerCase() &&
                  d.categorySlug.toLowerCase() === target.categorySlug.toLowerCase()
              )
            ) {
              currentDeleted.push(target);
              changed = true;
            }
          }

          if (changed) {
            if (existingDeleted[0]) {
              await db
                .update(siteSettings)
                .set({ value: currentDeleted, updatedAt: new Date() })
                .where(eq(siteSettings.key, "deleted_subcategory_slugs"));
            } else {
              await db.insert(siteSettings).values({
                key: "deleted_subcategory_slugs",
                value: currentDeleted,
              });
            }
          }
        } catch (delErr) {
          console.warn("[Admin Subcategory] siteSettings deleted_subcategory_slugs persistence warning:", delErr);
        }
      } catch (err) {
        console.warn("[Admin Subcategory] DB deletion notice:", err);
      }
    }
  }

  invalidateAdminCache();
  return {
    success: true,
    categorySlug: catClean,
    subcategorySlug: subClean,
  };
}

/**
 * Deletes a category and cascades deletion to all its subcategories across
 * the Admin Catalogue, Brands & Categories explorer, and User Storefront.
 */
export async function deleteAdminCategory(
  categorySlugOrId: string,
  userOverride?: SafeUser | null
): Promise<{ success: boolean; slug: string }> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!categorySlugOrId || categorySlugOrId.trim().length === 0) {
    throw new Error("Category slug or ID is required for deletion.");
  }

  const rawInput = categorySlugOrId.trim();
  const cleanSlug = rawInput.toLowerCase();
  const canon = resolveCanonicalCategorySlug(cleanSlug).toLowerCase();

  // 1. Remove from in-memory NAVBAR_CATEGORIES (immediately updates User Storefront and Brands & Categories)
  unregisterCategory(cleanSlug);
  unregisterCategory(canon);
  unregisterCategory(rawInput);

  // 2. Cascade delete from Neon PostgreSQL database
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      let actualSlug = cleanSlug;
      try {
        const isUuid = UUID_REGEX.test(rawInput);
        const whereClause = isUuid
          ? or(
            ilike(categories.slug, cleanSlug),
            ilike(categories.slug, canon),
            ilike(categories.slug, rawInput),
            ilike(categories.name, rawInput),
            eq(categories.id, rawInput)
          )
          : or(
            ilike(categories.slug, cleanSlug),
            ilike(categories.slug, canon),
            ilike(categories.slug, rawInput),
            ilike(categories.name, rawInput)
          );

        const foundRows = await db
          .select({ id: categories.id, slug: categories.slug })
          .from(categories)
          .where(whereClause);

        const parentIds = foundRows.map((r) => r.id);

        if (parentIds.length > 0) {
          actualSlug = foundRows[0]?.slug || cleanSlug;

          // Find all subcategories under these parents
          const subRows = await db
            .select({ id: categories.id })
            .from(categories)
            .where(inArray(categories.parentId, parentIds));

          const allCatIds = [...parentIds, ...subRows.map((r) => r.id)];

          // Safely detach products pointing to these categories
          if (allCatIds.length > 0) {
            await db
              .update(products)
              .set({ categoryId: null, status: "archived" })
              .where(inArray(products.categoryId, allCatIds));
          }

          // Delete all subcategories
          await db.delete(categories).where(inArray(categories.parentId, parentIds));

          // Delete parent categories
          await db.delete(categories).where(inArray(categories.id, parentIds));
        }

        // Direct safety delete by slug or name
        await db.delete(categories).where(
          or(
            ilike(categories.slug, cleanSlug),
            ilike(categories.slug, canon),
            ilike(categories.slug, rawInput),
            ilike(categories.name, rawInput)
          )
        );
      } catch (dbCascadeErr) {
        console.warn("[Admin Delete Category] DB cascade notice:", dbCascadeErr);
      }

      // Persist deleted slug in siteSettings "deleted_category_slugs"
      try {
        const existingDeleted = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "deleted_category_slugs"))
          .limit(1);

        const currentDeleted: string[] = Array.isArray(existingDeleted[0]?.value)
          ? (existingDeleted[0].value as string[])
          : [];

        let changed = false;
        const targetSlugs = [actualSlug.toLowerCase(), cleanSlug.toLowerCase(), canon.toLowerCase(), rawInput.toLowerCase()];
        for (const s of targetSlugs) {
          if (!currentDeleted.includes(s)) {
            currentDeleted.push(s);
            changed = true;
          }
        }

        if (changed) {
          if (existingDeleted[0]) {
            await db
              .update(siteSettings)
              .set({ value: currentDeleted, updatedAt: new Date() })
              .where(eq(siteSettings.key, "deleted_category_slugs"));
          } else {
            await db.insert(siteSettings).values({
              key: "deleted_category_slugs",
              value: currentDeleted,
            });
          }
        }
      } catch (settingsErr) {
        console.warn("[Admin Delete Category] siteSettings deleted_category_slugs error:", settingsErr);
      }

      // Remove from custom_categories in siteSettings if present
      try {
        const existingCustom = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "custom_categories"))
          .limit(1);

        if (Array.isArray(existingCustom[0]?.value)) {
          const updatedCustom = (existingCustom[0].value as Array<{ slug?: string; name?: string }>).filter(
            (c) => {
              const s = (c.slug || "").toLowerCase();
              const n = (c.name || "").toLowerCase();
              return (
                s !== actualSlug.toLowerCase() &&
                s !== cleanSlug &&
                s !== canon &&
                s !== rawInput.toLowerCase() &&
                n !== actualSlug.toLowerCase() &&
                n !== cleanSlug &&
                n !== rawInput.toLowerCase()
              );
            }
          );
          await db
            .update(siteSettings)
            .set({ value: updatedCustom, updatedAt: new Date() })
            .where(eq(siteSettings.key, "custom_categories"));
        }
      } catch (customErr) {
        console.warn("[Admin Delete Category] siteSettings custom_categories cleanup error:", customErr);
      }
    }
  }

  // 3. Clear admin and catalogue cache completely
  invalidateAdminCache();

  return {
    success: true,
    slug: cleanSlug,
  };
}

/**
 * Updates a category's promotional image with Cloudinary asset validation and lifecycle protection.
 */
export async function updateAdminCategoryImage(
  input: AdminUpdateCategoryImageInput,
  userOverride?: SafeUser | null
): Promise<{
  success: boolean;
  category: AdminCategoryItem;
  cleanupErrors?: string[];
  isDemo?: boolean;
}> {
  const user = await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!input.id || typeof input.id !== "string") {
    throw new Error("Category ID is required.");
  }

  // 1. Process staged deleted storage keys
  const requestedStagedKeys = Array.from(new Set(input.stagedDeletedStorageKeys || []));
  for (const key of requestedStagedKeys) {
    if (!isValidCategoryAssetPublicId(key)) {
      throw new Error(
        `SECURITY_ERROR: Invalid or unauthorized category storage key '${key}'. Asset deletion is restricted to '${CLOUDINARY_FOLDERS.categories}/'.`
      );
    }
  }

  // 2. Determine incoming image storage key
  const incomingKey = input.storageKey || extractCloudinaryStorageKey(input.imageUrl);

  // Retained vs Deleted Defense: Never delete a storage key that remains in imageUrl
  const verifiedKeysToDelete = requestedStagedKeys.filter((key) => key !== incomingKey);

  // 3. Validate new image URL, storage key, and upload receipt
  if (input.imageUrl) {
    if (!incomingKey || !isValidCategoryAssetPublicId(incomingKey)) {
      throw new Error(
        `SECURITY_ERROR: Category image storage key '${incomingKey || "unknown"}' must belong to '${CLOUDINARY_FOLDERS.categories}/' without path traversal.`
      );
    }

    if (input.uploadReceipt) {
      const { verifyCloudinaryUploadReceipt } = await import("@/lib/cloudinary");
      const receiptCheck = verifyCloudinaryUploadReceipt(input.uploadReceipt, {
        publicId: incomingKey,
        adminId: user.id,
      });
      if (!receiptCheck.valid) {
        throw new Error(`SECURITY_ERROR: ${receiptCheck.error}`);
      }
    }
  }

  // 4. Persistence handling
  const isDemoCategory = !isValidUuid(input.id);

  if (isDatabaseConfigured() && !isDemoCategory) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    let updatedCategory: typeof categories.$inferSelect | undefined;

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: categories.id,
          imageUrl: categories.imageUrl,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          status: categories.status,
          sortOrder: categories.sortOrder,
          isTopNav: categories.isTopNav,
        })
        .from(categories)
        .where(eq(categories.id, input.id));

      if (!existing) {
        throw new Error(`Category not found with ID: ${input.id}`);
      }

      const currentPersistedKey = extractCloudinaryStorageKey(existing.imageUrl);

      // Staged deletion ownership: only allow deleting assets previously belonging to this exact category
      for (const key of verifiedKeysToDelete) {
        if (currentPersistedKey && key !== currentPersistedKey) {
          throw new Error(
            `SECURITY_ERROR: Staged deletion asset '${key}' is not associated with category '${input.id}'. Cross-entity deletion prohibited.`
          );
        }
      }

      // Reuse prevention: check if this storage key is already in use by another category
      if (incomingKey && input.imageUrl) {
        const [duplicate] = await tx
          .select({ id: categories.id, name: categories.name })
          .from(categories)
          .where(
            and(
              ne(categories.id, input.id),
              eq(categories.imageUrl, input.imageUrl)
            )
          )
          .limit(1);

        if (duplicate) {
          throw new Error(
            `SECURITY_ERROR: Storage key '${incomingKey}' is already associated with category '${duplicate.name}' (${duplicate.id}). Asset reuse across categories is prohibited.`
          );
        }

        // Stage C: Verify and commit media upload session in the same transaction
        await verifyAndCommitMediaUploadSessions({
          tx,
          attachments: [
            {
              storageKey: incomingKey,
              uploadReceipt: input.uploadReceipt,
              fieldName: "imageUrl",
            },
          ],
          entityType: "category",
          entityId: input.id,
          actorId: user.id,
          expectedFolder: CLOUDINARY_FOLDERS.categories,
        });
      }

      // Execute database update
      const [updated] = await tx
        .update(categories)
        .set({
          imageUrl: input.imageUrl ?? null,
          updatedAt: new Date(),
        })
        .where(eq(categories.id, input.id))
        .returning();

      if (!updated) {
        throw new Error(`Failed to update category: ${input.id}`);
      }

      updatedCategory = updated;
    });

    if (!updatedCategory) {
      throw new Error(`Failed to update category: ${input.id}`);
    }

    // Post-commit asset cleanup
    const cleanupErrors: string[] = [];
    if (verifiedKeysToDelete.length > 0) {
      const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
      for (const delKey of verifiedKeysToDelete) {
        try {
          const delRes = await deleteCloudinaryAsset(delKey, {
            allowedFolder: CLOUDINARY_FOLDERS.categories,
            userOverride,
          });
          if (!delRes.success) {
            cleanupErrors.push(`Failed to delete ${delKey}: ${delRes.error}`);
          }
        } catch (delErr) {
          cleanupErrors.push(
            `Exception deleting ${delKey}: ${delErr instanceof Error ? delErr.message : "Error"}`
          );
        }
      }
    }

    invalidateAdminCache("categories");
    return {
      success: true,
      category: {
        id: updatedCategory.id,
        name: updatedCategory.name,
        slug: updatedCategory.slug,
        description: updatedCategory.description,
        imageUrl: updatedCategory.imageUrl,
        storageKey: extractCloudinaryStorageKey(updatedCategory.imageUrl),
        status: updatedCategory.status,
        sortOrder: updatedCategory.sortOrder,
        isTopNav: updatedCategory.isTopNav,
      },
      cleanupErrors: cleanupErrors.length > 0 ? cleanupErrors : undefined,
    };
  }

  // Demo fallback
  const demoCat = getInMemoryCategoryById(input.id);
  if (!demoCat) {
    throw new Error(`Category not found with ID: ${input.id}`);
  }

  const currentPersistedKey = extractCloudinaryStorageKey(demoCat.imageUrl);
  for (const key of verifiedKeysToDelete) {
    if (currentPersistedKey && key !== currentPersistedKey) {
      throw new Error(
        `SECURITY_ERROR: Staged deletion asset '${key}' is not associated with category '${input.id}'.`
      );
    }
  }

  // Demo reuse check
  if (incomingKey && input.imageUrl) {
    for (const otherCat of getInMemoryCategories()) {
      if (otherCat.id !== input.id && otherCat.imageUrl === input.imageUrl) {
        throw new Error(
          `SECURITY_ERROR: Storage key '${incomingKey}' is already associated with category '${otherCat.name}'.`
        );
      }
    }

    // Stage C: Verify and commit media upload session in demo mode
    await verifyAndCommitMediaUploadSessions({
      tx: null,
      attachments: [
        {
          storageKey: incomingKey,
          uploadReceipt: input.uploadReceipt,
          fieldName: "imageUrl",
        },
      ],
      entityType: "category",
      entityId: input.id,
      actorId: user.id,
      expectedFolder: CLOUDINARY_FOLDERS.categories,
    });
  }

  const updatedDemoCat: AdminCategoryItem = {
    ...demoCat,
    imageUrl: input.imageUrl ?? null,
    storageKey: incomingKey ?? null,
  };
  setInMemoryCategory(input.id, updatedDemoCat);

  const cleanupErrors: string[] = [];
  if (verifiedKeysToDelete.length > 0) {
    const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
    for (const delKey of verifiedKeysToDelete) {
      try {
        const delRes = await deleteCloudinaryAsset(delKey, {
          allowedFolder: CLOUDINARY_FOLDERS.categories,
          userOverride,
        });
        if (!delRes.success) {
          cleanupErrors.push(`Failed to delete ${delKey}: ${delRes.error}`);
        }
      } catch (delErr) {
        cleanupErrors.push(
          `Exception deleting ${delKey}: ${delErr instanceof Error ? delErr.message : "Error"}`
        );
      }
    }
  }

  invalidateAdminCache("categories");
  return {
    success: true,
    category: { ...updatedDemoCat },
    cleanupErrors: cleanupErrors.length > 0 ? cleanupErrors : undefined,
    isDemo: true,
  };
}

/**
 * Loads brands for administrative management.
 */
export async function getAdminBrands(
  userOverride?: SafeUser | null,
  options?: { allowPublic?: boolean }
): Promise<AdminBrandItem[]> {
  if (!options?.allowPublic) {
    await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_READ, userOverride);
  }

  const cacheKey = "admin:brands";
  if (!userOverride) {
    const cached = getFromAdminCache<AdminBrandItem[]>(cacheKey);
    if (cached) return cached;
  }

  let result: AdminBrandItem[] = [];

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    try {
      const rows = await db
        .select({
          id: brands.id,
          name: brands.name,
          slug: brands.slug,
          logoUrl: brands.logoUrl,
          status: brands.status,
        })
        .from(brands)
        .orderBy(asc(brands.name));

      if (rows.length > 0) {
        const dbBrands: AdminBrandItem[] = rows.map((b) => ({
          ...b,
          storageKey: extractCloudinaryStorageKey(b.logoUrl),
        }));

        const existingSlugs = new Set(rows.map((r) => r.slug.toLowerCase()));
        const existingNames = new Set(rows.map((r) => r.name.toLowerCase()));

        const masterBrands = getInMemoryBrands().map((b) => ({
          ...b,
          storageKey: extractCloudinaryStorageKey(b.logoUrl),
        }));

        const NON_INDIAN_BRANDS = new Set([
          "bmw", "mercedes-benz", "mercedes", "brembo", "denso", "valeo",
          "mann-filter", "mann", "gates", "kyb", "ngk", "gabriel", "bosch",
          "volkswagen", "skoda", "ford", "renault", "nissan", "hyundai",
          "hyundai-mobis", "toyota", "toyota-genuine", "honda", "honda-genuine", "kia"
        ]);

        const missingMasters = masterBrands.filter(
          (m) =>
            !existingSlugs.has(m.slug.toLowerCase()) &&
            !existingNames.has(m.name.toLowerCase()) &&
            !NON_INDIAN_BRANDS.has(m.slug.toLowerCase()) &&
            !NON_INDIAN_BRANDS.has(m.name.toLowerCase())
        );

        result = [...dbBrands, ...missingMasters].sort((a, b) => a.name.localeCompare(b.name));
      } else if (!isExplicitDevOrTest()) {
        result = [];
      }
    } catch (err) {
      if (!isExplicitDevOrTest()) throw err;
      console.warn("[Admin Brands] DB read fallback:", err);
    }
  }

  if (result.length === 0) {
    result = getInMemoryBrands().map((b) => ({
      ...b,
      storageKey: extractCloudinaryStorageKey(b.logoUrl),
    }));
  }

  // Filter out any deleted brands recorded in siteSettings
  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      if (db) {
        const deletedSetting = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "deleted_brand_slugs"))
          .limit(1);
        if (Array.isArray(deletedSetting[0]?.value)) {
          const delSet = new Set((deletedSetting[0].value as string[]).map((s) => s.toLowerCase()));
          result = result.filter((b) => !delSet.has(b.slug.toLowerCase()) && !delSet.has(b.id.toLowerCase()));
        }
      }
    } catch {
      // non-fatal
    }
  }

  if (!userOverride) setAdminCache(cacheKey, result);
  return result;
}

/**
 * Loads a single brand by ID.
 */
export async function getAdminBrandById(
  id: string,
  userOverride?: SafeUser | null
): Promise<AdminBrandItem | null> {
  const brandList = await getAdminBrands(userOverride);
  return brandList.find((b) => b.id === id) || null;
}

export interface AdminCreateBrandInput {
  name: string;
  slug?: string;
  logoUrl?: string | null;
  storageKey?: string | null;
  uploadReceipt?: string | null;
}

/**
 * Creates a new manufacturer brand in the catalogue or demo in-memory storage.
 */
export async function createAdminBrand(
  input: AdminCreateBrandInput,
  userOverride?: SafeUser | null
): Promise<{ success: boolean; brand: AdminBrandItem; isDemo?: boolean }> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!input.name || input.name.trim().length === 0) {
    throw new Error("Brand name is required.");
  }

  const cleanName = input.name.trim();
  const cleanSlug =
    input.slug?.trim() ||
    cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    `brand-${Date.now()}`;

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const [created] = await db
          .insert(brands)
          .values({
            name: cleanName,
            slug: cleanSlug,
            logoUrl: input.logoUrl?.trim() || null,
            status: "active",
          })
          .onConflictDoUpdate({
            target: brands.slug,
            set: {
              name: cleanName,
              status: "active",
              ...(input.logoUrl?.trim() ? { logoUrl: input.logoUrl.trim() } : {}),
            },
          })
          .returning();

        // Ensure re-created brand slug is removed from deleted_brand_slugs if previously deleted
        try {
          const existingDeleted = await db
            .select({ value: siteSettings.value })
            .from(siteSettings)
            .where(eq(siteSettings.key, "deleted_brand_slugs"))
            .limit(1);

          if (Array.isArray(existingDeleted[0]?.value)) {
            const currentDeleted = existingDeleted[0].value as string[];
            const nextDeleted = currentDeleted.filter(
              (s) =>
                s.toLowerCase() !== cleanSlug.toLowerCase() &&
                s.toLowerCase() !== cleanName.toLowerCase()
            );
            if (nextDeleted.length !== currentDeleted.length) {
              await db
                .update(siteSettings)
                .set({ value: nextDeleted })
                .where(eq(siteSettings.key, "deleted_brand_slugs"));
            }
          }
        } catch {
          // non-fatal
        }

        if (created) {
          invalidateAdminCache("brands");
          return {
            success: true,
            brand: {
              id: created.id,
              name: created.name,
              slug: created.slug,
              logoUrl: created.logoUrl,
              storageKey: extractCloudinaryStorageKey(created.logoUrl),
              status: created.status,
            },
          };
        }
      } catch (dbErr) {
        console.warn("[Admin Brand] DB insert fallback to memory:", dbErr);
      }
    }
  }

  // Demo fallback
  const newBrandId = `brand-${Date.now()}`;
  const newBrand: AdminBrandItem = {
    id: newBrandId,
    name: cleanName,
    slug: cleanSlug,
    logoUrl: input.logoUrl?.trim() || null,
    storageKey: input.storageKey?.trim() || extractCloudinaryStorageKey(input.logoUrl),
    status: "active",
  };
  setInMemoryBrand(newBrandId, newBrand);
  invalidateAdminCache("brands");
  return {
    success: true,
    brand: newBrand,
    isDemo: true,
  };
}

/**
 * Deletes a brand from the catalogue and database.
 */
export async function deleteAdminBrand(
  brandIdOrSlug: string,
  userOverride?: SafeUser | null
): Promise<{ success: boolean; slug: string }> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!brandIdOrSlug || brandIdOrSlug.trim().length === 0) {
    throw new Error("Brand ID or slug is required for deletion.");
  }

  const clean = brandIdOrSlug.trim().toLowerCase();

  // 1. Remove from in-memory demo state
  deleteInMemoryBrand(clean);

  // 2. Cascade delete from Neon PostgreSQL database
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const found = await db
          .select({ id: brands.id, slug: brands.slug })
          .from(brands)
          .where(
            or(
              eq(brands.slug, clean),
              eq(brands.id, clean)
            )
          )
          .limit(1);

        const brandId = found[0]?.id;
        const brandSlug = found[0]?.slug || clean;

        if (brandId) {
          // Safely detach products pointing to this brand
          await db
            .update(products)
            .set({ brandId: null })
            .where(eq(products.brandId, brandId));

          // Delete from brands table
          await db.delete(brands).where(eq(brands.id, brandId));
        }

        // Persist deleted brand in siteSettings deleted_brand_slugs
        const existingDeleted = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "deleted_brand_slugs"))
          .limit(1);

        const currentDeleted = Array.isArray(existingDeleted[0]?.value)
          ? (existingDeleted[0].value as string[])
          : [];

        if (!currentDeleted.includes(brandSlug)) {
          currentDeleted.push(brandSlug);
          if (existingDeleted[0]) {
            await db
              .update(siteSettings)
              .set({ value: currentDeleted, updatedAt: new Date() })
              .where(eq(siteSettings.key, "deleted_brand_slugs"));
          } else {
            await db.insert(siteSettings).values({
              key: "deleted_brand_slugs",
              value: currentDeleted,
            });
          }
        }
      } catch (err) {
        console.warn("[Admin Brand] DB deletion notice:", err);
      }
    }
  }

  invalidateAdminCache("brands");
  return {
    success: true,
    slug: clean,
  };
}

/**
 * Updates a brand's logo with Cloudinary asset validation and lifecycle protection.
 */
export async function updateAdminBrandLogo(
  input: AdminUpdateBrandLogoInput,
  userOverride?: SafeUser | null
): Promise<{
  success: boolean;
  brand: AdminBrandItem;
  cleanupErrors?: string[];
  isDemo?: boolean;
}> {
  const user = await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!input.id || typeof input.id !== "string") {
    throw new Error("Brand ID is required.");
  }

  // 1. Process staged deleted storage keys
  const requestedStagedKeys = Array.from(new Set(input.stagedDeletedStorageKeys || []));
  for (const key of requestedStagedKeys) {
    if (!isValidBrandAssetPublicId(key)) {
      throw new Error(
        `SECURITY_ERROR: Invalid or unauthorized brand storage key '${key}'. Asset deletion is restricted to '${CLOUDINARY_FOLDERS.brands}/'.`
      );
    }
  }

  // 2. Determine incoming logo storage key
  const incomingKey = input.storageKey || extractCloudinaryStorageKey(input.logoUrl);

  // Retained vs Deleted Defense
  const verifiedKeysToDelete = requestedStagedKeys.filter((key) => key !== incomingKey);

  // 3. Validate new logo URL, storage key, and upload receipt
  if (input.logoUrl) {
    if (!incomingKey || !isValidBrandAssetPublicId(incomingKey)) {
      throw new Error(
        `SECURITY_ERROR: Brand logo storage key '${incomingKey || "unknown"}' must belong to '${CLOUDINARY_FOLDERS.brands}/' without path traversal.`
      );
    }

    if (input.uploadReceipt) {
      const { verifyCloudinaryUploadReceipt } = await import("@/lib/cloudinary");
      const receiptCheck = verifyCloudinaryUploadReceipt(input.uploadReceipt, {
        publicId: incomingKey,
        adminId: user.id,
      });
      if (!receiptCheck.valid) {
        throw new Error(`SECURITY_ERROR: ${receiptCheck.error}`);
      }
    }
  }

  // 4. Persistence handling
  const isDemoBrand = !isValidUuid(input.id);

  if (isDatabaseConfigured() && !isDemoBrand) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    let updatedBrand: typeof brands.$inferSelect | undefined;

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: brands.id,
          logoUrl: brands.logoUrl,
          name: brands.name,
          slug: brands.slug,
          status: brands.status,
        })
        .from(brands)
        .where(eq(brands.id, input.id));

      if (!existing) {
        throw new Error(`Brand not found with ID: ${input.id}`);
      }

      const currentPersistedKey = extractCloudinaryStorageKey(existing.logoUrl);

      // Staged deletion ownership: only allow deleting assets previously belonging to this exact brand
      for (const key of verifiedKeysToDelete) {
        if (currentPersistedKey && key !== currentPersistedKey) {
          throw new Error(
            `SECURITY_ERROR: Staged deletion asset '${key}' is not associated with brand '${input.id}'. Cross-entity deletion prohibited.`
          );
        }
      }

      // Reuse prevention: check if this storage key is already in use by another brand
      if (incomingKey && input.logoUrl) {
        const [duplicate] = await tx
          .select({ id: brands.id, name: brands.name })
          .from(brands)
          .where(
            and(
              ne(brands.id, input.id),
              eq(brands.logoUrl, input.logoUrl)
            )
          )
          .limit(1);

        if (duplicate) {
          throw new Error(
            `SECURITY_ERROR: Storage key '${incomingKey}' is already associated with brand '${duplicate.name}' (${duplicate.id}). Asset reuse across brands is prohibited.`
          );
        }

        // Stage C: Verify and commit media upload session in the same transaction
        await verifyAndCommitMediaUploadSessions({
          tx,
          attachments: [
            {
              storageKey: incomingKey,
              uploadReceipt: input.uploadReceipt,
              fieldName: "logoUrl",
            },
          ],
          entityType: "brand",
          entityId: input.id,
          actorId: user.id,
          expectedFolder: CLOUDINARY_FOLDERS.brands,
        });
      }

      // Execute database update
      const [updated] = await tx
        .update(brands)
        .set({
          logoUrl: input.logoUrl ?? null,
          updatedAt: new Date(),
        })
        .where(eq(brands.id, input.id))
        .returning();

      if (!updated) {
        throw new Error(`Failed to update brand: ${input.id}`);
      }

      updatedBrand = updated;
    });

    if (!updatedBrand) {
      throw new Error(`Failed to update brand: ${input.id}`);
    }

    // Post-commit asset cleanup
    const cleanupErrors: string[] = [];
    if (verifiedKeysToDelete.length > 0) {
      const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
      for (const delKey of verifiedKeysToDelete) {
        try {
          const delRes = await deleteCloudinaryAsset(delKey, {
            allowedFolder: CLOUDINARY_FOLDERS.brands,
            userOverride,
          });
          if (!delRes.success) {
            cleanupErrors.push(`Failed to delete ${delKey}: ${delRes.error}`);
          }
        } catch (delErr) {
          cleanupErrors.push(
            `Exception deleting ${delKey}: ${delErr instanceof Error ? delErr.message : "Error"}`
          );
        }
      }
    }

    invalidateAdminCache("brands");
    return {
      success: true,
      brand: {
        id: updatedBrand.id,
        name: updatedBrand.name,
        slug: updatedBrand.slug,
        logoUrl: updatedBrand.logoUrl,
        storageKey: extractCloudinaryStorageKey(updatedBrand.logoUrl),
        status: updatedBrand.status,
      },
      cleanupErrors: cleanupErrors.length > 0 ? cleanupErrors : undefined,
    };
  }

  // Demo fallback
  const demoBrand = getInMemoryBrandById(input.id);
  if (!demoBrand) {
    throw new Error(`Brand not found with ID: ${input.id}`);
  }

  const currentPersistedKey = extractCloudinaryStorageKey(demoBrand.logoUrl);
  for (const key of verifiedKeysToDelete) {
    if (currentPersistedKey && key !== currentPersistedKey) {
      throw new Error(
        `SECURITY_ERROR: Staged deletion asset '${key}' is not associated with brand '${input.id}'.`
      );
    }
  }

  // Demo reuse check
  if (incomingKey && input.logoUrl) {
    for (const otherBrand of getInMemoryBrands()) {
      if (otherBrand.id !== input.id && otherBrand.logoUrl === input.logoUrl) {
        throw new Error(
          `SECURITY_ERROR: Storage key '${incomingKey}' is already associated with brand '${otherBrand.name}'.`
        );
      }
    }

    // Stage C: Verify and commit media upload session in demo mode
    await verifyAndCommitMediaUploadSessions({
      tx: null,
      attachments: [
        {
          storageKey: incomingKey,
          uploadReceipt: input.uploadReceipt,
          fieldName: "logoUrl",
        },
      ],
      entityType: "brand",
      entityId: input.id,
      actorId: user.id,
      expectedFolder: CLOUDINARY_FOLDERS.brands,
    });
  }

  const updatedDemoBrand: AdminBrandItem = {
    ...demoBrand,
    logoUrl: input.logoUrl ?? null,
    storageKey: incomingKey ?? null,
  };
  setInMemoryBrand(input.id, updatedDemoBrand);

  const cleanupErrors: string[] = [];
  if (verifiedKeysToDelete.length > 0) {
    const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
    for (const delKey of verifiedKeysToDelete) {
      try {
        const delRes = await deleteCloudinaryAsset(delKey, {
          allowedFolder: CLOUDINARY_FOLDERS.brands,
          userOverride,
        });
        if (!delRes.success) {
          cleanupErrors.push(`Failed to delete ${delKey}: ${delRes.error}`);
        }
      } catch (delErr) {
        cleanupErrors.push(
          `Exception deleting ${delKey}: ${delErr instanceof Error ? delErr.message : "Error"}`
        );
      }
    }
  }

  invalidateAdminCache("brands");
  return {
    success: true,
    brand: { ...updatedDemoBrand },
    cleanupErrors: cleanupErrors.length > 0 ? cleanupErrors : undefined,
    isDemo: true,
  };
}

/**
 * Loads promotional banners for administrative management and storefront display.
 * Reads from siteSettings ('homepage_banners') without requiring a dedicated table.
 */
export async function getAdminBanners(
  userOverride?: SafeUser | null
): Promise<AdminBannerItem[]> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_READ, userOverride);

  const cacheKey = "admin:banners";
  if (!userOverride) {
    const cached = getFromAdminCache<AdminBannerItem[]>(cacheKey);
    if (cached) return cached;
  }

  let result: AdminBannerItem[] = [];

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    try {
      const [row] = await db
        .select({
          value: siteSettings.value,
        })
        .from(siteSettings)
        .where(eq(siteSettings.key, "homepage_banners"))
        .limit(1);

      if (row && Array.isArray(row.value) && row.value.length > 0) {
        result = (row.value as AdminBannerItem[]).sort((a, b) => a.sortOrder - b.sortOrder);
        if (!userOverride) setAdminCache(cacheKey, result);
        return result;
      }
    } catch (err) {
      if (!isExplicitDevOrTest()) throw err;
      console.warn("[Admin Banners] DB read fallback:", err);
    }

    result = DEMO_ADMIN_BANNERS;
    if (!userOverride) setAdminCache(cacheKey, result);
    return result;
  }

  result = getInMemoryBanners().sort((a, b) => a.sortOrder - b.sortOrder);
  if (!userOverride) setAdminCache(cacheKey, result);
  return result;
}

/**
 * Updates promotional banners in siteSettings with Cloudinary validation and cleanup.
 */
export async function updateAdminBanners(
  input: AdminUpdateBannersPayload,
  userOverride?: SafeUser | null
): Promise<{
  success: boolean;
  banners: AdminBannerItem[];
  cleanupErrors?: string[];
  isDemo?: boolean;
}> {
  const user = await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  if (!Array.isArray(input.banners)) {
    throw new Error("Banners array is required.");
  }

  // 1. Process staged deleted storage keys
  const requestedStagedKeys = Array.from(new Set(input.stagedDeletedStorageKeys || []));
  for (const key of requestedStagedKeys) {
    if (!isValidBannerAssetPublicId(key)) {
      throw new Error(
        `SECURITY_ERROR: Invalid or unauthorized banner storage key '${key}'. Asset deletion is restricted to '${CLOUDINARY_FOLDERS.banners}/'.`
      );
    }
  }

  // 2. Validate all banners and collect all retained storage keys
  const retainedKeys = new Set<string>();

  const normalizedBanners: AdminBannerItem[] = input.banners.map((banner, idx) => {
    if (!banner.title || banner.title.trim().length === 0) {
      throw new Error("Banner title is required.");
    }
    if (!banner.altText || banner.altText.trim().length === 0) {
      throw new Error(`Banner '${banner.title}' requires descriptive alt text for accessibility.`);
    }

    const desktopKey = banner.desktopStorageKey || extractCloudinaryStorageKey(banner.desktopImageUrl);
    if (!desktopKey || !isValidBannerAssetPublicId(desktopKey)) {
      throw new Error(
        `SECURITY_ERROR: Desktop image key '${desktopKey || "unknown"}' must belong to '${CLOUDINARY_FOLDERS.banners}/' without path traversal.`
      );
    }
    retainedKeys.add(desktopKey);

    let mobileKey: string | null = null;
    if (banner.mobileImageUrl) {
      mobileKey = banner.mobileStorageKey || extractCloudinaryStorageKey(banner.mobileImageUrl);
      if (!mobileKey || !isValidBannerAssetPublicId(mobileKey)) {
        throw new Error(
          `SECURITY_ERROR: Mobile image key '${mobileKey || "unknown"}' must belong to '${CLOUDINARY_FOLDERS.banners}/' without path traversal.`
        );
      }
      retainedKeys.add(mobileKey);
    }

    return {
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle ?? null,
      desktopImageUrl: banner.desktopImageUrl,
      desktopStorageKey: desktopKey,
      desktopUploadReceipt: banner.desktopUploadReceipt ?? null,
      mobileImageUrl: banner.mobileImageUrl ?? null,
      mobileStorageKey: mobileKey,
      mobileUploadReceipt: banner.mobileUploadReceipt ?? null,
      altText: banner.altText,
      linkUrl: banner.linkUrl ?? null,
      sortOrder: banner.sortOrder ?? idx + 1,
      isActive: banner.isActive ?? true,
    };
  });

  // Verify HMAC receipts if present
  for (const banner of normalizedBanners) {
    if (banner.desktopUploadReceipt && banner.desktopStorageKey) {
      const { verifyCloudinaryUploadReceipt } = await import("@/lib/cloudinary");
      const check = verifyCloudinaryUploadReceipt(banner.desktopUploadReceipt, {
        publicId: banner.desktopStorageKey,
        adminId: user.id,
      });
      if (!check.valid) {
        throw new Error(`SECURITY_ERROR: Desktop image receipt invalid: ${check.error}`);
      }
    }

    if (banner.mobileUploadReceipt && banner.mobileStorageKey) {
      const { verifyCloudinaryUploadReceipt } = await import("@/lib/cloudinary");
      const check = verifyCloudinaryUploadReceipt(banner.mobileUploadReceipt, {
        publicId: banner.mobileStorageKey,
        adminId: user.id,
      });
      if (!check.valid) {
        throw new Error(`SECURITY_ERROR: Mobile image receipt invalid: ${check.error}`);
      }
    }
  }

  // Retained vs Deleted Defense: Never delete any key present in retainedKeys
  const verifiedKeysToDelete = requestedStagedKeys.filter((key) => !retainedKeys.has(key));

  // Collect candidate attachments for Stage C verification
  const bannerAttachments: EntityMediaAttachment[] = [];
  for (const banner of normalizedBanners) {
    if (banner.desktopStorageKey && banner.desktopUploadReceipt) {
      bannerAttachments.push({
        storageKey: banner.desktopStorageKey,
        uploadReceipt: banner.desktopUploadReceipt,
        fieldName: `banners[${banner.id}].desktopImageUrl`,
      });
    }
    if (banner.mobileStorageKey && banner.mobileUploadReceipt) {
      bannerAttachments.push({
        storageKey: banner.mobileStorageKey,
        uploadReceipt: banner.mobileUploadReceipt,
        fieldName: `banners[${banner.id}].mobileImageUrl`,
      });
    }
  }

  // 3. Persistence handling
  if (isDatabaseConfigured()) {
    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
    }

    await db.transaction(async (tx) => {
      // Stage C: Verify and commit media upload session(s) atomically
      if (bannerAttachments.length > 0) {
        await verifyAndCommitMediaUploadSessions({
          tx,
          attachments: bannerAttachments,
          entityType: "banner",
          entityId: "homepage_banners",
          actorId: user.id,
          expectedFolder: CLOUDINARY_FOLDERS.banners,
        });
      }

      const [existing] = await tx
        .select({ id: siteSettings.id })
        .from(siteSettings)
        .where(eq(siteSettings.key, "homepage_banners"))
        .limit(1);

      if (existing) {
        await tx
          .update(siteSettings)
          .set({
            value: normalizedBanners,
            updatedBy: user.id,
            updatedAt: new Date(),
          })
          .where(eq(siteSettings.key, "homepage_banners"));
      } else {
        await tx.insert(siteSettings).values({
          key: "homepage_banners",
          value: normalizedBanners,
          updatedBy: user.id,
          updatedAt: new Date(),
        });
      }
    });

    // Post-commit asset cleanup
    const cleanupErrors: string[] = [];
    if (verifiedKeysToDelete.length > 0) {
      const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
      for (const delKey of verifiedKeysToDelete) {
        try {
          const delRes = await deleteCloudinaryAsset(delKey, {
            allowedFolder: CLOUDINARY_FOLDERS.banners,
            userOverride,
          });
          if (!delRes.success) {
            cleanupErrors.push(`Failed to delete ${delKey}: ${delRes.error}`);
          }
        } catch (delErr) {
          cleanupErrors.push(
            `Exception deleting ${delKey}: ${delErr instanceof Error ? delErr.message : "Error"}`
          );
        }
      }
    }

    invalidateAdminCache("banners");
    return {
      success: true,
      banners: normalizedBanners,
      cleanupErrors: cleanupErrors.length > 0 ? cleanupErrors : undefined,
    };
  }

  // Demo fallback
  if (bannerAttachments.length > 0) {
    await verifyAndCommitMediaUploadSessions({
      tx: null,
      attachments: bannerAttachments,
      entityType: "banner",
      entityId: "homepage_banners",
      actorId: user.id,
      expectedFolder: CLOUDINARY_FOLDERS.banners,
    });
  }

  setInMemoryBanners(normalizedBanners);

  const cleanupErrors: string[] = [];
  if (verifiedKeysToDelete.length > 0) {
    const { deleteCloudinaryAsset } = await import("@/lib/cloudinary");
    for (const delKey of verifiedKeysToDelete) {
      try {
        const delRes = await deleteCloudinaryAsset(delKey, {
          allowedFolder: CLOUDINARY_FOLDERS.banners,
          userOverride,
        });
        if (!delRes.success) {
          cleanupErrors.push(`Failed to delete ${delKey}: ${delRes.error}`);
        }
      } catch (delErr) {
        cleanupErrors.push(
          `Exception deleting ${delKey}: ${delErr instanceof Error ? delErr.message : "Error"}`
        );
      }
    }
  }

  invalidateAdminCache("banners");
  return {
    success: true,
    banners: getInMemoryBanners(),
    cleanupErrors: cleanupErrors.length > 0 ? cleanupErrors : undefined,
    isDemo: true,
  };
}

// ==============================================================================
// Phase C5: Orphan Asset Detection & Lifecycle Management
// ==============================================================================

export {
  type AssetOrphanClassification,
  type CleanupOperationOutcome,
  type CleanupErrorClassification,
  type StructuredCleanupFailure,
  type CandidateAssetInput,
  type ClassifiedAssetCandidate,
  type DryRunCleanupPlan,
  type AuthoritativeReferenceCheckResult,
  type CleanupRetryState,
  type CleanupRetryScheduleConfig,
  type CleanupRetryDecision,
  type FutureCleanupExecutionRequirements,
  computeCleanupRetryDecision,
  CLEANUP_RETRY_CONFIG,
  sanitizeCleanupErrorMessage,
  classifyCleanupError,
  createStructuredCleanupFailure,
  checkAuthoritativeAssetReferences,
  planDryRunCleanup,
  assertExecutionForbidden,
} from "./orphan-lifecycle";

import { STORE_CONTACT_CONFIG } from "@/lib/constants/store-config";

export interface FooterBusinessInfoDTO {
  addressLines: string[];
  phoneDisplay: string;
  supportEmail: string;
  operatingHours: string;
}

const globalForFooter = globalThis as typeof globalThis & {
  __hsFooterBusinessInfo?: FooterBusinessInfoDTO;
};

export async function getFooterBusinessInfo(): Promise<FooterBusinessInfoDTO> {
  const defaults: FooterBusinessInfoDTO = {
    addressLines: [...STORE_CONTACT_CONFIG.addressLines],
    phoneDisplay: STORE_CONTACT_CONFIG.phoneDisplay,
    supportEmail: STORE_CONTACT_CONFIG.supportEmail,
    operatingHours: STORE_CONTACT_CONFIG.operatingHours,
  };

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const [row] = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "contact_business_info"))
          .limit(1);
        if (row?.value && typeof row.value === "object") {
          const val = row.value as Partial<FooterBusinessInfoDTO>;
          return {
            addressLines:
              Array.isArray(val.addressLines) && val.addressLines.length > 0
                ? val.addressLines
                : defaults.addressLines,
            phoneDisplay: val.phoneDisplay || defaults.phoneDisplay,
            supportEmail: val.supportEmail || defaults.supportEmail,
            operatingHours: val.operatingHours || defaults.operatingHours,
          };
        }
      } catch {
        // Fallback to in-memory or defaults if DB unreachable
      }
    }
  }

  return globalForFooter.__hsFooterBusinessInfo ?? defaults;
}

export async function updateFooterBusinessInfo(
  input: FooterBusinessInfoDTO,
  userOverride?: SafeUser | null
): Promise<FooterBusinessInfoDTO> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  const sanitized: FooterBusinessInfoDTO = {
    addressLines: input.addressLines.map((l) => l.trim()).filter(Boolean),
    phoneDisplay: input.phoneDisplay.trim(),
    supportEmail: input.supportEmail.trim(),
    operatingHours: input.operatingHours.trim(),
  };

  if (sanitized.addressLines.length === 0) {
    throw new Error("At least one address line is required.");
  }
  if (!sanitized.phoneDisplay) {
    throw new Error("Phone number is required.");
  }
  if (!sanitized.supportEmail) {
    throw new Error("Support email is required.");
  }

  globalForFooter.__hsFooterBusinessInfo = sanitized;

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        await db
          .insert(siteSettings)
          .values({
            key: "contact_business_info",
            value: sanitized,
          })
          .onConflictDoUpdate({
            target: siteSettings.key,
            set: { value: sanitized },
          });
      } catch (err) {
        if (process.env.NODE_ENV !== "development") {
          throw err;
        }
      }
    }
  }

  return sanitized;
}

// =============================================================================
// Brand Car Models (Persisted in siteSettings "brand_car_models")
// =============================================================================

const globalForBrandCarModels = globalThis as unknown as {
  __hsBrandCarModels?: Record<string, string[]>;
};

export async function getBrandCarModels(
  options?: { allowPublic?: boolean }
): Promise<Record<string, string[]>> {
  if (!options?.allowPublic) {
    // Allow both authenticated storefront/vendor/admin callers when allowPublic is true;
    // otherwise require admin read access.
    await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_READ);
  }

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, "brand_car_models"))
          .limit(1);

        const raw = rows[0]?.value;
        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
          const normalized: Record<string, string[]> = {};
          for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
            if (Array.isArray(list)) {
              normalized[key.toLowerCase().trim()] = list
                .map((m) => String(m).trim())
                .filter(Boolean);
            }
          }
          globalForBrandCarModels.__hsBrandCarModels = normalized;
          return normalized;
        }
      } catch {
        // Fallback to in-memory cache if DB unreachable
      }
    }
  }

  return globalForBrandCarModels.__hsBrandCarModels ?? {};
}

export async function saveBrandCarModels(
  brandName: string,
  models: string[],
  userOverride?: SafeUser | null
): Promise<Record<string, string[]>> {
  await assertAdminCatalogueAccess(PERMISSIONS.CATALOGUE_WRITE, userOverride);

  const brandKey = brandName.trim().toLowerCase();
  if (!brandKey) {
    throw new Error("Brand name is required.");
  }

  const seen = new Set<string>();
  const cleanModels: string[] = [];
  for (const m of models) {
    const trimmed = m.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cleanModels.push(trimmed);
    }
  }

  const existing = await getBrandCarModels({ allowPublic: true });
  const updated: Record<string, string[]> = { ...existing };
  if (cleanModels.length > 0) {
    updated[brandKey] = cleanModels;
  } else {
    delete updated[brandKey];
  }

  globalForBrandCarModels.__hsBrandCarModels = updated;

  if (isDatabaseConfigured()) {
    const db = getDb();
    if (db) {
      try {
        await db
          .insert(siteSettings)
          .values({
            key: "brand_car_models",
            value: updated,
          })
          .onConflictDoUpdate({
            target: siteSettings.key,
            set: { value: updated },
          });
      } catch (err) {
        if (process.env.NODE_ENV !== "development") {
          throw err;
        }
      }
    }
  }

  return updated;
}

