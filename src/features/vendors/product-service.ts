import "server-only";
import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products, brands, categories, inventory } from "@/lib/db/schema/catalogue";
import { vendors } from "@/lib/db/schema/vendors";
import {
  vendorProducts,
  vendorProductRequests,
  type ProductOwnershipModel,
  type VendorProductCondition,
  type VendorProductApprovalStatus,
  type VendorProductRequestType,
} from "@/lib/db/schema/vendor-products";
import { sellerListings } from "@/lib/db/schema/marketplace";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { getCurrentVendorSession } from "./portal-service";
import {
  createProductWithActor,
  getProductDetailWithActor,
  updateProductWithActor,
  type AdminCategoryItem,
  type AdminProductDetail,
} from "@/features/admin/service";
import {
  adminCreateProductSchema,
  adminUpdateProductSchema,
  type AdminCreateProductInput,
  type AdminUpdateProductInput,
} from "@/features/admin/schemas";
import { APPROVED_CATEGORIES } from "@/lib/constants/approved-catalogue";
import { assertAdminVendorManagementAccess, assertVendorAccess } from "./auth";
import { VENDOR_PERMISSIONS, hasActiveVendorCapability } from "@/lib/auth/vendor-rbac";
import { recordVendorAudit } from "./audit";
import {
  adminCreateVendorProductSchema,
  adminReviewProductRequestSchema,
  adminReviewVendorProductSchema,
  adminToggleVendorProductActiveSchema,
  vendorSubmitAssociationRequestSchema,
  vendorSubmitChangeRequestSchema,
  vendorSubmitNewProductRequestSchema,
  type AdminCreateVendorProductInput,
  type AdminReviewProductRequestInput,
  type AdminReviewVendorProductInput,
  type AdminToggleVendorProductActiveInput,
  type VendorSubmitAssociationRequestInput,
  type VendorSubmitChangeRequestInput,
  type VendorSubmitNewProductRequestInput,
} from "./product-schemas";

export interface AdminVendorProductItemDTO {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorCode: string | null;
  productId: string;
  productName: string;
  productSku: string;
  brandName: string | null;
  categoryName: string | null;
  ownershipModel: ProductOwnershipModel;
  condition: VendorProductCondition;
  conditionGrade: string | null;
  vendorProductCode: string | null;
  vendorSku: string | null;
  manufacturerPartNumber: string | null;
  vendorPriceMinor: number | null;
  vendorStockQuantity: number;
  approvalStatus: VendorProductApprovalStatus;
  isActive: boolean;
  createdAt: string;
}

export interface VendorProductRequestDTO {
  id: string;
  vendorId: string;
  vendorName?: string;
  vendorProductId: string | null;
  targetProductId: string | null;
  targetProductName?: string | null;
  requestType: VendorProductRequestType;
  proposedPayload: Record<string, unknown>;
  status: VendorProductApprovalStatus;
  reviewNotes: string | null;
  createdAt: string;
}

async function requireAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

// ==============================================================================
// ADMIN-SIDE OPERATIONS
// ==============================================================================

