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
import { products } from "./catalogue";
import { vendors } from "./vendors";
import { vendorProducts } from "./vendor-products";

// ==============================================================================
// Phase V5 — Purchase & Procurement Constants
// ==============================================================================

export const PURCHASE_ORDER_STATUSES = [
  "draft",
  "issued",
  "acknowledged",
  "partially_received",
  "received",
  "cancelled",
] as const;

export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

// ==============================================================================
// 1. Purchase Orders
// ==============================================================================

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    poNumber: varchar("po_number", { length: 50 }).notNull().unique(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    status: varchar("status", { length: 32 }).notNull().default("draft"),
    currency: varchar("currency", { length: 10 }).notNull().default("INR"),
    subtotalMinor: integer("subtotal_minor").notNull().default(0),
    taxMinor: integer("tax_minor").notNull().default(0),
    totalMinor: integer("total_minor").notNull().default(0),
    supplierInvoiceNumber: varchar("supplier_invoice_number", { length: 100 }),
    supplierInvoiceDate: timestamp("supplier_invoice_date", { withTimezone: true }),
    attachmentStorageKey: varchar("attachment_storage_key", { length: 255 }),
    expectedDeliveryDate: timestamp("expected_delivery_date", { withTimezone: true }),
    notes: text("notes"),
    cancellationReason: text("cancellation_reason"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("po_number_idx").on(table.poNumber),
    index("po_vendor_idx").on(table.vendorId),
    index("po_status_idx").on(table.status),
    check(
      "po_status_valid",
      sql`${table.status} IN ('draft', 'issued', 'acknowledged', 'partially_received', 'received', 'cancelled')`
    ),
    check(
      "po_totals_non_negative",
      sql`${table.subtotalMinor} >= 0 AND ${table.taxMinor} >= 0 AND ${table.totalMinor} >= 0`
    ),
  ]
);

// ==============================================================================
// 2. Purchase Order Items
// ==============================================================================

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    purchaseOrderId: uuid("purchase_order_id")
      .references(() => purchaseOrders.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "restrict" })
      .notNull(),
    vendorProductId: uuid("vendor_product_id").references(() => vendorProducts.id, {
      onDelete: "set null",
    }),
    skuSnapshot: varchar("sku_snapshot", { length: 100 }).notNull(),
    productNameSnapshot: varchar("product_name_snapshot", { length: 255 }).notNull(),
    orderedQuantity: integer("ordered_quantity").notNull(),
    receivedQuantity: integer("received_quantity").notNull().default(0),
    unitCostMinor: integer("unit_cost_minor").notNull(),
    lineTotalMinor: integer("line_total_minor").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("poi_po_idx").on(table.purchaseOrderId),
    index("poi_product_idx").on(table.productId),
    check("poi_ordered_qty_positive", sql`${table.orderedQuantity} > 0`),
    check(
      "poi_received_qty_valid",
      sql`${table.receivedQuantity} >= 0 AND ${table.receivedQuantity} <= ${table.orderedQuantity}`
    ),
    check(
      "poi_cost_non_negative",
      sql`${table.unitCostMinor} >= 0 AND ${table.lineTotalMinor} >= 0`
    ),
  ]
);

// ==============================================================================
// 3. Purchase Order Events (Immutable Change & Status History)
// ==============================================================================

export const purchaseOrderEvents = pgTable(
  "purchase_order_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    purchaseOrderId: uuid("purchase_order_id")
      .references(() => purchaseOrders.id, { onDelete: "cascade" })
      .notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorType: varchar("actor_type", { length: 32 }).notNull().default("admin"),
    oldStatus: varchar("old_status", { length: 32 }),
    newStatus: varchar("new_status", { length: 32 }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("poe_po_idx").on(table.purchaseOrderId),
    index("poe_created_idx").on(table.createdAt),
    check("poe_actor_type_valid", sql`${table.actorType} IN ('admin', 'vendor_user', 'system')`),
  ]
);

// ==============================================================================
// Relations & Types
// ==============================================================================

export const purchaseOrdersRelations = relations(purchaseOrders, ({ one, many }) => ({
  vendor: one(vendors, {
    fields: [purchaseOrders.vendorId],
    references: [vendors.id],
  }),
  items: many(purchaseOrderItems),
  events: many(purchaseOrderEvents),
}));

export const purchaseOrderItemsRelations = relations(purchaseOrderItems, ({ one }) => ({
  purchaseOrder: one(purchaseOrders, {
    fields: [purchaseOrderItems.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
  product: one(products, {
    fields: [purchaseOrderItems.productId],
    references: [products.id],
  }),
  vendorProduct: one(vendorProducts, {
    fields: [purchaseOrderItems.vendorProductId],
    references: [vendorProducts.id],
  }),
}));

export const purchaseOrderEventsRelations = relations(purchaseOrderEvents, ({ one }) => ({
  purchaseOrder: one(purchaseOrders, {
    fields: [purchaseOrderEvents.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
}));

export type PurchaseOrder = InferSelectModel<typeof purchaseOrders>;
export type NewPurchaseOrder = InferInsertModel<typeof purchaseOrders>;
export type PurchaseOrderItem = InferSelectModel<typeof purchaseOrderItems>;
export type NewPurchaseOrderItem = InferInsertModel<typeof purchaseOrderItems>;
export type PurchaseOrderEvent = InferSelectModel<typeof purchaseOrderEvents>;
export type NewPurchaseOrderEvent = InferInsertModel<typeof purchaseOrderEvents>;
