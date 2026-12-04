import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql, type InferSelectModel, type InferInsertModel } from "drizzle-orm";
import { users } from "./auth";
import { products } from "./catalogue";
import { vendors } from "./vendors";

// ==============================================================================
// Phase V4 — Supplier & Product Management Constants
// ==============================================================================

export const PRODUCT_OWNERSHIP_MODELS = ["hs_owned", "vendor_owned"] as const;
export type ProductOwnershipModel = (typeof PRODUCT_OWNERSHIP_MODELS)[number];

export const VENDOR_PRODUCT_CONDITIONS = ["new", "used"] as const;
export type VendorProductCondition = (typeof VENDOR_PRODUCT_CONDITIONS)[number];

export const VENDOR_PRODUCT_APPROVAL_STATUSES = [
  "pending_review",
  "approved",
  "rejected",
] as const;
export type VendorProductApprovalStatus = (typeof VENDOR_PRODUCT_APPROVAL_STATUSES)[number];

export const VENDOR_PRODUCT_REQUEST_TYPES = [
  "associate_existing",
  "new_catalogue_product",
  "update_details",
] as const;
export type VendorProductRequestType = (typeof VENDOR_PRODUCT_REQUEST_TYPES)[number];

// ==============================================================================
// 1. Vendor Products (Many-to-Many Mapping to Master Catalogue Products)
// ==============================================================================

export const vendorProducts = pgTable(
  "vendor_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    ownershipModel: varchar("ownership_model", { length: 32 }).notNull().default("hs_owned"),
    condition: varchar("condition", { length: 32 }).notNull().default("new"),
    conditionGrade: varchar("condition_grade", { length: 16 }),
    conditionNotes: text("condition_notes"),
    vendorProductCode: varchar("vendor_product_code", { length: 100 }),
    vendorSku: varchar("vendor_sku", { length: 100 }),
    manufacturerPartNumber: varchar("manufacturer_part_number", { length: 100 }),
    vendorPriceMinor: integer("vendor_price_minor"),
    vendorStockQuantity: integer("vendor_stock_quantity").notNull().default(0),
    notes: text("notes"),
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("pending_review"),
    isActive: boolean("is_active").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNotes: text("review_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_vendor_product_mapping").on(
      table.vendorId,
      table.productId,
      table.condition,
      table.ownershipModel
    ),
    index("vp_vendor_idx").on(table.vendorId),
    index("vp_product_idx").on(table.productId),
    index("vp_approval_idx").on(table.approvalStatus, table.isActive),
    check(
      "vp_ownership_valid",
      sql`${table.ownershipModel} IN ('hs_owned', 'vendor_owned')`
    ),
    check(
      "vp_condition_valid",
      sql`${table.condition} IN ('new', 'used')`
    ),
    check(
      "vp_approval_status_valid",
      sql`${table.approvalStatus} IN ('pending_review', 'approved', 'rejected')`
    ),
    check(
      "vp_price_non_negative",
      sql`${table.vendorPriceMinor} IS NULL OR ${table.vendorPriceMinor} >= 0`
    ),
    check(
      "vp_stock_non_negative",
      sql`${table.vendorStockQuantity} >= 0`
    ),
  ]
);

// ==============================================================================
// 2. Vendor Product Requests (Association, New Product & Controlled Change Requests)
// ==============================================================================

export const vendorProductRequests = pgTable(
  "vendor_product_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    vendorProductId: uuid("vendor_product_id").references(() => vendorProducts.id, {
      onDelete: "cascade",
    }),
    targetProductId: uuid("target_product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    requestType: varchar("request_type", { length: 32 }).notNull(),
    proposedPayload: jsonb("proposed_payload").notNull().default({}),
    status: varchar("status", { length: 32 }).notNull().default("pending_review"),
    submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "set null" }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNotes: text("review_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("vpr_vendor_idx").on(table.vendorId),
    index("vpr_status_idx").on(table.status),
    index("vpr_type_idx").on(table.requestType),
    check(
      "vpr_request_type_valid",
      sql`${table.requestType} IN ('associate_existing', 'new_catalogue_product', 'update_details')`
    ),
    check(
      "vpr_status_valid",
      sql`${table.status} IN ('pending_review', 'approved', 'rejected')`
    ),
  ]
);

// ==============================================================================
// Relations & Types
// ==============================================================================

export const vendorProductsRelations = relations(vendorProducts, ({ one, many }) => ({
  vendor: one(vendors, {
    fields: [vendorProducts.vendorId],
    references: [vendors.id],
  }),
  product: one(products, {
    fields: [vendorProducts.productId],
    references: [products.id],
  }),
  requests: many(vendorProductRequests),
}));

export const vendorProductRequestsRelations = relations(vendorProductRequests, ({ one }) => ({
  vendor: one(vendors, {
    fields: [vendorProductRequests.vendorId],
    references: [vendors.id],
  }),
  vendorProduct: one(vendorProducts, {
    fields: [vendorProductRequests.vendorProductId],
    references: [vendorProducts.id],
  }),
  targetProduct: one(products, {
    fields: [vendorProductRequests.targetProductId],
    references: [products.id],
  }),
}));

export type VendorProduct = InferSelectModel<typeof vendorProducts>;
export type NewVendorProduct = InferInsertModel<typeof vendorProducts>;
export type VendorProductRequest = InferSelectModel<typeof vendorProductRequests>;
export type NewVendorProductRequest = InferInsertModel<typeof vendorProductRequests>;
