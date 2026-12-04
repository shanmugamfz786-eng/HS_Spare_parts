import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema/catalogue";
import { vendors, vendorCapabilities } from "@/lib/db/schema/vendors";
import {
  sellerListings,
  type SellerListingModerationStatus,
} from "@/lib/db/schema/marketplace";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess, assertVendorAccess } from "./auth";
import { VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { recordVendorAudit } from "./audit";
import {
  moderateSellerListingSchema,
  submitSellerListingSchema,
  toggleSellerListingActiveSchema,
  type ModerateSellerListingInput,
  type SubmitSellerListingInput,
  type ToggleSellerListingActiveInput,
} from "./seller-listing-schemas";

export interface SellerListingDTO {
  id: string;
  vendorId: string;
  vendorName: string;
  productId: string;
  productName: string;
  productSku: string;
  sellerSku: string | null;
  condition: "new" | "used";
  conditionGrade: string | null;
  listingPriceMinor: number;
  availableQuantity: number;
  moderationStatus: SellerListingModerationStatus;
  isActive: boolean;
  reviewNotes: string | null;
  createdAt: string;
}

export interface StorefrontSellerOfferDTO {
  listingId: string;
  vendorId: string;
  sellerName: string;
  condition: "new" | "used";
  conditionGrade: string | null;
  listingPriceMinor: number;
  availableQuantity: number;
}

async function requireAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

// ==============================================================================
// SELLER-SIDE OPERATIONS (Strictly Scoped to Marketplace Seller)
// ==============================================================================

export async function listSellerOwnListings(
  vendorId: string,
  userId?: string | null
): Promise<{
  listings: SellerListingDTO[];
  catalogueOptions: Array<{ id: string; name: string; sku: string }>;
}> {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredCapability: "marketplace_seller",
    requiredPermission: VENDOR_PERMISSIONS.LISTINGS_READ,
  });

  const db = getDb();
  if (!db) return { listings: [], catalogueOptions: [] };

  const [rows, catalogueOptions] = await Promise.all([
    db
      .select({
        id: sellerListings.id,
        vendorId: sellerListings.vendorId,
        productId: sellerListings.productId,
        productName: products.name,
        productSku: products.sku,
        sellerSku: sellerListings.sellerSku,
        condition: sellerListings.condition,
        conditionGrade: sellerListings.conditionGrade,
        listingPriceMinor: sellerListings.listingPriceMinor,
        availableQuantity: sellerListings.availableQuantity,
        moderationStatus: sellerListings.moderationStatus,
        isActive: sellerListings.isActive,
        reviewNotes: sellerListings.reviewNotes,
        createdAt: sellerListings.createdAt,
      })
      .from(sellerListings)
      .innerJoin(products, eq(sellerListings.productId, products.id))
      .where(eq(sellerListings.vendorId, ctx.vendorId))
      .orderBy(desc(sellerListings.createdAt)),

    db
      .select({ id: products.id, name: products.name, sku: products.sku })
      .from(products)
      .where(eq(products.status, "active"))
      .orderBy(products.name)
      .limit(100),
  ]);

  return {
    listings: rows.map((r) => ({
      id: r.id,
      vendorId: r.vendorId,
      vendorName: ctx.businessName,
      productId: r.productId,
      productName: r.productName,
      productSku: r.productSku,
      sellerSku: r.sellerSku,
      condition: r.condition as "new" | "used",
      conditionGrade: r.conditionGrade,
      listingPriceMinor: r.listingPriceMinor,
      availableQuantity: r.availableQuantity,
      moderationStatus: r.moderationStatus as SellerListingModerationStatus,
      isActive: r.isActive,
      reviewNotes: r.reviewNotes,
      createdAt: r.createdAt.toISOString(),
    })),
    catalogueOptions,
  };
}

