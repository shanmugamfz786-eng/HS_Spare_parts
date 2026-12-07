import "server-only";
import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  vendors,
  vendorCapabilities,
  vendorUsers,
  vendorAddresses,
  vendorDocuments,
  vendorAuditLogs,
  type VendorCapability,
  type VendorCapabilityStatus,
  type VendorStatus,
  type VendorAddressType,
  type VendorDocumentType,
  type VendorDocumentStatus,
} from "@/lib/db/schema/vendors";
import { users } from "@/lib/db/schema/auth";
import { hashPassword } from "@/lib/security";
import {
  getInMemoryVendors,
  getInMemoryVendorById,
  findInMemoryVendorByEmailOrPhone,
  addInMemoryVendor,
} from "@/server/catalogue/demo-state";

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
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess } from "./auth";
import { recordVendorAudit } from "./audit";
import { isValidVendorDocumentAssetPublicId } from "@/lib/cloudinary-shared";
import {
  createVendorInputSchema,
  generateVendorCode,
  isValidVendorStatusTransition,
  listVendorsQuerySchema,
  reviewVendorDocumentSchema,
  slugifyVendorName,
  transitionVendorStatusSchema,
  updateVendorInputSchema,
  vendorAddressInputSchema,
  vendorDocumentInputSchema,
  type CreateVendorInput,
  type ListVendorsQuery,
  type ReviewVendorDocumentInput,
  type TransitionVendorStatusInput,
  type UpdateVendorInput,
  type VendorAddressInput,
  type VendorDocumentInput,
} from "./schemas";

export interface AdminVendorListItemDTO {
  id: string;
  vendorCode: string | null;
  businessName: string;
  slug: string;
  contactPerson: string | null;
  businessEmail: string;
  businessPhone: string | null;
  taxIdentifier: string | null;
  status: VendorStatus;
  capabilities: Array<{ capability: VendorCapability; status: VendorCapabilityStatus }>;
  createdAt: string;
  approvedAt: string | null;
}