export async function listAdminVendorProducts(
  filters?: {
    search?: string;
    vendorId?: string;
    approvalStatus?: string;
    ownershipModel?: string;
    condition?: string;
  },
  userOverride?: SafeUser | null
): Promise<AdminVendorProductItemDTO[]> {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) return [];

  const conditions = [];
  if (filters?.vendorId && filters.vendorId !== "all") {
    conditions.push(eq(vendorProducts.vendorId, filters.vendorId));
  }
  if (filters?.approvalStatus && filters.approvalStatus !== "all") {
    conditions.push(eq(vendorProducts.approvalStatus, filters.approvalStatus));
  }
  if (filters?.ownershipModel && filters.ownershipModel !== "all") {
    conditions.push(eq(vendorProducts.ownershipModel, filters.ownershipModel));
  }
  if (filters?.condition && filters.condition !== "all") {
    conditions.push(eq(vendorProducts.condition, filters.condition));
  }
  if (filters?.search?.trim()) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(
      or(
        ilike(products.name, term),
        ilike(products.sku, term),
        ilike(vendors.businessName, term),
        ilike(vendorProducts.vendorProductCode, term)
      )
    );
  }

  const rows = await db
    .select({
      id: vendorProducts.id,
      vendorId: vendorProducts.vendorId,
      vendorName: vendors.businessName,
      vendorCode: vendors.vendorCode,
      productId: vendorProducts.productId,
      productName: products.name,
      productSku: products.sku,
      brandName: brands.name,
      categoryName: categories.name,
      ownershipModel: vendorProducts.ownershipModel,
      condition: vendorProducts.condition,
      conditionGrade: vendorProducts.conditionGrade,
      vendorProductCode: vendorProducts.vendorProductCode,
      vendorSku: vendorProducts.vendorSku,
      manufacturerPartNumber: vendorProducts.manufacturerPartNumber,
      vendorPriceMinor: vendorProducts.vendorPriceMinor,
      vendorStockQuantity: vendorProducts.vendorStockQuantity,
      approvalStatus: vendorProducts.approvalStatus,
      isActive: vendorProducts.isActive,
      createdAt: vendorProducts.createdAt,
    })
    .from(vendorProducts)
    .innerJoin(vendors, eq(vendorProducts.vendorId, vendors.id))
    .innerJoin(products, eq(vendorProducts.productId, products.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(vendorProducts.createdAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.id,
    vendorId: r.vendorId,
    vendorName: r.vendorName,
    vendorCode: r.vendorCode,
    productId: r.productId,
    productName: r.productName,
    productSku: r.productSku,
    brandName: r.brandName,
    categoryName: r.categoryName,
    ownershipModel: r.ownershipModel as ProductOwnershipModel,
    condition: r.condition as VendorProductCondition,
    conditionGrade: r.conditionGrade,
    vendorProductCode: r.vendorProductCode,
    vendorSku: r.vendorSku,
    manufacturerPartNumber: r.manufacturerPartNumber,
    vendorPriceMinor: r.vendorPriceMinor,
    vendorStockQuantity: r.vendorStockQuantity,
    approvalStatus: r.approvalStatus as VendorProductApprovalStatus,
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function listAdminVendorProductRequests(
  statusFilter = "pending_review",
  userOverride?: SafeUser | null
): Promise<VendorProductRequestDTO[]> {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) return [];

  const whereClause =
    statusFilter && statusFilter !== "all"
      ? eq(vendorProductRequests.status, statusFilter)
      : undefined;

  const rows = await db
    .select({
      id: vendorProductRequests.id,
      vendorId: vendorProductRequests.vendorId,
      vendorName: vendors.businessName,
      vendorProductId: vendorProductRequests.vendorProductId,
      targetProductId: vendorProductRequests.targetProductId,
      targetProductName: products.name,
      requestType: vendorProductRequests.requestType,
      proposedPayload: vendorProductRequests.proposedPayload,
      status: vendorProductRequests.status,
      reviewNotes: vendorProductRequests.reviewNotes,
      createdAt: vendorProductRequests.createdAt,
    })
    .from(vendorProductRequests)
    .innerJoin(vendors, eq(vendorProductRequests.vendorId, vendors.id))
    .leftJoin(products, eq(vendorProductRequests.targetProductId, products.id))
    .where(whereClause)
    .orderBy(desc(vendorProductRequests.createdAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.id,
    vendorId: r.vendorId,
    vendorName: r.vendorName,
    vendorProductId: r.vendorProductId,
    targetProductId: r.targetProductId,
    targetProductName: r.targetProductName,
    requestType: r.requestType as VendorProductRequestType,
    proposedPayload: (r.proposedPayload || {}) as Record<string, unknown>,
    status: r.status as VendorProductApprovalStatus,
    reviewNotes: r.reviewNotes,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createAdminVendorProductMapping(
  rawInput: AdminCreateVendorProductInput,
  userOverride?: SafeUser | null
): Promise<string> {
  const admin = await requireAdmin(userOverride);
  const input = adminCreateVendorProductSchema.parse(rawInput);
  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const existing = await db
    .select({ id: vendorProducts.id })
    .from(vendorProducts)
    .where(
      and(
        eq(vendorProducts.vendorId, input.vendorId),
        eq(vendorProducts.productId, input.productId),
        eq(vendorProducts.condition, input.condition),
        eq(vendorProducts.ownershipModel, input.ownershipModel)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    throw new Error(
      "DUPLICATE_MAPPING: This vendor is already mapped to this product with the same condition and ownership model."
    );
  }

  const approvalStatus = input.autoApprove ? "approved" : "pending_review";
  const isActive = input.autoApprove;

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(vendorProducts)
      .values({
        vendorId: input.vendorId,
        productId: input.productId,
        ownershipModel: input.ownershipModel,
        condition: input.condition,
        conditionGrade: input.conditionGrade?.trim() || null,
        conditionNotes: input.conditionNotes?.trim() || null,
        vendorProductCode: input.vendorProductCode?.trim() || null,
        vendorSku: input.vendorSku?.trim() || null,
        manufacturerPartNumber: input.manufacturerPartNumber?.trim() || null,
        vendorPriceMinor: input.vendorPriceMinor ?? null,
        vendorStockQuantity: input.vendorStockQuantity,
        notes: input.notes?.trim() || null,
        approvalStatus,
        isActive,
        createdBy: admin.id,
        reviewedBy: input.autoApprove ? admin.id : null,
        reviewedAt: input.autoApprove ? new Date() : null,
      })
      .returning({ id: vendorProducts.id });

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: "vendor_product:create",
        entityType: "vendor_product",
        entityId: created?.id || input.productId,
        metadata: {
          productId: input.productId,
          ownershipModel: input.ownershipModel,
          condition: input.condition,
          approvalStatus,
        },
      },
      tx
    );

    return created!.id;
  });
}

export async function reviewAdminVendorProduct(
  rawInput: AdminReviewVendorProductInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = adminReviewVendorProductSchema.parse(rawInput);
  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(vendorProducts)
      .set({
        approvalStatus: input.decision,
        isActive: input.decision === "approved",
        reviewedBy: admin.id,
        reviewedAt: new Date(),
        reviewNotes: input.reviewNotes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(vendorProducts.id, input.vendorProductId))
      .returning({ id: vendorProducts.id, vendorId: vendorProducts.vendorId });

    if (!updated) throw new Error("NOT_FOUND: Vendor product mapping not found.");

    await recordVendorAudit(
      {
        vendorId: updated.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: `vendor_product:${input.decision}`,
        entityType: "vendor_product",
        entityId: updated.id,
        metadata: { decision: input.decision },
      },
      tx
    );
  });
}

export async function toggleAdminVendorProductActive(
  rawInput: AdminToggleVendorProductActiveInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = adminToggleVendorProductActiveSchema.parse(rawInput);
  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: vendorProducts.id,
        vendorId: vendorProducts.vendorId,
        approvalStatus: vendorProducts.approvalStatus,
      })
      .from(vendorProducts)
      .where(eq(vendorProducts.id, input.vendorProductId))
      .limit(1);

    if (!existing) throw new Error("NOT_FOUND");
    if (input.isActive && existing.approvalStatus !== "approved") {
      throw new Error("INVALID_STATE: Only approved mappings can be activated.");
    }

    await tx
      .update(vendorProducts)
      .set({ isActive: input.isActive, updatedAt: new Date() })
      .where(eq(vendorProducts.id, input.vendorProductId));

    await recordVendorAudit(
      {
        vendorId: existing.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: input.isActive ? "vendor_product:activate" : "vendor_product:deactivate",
        entityType: "vendor_product",
        entityId: existing.id,
      },
      tx
    );
  });
}

