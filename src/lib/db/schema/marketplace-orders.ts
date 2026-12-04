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
import { vendors } from "./vendors";
import { orders, orderItems } from "./orders";
import { sellerListings } from "./marketplace";

// ==============================================================================
// Phase V8 — Marketplace Order Management Constants
// ==============================================================================

export const SELLER_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type SellerOrderStatus = (typeof SELLER_ORDER_STATUSES)[number];

// ==============================================================================
// 1. Seller Orders (Per-Seller Sub-Orders Linked to Customer Order)
// ==============================================================================

export const sellerOrders = pgTable(
  "seller_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sellerOrderNumber: varchar("seller_order_number", { length: 50 }).notNull().unique(),
    orderId: uuid("order_id")
      .references(() => orders.id, { onDelete: "cascade" })
      .notNull(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    fulfillmentStatus: varchar("fulfillment_status", { length: 32 })
      .notNull()
      .default("pending"),
    subtotalMinor: integer("subtotal_minor").notNull().default(0),
    carrier: varchar("carrier", { length: 100 }),
    trackingNumber: varchar("tracking_number", { length: 100 }),
    trackingUrl: text("tracking_url"),
    notes: text("notes"),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("so_order_idx").on(table.orderId),
    index("so_vendor_idx").on(table.vendorId),
    index("so_status_idx").on(table.fulfillmentStatus),
    check(
      "so_status_valid",
      sql`${table.fulfillmentStatus} IN ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled')`
    ),
    check("so_subtotal_non_negative", sql`${table.subtotalMinor} >= 0`),
  ]
);

// ==============================================================================
// 2. Order Item Allocations (Explicit HS-Owned vs Vendor-Owned Attribution)
// ==============================================================================

export const orderItemAllocations = pgTable(
  "order_item_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .references(() => orders.id, { onDelete: "cascade" })
      .notNull(),
    orderItemId: uuid("order_item_id")
      .references(() => orderItems.id, { onDelete: "cascade" })
      .notNull(),
    ownershipModel: varchar("ownership_model", { length: 32 }).notNull().default("hs_owned"),
    vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "restrict" }),
    sellerOrderId: uuid("seller_order_id").references(() => sellerOrders.id, {
      onDelete: "cascade",
    }),
    sellerListingId: uuid("seller_listing_id").references(() => sellerListings.id, {
      onDelete: "set null",
    }),
    allocatedQuantity: integer("allocated_quantity").notNull(),
    fulfilledQuantity: integer("fulfilled_quantity").notNull().default(0),
    lineTotalMinor: integer("line_total_minor").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("oia_order_idx").on(table.orderId),
    index("oia_item_idx").on(table.orderItemId),
    index("oia_seller_order_idx").on(table.sellerOrderId),
    index("oia_vendor_idx").on(table.vendorId),
    check("oia_ownership_valid", sql`${table.ownershipModel} IN ('hs_owned', 'vendor_owned')`),
    check("oia_qty_positive", sql`${table.allocatedQuantity} > 0`),
    check(
      "oia_fulfilled_valid",
      sql`${table.fulfilledQuantity} >= 0 AND ${table.fulfilledQuantity} <= ${table.allocatedQuantity}`
    ),
  ]
);

// ==============================================================================
// 3. Seller Order Events (Fulfillment & Tracking Audit History)
// ==============================================================================

export const sellerOrderEvents = pgTable(
  "seller_order_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sellerOrderId: uuid("seller_order_id")
      .references(() => sellerOrders.id, { onDelete: "cascade" })
      .notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorType: varchar("actor_type", { length: 32 }).notNull().default("vendor_user"),
    oldStatus: varchar("old_status", { length: 32 }),
    newStatus: varchar("new_status", { length: 32 }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("soe_seller_order_idx").on(table.sellerOrderId),
    index("soe_created_idx").on(table.createdAt),
    check("soe_actor_type_valid", sql`${table.actorType} IN ('admin', 'vendor_user', 'system')`),
  ]
);

// ==============================================================================
// Relations & Types
// ==============================================================================

export const sellerOrdersRelations = relations(sellerOrders, ({ one, many }) => ({
  order: one(orders, {
    fields: [sellerOrders.orderId],
    references: [orders.id],
  }),
  vendor: one(vendors, {
    fields: [sellerOrders.vendorId],
    references: [vendors.id],
  }),
  allocations: many(orderItemAllocations),
  events: many(sellerOrderEvents),
}));

export const orderItemAllocationsRelations = relations(orderItemAllocations, ({ one }) => ({
  order: one(orders, {
    fields: [orderItemAllocations.orderId],
    references: [orders.id],
  }),
  orderItem: one(orderItems, {
    fields: [orderItemAllocations.orderItemId],
    references: [orderItems.id],
  }),
  sellerOrder: one(sellerOrders, {
    fields: [orderItemAllocations.sellerOrderId],
    references: [sellerOrders.id],
  }),
}));

export const sellerOrderEventsRelations = relations(sellerOrderEvents, ({ one }) => ({
  sellerOrder: one(sellerOrders, {
    fields: [sellerOrderEvents.sellerOrderId],
    references: [sellerOrders.id],
  }),
}));

export type SellerOrder = InferSelectModel<typeof sellerOrders>;
export type NewSellerOrder = InferInsertModel<typeof sellerOrders>;
export type OrderItemAllocation = InferSelectModel<typeof orderItemAllocations>;
export type NewOrderItemAllocation = InferInsertModel<typeof orderItemAllocations>;
export type SellerOrderEvent = InferSelectModel<typeof sellerOrderEvents>;
export type NewSellerOrderEvent = InferInsertModel<typeof sellerOrderEvents>;