export interface AdminVendorDetailDTO extends AdminVendorListItemDTO {
  adminNotes: string | null;
  rejectionReason: string | null;
  addresses: Array<{
    id: string;
    addressType: VendorAddressType;
    contactName: string | null;
    phone: string | null;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    stateRegion: string;
    postalCode: string;
    countryCode: string;
    isDefault: boolean;
  }>;
  documents: Array<{
    id: string;
    documentType: VendorDocumentType;
    documentLabel: string;
    documentNumberMasked: string | null;
    storageKey: string;
    mimeType: string | null;
    fileSizeBytes: number | null;
    verificationStatus: VendorDocumentStatus;
    reviewNotes: string | null;
    createdAt: string;
    reviewedAt: string | null;
  }>;
  auditLogs: Array<{
    id: string;
    actorType: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
}

async function requireVendorAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

export async function listAdminVendors(
  rawQuery?: Partial<ListVendorsQuery>,
  userOverride?: SafeUser | null
): Promise<{
  items: AdminVendorListItemDTO[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  await requireVendorAdmin(userOverride);
  const query = listVendorsQuerySchema.parse(rawQuery ?? {});

  const listFromDevMemory = () => {
    let mem = getInMemoryVendors();
    if (query.status !== "all") {
      mem = mem.filter((v) => v.status === query.status);
    }
    if (query.search.trim()) {
      const q = query.search.trim().toLowerCase();
      mem = mem.filter(
        (v) =>
          v.businessName.toLowerCase().includes(q) ||
          v.businessEmail.toLowerCase().includes(q) ||
          v.vendorCode.toLowerCase().includes(q) ||
          (v.contactPerson && v.contactPerson.toLowerCase().includes(q))
      );
    }
    if (query.capability !== "all") {
      mem = mem.filter((v) =>
        v.capabilities.some((c) => c.capability === query.capability && c.status !== "inactive")
      );
    }
    const items: AdminVendorListItemDTO[] = mem.map((v) => ({
      id: v.id,
      vendorCode: v.vendorCode,
      businessName: v.businessName,
      slug: v.slug,
      contactPerson: v.contactPerson,
      businessEmail: v.businessEmail,
      businessPhone: v.businessPhone,
      taxIdentifier: v.taxIdentifier,
      status: v.status as VendorStatus,
      capabilities: v.capabilities.map((c) => ({
        capability: c.capability as VendorCapability,
        status: c.status as VendorCapabilityStatus,
      })),
      createdAt: v.createdAt,
      approvedAt: v.approvedAt,
    }));
    return {
      items,
      totalCount: items.length,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(items.length / query.pageSize)),
    };
  };

  const db = getDb();
  if (!db) {
    return process.env.NODE_ENV === "development"
      ? listFromDevMemory()
      : {
          items: [],
          totalCount: 0,
          page: query.page,
          pageSize: query.pageSize,
          totalPages: 0,
        };
  }

  try {

  const conditions = [];

  if (query.status !== "all") {
    conditions.push(eq(vendors.status, query.status));
  }

  if (query.search.trim()) {
    const term = `%${query.search.trim()}%`;
    conditions.push(
      or(
        ilike(vendors.businessName, term),
        ilike(vendors.businessEmail, term),
        ilike(vendors.vendorCode, term),
        ilike(vendors.contactPerson, term)
      )
    );
  }

  if (query.capability !== "all") {
    conditions.push(
      sql`${vendors.id} IN (
        SELECT vendor_id FROM ${vendorCapabilities}
        WHERE capability = ${query.capability} AND status != 'inactive'
      )`
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const [countRows, vendorRows] = await Promise.all([
    db.select({ total: count() }).from(vendors).where(whereClause),
    db
      .select()
      .from(vendors)
      .where(whereClause)
      .orderBy(desc(vendors.createdAt))
      .limit(query.pageSize)
      .offset(offset),
  ]);

  const totalCount = Number(countRows[0]?.total ?? 0);
  const vendorIds = vendorRows.map((v) => v.id);

  const capRows =
    vendorIds.length > 0
      ? await db
          .select()
          .from(vendorCapabilities)
          .where(inArray(vendorCapabilities.vendorId, vendorIds))
      : [];

  const capMap = new Map<string, Array<{ capability: VendorCapability; status: VendorCapabilityStatus }>>();
  for (const c of capRows) {
    const arr = capMap.get(c.vendorId) ?? [];
    arr.push({
      capability: c.capability as VendorCapability,
      status: c.status as VendorCapabilityStatus,
    });
    capMap.set(c.vendorId, arr);
  }

  const items: AdminVendorListItemDTO[] = vendorRows.map((v) => ({
    id: v.id,
    vendorCode: v.vendorCode,
    businessName: v.businessName,
    slug: v.slug,
    contactPerson: v.contactPerson,
    businessEmail: v.businessEmail,
    businessPhone: v.businessPhone,
    taxIdentifier: v.taxIdentifier,
    status: v.status as VendorStatus,
    capabilities: capMap.get(v.id) ?? [],
    createdAt: v.createdAt.toISOString(),
    approvedAt: v.approvedAt ? v.approvedAt.toISOString() : null,
  }));

  return {
    items,
    totalCount,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / query.pageSize)),
  };
  } catch (err) {
    if (process.env.NODE_ENV === "development" && isDbConnectionError(err)) {
      return listFromDevMemory();
    }
    throw err;
  }
}

export async function getAdminVendorDetail(
  vendorId: string,
  userOverride?: SafeUser | null
): Promise<AdminVendorDetailDTO | null> {
  await requireVendorAdmin(userOverride);

  if (vendorId.startsWith("demo-vendor-")) {
    const mem = getInMemoryVendorById(vendorId);
    if (!mem) return null;
    return {
      id: mem.id,
      vendorCode: mem.vendorCode,
      businessName: mem.businessName,
      slug: mem.slug,
      contactPerson: mem.contactPerson,
      businessEmail: mem.businessEmail,
      businessPhone: mem.businessPhone,
      taxIdentifier: mem.taxIdentifier,
      status: mem.status as VendorStatus,
      adminNotes: null,
      rejectionReason: null,
      capabilities: mem.capabilities.map((c) => ({
        capability: c.capability as VendorCapability,
        status: c.status as VendorCapabilityStatus,
      })),
      addresses: [],
      documents: [],
      auditLogs: [],
      createdAt: mem.createdAt,
      approvedAt: mem.approvedAt,
    };
  }

  const db = getDb();
  if (!db) return null;

  const [vendor] = await db
    .select()
    .from(vendors)
    .where(eq(vendors.id, vendorId))
    .limit(1);

  if (!vendor) return null;

  const [caps, addrs, docs, logs] = await Promise.all([
    db.select().from(vendorCapabilities).where(eq(vendorCapabilities.vendorId, vendorId)),
    db.select().from(vendorAddresses).where(eq(vendorAddresses.vendorId, vendorId)),
    db
      .select()
      .from(vendorDocuments)
      .where(eq(vendorDocuments.vendorId, vendorId))
      .orderBy(desc(vendorDocuments.createdAt)),
    db
      .select()
      .from(vendorAuditLogs)
      .where(eq(vendorAuditLogs.vendorId, vendorId))
      .orderBy(desc(vendorAuditLogs.createdAt))
      .limit(30),
  ]);

  return {
    id: vendor.id,
    vendorCode: vendor.vendorCode,
    businessName: vendor.businessName,
    slug: vendor.slug,
    contactPerson: vendor.contactPerson,
    businessEmail: vendor.businessEmail,
    businessPhone: vendor.businessPhone,
    taxIdentifier: vendor.taxIdentifier,
    status: vendor.status as VendorStatus,
    adminNotes: vendor.adminNotes,
    rejectionReason: vendor.rejectionReason,
    capabilities: caps.map((c) => ({
      capability: c.capability as VendorCapability,
      status: c.status as VendorCapabilityStatus,
    })),
    addresses: addrs.map((a) => ({
      id: a.id,
      addressType: a.addressType as VendorAddressType,
      contactName: a.contactName,
      phone: a.phone,
      addressLine1: a.addressLine1,
      addressLine2: a.addressLine2,
      city: a.city,
      stateRegion: a.stateRegion,
      postalCode: a.postalCode,
      countryCode: a.countryCode,
      isDefault: a.isDefault,
    })),
    documents: docs.map((d) => ({
      id: d.id,
      documentType: d.documentType as VendorDocumentType,
      documentLabel: d.documentLabel,
      documentNumberMasked: d.documentNumberMasked,
      storageKey: d.storageKey,
      mimeType: d.mimeType,
      fileSizeBytes: d.fileSizeBytes,
      verificationStatus: d.verificationStatus as VendorDocumentStatus,
      reviewNotes: d.reviewNotes,
      createdAt: d.createdAt.toISOString(),
      reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
    })),
    auditLogs: logs.map((l) => ({
      id: l.id,
      actorType: l.actorType,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      metadata: (l.metadata || {}) as Record<string, unknown>,
      createdAt: l.createdAt.toISOString(),
    })),
    createdAt: vendor.createdAt.toISOString(),
    approvedAt: vendor.approvedAt ? vendor.approvedAt.toISOString() : null,
  };
}

export async function createAdminVendor(
  rawInput: CreateVendorInput,
  userOverride?: SafeUser | null
): Promise<AdminVendorListItemDTO> {
  const adminUser = await requireVendorAdmin(userOverride);
  const input = createVendorInputSchema.parse(rawInput);

  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_UNAVAILABLE: Database connection is not configured.");
  }