export async function reviewAdminVendorProductRequest(
  rawInput: AdminReviewProductRequestInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = adminReviewProductRequestSchema.parse(rawInput);
  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .select()
      .from(vendorProductRequests)
      .where(eq(vendorProductRequests.id, input.requestId))
      .limit(1);

    if (!reqRow) throw new Error("NOT_FOUND: Product request not found.");
    if (reqRow.status !== "pending_review") {
      throw new Error("INVALID_STATE: Request has already been reviewed.");
    }

    await tx
      .update(vendorProductRequests)
      .set({
        status: input.decision,
        reviewedBy: admin.id,
        reviewedAt: new Date(),
        reviewNotes: input.reviewNotes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(vendorProductRequests.id, reqRow.id));

    const payload = (reqRow.proposedPayload || {}) as Record<string, unknown>;

    if (input.decision === "approved") {
      if (reqRow.requestType === "associate_existing" && reqRow.targetProductId) {
        const ownershipModel = (payload.ownershipModel as ProductOwnershipModel) || "vendor_owned";
        const condition = (payload.condition as VendorProductCondition) || "new";

        const existingMap = await tx
          .select({ id: vendorProducts.id })
          .from(vendorProducts)
          .where(
            and(
              eq(vendorProducts.vendorId, reqRow.vendorId),
              eq(vendorProducts.productId, reqRow.targetProductId),
              eq(vendorProducts.condition, condition),
              eq(vendorProducts.ownershipModel, ownershipModel)
            )
          )
          .limit(1);

        if (existingMap.length === 0) {
          await tx.insert(vendorProducts).values({
            vendorId: reqRow.vendorId,
            productId: reqRow.targetProductId,
            ownershipModel,
            condition,
            conditionGrade: (payload.conditionGrade as string) || null,
            conditionNotes: (payload.conditionNotes as string) || null,
            vendorProductCode: (payload.vendorProductCode as string) || null,
            vendorSku: (payload.vendorSku as string) || null,
            manufacturerPartNumber: (payload.manufacturerPartNumber as string) || null,
            vendorPriceMinor:
              typeof payload.proposedPriceMinor === "number" ? payload.proposedPriceMinor : null,
            vendorStockQuantity:
              typeof payload.proposedStockQuantity === "number" ? payload.proposedStockQuantity : 0,
            notes: (payload.notes as string) || null,
            approvalStatus: "approved",
            isActive: true,
            createdBy: reqRow.submittedBy,
            reviewedBy: admin.id,
            reviewedAt: new Date(),
          });
        }
      } else if (reqRow.requestType === "update_details" && reqRow.vendorProductId) {
        await tx
          .update(vendorProducts)
          .set({
            vendorPriceMinor:
              typeof payload.proposedPriceMinor === "number"
                ? payload.proposedPriceMinor
                : undefined,
            vendorStockQuantity:
              typeof payload.proposedStockQuantity === "number"
                ? payload.proposedStockQuantity
                : undefined,
            vendorProductCode:
              typeof payload.vendorProductCode === "string"
                ? payload.vendorProductCode
                : undefined,
            vendorSku: typeof payload.vendorSku === "string" ? payload.vendorSku : undefined,
            notes: typeof payload.notes === "string" ? payload.notes : undefined,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(vendorProducts.id, reqRow.vendorProductId),
              eq(vendorProducts.vendorId, reqRow.vendorId)
            )
          );
      }
    }

    await recordVendorAudit(
      {
        vendorId: reqRow.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: `vendor_product_request:${input.decision}`,
        entityType: "vendor_product_request",
        entityId: reqRow.id,
        metadata: {
          requestType: reqRow.requestType,
          decision: input.decision,
        },
      },
      tx
    );
  });
}

