import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql, type InferSelectModel, type InferInsertModel } from "drizzle-orm";
import { users } from "./auth";
import { products, productVariants } from "./catalogue";
import { vendors } from "./vendors";
import { vendorProducts } from "./vendor-products";
import { purchaseOrders, purchaseOrderItems } from "./procurement";

// ==============================================================================
// Phase V6 — Inventory Integration & GRN Constants
// ==============================================================================

export const GRN_STATUSES = ["accepted", "cancelled"] as const;
export type GrnStatus = (typeof GRN_STATUSES)[number];

export const INVENTORY_MOVEMENT_REASONS = [
  "grn_receipt",
  "manual_adjustment",
  "damaged_writeoff",
  "order_commit",
  "order_release",
  "reconciliation_fix",
] as const;
export type InventoryMovementReason = (typeof INVENTORY_MOVEMENT_REASONS)[number];

export const INVENTORY_MOVEMENT_SOURCES = [
  "grn",
  "order",
  "adjustment",
  "reconciliation",
] as const;
export type InventoryMovementSource = (typeof INVENTORY_MOVEMENT_SOURCES)[number];

// ==============================================================================
// 1. Goods Receipts (GRN Header)
// ==============================================================================

export const goodsReceipts = pgTable(
  "goods_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    grnNumber: varchar("grn_number", { length: 50 }).notNull().unique(),
    purchaseOrderId: uuid("purchase_order_id")
      .references(() => purchaseOrders.id, { onDelete: "restrict" })
      .notNull(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull().unique(),
    status: varchar("status", { length: 32 }).notNull().default("accepted"),
    notes: text("notes"),
    receivedBy: uuid("received_by").references(() => users.id, { onDelete: "set null" }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("grn_po_idx").on(table.purchaseOrderId),
    index("grn_vendor_idx").on(table.vendorId),
    index("grn_number_idx").on(table.grnNumber),
    check("grn_status_valid", sql`${table.status} IN ('accepted', 'cancelled')`),
  ]
);

// ==============================================================================
// 2. Goods Receipt Items (Accepted / Rejected / Damaged Breakdown)
// ==============================================================================

export const goodsReceiptItems = pgTable(
  "goods_receipt_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    goodsReceiptId: uuid("goods_receipt_id")
      .references(() => goodsReceipts.id, { onDelete: "cascade" })
      .notNull(),
    purchaseOrderItemId: uuid("purchase_order_item_id")
      .references(() => purchaseOrderItems.id, { onDelete: "restrict" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    receivedQuantity: integer("received_quantity").notNull(),
    acceptedQuantity: integer("accepted_quantity").notNull(),
    rejectedQuantity: integer("rejected_quantity").notNull().default(0),
    damagedQuantity: integer("damaged_quantity").notNull().default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("grn_item_grn_idx").on(table.goodsReceiptId),
    index("grn_item_poi_idx").on(table.purchaseOrderItemId),
    check("grn_item_qty_non_negative", sql`${table.receivedQuantity} > 0 AND ${table.acceptedQuantity} >= 0 AND ${table.rejectedQuantity} >= 0 AND ${table.damagedQuantity} >= 0`),
    check(
      "grn_item_qty_sum",
      sql`${table.receivedQuantity} = ${table.acceptedQuantity} + ${table.rejectedQuantity} + ${table.damagedQuantity}`
    ),
  ]
);

// ==============================================================================
// 3. Inventory Movements Ledger (Immutable Audit Ledger for HS & Vendor Stock)
// ==============================================================================

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
    vendorProductId: uuid("vendor_product_id").references(() => vendorProducts.id, {
      onDelete: "set null",
    }),
    ownershipModel: varchar("ownership_model", { length: 32 }).notNull().default("hs_owned"),
    reasonCode: varchar("reason_code", { length: 64 }).notNull(),
    quantityDelta: integer("quantity_delta").notNull(),
    sourceType: varchar("source_type", { length: 32 }).notNull(),
    sourceId: varchar("source_id", { length: 255 }).notNull(),
    note: text("note"),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("inv_mov_prod_idx").on(table.productId, table.createdAt),
    index("inv_mov_vendor_idx").on(table.vendorId, table.createdAt),
    index("inv_mov_ownership_idx").on(table.ownershipModel),
    index("inv_mov_source_idx").on(table.sourceType, table.sourceId),
    check("inv_mov_ownership_valid", sql`${table.ownershipModel} IN ('hs_owned', 'vendor_owned')`),
    check(
      "inv_mov_reason_valid",
      sql`${table.reasonCode} IN ('grn_receipt', 'manual_adjustment', 'damaged_writeoff', 'order_commit', 'order_release', 'reconciliation_fix')`
    ),
    check(
      "inv_mov_source_valid",
      sql`${table.sourceType} IN ('grn', 'order', 'adjustment', 'reconciliation')`
    ),
  ]
);

// ==============================================================================
// Relations & Types
// ==============================================================================

export const goodsReceiptsRelations = relations(goodsReceipts, ({ one, many }) => ({
  purchaseOrder: one(purchaseOrders, {
    fields: [goodsReceipts.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
  vendor: one(vendors, {
    fields: [goodsReceipts.vendorId],
    references: [vendors.id],
  }),
  items: many(goodsReceiptItems),
}));

export const goodsReceiptItemsRelations = relations(goodsReceiptItems, ({ one }) => ({
  goodsReceipt: one(goodsReceipts, {
    fields: [goodsReceiptItems.goodsReceiptId],
    references: [goodsReceipts.id],
  }),
  purchaseOrderItem: one(purchaseOrderItems, {
    fields: [goodsReceiptItems.purchaseOrderItemId],
    references: [purchaseOrderItems.id],
  }),
  product: one(products, {
    fields: [goodsReceiptItems.productId],
    references: [products.id],
  }),
}));

export type GoodsReceipt = InferSelectModel<typeof goodsReceipts>;
export type NewGoodsReceipt = InferInsertModel<typeof goodsReceipts>;
export type GoodsReceiptItem = InferSelectModel<typeof goodsReceiptItems>;
export type NewGoodsReceiptItem = InferInsertModel<typeof goodsReceiptItems>;
export type InventoryMovement = InferSelectModel<typeof inventoryMovements>;
export type NewInventoryMovement = InferInsertModel<typeof inventoryMovements>;