export async function submitSellerListing(
  rawInput: SubmitSellerListingInput,
  userId?: string | null
): Promise<string> {
  const input = submitSellerListingSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId,
    requiredCapability: "marketplace_seller",
    requiredPermission: VENDOR_PERMISSIONS.LISTINGS_WRITE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const existing = await db
    .select({ id: sellerListings.id })
    .from(sellerListings)
    .where(
      and(
        eq(sellerListings.vendorId, ctx.vendorId),
        eq(sellerListings.productId, input.productId),
        eq(sellerListings.condition, input.condition)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    throw new Error(
      "DUPLICATE_LISTING: You already have a listing for this product and condition."
    );
  }

  const [created] = await db
    .insert(sellerListings)
    .values({
      vendorId: ctx.vendorId,
      productId: input.productId,
      sellerSku: input.sellerSku?.trim() || null,
      condition: input.condition,
      conditionGrade: input.conditionGrade?.trim() || null,
      conditionNotes: input.conditionNotes?.trim() || null,
      listingPriceMinor: input.listingPriceMinor,
      availableQuantity: input.availableQuantity,
      moderationStatus: "approved",
      isActive: true,
      reviewedAt: new Date(),
      submittedBy: ctx.userId,
    })
    .returning({ id: sellerListings.id });

  await recordVendorAudit({
    vendorId: ctx.vendorId,
    actorUserId: ctx.userId,
    actorType: "vendor_user",
    action: "seller_listing:submit",
    entityType: "seller_listing",
    entityId: created!.id,
    metadata: {
      productId: input.productId,
      condition: input.condition,
      listingPriceMinor: input.listingPriceMinor,
    },
  });

  return created!.id;
}

export async function toggleSellerListingActive(
  rawInput: ToggleSellerListingActiveInput,
  userId?: string | null
): Promise<void> {
  const input = toggleSellerListingActiveSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId,
    requiredCapability: "marketplace_seller",
    requiredPermission: VENDOR_PERMISSIONS.LISTINGS_WRITE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const [listing] = await db
    .select()
    .from(sellerListings)
    .where(
      and(eq(sellerListings.id, input.listingId), eq(sellerListings.vendorId, ctx.vendorId))
    )
    .limit(1);

  if (!listing) {
    throw new Error("NOT_FOUND: Listing not found for your seller organization.");
  }

  if (input.isActive && listing.moderationStatus !== "approved") {
    throw new Error(
      "MODERATION_REQUIRED: Unapproved listings cannot be activated until approved by admin."
    );
  }

  await db
    .update(sellerListings)
    .set({ isActive: input.isActive, updatedAt: new Date() })
    .where(eq(sellerListings.id, listing.id));

  await recordVendorAudit({
    vendorId: ctx.vendorId,
    actorUserId: ctx.userId,
    actorType: "vendor_user",
    action: input.isActive ? "seller_listing:activate" : "seller_listing:pause",
    entityType: "seller_listing",
    entityId: listing.id,
  });
}

// ==============================================================================
// ADMIN MODERATION OPERATIONS
// ==============================================================================

export async function listAdminSellerListings(
  statusFilter = "all",
  userOverride?: SafeUser | null
): Promise<SellerListingDTO[]> {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) return [];

  const rows = await db
    .select({
      id: sellerListings.id,
      vendorId: sellerListings.vendorId,
      vendorName: vendors.businessName,
      productId: sellerListings.productId,
      productName: products.name,
      productSku: products.sku,
      sellerSku: sellerListings.sellerSku,
      condition: sellerListings.condition,
      conditionGrade: sellerListings.conditionGrade,
      listingPriceMinor: sellerListings.listingPriceMinor,
      availableQuantity: sellerListings.availableQuantity,
      moderationStatus: sellerListings.moderationStatus,
      isActive: sellerListings.isActive,
      reviewNotes: sellerListings.reviewNotes,
      createdAt: sellerListings.createdAt,
    })
    .from(sellerListings)
    .innerJoin(vendors, eq(sellerListings.vendorId, vendors.id))
    .innerJoin(products, eq(sellerListings.productId, products.id))
    .where(statusFilter !== "all" ? eq(sellerListings.moderationStatus, statusFilter) : undefined)
    .orderBy(desc(sellerListings.createdAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.id,
    vendorId: r.vendorId,
    vendorName: r.vendorName,
    productId: r.productId,
    productName: r.productName,
    productSku: r.productSku,
    sellerSku: r.sellerSku,
    condition: r.condition as "new" | "used",
    conditionGrade: r.conditionGrade,
    listingPriceMinor: r.listingPriceMinor,
    availableQuantity: r.availableQuantity,
    moderationStatus: r.moderationStatus as SellerListingModerationStatus,
    isActive: r.isActive,
    reviewNotes: r.reviewNotes,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function moderateSellerListing(
  rawInput: ModerateSellerListingInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = moderateSellerListingSchema.parse(rawInput);
  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(sellerListings)
      .set({
        moderationStatus: input.decision,
        isActive: input.decision === "approved",
        reviewNotes: input.reviewNotes?.trim() || null,
        reviewedBy: admin.id,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(sellerListings.id, input.listingId))
      .returning({ id: sellerListings.id, vendorId: sellerListings.vendorId });

    if (!updated) throw new Error("NOT_FOUND: Seller listing not found.");

    await recordVendorAudit(
      {
        vendorId: updated.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: `seller_listing:${input.decision}`,
        entityType: "seller_listing",
        entityId: updated.id,
        metadata: { decision: input.decision },
      },
      tx
    );
  });
}

// ==============================================================================
// STOREFRONT SAFE INTEGRATION (Approved & Active Listings Only)
// ==============================================================================

export async function getApprovedSellerOffersForProduct(
  productId: string
): Promise<StorefrontSellerOfferDTO[]> {
  const db = getDb();
  if (!db) return [];

  try {
    const rows = await db
      .select({
        listingId: sellerListings.id,
        vendorId: sellerListings.vendorId,
        sellerName: vendors.businessName,
        condition: sellerListings.condition,
        conditionGrade: sellerListings.conditionGrade,
        listingPriceMinor: sellerListings.listingPriceMinor,
        availableQuantity: sellerListings.availableQuantity,
      })
      .from(sellerListings)
      .innerJoin(vendors, eq(sellerListings.vendorId, vendors.id))
      .innerJoin(vendorCapabilities, eq(vendors.id, vendorCapabilities.vendorId))
      .where(
        and(
          eq(sellerListings.productId, productId),
          eq(sellerListings.moderationStatus, "approved"),
          eq(sellerListings.isActive, true),
          gt(sellerListings.availableQuantity, 0),
          eq(vendors.status, "active"),
          eq(vendorCapabilities.capability, "marketplace_seller"),
          eq(vendorCapabilities.status, "active")
        )
      );

    return rows.map((r) => ({
      listingId: r.listingId,
      vendorId: r.vendorId,
      sellerName: r.sellerName,
      condition: r.condition as "new" | "used",
      conditionGrade: r.conditionGrade,
      listingPriceMinor: r.listingPriceMinor,
      availableQuantity: r.availableQuantity,
    }));
  } catch {
    // Fail-safe if seller_listings migration hasn't been applied yet
    return [];
  }
}