// ==============================================================================
// VENDOR-SIDE OPERATIONS (Strictly Vendor-Scoped)
// ==============================================================================

export async function listVendorOwnProducts(vendorId: string, userId?: string | null) {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_READ,
  });

  if (ctx.vendorId.startsWith("demo-vendor-")) {
    return { mappings: [], requests: [], catalogueOptions: [] };
  }

  const db = getDb();
  if (!db) return { mappings: [], requests: [], catalogueOptions: [] };

  try {
    const [mappings, requests, catalogueOptions] = await Promise.all([
    db
      .select({
        id: vendorProducts.id,
        productId: vendorProducts.productId,
        productName: products.name,
        productSku: products.sku,
        ownershipModel: vendorProducts.ownershipModel,
        condition: vendorProducts.condition,
        vendorProductCode: vendorProducts.vendorProductCode,
        vendorSku: vendorProducts.vendorSku,
        vendorPriceMinor: vendorProducts.vendorPriceMinor,
        vendorStockQuantity: vendorProducts.vendorStockQuantity,
        approvalStatus: vendorProducts.approvalStatus,
        isActive: vendorProducts.isActive,
        reviewNotes: vendorProducts.reviewNotes,
      })
      .from(vendorProducts)
      .innerJoin(products, eq(vendorProducts.productId, products.id))
      .where(eq(vendorProducts.vendorId, ctx.vendorId))
      .orderBy(desc(vendorProducts.createdAt)),

    db
      .select({
        id: vendorProductRequests.id,
        requestType: vendorProductRequests.requestType,
        targetProductId: vendorProductRequests.targetProductId,
        proposedPayload: vendorProductRequests.proposedPayload,
        status: vendorProductRequests.status,
        reviewNotes: vendorProductRequests.reviewNotes,
        createdAt: vendorProductRequests.createdAt,
      })
      .from(vendorProductRequests)
      .where(eq(vendorProductRequests.vendorId, ctx.vendorId))
      .orderBy(desc(vendorProductRequests.createdAt)),

    db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
      })
      .from(products)
      .where(eq(products.status, "active"))
      .orderBy(products.name)
      .limit(100),
  ]);

  const productIds = mappings.map((m) => m.productId);
  const thresholdMap = new Map<string, number>();
  if (productIds.length > 0) {
    try {
      const invRows = await db
        .select({
          productId: inventory.productId,
          reorderLevel: inventory.reorderLevel,
        })
        .from(inventory)
        .where(inArray(inventory.productId, productIds));
      for (const inv of invRows) {
        if (typeof inv.reorderLevel === "number") {
          thresholdMap.set(inv.productId, inv.reorderLevel);
        }
      }
    } catch {
      // Fallback to default threshold if inventory lookup fails
    }
  }

    return {
      mappings: mappings.map((m) => ({
        ...m,
        lowStockThreshold: thresholdMap.get(m.productId) ?? 2,
      })),
      requests,
      catalogueOptions,
    };
  } catch (err) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[VendorProducts] DB read fallback:", err instanceof Error ? err.message : String(err));
      return { mappings: [], requests: [], catalogueOptions: [] };
    }
    throw err;
  }
}