  const normalizedEmail = input.businessEmail.trim().toLowerCase();
  const resolvedSlug = slugifyVendorName(input.slug || input.businessName);
  if (!resolvedSlug) {
    throw new Error("INVALID_SLUG: Could not derive a valid vendor slug.");
  }

  const hasPortalPassword = Boolean(input.password && input.password.trim().length >= 6);
  const initialVendorStatus: VendorStatus = hasPortalPassword ? "active" : "pending_review";
  const initialCapStatus: VendorCapabilityStatus = hasPortalPassword ? "active" : "pending";
  const passwordHashToSave = hasPortalPassword ? await hashPassword(input.password!.trim()) : null;

  const createInDevMemory = (): AdminVendorListItemDTO => {
    const existingMem = findInMemoryVendorByEmailOrPhone(normalizedEmail);
    if (existingMem) {
      throw new Error(
        "DUPLICATE_VENDOR: A vendor with this business email or slug already exists."
      );
    }
    const uniqueCaps = Array.from(new Set(input.capabilities));
    const nowIso = new Date().toISOString();
    const vendorId = `demo-vendor-${Date.now()}`;
    const userId = `demo-vendor-user-${Date.now()}`;
    const vendorCode = generateVendorCode(input.businessName);
    addInMemoryVendor({
      id: vendorId,
      userId,
      vendorCode,
      businessName: input.businessName.trim(),
      slug: resolvedSlug,
      contactPerson: input.contactPerson?.trim() || null,
      businessEmail: normalizedEmail,
      businessPhone: input.businessPhone?.trim() || null,
      taxIdentifier: input.taxIdentifier?.trim() || null,
      status: initialVendorStatus,
      capabilities: uniqueCaps.map((c) => ({ capability: c, status: initialCapStatus })),
      passwordHash: passwordHashToSave,
      createdAt: nowIso,
      approvedAt: hasPortalPassword ? nowIso : null,
    });
    return {
      id: vendorId,
      vendorCode,
      businessName: input.businessName.trim(),
      slug: resolvedSlug,
      contactPerson: input.contactPerson?.trim() || null,
      businessEmail: normalizedEmail,
      businessPhone: input.businessPhone?.trim() || null,
      taxIdentifier: input.taxIdentifier?.trim() || null,
      status: initialVendorStatus,
      capabilities: uniqueCaps.map((c) => ({ capability: c, status: initialCapStatus })),
      createdAt: nowIso,
      approvedAt: hasPortalPassword ? nowIso : null,
    };
  };

