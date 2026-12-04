import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql, type InferSelectModel, type InferInsertModel } from "drizzle-orm";
import { users } from "./auth";

// ==============================================================================
// Phase V1 — Vendor Ecosystem Constants
// ==============================================================================

export const VENDOR_STATUSES = [
  "pending_review",
  "active",
  "suspended",
  "rejected",
  "inactive",
] as const;

export type VendorStatus = (typeof VENDOR_STATUSES)[number];

export const VENDOR_CAPABILITIES = [
  "supplier",
  "marketplace_seller",
] as const;

export type VendorCapability = (typeof VENDOR_CAPABILITIES)[number];

export const VENDOR_CAPABILITY_STATUSES = [
  "pending",
  "active",
  "inactive",
] as const;

export type VendorCapabilityStatus = (typeof VENDOR_CAPABILITY_STATUSES)[number];

export const VENDOR_USER_ROLES = [
  "owner",
  "manager",
  "staff",
] as const;

export type VendorUserRole = (typeof VENDOR_USER_ROLES)[number];

export const VENDOR_USER_STATUSES = [
  "invited",
  "active",
  "suspended",
  "removed",
] as const;

export type VendorUserStatus = (typeof VENDOR_USER_STATUSES)[number];

export const VENDOR_ADDRESS_TYPES = [
  "registered",
  "warehouse",
  "billing",
  "pickup",
] as const;

export type VendorAddressType = (typeof VENDOR_ADDRESS_TYPES)[number];

export const VENDOR_AUDIT_ACTOR_TYPES = [
  "admin",
  "vendor_user",
  "system",
] as const;

export type VendorAuditActorType = (typeof VENDOR_AUDIT_ACTOR_TYPES)[number];

export const VENDOR_DOCUMENT_TYPES = [
  "gst_certificate",
  "pan_card",
  "business_registration",
  "trade_license",
  "cancelled_cheque",
  "other",
] as const;

export type VendorDocumentType = (typeof VENDOR_DOCUMENT_TYPES)[number];

export const VENDOR_DOCUMENT_STATUSES = [
  "pending",
  "verified",
  "rejected",
] as const;

export type VendorDocumentStatus = (typeof VENDOR_DOCUMENT_STATUSES)[number];

// ==============================================================================
// 1. Vendors (Common Vendor / Business Organization Model)
// ==============================================================================

export const vendors = pgTable(
  "vendors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorCode: varchar("vendor_code", { length: 50 }).unique(),
    businessName: varchar("business_name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    contactPerson: varchar("contact_person", { length: 255 }),
    businessEmail: varchar("business_email", { length: 255 }).notNull(),
    businessPhone: varchar("business_phone", { length: 50 }),
    taxIdentifier: varchar("tax_identifier", { length: 100 }),
    status: varchar("status", { length: 32 }).notNull().default("pending_review"),
    adminNotes: text("admin_notes"),
    rejectionReason: text("rejection_reason"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("vendor_slug_idx").on(table.slug),
    index("vendor_code_idx").on(table.vendorCode),
    index("vendor_status_idx").on(table.status),
    index("vendor_email_idx").on(table.businessEmail),
    check(
      "vendors_status_valid",
      sql`${table.status} IN ('pending_review', 'active', 'suspended', 'rejected', 'inactive')`
    ),
  ]
);

// ==============================================================================
// 2. Vendor Capabilities (Independent Supplier & Marketplace Seller Flags)
// ==============================================================================

export const vendorCapabilities = pgTable(
  "vendor_capabilities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    capability: varchar("capability", { length: 50 }).notNull(), // supplier, marketplace_seller
    status: varchar("status", { length: 32 }).notNull().default("pending"), // pending, active, inactive
    grantedAt: timestamp("granted_at", { withTimezone: true }),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_vendor_capability").on(table.vendorId, table.capability),
    index("vendor_cap_vendor_idx").on(table.vendorId),
    index("vendor_cap_status_idx").on(table.capability, table.status),
    check(
      "vendor_capabilities_type_valid",
      sql`${table.capability} IN ('supplier', 'marketplace_seller')`
    ),
    check(
      "vendor_capabilities_status_valid",
      sql`${table.status} IN ('pending', 'active', 'inactive')`
    ),
  ]
);