export async function submitVendorAssociationRequest(
  rawInput: VendorSubmitAssociationRequestInput,
  userId?: string | null
): Promise<string> {
  const input = vendorSubmitAssociationRequestSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_WRITE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  return db.transaction(async (tx) => {
    const [existingMap] = await tx
      .select({ id: vendorProducts.id })
      .from(vendorProducts)
      .where(
        and(
          eq(vendorProducts.vendorId, ctx.vendorId),
          eq(vendorProducts.productId, input.targetProductId),
          eq(vendorProducts.ownershipModel, input.ownershipModel),
          eq(vendorProducts.condition, input.condition)
        )
      )
      .limit(1);

    let mappingId: string;
    if (existingMap) {
      await tx
        .update(vendorProducts)
        .set({
          conditionGrade: input.conditionGrade ?? null,
          conditionNotes: input.conditionNotes ?? null,
          vendorProductCode: input.vendorProductCode ?? null,
          vendorSku: input.vendorSku ?? null,
          manufacturerPartNumber: input.manufacturerPartNumber ?? null,
          vendorPriceMinor: input.proposedPriceMinor ?? null,
          vendorStockQuantity: input.proposedStockQuantity,
          approvalStatus: "approved",
          isActive: true,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(vendorProducts.id, existingMap.id));
      mappingId = existingMap.id;
    } else {
      const [inserted] = await tx
        .insert(vendorProducts)
        .values({
          vendorId: ctx.vendorId,
          productId: input.targetProductId,
          ownershipModel: input.ownershipModel,
          condition: input.condition,
          conditionGrade: input.conditionGrade ?? null,
          conditionNotes: input.conditionNotes ?? null,
          vendorProductCode: input.vendorProductCode ?? null,
          vendorSku: input.vendorSku ?? null,
          manufacturerPartNumber: input.manufacturerPartNumber ?? null,
          vendorPriceMinor: input.proposedPriceMinor ?? null,
          vendorStockQuantity: input.proposedStockQuantity,
          approvalStatus: "approved",
          isActive: true,
          reviewedAt: new Date(),
        })
        .returning({ id: vendorProducts.id });
      mappingId = inserted!.id;
    }

    await recordVendorAudit(
      {
        vendorId: ctx.vendorId,
        actorUserId: ctx.userId,
        actorType: "vendor_user",
        action: "vendor_product:direct_associate",
        entityType: "vendor_product",
        entityId: mappingId,
        metadata: { targetProductId: input.targetProductId },
      },
      tx
    );

    return mappingId;
  });
}

export async function submitVendorNewProductRequest(
  rawInput: VendorSubmitNewProductRequestInput,
  userId?: string | null
): Promise<string> {
  const input = vendorSubmitNewProductRequestSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_WRITE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const [created] = await db
    .insert(vendorProductRequests)
    .values({
      vendorId: ctx.vendorId,
      requestType: "new_catalogue_product",
      proposedPayload: {
        productName: input.productName,
        brandName: input.brandName,
        categoryName: input.categoryName,
        oemNumber: input.oemNumber ?? null,
        ownershipModel: input.ownershipModel,
        condition: input.condition,
        conditionGrade: input.conditionGrade ?? null,
        conditionNotes: input.conditionNotes ?? null,
        proposedPriceMinor: input.proposedPriceMinor ?? null,
        proposedStockQuantity: input.proposedStockQuantity,
        description: input.description ?? null,
      },
      status: "pending_review",
      submittedBy: ctx.userId,
    })
    .returning({ id: vendorProductRequests.id });

  await recordVendorAudit({
    vendorId: ctx.vendorId,
    actorUserId: ctx.userId,
    actorType: "vendor_user",
    action: "vendor_product_request:new_catalogue_product",
    entityType: "vendor_product_request",
    entityId: created!.id,
    metadata: { productName: input.productName },
  });

  return created!.id;
}

export async function submitVendorChangeRequest(
  rawInput: VendorSubmitChangeRequestInput,
  userId?: string | null
): Promise<string> {
  const input = vendorSubmitChangeRequestSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_WRITE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  // Strict ownership check: vendorProductId MUST belong to ctx.vendorId
  const [ownedMapping] = await db
    .select({ id: vendorProducts.id })
    .from(vendorProducts)
    .where(
      and(
        eq(vendorProducts.id, input.vendorProductId),
        eq(vendorProducts.vendorId, ctx.vendorId)
      )
    )
    .limit(1);

  if (!ownedMapping) {
    throw new Error("ACCESS_DENIED: Vendor product mapping not found for your organization.");
  }

  await db
    .update(vendorProducts)
    .set({
      vendorPriceMinor: input.proposedPriceMinor ?? undefined,
      vendorStockQuantity:
        typeof input.proposedStockQuantity === "number" ? input.proposedStockQuantity : undefined,
      vendorProductCode: input.vendorProductCode ?? undefined,
      vendorSku: input.vendorSku ?? undefined,
      approvalStatus: "approved",
      updatedAt: new Date(),
    })
    .where(eq(vendorProducts.id, ownedMapping.id));

  await recordVendorAudit({
    vendorId: ctx.vendorId,
    actorUserId: ctx.userId,
    actorType: "vendor_user",
    action: "vendor_product:direct_update",
    entityType: "vendor_product",
    entityId: ownedMapping.id,
    metadata: { vendorProductId: ownedMapping.id },
  });

  return ownedMapping.id;
}

export async function listVendorCategoriesForForm(): Promise<AdminCategoryItem[]> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
        })
        .from(categories)
        .orderBy(categories.name);

      if (rows.length > 0) {
        return rows.map((r, idx) => {
          const matched = APPROVED_CATEGORIES.find(
            (c) => c.slug.toLowerCase() === r.slug.toLowerCase()
          );
          return {
            id: r.id,
            name: r.name,
            slug: r.slug,
            description: r.description || matched?.description || "",
            imageUrl: null,
            storageKey: null,
            status: "active",
            sortOrder: idx + 1,
            isTopNav: false,
            subcategories: matched?.subcategories.map((s) => ({ id: s.id, name: s.name, slug: s.slug })) || [],
          };
        });
      }
    } catch {
      // Fallback to approved categories
    }
  }

  return APPROVED_CATEGORIES.map((c, idx) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: null,
    storageKey: null,
    status: "active",
    sortOrder: idx + 1,
    isTopNav: false,
    subcategories: c.subcategories.map((s) => ({ id: s.id, name: s.name, slug: s.slug })),
  }));
}