  try {
    // Auto-create vendor tables if missing in production DB
    const regCheck = await (db as unknown as { execute: (q: unknown) => Promise<{ rows: Array<{ reg: string | null }> }> }).execute(
      sql`SELECT to_regclass('public.vendors') AS reg`
    );
    if (!regCheck.rows[0]?.reg) {
      await (db as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(sql`
        CREATE TABLE IF NOT EXISTS "vendors" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "vendor_code" varchar(50) UNIQUE,
          "business_name" varchar(255) NOT NULL,
          "slug" varchar(255) NOT NULL UNIQUE,
          "contact_person" varchar(255),
          "business_email" varchar(255) NOT NULL,
          "business_phone" varchar(50),
          "tax_identifier" varchar(100),
          "status" varchar(32) DEFAULT 'pending_review' NOT NULL,
          "admin_notes" text,
          "rejection_reason" text,
          "approved_at" timestamp with time zone,
          "approved_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL
        );
        CREATE TABLE IF NOT EXISTS "vendor_capabilities" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE,
          "capability" varchar(50) NOT NULL,
          "status" varchar(32) DEFAULT 'pending' NOT NULL,
          "granted_at" timestamp with time zone,
          "granted_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
          UNIQUE("vendor_id", "capability")
        );
        CREATE TABLE IF NOT EXISTS "vendor_users" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "vendor_id" uuid NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "role" varchar(50) DEFAULT 'owner' NOT NULL,
          "status" varchar(32) DEFAULT 'active' NOT NULL,
          "invited_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
          "is_primary" boolean DEFAULT false NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
          UNIQUE("vendor_id", "user_id")
        );
      `);
    }
    await (db as unknown as { execute: (q: unknown) => Promise<unknown> }).execute(sql`
      ALTER TABLE "vendor_users" ADD COLUMN IF NOT EXISTS "invited_by" uuid REFERENCES "users"("id") ON DELETE SET NULL;
      ALTER TABLE "vendor_users" ADD COLUMN IF NOT EXISTS "is_primary" boolean DEFAULT false NOT NULL;
    `);

    // Prevent accidental duplicate vendors by email or slug
    const existing = await db
      .select({ id: vendors.id, businessEmail: vendors.businessEmail, slug: vendors.slug })
      .from(vendors)
      .where(or(sql`LOWER(${vendors.businessEmail}) = ${normalizedEmail}`, eq(vendors.slug, resolvedSlug)))
      .limit(1);

    if (existing.length > 0) {
      throw new Error(
        "DUPLICATE_VENDOR: A vendor with this business email or slug already exists."
      );
    }

  const created = await db.transaction(async (tx) => {
    const [vendor] = await tx
      .insert(vendors)
      .values({
        businessName: input.businessName.trim(),
        slug: resolvedSlug,
        contactPerson: input.contactPerson?.trim() || null,
        businessEmail: normalizedEmail,
        businessPhone: input.businessPhone?.trim() || null,
        taxIdentifier: input.taxIdentifier?.trim() || null,
        status: initialVendorStatus,
        adminNotes: input.adminNotes?.trim() || null,
      })
      .returning();

    if (!vendor) {
      throw new Error("Failed to create vendor.");
    }

    const uniqueCaps = Array.from(new Set(input.capabilities));
    await tx.insert(vendorCapabilities).values(
      uniqueCaps.map((cap) => ({
        vendorId: vendor.id,
        capability: cap,
        status: initialCapStatus,
      }))
    );

    if (passwordHashToSave) {
      const [existingUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.emailNormalized, normalizedEmail))
        .limit(1);

      let portalUserId = existingUser?.id;
      if (portalUserId) {
        await tx
          .update(users)
          .set({ passwordHash: passwordHashToSave, status: "active" })
          .where(eq(users.id, portalUserId));
      } else {
        const [newUser] = await tx
          .insert(users)
          .values({
            emailNormalized: normalizedEmail,
            name: input.contactPerson?.trim() || input.businessName.trim(),
            phone: input.businessPhone?.trim() || null,
            passwordHash: passwordHashToSave,
            status: "active",
          })
          .returning({ id: users.id });
        portalUserId = newUser?.id;
      }

      if (portalUserId) {
        await tx.insert(vendorUsers).values({
          vendorId: vendor.id,
          userId: portalUserId,
          role: "owner",
          status: "active",
        });
      }
    }

    if (input.initialAddress) {
      await tx.insert(vendorAddresses).values({
        vendorId: vendor.id,
        addressType: input.initialAddress.addressType,
        contactName: input.initialAddress.contactName?.trim() || null,
        phone: input.initialAddress.phone?.trim() || null,
        addressLine1: input.initialAddress.addressLine1.trim(),
        addressLine2: input.initialAddress.addressLine2?.trim() || null,
        city: input.initialAddress.city.trim(),
        stateRegion: input.initialAddress.stateRegion.trim(),
        postalCode: input.initialAddress.postalCode.trim(),
        countryCode: input.initialAddress.countryCode.trim(),
        isDefault: true,
      });
    }

    await recordVendorAudit(
      {
        vendorId: vendor.id,
        actorUserId: adminUser.id,
        actorType: "admin",
        action: "vendor:create",
        entityType: "vendor",
        entityId: vendor.id,
        metadata: {
          businessName: vendor.businessName,
          capabilities: uniqueCaps,
          status: vendor.status,
        },
      },
      tx
    );

    return {
      vendor,
      capabilities: uniqueCaps.map((c) => ({
        capability: c,
        status: initialCapStatus,
      })),
    };
  });

  return {
    id: created.vendor.id,
    vendorCode: created.vendor.vendorCode,
    businessName: created.vendor.businessName,
    slug: created.vendor.slug,
    contactPerson: created.vendor.contactPerson,
    businessEmail: created.vendor.businessEmail,
    businessPhone: created.vendor.businessPhone,
    taxIdentifier: created.vendor.taxIdentifier,
    status: created.vendor.status as VendorStatus,
    capabilities: created.capabilities,
    createdAt: created.vendor.createdAt.toISOString(),
    approvedAt: null,
  };
  } catch (err) {
    if (process.env.NODE_ENV === "development" && isDbConnectionError(err)) {
      console.warn("[AdminVendors] DB unreachable on create, using dev in-memory fallback:", err instanceof Error ? err.message : err);
      return createInDevMemory();
    }
    throw err;
  }
}

