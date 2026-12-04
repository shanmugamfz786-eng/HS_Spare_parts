import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql, type InferSelectModel, type InferInsertModel } from "drizzle-orm";
import { users } from "./auth";
import { vendors } from "./vendors";
import { purchaseOrders } from "./procurement";

// ==============================================================================
// Phase V9 — Financial Management Constants
// ==============================================================================

export const SUPPLIER_INVOICE_STATUSES = [
  "pending",
  "approved",
  "partially_paid",
  "paid",
  "disputed",
  "cancelled",
] as const;
export type SupplierInvoiceStatus = (typeof SUPPLIER_INVOICE_STATUSES)[number];

export const SELLER_SETTLEMENT_STATUSES = [
  "draft",
  "finalized",
  "settled",
  "cancelled",
] as const;
export type SellerSettlementStatus = (typeof SELLER_SETTLEMENT_STATUSES)[number];

export const FINANCIAL_WORKFLOW_TYPES = [
  "supplier_ap",
  "marketplace_settlement",
] as const;
export type FinancialWorkflowType = (typeof FINANCIAL_WORKFLOW_TYPES)[number];

// ==============================================================================
// 1. Supplier Accounts Payable: Supplier Invoices
// ==============================================================================

export const supplierInvoices = pgTable(
  "supplier_invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    purchaseOrderId: uuid("purchase_order_id").references(() => purchaseOrders.id, {
      onDelete: "set null",
    }),
    invoiceNumber: varchar("invoice_number", { length: 100 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull().default("INR"),
    totalMinor: integer("total_minor").notNull(),
    paidMinor: integer("paid_minor").notNull().default(0),
    status: varchar("status", { length: 32 }).notNull().default("pending"),
    invoiceDate: timestamp("invoice_date", { withTimezone: true }).defaultNow().notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("si_vendor_idx").on(table.vendorId),
    index("si_status_idx").on(table.status),
    index("si_po_idx").on(table.purchaseOrderId),
    check(
      "si_status_valid",
      sql`${table.status} IN ('pending', 'approved', 'partially_paid', 'paid', 'disputed', 'cancelled')`
    ),
    check("si_amounts_valid", sql`${table.totalMinor} > 0 AND ${table.paidMinor} >= 0 AND ${table.paidMinor} <= ${table.totalMinor}`),
  ]
);

// ==============================================================================
// 2. Supplier Payments (Manual Payment Reference Records)
// ==============================================================================

export const supplierPayments = pgTable(
  "supplier_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    supplierInvoiceId: uuid("supplier_invoice_id")
      .references(() => supplierInvoices.id, { onDelete: "restrict" })
      .notNull(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    amountMinor: integer("amount_minor").notNull(),
    paymentMethod: varchar("payment_method", { length: 50 }).notNull().default("bank_transfer_manual"),
    paymentReference: varchar("payment_reference", { length: 150 }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    notes: text("notes"),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("sp_invoice_idx").on(table.supplierInvoiceId),
    index("sp_vendor_idx").on(table.vendorId),
    check("sp_amount_positive", sql`${table.amountMinor} > 0`),
  ]
);

// ==============================================================================
// 3. Configurable Commission Rules (Client-Configured, Never Hardcoded)
// ==============================================================================

export const commissionRules = pgTable(
  "commission_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "cascade" }), // null = global policy
    ruleName: varchar("rule_name", { length: 150 }).notNull(),
    rateBasisPoints: integer("rate_basis_points").notNull(), // e.g. 500 = 5.00%
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).defaultNow().notNull(),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("cr_vendor_active_idx").on(table.vendorId, table.isActive),
    check("cr_rate_valid", sql`${table.rateBasisPoints} >= 0 AND ${table.rateBasisPoints} <= 10000`),
  ]
);

// ==============================================================================
// 4. Marketplace Seller Settlements
// ==============================================================================

export const sellerSettlements = pgTable(
  "seller_settlements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    settlementNumber: varchar("settlement_number", { length: 50 }).notNull().unique(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    commissionRuleId: uuid("commission_rule_id").references(() => commissionRules.id, {
      onDelete: "set null",
    }),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    grossSalesMinor: integer("gross_sales_minor").notNull().default(0),
    commissionMinor: integer("commission_minor").notNull().default(0),
    deductionsMinor: integer("deductions_minor").notNull().default(0),
    netPayableMinor: integer("net_payable_minor").notNull().default(0),
    status: varchar("status", { length: 32 }).notNull().default("draft"),
    paymentReference: varchar("payment_reference", { length: 150 }),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ss_vendor_idx").on(table.vendorId),
    index("ss_status_idx").on(table.status),
    check(
      "ss_status_valid",
      sql`${table.status} IN ('draft', 'finalized', 'settled', 'cancelled')`
    ),
    check(
      "ss_amounts_valid",
      sql`${table.grossSalesMinor} >= 0 AND ${table.commissionMinor} >= 0 AND ${table.deductionsMinor} >= 0`
    ),
  ]
);

// ==============================================================================
// 5. Immutable Vendor Financial Ledger Events
// ==============================================================================

export const vendorFinancialLedger = pgTable(
  "vendor_financial_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workflowType: varchar("workflow_type", { length: 32 }).notNull(), // supplier_ap, marketplace_settlement
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "restrict" })
      .notNull(),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    referenceType: varchar("reference_type", { length: 64 }).notNull(),
    referenceId: varchar("reference_id", { length: 255 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    note: text("note"),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("vfl_vendor_idx").on(table.vendorId, table.createdAt),
    index("vfl_workflow_idx").on(table.workflowType),
    check(
      "vfl_workflow_valid",
      sql`${table.workflowType} IN ('supplier_ap', 'marketplace_settlement')`
    ),
  ]
);

// ==============================================================================
// Relations & Types
// ==============================================================================

export const supplierInvoicesRelations = relations(supplierInvoices, ({ one, many }) => ({
  vendor: one(vendors, {
    fields: [supplierInvoices.vendorId],
    references: [vendors.id],
  }),
  purchaseOrder: one(purchaseOrders, {
    fields: [supplierInvoices.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
  payments: many(supplierPayments),
}));

export const supplierPaymentsRelations = relations(supplierPayments, ({ one }) => ({
  invoice: one(supplierInvoices, {
    fields: [supplierPayments.supplierInvoiceId],
    references: [supplierInvoices.id],
  }),
}));

export const sellerSettlementsRelations = relations(sellerSettlements, ({ one }) => ({
  vendor: one(vendors, {
    fields: [sellerSettlements.vendorId],
    references: [vendors.id],
  }),
  commissionRule: one(commissionRules, {
    fields: [sellerSettlements.commissionRuleId],
    references: [commissionRules.id],
  }),
}));

export type SupplierInvoice = InferSelectModel<typeof supplierInvoices>;
export type NewSupplierInvoice = InferInsertModel<typeof supplierInvoices>;
export type SupplierPayment = InferSelectModel<typeof supplierPayments>;
export type CommissionRule = InferSelectModel<typeof commissionRules>;
export type SellerSettlement = InferSelectModel<typeof sellerSettlements>;
export type VendorFinancialLedgerEvent = InferSelectModel<typeof vendorFinancialLedger>;