export async function createVendorCatalogueProduct(
  rawInput: AdminCreateProductInput,
  actionType: "publish" | "draft" = "publish",
  userId?: string | null
) {
  const parsed = adminCreateProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(parsed.error.errors[0]?.message || "Invalid product details.");
  }

  const targetStatus = actionType === "draft" ? "draft" : "active";
  if (
    parsed.data.condition === "used" &&
    parsed.data.inspectionStatus === "failed" &&
    targetStatus === "active"
  ) {
    throw new Error(
      "VALIDATION_ERROR: Cannot publish pre-owned product with failed inspection status as active. Save as draft."
    );
  }

  const session = await getCurrentVendorSession();
  if (session.status !== "active") {
    throw new Error("ACCESS_DENIED: Active vendor session is required.");
  }

  const ctx = await assertVendorAccess({
    vendorId: session.context.vendorId,
    userId: userId ?? session.context.userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_WRITE,
  });

  const actorUser: SafeUser = {
    id: ctx.userId,
    email: session.userEmail,
    name: ctx.businessName,
    phone: null,
    status: "active",
    roles: [],
    permissions: [],
    createdAt: new Date(),
  };

  const result = await createProductWithActor(parsed.data, actorUser, {
    status: targetStatus,
  });

  const db = getDb();
  if (db && result.productId) {
    await db.transaction(async (tx) => {
      const [vp] = await tx
        .insert(vendorProducts)
        .values({
          vendorId: ctx.vendorId,
          productId: result.productId,
          ownershipModel: "vendor_owned",
          condition: parsed.data.condition,
          conditionGrade: parsed.data.conditionGrade ?? null,
          conditionNotes: parsed.data.conditionNotes ?? null,
          vendorSku: parsed.data.sku.trim().toUpperCase(),
          manufacturerPartNumber: parsed.data.oemNumber || parsed.data.partNumber || null,
          vendorPriceMinor: parsed.data.priceMinor,
          vendorStockQuantity: parsed.data.stockQuantity ?? 0,
          approvalStatus: "approved",
          isActive: targetStatus === "active",
          reviewedAt: new Date(),
        })
        .returning({ id: vendorProducts.id });

      if (
        hasActiveVendorCapability(ctx.capabilities, "marketplace_seller") &&
        targetStatus === "active"
      ) {
        await tx.insert(sellerListings).values({
          vendorId: ctx.vendorId,
          productId: result.productId,
          sellerSku: parsed.data.sku.trim().toUpperCase(),
          condition: parsed.data.condition,
          conditionGrade: parsed.data.conditionGrade ?? null,
          conditionNotes: parsed.data.conditionNotes ?? null,
          listingPriceMinor: parsed.data.priceMinor,
          availableQuantity: parsed.data.stockQuantity ?? 0,
          moderationStatus: "approved",
          isActive: true,
          reviewedAt: new Date(),
          submittedBy: ctx.userId,
        });
      }

      await recordVendorAudit(
        {
          vendorId: ctx.vendorId,
          actorUserId: ctx.userId,
          actorType: "vendor_user",
          action: "vendor_product:create_catalogue",
          entityType: "vendor_product",
          entityId: vp?.id || result.productId,
          metadata: {
            productId: result.productId,
            sku: parsed.data.sku,
            status: targetStatus,
          },
        },
        tx
      );
    });
  }

  return result;
}