export async function deleteAdminVendor(
  vendorId: string,
  userOverride?: SafeUser | null
): Promise<void> {
  await requireVendorAdmin(userOverride);

  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_UNAVAILABLE: Database connection is not configured.");
  }

  await db.transaction(async (tx) => {
    await tx.delete(vendorCapabilities).where(eq(vendorCapabilities.vendorId, vendorId));
    await tx.delete(vendorUsers).where(eq(vendorUsers.vendorId, vendorId));
    const [removed] = await tx
      .delete(vendors)
      .where(eq(vendors.id, vendorId))
      .returning({ id: vendors.id });
    if (!removed) {
      throw new Error("Vendor not found or already deleted.");
    }
  });
}

export async function updateAdminVendor(
  rawInput: UpdateVendorInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const adminUser = await requireVendorAdmin(userOverride);
  const input = updateVendorInputSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const normalizedEmail = input.businessEmail.trim().toLowerCase();

  const [existing] = await db
    .select()
    .from(vendors)
    .where(eq(vendors.id, input.id))
    .limit(1);

  if (!existing) throw new Error("NOT_FOUND: Vendor not found.");

  const dupEmail = await db
    .select({ id: vendors.id })
    .from(vendors)
    .where(and(sql`LOWER(${vendors.businessEmail}) = ${normalizedEmail}`, sql`${vendors.id} != ${input.id}`))
    .limit(1);

  if (dupEmail.length > 0) {
    throw new Error("DUPLICATE_VENDOR: Another vendor already uses this business email.");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(vendors)
      .set({
        businessName: input.businessName.trim(),
        contactPerson: input.contactPerson?.trim() || null,
        businessEmail: normalizedEmail,
        businessPhone: input.businessPhone?.trim() || null,
        taxIdentifier: input.taxIdentifier?.trim() || null,
        adminNotes: input.adminNotes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(vendors.id, input.id));

    const existingCaps = await tx
      .select()
      .from(vendorCapabilities)
      .where(eq(vendorCapabilities.vendorId, input.id));

    const selectedSet = new Set(input.capabilities);
    const capStatusForVendor = existing.status === "active" ? "active" : "pending";

    for (const cap of ["supplier", "marketplace_seller"] as const) {
      const found = existingCaps.find((c) => c.capability === cap);
      if (selectedSet.has(cap)) {
        if (found) {
          await tx
            .update(vendorCapabilities)
            .set({
              status: capStatusForVendor,
              grantedAt: capStatusForVendor === "active" ? found.grantedAt ?? new Date() : found.grantedAt,
              grantedBy: capStatusForVendor === "active" ? found.grantedBy ?? adminUser.id : found.grantedBy,
              updatedAt: new Date(),
            })
            .where(eq(vendorCapabilities.id, found.id));
        } else {
          await tx.insert(vendorCapabilities).values({
            vendorId: input.id,
            capability: cap,
            status: capStatusForVendor,
            grantedAt: capStatusForVendor === "active" ? new Date() : null,
            grantedBy: capStatusForVendor === "active" ? adminUser.id : null,
          });
        }
      } else if (found && found.status !== "inactive") {
        await tx
          .update(vendorCapabilities)
          .set({ status: "inactive", updatedAt: new Date() })
          .where(eq(vendorCapabilities.id, found.id));
      }
    }

    await recordVendorAudit(
      {
        vendorId: input.id,
        actorUserId: adminUser.id,
        actorType: "admin",
        action: "vendor:update",
        entityType: "vendor",
        entityId: input.id,
        metadata: {
          businessName: input.businessName.trim(),
          capabilities: input.capabilities,
        },
      },
      tx
    );
  });
}

