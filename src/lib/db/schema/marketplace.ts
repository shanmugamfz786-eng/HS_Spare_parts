import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql, type InferSelectModel, type InferInsertModel } from "drizzle-orm";
import { users } from "./auth";
import { products } from "./catalogue";
import { vendors } from "./vendors";
import { vendorProducts } from "./vendor-products";

// ==============================================================================
// Phase V7 — Marketplace Seller Management Constants
// ==============================================================================

export const SELLER_LISTING_MODERATION_STATUSES = [
  "pending_review",
  "approved",
  "rejected",
] as const;

export type SellerListingModerationStatus =
  (typeof SELLER_LISTING_MODERATION_STATUSES)[number];

// ==============================================================================
// 1. Seller Listings (Marketplace Seller Offers Linked to Master Catalogue)
// ==============================================================================

export const sellerListings = pgTable(
  "seller_listings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    vendorProductId: uuid("vendor_product_id").references(() => vendorProducts.id, {
      onDelete: "set null",
    }),
    sellerSku: varchar("seller_sku", { length: 100 }),
    condition: varchar("condition", { length: 32 }).notNull().default("new"),
    conditionGrade: varchar("condition_grade", { length: 16 }),
    conditionNotes: text("condition_notes"),
    listingPriceMinor: integer("listing_price_minor").notNull(),
    availableQuantity: integer("available_quantity").notNull().default(0),
    moderationStatus: varchar("moderation_status", { length: 32 })
      .notNull()
      .default("pending_review"),
    isActive: boolean("is_active").notNull().default(false),
    reviewNotes: text("review_notes"),
    submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "set null" }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_seller_listing_prod_cond").on(
      table.vendorId,
      table.productId,
      table.condition
    ),
    index("sl_vendor_idx").on(table.vendorId),
    index("sl_product_idx").on(table.productId),
    index("sl_storefront_idx").on(table.productId, table.moderationStatus, table.isActive),
    check("sl_condition_valid", sql`${table.condition} IN ('new', 'used')`),
    check(
      "sl_moderation_status_valid",
      sql`${table.moderationStatus} IN ('pending_review', 'approved', 'rejected')`
    ),
    check("sl_price_positive", sql`${table.listingPriceMinor} > 0`),
    check("sl_qty_non_negative", sql`${table.availableQuantity} >= 0`),
  ]
);

export const sellerListingsRelations = relations(sellerListings, ({ one }) => ({
  vendor: one(vendors, {
    fields: [sellerListings.vendorId],
    references: [vendors.id],
  }),
  product: one(products, {
    fields: [sellerListings.productId],
    references: [products.id],
  }),
  vendorProduct: one(vendorProducts, {
    fields: [sellerListings.vendorProductId],
    references: [vendorProducts.id],
  }),
}));

export type SellerListing = InferSelectModel<typeof sellerListings>;
export type NewSellerListing = InferInsertModel<typeof sellerListings>;