/**
 * Loads a product's full editable details for an active vendor, verifying ownership via vendor_products.
 */
export async function getVendorProductDetailForEdit(
  productId: string,
  userId?: string | null
): Promise<AdminProductDetail | null> {
  const session = await getCurrentVendorSession();
  if (session.status !== "active") {
    throw new Error("ACCESS_DENIED: Active vendor session is required.");
  }

  const ctx = await assertVendorAccess({
    vendorId: session.context.vendorId,
    userId: userId ?? session.context.userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_WRITE,
  });

  const db = getDb();
  if (!db) return null;

  const [owned] = await db
    .select({ id: vendorProducts.id })
    .from(vendorProducts)
    .where(
      and(
        eq(vendorProducts.vendorId, ctx.vendorId),
        eq(vendorProducts.productId, productId)
      )
    )
    .limit(1);

  if (!owned) {
    return null;
  }

  return getProductDetailWithActor(productId);
}

/**
 * Allows an active vendor with PRODUCTS_WRITE permission to update their own spare part directly.
 */
export async function updateVendorCatalogueProduct(
  rawInput: AdminUpdateProductInput,
  userId?: string | null
) {
  const parsed = adminUpdateProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(parsed.error.errors[0]?.message || "Invalid product details.");
  }

  const session = await getCurrentVendorSession();
  if (session.status !== "active") {
    throw new Error("ACCESS_DENIED: Active vendor session is required.");
  }

  const ctx = await assertVendorAccess({
    vendorId: session.context.vendorId,
    userId: userId ?? session.context.userId,
    requiredPermission: VENDOR_PERMISSIONS.PRODUCTS_WRITE,
  });

  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_UNAVAILABLE: Database connection is not available.");
  }

  const [owned] = await db
    .select({ id: vendorProducts.id })
    .from(vendorProducts)
    .where(
      and(
        eq(vendorProducts.vendorId, ctx.vendorId),
        eq(vendorProducts.productId, parsed.data.id)
      )
    )
    .limit(1);

  if (!owned) {
    throw new Error("ACCESS_DENIED: You do not have permission to edit this product.");
  }

  const actorUser: SafeUser = {
    id: ctx.userId,
    email: session.userEmail,
    name: ctx.businessName,
    phone: null,
    status: "active",
    roles: [],
    permissions: [],
    createdAt: new Date(),
  };

  const result = await updateProductWithActor(parsed.data, actorUser);

  await db.transaction(async (tx) => {
    await tx
      .update(vendorProducts)
      .set({
        condition: parsed.data.condition,
        conditionGrade: parsed.data.conditionGrade ?? null,
        conditionNotes: parsed.data.conditionNotes ?? null,
        ...(parsed.data.sku ? { vendorSku: parsed.data.sku.trim().toUpperCase() } : {}),
        manufacturerPartNumber: parsed.data.oemNumber || parsed.data.partNumber || null,
        vendorPriceMinor: parsed.data.priceMinor,
        vendorStockQuantity: parsed.data.stockQuantity ?? 0,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(vendorProducts.vendorId, ctx.vendorId),
          eq(vendorProducts.productId, parsed.data.id)
        )
      );

    await tx
      .update(sellerListings)
      .set({
        condition: parsed.data.condition,
        conditionGrade: parsed.data.conditionGrade ?? null,
        conditionNotes: parsed.data.conditionNotes ?? null,
        ...(parsed.data.sku ? { sellerSku: parsed.data.sku.trim().toUpperCase() } : {}),
        listingPriceMinor: parsed.data.priceMinor,
        availableQuantity: parsed.data.stockQuantity ?? 0,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(sellerListings.vendorId, ctx.vendorId),
          eq(sellerListings.productId, parsed.data.id)
        )
      );

    await recordVendorAudit(
      {
        vendorId: ctx.vendorId,
        actorUserId: ctx.userId,
        actorType: "vendor_user",
        action: "vendor_product:update_catalogue",
        entityType: "vendor_product",
        entityId: owned.id,
        metadata: {
          productId: parsed.data.id,
          sku: parsed.data.sku,
        },
      },
      tx
    );
  });

  return result;
}