export async function transitionAdminVendorStatus(
  rawInput: TransitionVendorStatusInput,
  userOverride?: SafeUser | null
): Promise<{ status: VendorStatus; vendorCode: string | null }> {
  const adminUser = await requireVendorAdmin(userOverride);
  const input = transitionVendorStatusSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const [existing] = await db
    .select()
    .from(vendors)
    .where(eq(vendors.id, input.vendorId))
    .limit(1);

  if (!existing) throw new Error("NOT_FOUND: Vendor not found.");

  const currentStatus = existing.status as VendorStatus;
  if (!isValidVendorStatusTransition(currentStatus, input.targetStatus)) {
    throw new Error(
      `INVALID_TRANSITION: Cannot transition vendor from '${currentStatus}' to '${input.targetStatus}'.`
    );
  }

  const nextCode =
    input.targetStatus === "active" && !existing.vendorCode
      ? generateVendorCode(existing.businessName, existing.id)
      : existing.vendorCode;

  await db.transaction(async (tx) => {
    await tx
      .update(vendors)
      .set({
        status: input.targetStatus,
        vendorCode: nextCode,
        approvedAt: input.targetStatus === "active" ? existing.approvedAt ?? new Date() : existing.approvedAt,
        approvedBy: input.targetStatus === "active" ? existing.approvedBy ?? adminUser.id : existing.approvedBy,
        rejectionReason:
          input.targetStatus === "rejected"
            ? input.reason?.trim() || "Rejected during administrative review"
            : input.targetStatus === "active"
            ? null
            : existing.rejectionReason,
        updatedAt: new Date(),
      })
      .where(eq(vendors.id, input.vendorId));

    if (input.targetStatus === "active") {
      // Activate pending capabilities upon vendor approval
      await tx
        .update(vendorCapabilities)
        .set({
          status: "active",
          grantedAt: new Date(),
          grantedBy: adminUser.id,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(vendorCapabilities.vendorId, input.vendorId),
            eq(vendorCapabilities.status, "pending")
          )
        );
    }

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: adminUser.id,
        actorType: "admin",
        action: `vendor:status:${input.targetStatus}`,
        entityType: "vendor",
        entityId: input.vendorId,
        metadata: {
          fromStatus: currentStatus,
          toStatus: input.targetStatus,
          reason: input.reason?.trim() || null,
        },
      },
      tx
    );
  });

  return { status: input.targetStatus, vendorCode: nextCode };
}