// ==============================================================================
// 3. Vendor Users (Membership & Vendor-Scoped Roles)
// ==============================================================================

export const vendorUsers = pgTable(
  "vendor_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    role: varchar("role", { length: 32 }).notNull().default("staff"), // owner, manager, staff
    status: varchar("status", { length: 32 }).notNull().default("active"), // invited, active, suspended, removed
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_vendor_user_membership").on(table.vendorId, table.userId),
    index("vendor_users_vendor_idx").on(table.vendorId),
    index("vendor_users_user_idx").on(table.userId),
    index("vendor_users_status_idx").on(table.status),
    check(
      "vendor_users_role_valid",
      sql`${table.role} IN ('owner', 'manager', 'staff')`
    ),
    check(
      "vendor_users_status_valid",
      sql`${table.status} IN ('invited', 'active', 'suspended', 'removed')`
    ),
  ]
);

// ==============================================================================
// 4. Vendor Addresses
// ==============================================================================

export const vendorAddresses = pgTable(
  "vendor_addresses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    addressType: varchar("address_type", { length: 32 }).notNull().default("registered"), // registered, warehouse, billing, pickup
    contactName: varchar("contact_name", { length: 255 }),
    phone: varchar("phone", { length: 50 }),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: varchar("city", { length: 100 }).notNull(),
    stateRegion: varchar("state_region", { length: 100 }).notNull(),
    postalCode: varchar("postal_code", { length: 20 }).notNull(),
    countryCode: varchar("country_code", { length: 10 }).notNull().default("IN"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("vendor_addr_vendor_idx").on(table.vendorId),
    index("vendor_addr_type_idx").on(table.vendorId, table.addressType),
    index("vendor_addr_postal_idx").on(table.postalCode),
    check(
      "vendor_addresses_type_valid",
      sql`${table.addressType} IN ('registered', 'warehouse', 'billing', 'pickup')`
    ),
  ]
);

// ==============================================================================
// 5. Vendor Audit Logs (Immutable Audit Trail for Vendor Actions)
// ==============================================================================

export const vendorAuditLogs = pgTable(
  "vendor_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "set null" }),
    actorUserId: uuid("actor_user_id")
      .references(() => users.id, { onDelete: "set null" }),
    actorType: varchar("actor_type", { length: 32 }).notNull().default("vendor_user"), // admin, vendor_user, system
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 100 }).notNull(),
    entityId: varchar("entity_id", { length: 255 }).notNull(),
    metadata: jsonb("metadata").default({}),
    requestId: varchar("request_id", { length: 100 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("vendor_audit_vendor_created_idx").on(table.vendorId, table.createdAt),
    index("vendor_audit_actor_created_idx").on(table.actorUserId, table.createdAt),
    index("vendor_audit_entity_idx").on(table.entityType, table.entityId),
    check(
      "vendor_audit_actor_type_valid",
      sql`${table.actorType} IN ('admin', 'vendor_user', 'system')`
    ),
  ]
);

// ==============================================================================
// 6. Vendor Documents (Restricted Business & Tax Verification Records)
// ==============================================================================