export async function upsertAdminVendorAddress(
  rawInput: VendorAddressInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const adminUser = await requireVendorAdmin(userOverride);
  const input = vendorAddressInputSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    if (input.isDefault) {
      await tx
        .update(vendorAddresses)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(vendorAddresses.vendorId, input.vendorId));
    }

    if (input.id) {
      await tx
        .update(vendorAddresses)
        .set({
          addressType: input.addressType,
          contactName: input.contactName?.trim() || null,
          phone: input.phone?.trim() || null,
          addressLine1: input.addressLine1.trim(),
          addressLine2: input.addressLine2?.trim() || null,
          city: input.city.trim(),
          stateRegion: input.stateRegion.trim(),
          postalCode: input.postalCode.trim(),
          countryCode: input.countryCode.trim(),
          isDefault: input.isDefault,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(vendorAddresses.id, input.id),
            eq(vendorAddresses.vendorId, input.vendorId)
          )
        );
    } else {
      await tx.insert(vendorAddresses).values({
        vendorId: input.vendorId,
        addressType: input.addressType,
        contactName: input.contactName?.trim() || null,
        phone: input.phone?.trim() || null,
        addressLine1: input.addressLine1.trim(),
        addressLine2: input.addressLine2?.trim() || null,
        city: input.city.trim(),
        stateRegion: input.stateRegion.trim(),
        postalCode: input.postalCode.trim(),
        countryCode: input.countryCode.trim(),
        isDefault: input.isDefault,
      });
    }

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: adminUser.id,
        actorType: "admin",
        action: input.id ? "vendor:address:update" : "vendor:address:create",
        entityType: "vendor_address",
        entityId: input.id || input.vendorId,
        metadata: {
          addressType: input.addressType,
          city: input.city,
          postalCode: input.postalCode,
        },
      },
      tx
    );
  });
}

export async function addAdminVendorDocument(
  rawInput: VendorDocumentInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const adminUser = await requireVendorAdmin(userOverride);
  const input = vendorDocumentInputSchema.parse(rawInput);

  if (!isValidVendorDocumentAssetPublicId(input.storageKey)) {
    throw new Error(
      "INVALID_STORAGE_KEY: Restricted vendor documents must reside in the private vendor-documents folder."
    );
  }

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(vendorDocuments)
      .values({
        vendorId: input.vendorId,
        documentType: input.documentType,
        documentLabel: input.documentLabel.trim(),
        documentNumberMasked: input.documentNumberMasked?.trim() || null,
        storageKey: input.storageKey.trim(),
        mimeType: input.mimeType?.trim() || null,
        fileSizeBytes: input.fileSizeBytes ?? null,
        verificationStatus: "pending",
        uploadedBy: adminUser.id,
      })
      .returning();

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: adminUser.id,
        actorType: "admin",
        action: "vendor:document:upload",
        entityType: "vendor_document",
        entityId: doc?.id || input.vendorId,
        metadata: {
          documentType: input.documentType,
          documentLabel: input.documentLabel.trim(),
        },
      },
      tx
    );
  });
}

export async function reviewAdminVendorDocument(
  rawInput: ReviewVendorDocumentInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const adminUser = await requireVendorAdmin(userOverride);
  const input = reviewVendorDocumentSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(vendorDocuments)
      .set({
        verificationStatus: input.verificationStatus,
        reviewNotes: input.reviewNotes?.trim() || null,
        reviewedBy: adminUser.id,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(vendorDocuments.id, input.documentId),
          eq(vendorDocuments.vendorId, input.vendorId)
        )
      )
      .returning({ id: vendorDocuments.id });

    if (updated.length === 0) {
      throw new Error("NOT_FOUND: Vendor document not found.");
    }

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: adminUser.id,
        actorType: "admin",
        action: `vendor:document:${input.verificationStatus}`,
        entityType: "vendor_document",
        entityId: input.documentId,
        metadata: {
          verificationStatus: input.verificationStatus,
        },
      },
      tx
    );
  });
}