export const vendorDocuments = pgTable(
  "vendor_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .references(() => vendors.id, { onDelete: "cascade" })
      .notNull(),
    documentType: varchar("document_type", { length: 64 }).notNull(),
    documentLabel: varchar("document_label", { length: 255 }).notNull(),
    documentNumberMasked: varchar("document_number_masked", { length: 100 }),
    storageKey: varchar("storage_key", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }),
    fileSizeBytes: integer("file_size_bytes"),
    verificationStatus: varchar("verification_status", { length: 32 }).notNull().default("pending"),
    reviewNotes: text("review_notes"),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("vendor_doc_vendor_idx").on(table.vendorId),
    index("vendor_doc_status_idx").on(table.verificationStatus),
    index("vendor_doc_type_idx").on(table.vendorId, table.documentType),
    check(
      "vendor_documents_type_valid",
      sql`${table.documentType} IN ('gst_certificate', 'pan_card', 'business_registration', 'trade_license', 'cancelled_cheque', 'other')`
    ),
    check(
      "vendor_documents_status_valid",
      sql`${table.verificationStatus} IN ('pending', 'verified', 'rejected')`
    ),
  ]
);

// ==============================================================================
// Relations & Inferred Types
// ==============================================================================

export const vendorsRelations = relations(vendors, ({ one, many }) => ({
  approver: one(users, {
    fields: [vendors.approvedBy],
    references: [users.id],
  }),
  capabilities: many(vendorCapabilities),
  memberships: many(vendorUsers),
  addresses: many(vendorAddresses),
  documents: many(vendorDocuments),
  auditLogs: many(vendorAuditLogs),
}));

export const vendorCapabilitiesRelations = relations(vendorCapabilities, ({ one }) => ({
  vendor: one(vendors, {
    fields: [vendorCapabilities.vendorId],
    references: [vendors.id],
  }),
  granter: one(users, {
    fields: [vendorCapabilities.grantedBy],
    references: [users.id],
  }),
}));

export const vendorUsersRelations = relations(vendorUsers, ({ one }) => ({
  vendor: one(vendors, {
    fields: [vendorUsers.vendorId],
    references: [vendors.id],
  }),
  user: one(users, {
    fields: [vendorUsers.userId],
    references: [users.id],
  }),
  inviter: one(users, {
    fields: [vendorUsers.invitedBy],
    references: [users.id],
  }),
}));

export const vendorAddressesRelations = relations(vendorAddresses, ({ one }) => ({
  vendor: one(vendors, {
    fields: [vendorAddresses.vendorId],
    references: [vendors.id],
  }),
}));

export const vendorAuditLogsRelations = relations(vendorAuditLogs, ({ one }) => ({
  vendor: one(vendors, {
    fields: [vendorAuditLogs.vendorId],
    references: [vendors.id],
  }),
  actor: one(users, {
    fields: [vendorAuditLogs.actorUserId],
    references: [users.id],
  }),
}));

export const vendorDocumentsRelations = relations(vendorDocuments, ({ one }) => ({
  vendor: one(vendors, {
    fields: [vendorDocuments.vendorId],
    references: [vendors.id],
  }),
  uploader: one(users, {
    fields: [vendorDocuments.uploadedBy],
    references: [users.id],
  }),
  reviewer: one(users, {
    fields: [vendorDocuments.reviewedBy],
    references: [users.id],
  }),
}));

export type Vendor = InferSelectModel<typeof vendors>;
export type NewVendor = InferInsertModel<typeof vendors>;
export type VendorCapabilityRecord = InferSelectModel<typeof vendorCapabilities>;
export type NewVendorCapabilityRecord = InferInsertModel<typeof vendorCapabilities>;
export type VendorUserRecord = InferSelectModel<typeof vendorUsers>;
export type NewVendorUserRecord = InferInsertModel<typeof vendorUsers>;
export type VendorAddress = InferSelectModel<typeof vendorAddresses>;
export type NewVendorAddress = InferInsertModel<typeof vendorAddresses>;
export type VendorAuditLog = InferSelectModel<typeof vendorAuditLogs>;
export type NewVendorAuditLog = InferInsertModel<typeof vendorAuditLogs>;
export type VendorDocument = InferSelectModel<typeof vendorDocuments>;
export type NewVendorDocument = InferInsertModel<typeof vendorDocuments>;
