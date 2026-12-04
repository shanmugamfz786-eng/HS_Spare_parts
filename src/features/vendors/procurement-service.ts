import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema/catalogue";
import { vendors, vendorCapabilities } from "@/lib/db/schema/vendors";
import {
  purchaseOrders,
  purchaseOrderItems,
  purchaseOrderEvents,
  type PurchaseOrderStatus,
} from "@/lib/db/schema/procurement";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess, assertVendorAccess } from "./auth";
import { VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { recordVendorAudit } from "./audit";
import { isValidVendorDocumentAssetPublicId } from "@/lib/cloudinary-shared";
import {
  captureSupplierInvoiceSchema,
  createPurchaseOrderSchema,
  generatePurchaseOrderNumber,
  isValidPurchaseOrderStatusTransition,
  transitionPurchaseOrderSchema,
  type CaptureSupplierInvoiceInput,
  type CreatePurchaseOrderInput,
  type TransitionPurchaseOrderInput,
} from "./procurement-schemas";

export interface PurchaseOrderListItemDTO {
  id: string;
  poNumber: string;
  vendorId: string;
  vendorName: string;
  status: PurchaseOrderStatus;
  totalMinor: number;
  supplierInvoiceNumber: string | null;
  createdAt: string;
  issuedAt: string | null;
}

export interface PurchaseOrderDetailDTO extends PurchaseOrderListItemDTO {
  subtotalMinor: number;
  taxMinor: number;
  notes: string | null;
  cancellationReason: string | null;
  expectedDeliveryDate: string | null;
  acknowledgedAt: string | null;
  items: Array<{
    id: string;
    productId: string;
    skuSnapshot: string;
    productNameSnapshot: string;
    orderedQuantity: number;
    receivedQuantity: number;
    unitCostMinor: number;
    lineTotalMinor: number;
  }>;
  events: Array<{
    id: string;
    actorType: string;
    oldStatus: string | null;
    newStatus: string;
    note: string | null;
    createdAt: string;
  }>;
}

async function requireAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

export async function listAdminPurchaseOrders(
  statusFilter = "all",
  userOverride?: SafeUser | null
): Promise<PurchaseOrderListItemDTO[]> {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) return [];

  const rows = await db
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      vendorId: purchaseOrders.vendorId,
      vendorName: vendors.businessName,
      status: purchaseOrders.status,
      totalMinor: purchaseOrders.totalMinor,
      supplierInvoiceNumber: purchaseOrders.supplierInvoiceNumber,
      createdAt: purchaseOrders.createdAt,
      issuedAt: purchaseOrders.issuedAt,
    })
    .from(purchaseOrders)
    .innerJoin(vendors, eq(purchaseOrders.vendorId, vendors.id))
    .where(statusFilter !== "all" ? eq(purchaseOrders.status, statusFilter) : undefined)
    .orderBy(desc(purchaseOrders.createdAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.id,
    poNumber: r.poNumber,
    vendorId: r.vendorId,
    vendorName: r.vendorName,
    status: r.status as PurchaseOrderStatus,
    totalMinor: r.totalMinor,
    supplierInvoiceNumber: r.supplierInvoiceNumber,
    createdAt: r.createdAt.toISOString(),
    issuedAt: r.issuedAt ? r.issuedAt.toISOString() : null,
  }));
}

export async function getAdminPurchaseOrderDetail(
  poId: string,
  userOverride?: SafeUser | null
): Promise<PurchaseOrderDetailDTO | null> {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) return null;

  const [po] = await db
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      vendorId: purchaseOrders.vendorId,
      vendorName: vendors.businessName,
      status: purchaseOrders.status,
      subtotalMinor: purchaseOrders.subtotalMinor,
      taxMinor: purchaseOrders.taxMinor,
      totalMinor: purchaseOrders.totalMinor,
      supplierInvoiceNumber: purchaseOrders.supplierInvoiceNumber,
      notes: purchaseOrders.notes,
      cancellationReason: purchaseOrders.cancellationReason,
      expectedDeliveryDate: purchaseOrders.expectedDeliveryDate,
      createdAt: purchaseOrders.createdAt,
      issuedAt: purchaseOrders.issuedAt,
      acknowledgedAt: purchaseOrders.acknowledgedAt,
    })
    .from(purchaseOrders)
    .innerJoin(vendors, eq(purchaseOrders.vendorId, vendors.id))
    .where(eq(purchaseOrders.id, poId))
    .limit(1);

  if (!po) return null;

  const [items, events] = await Promise.all([
    db.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, po.id)),
    db
      .select()
      .from(purchaseOrderEvents)
      .where(eq(purchaseOrderEvents.purchaseOrderId, po.id))
      .orderBy(desc(purchaseOrderEvents.createdAt)),
  ]);

  return {
    id: po.id,
    poNumber: po.poNumber,
    vendorId: po.vendorId,
    vendorName: po.vendorName,
    status: po.status as PurchaseOrderStatus,
    subtotalMinor: po.subtotalMinor,
    taxMinor: po.taxMinor,
    totalMinor: po.totalMinor,
    supplierInvoiceNumber: po.supplierInvoiceNumber,
    notes: po.notes,
    cancellationReason: po.cancellationReason,
    expectedDeliveryDate: po.expectedDeliveryDate ? po.expectedDeliveryDate.toISOString() : null,
    createdAt: po.createdAt.toISOString(),
    issuedAt: po.issuedAt ? po.issuedAt.toISOString() : null,
    acknowledgedAt: po.acknowledgedAt ? po.acknowledgedAt.toISOString() : null,
    items: items.map((i) => ({
      id: i.id,
      productId: i.productId,
      skuSnapshot: i.skuSnapshot,
      productNameSnapshot: i.productNameSnapshot,
      orderedQuantity: i.orderedQuantity,
      receivedQuantity: i.receivedQuantity,
      unitCostMinor: i.unitCostMinor,
      lineTotalMinor: i.lineTotalMinor,
    })),
    events: events.map((e) => ({
      id: e.id,
      actorType: e.actorType,
      oldStatus: e.oldStatus,
      newStatus: e.newStatus,
      note: e.note,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

export async function createAdminPurchaseOrder(
  rawInput: CreatePurchaseOrderInput,
  userOverride?: SafeUser | null
): Promise<{ id: string; poNumber: string }> {
  const admin = await requireAdmin(userOverride);
  const input = createPurchaseOrderSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  // Validate vendor is active and has active supplier capability
  const [vendor] = await db
    .select({ id: vendors.id, status: vendors.status })
    .from(vendors)
    .where(eq(vendors.id, input.vendorId))
    .limit(1);

  if (!vendor || vendor.status !== "active") {
    throw new Error("INVALID_VENDOR: Purchase orders can only be created for active vendors.");
  }

  const [supplierCap] = await db
    .select({ id: vendorCapabilities.id })
    .from(vendorCapabilities)
    .where(
      and(
        eq(vendorCapabilities.vendorId, input.vendorId),
        eq(vendorCapabilities.capability, "supplier"),
        eq(vendorCapabilities.status, "active")
      )
    )
    .limit(1);

  if (!supplierCap) {
    throw new Error("INVALID_CAPABILITY: Selected vendor does not have an active supplier capability.");
  }

  const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
  const productRows = await db
    .select({ id: products.id, sku: products.sku, name: products.name })
    .from(products)
    .where(inArray(products.id, productIds));

  const productMap = new Map(productRows.map((p) => [p.id, p]));
  for (const item of input.items) {
    if (!productMap.has(item.productId)) {
      throw new Error(`NOT_FOUND: Product ${item.productId} does not exist.`);
    }
  }

  let subtotalMinor = 0;
  const resolvedItems = input.items.map((item) => {
    const prod = productMap.get(item.productId)!;
    const lineTotalMinor = item.orderedQuantity * item.unitCostMinor;
    subtotalMinor += lineTotalMinor;
    return {
      productId: item.productId,
      vendorProductId: item.vendorProductId ?? null,
      skuSnapshot: prod.sku,
      productNameSnapshot: prod.name,
      orderedQuantity: item.orderedQuantity,
      unitCostMinor: item.unitCostMinor,
      lineTotalMinor,
    };
  });

  const totalMinor = subtotalMinor + input.taxMinor;
  const poNumber = generatePurchaseOrderNumber();
  const initialStatus: PurchaseOrderStatus = input.issueImmediately ? "issued" : "draft";

  return db.transaction(async (tx) => {
    const [po] = await tx
      .insert(purchaseOrders)
      .values({
        poNumber,
        vendorId: input.vendorId,
        status: initialStatus,
        subtotalMinor,
        taxMinor: input.taxMinor,
        totalMinor,
        expectedDeliveryDate: input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null,
        notes: input.notes?.trim() || null,
        createdBy: admin.id,
        issuedAt: input.issueImmediately ? new Date() : null,
      })
      .returning();

    if (!po) throw new Error("Failed to create purchase order.");

    await tx.insert(purchaseOrderItems).values(
      resolvedItems.map((ri) => ({
        purchaseOrderId: po.id,
        ...ri,
      }))
    );

    await tx.insert(purchaseOrderEvents).values({
      purchaseOrderId: po.id,
      actorUserId: admin.id,
      actorType: "admin",
      oldStatus: null,
      newStatus: initialStatus,
      note: input.issueImmediately ? "Purchase order created and issued" : "Purchase order drafted",
    });

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: "po:create",
        entityType: "purchase_order",
        entityId: po.id,
        metadata: { poNumber, status: initialStatus, totalMinor },
      },
      tx
    );

    return { id: po.id, poNumber };
  });
}

export async function transitionAdminPurchaseOrderStatus(
  rawInput: TransitionPurchaseOrderInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = transitionPurchaseOrderSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, input.purchaseOrderId))
      .limit(1);

    if (!po) throw new Error("NOT_FOUND: Purchase order not found.");

    const oldStatus = po.status as PurchaseOrderStatus;
    if (!isValidPurchaseOrderStatusTransition(oldStatus, input.targetStatus)) {
      throw new Error(
        `INVALID_TRANSITION: Cannot move purchase order from '${oldStatus}' to '${input.targetStatus}'.`
      );
    }

    await tx
      .update(purchaseOrders)
      .set({
        status: input.targetStatus,
        issuedAt: input.targetStatus === "issued" ? new Date() : po.issuedAt,
        cancelledAt: input.targetStatus === "cancelled" ? new Date() : po.cancelledAt,
        cancellationReason:
          input.targetStatus === "cancelled"
            ? input.note?.trim() || "Cancelled by administrator"
            : po.cancellationReason,
        updatedAt: new Date(),
      })
      .where(eq(purchaseOrders.id, po.id));

    await tx.insert(purchaseOrderEvents).values({
      purchaseOrderId: po.id,
      actorUserId: admin.id,
      actorType: "admin",
      oldStatus,
      newStatus: input.targetStatus,
      note: input.note?.trim() || null,
    });

    await recordVendorAudit(
      {
        vendorId: po.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: `po:status:${input.targetStatus}`,
        entityType: "purchase_order",
        entityId: po.id,
        metadata: { poNumber: po.poNumber, oldStatus, newStatus: input.targetStatus },
      },
      tx
    );
  });
}

export async function captureSupplierInvoiceReference(
  rawInput: CaptureSupplierInvoiceInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = captureSupplierInvoiceSchema.parse(rawInput);

  if (
    input.attachmentStorageKey &&
    !isValidVendorDocumentAssetPublicId(input.attachmentStorageKey)
  ) {
    throw new Error("INVALID_STORAGE_KEY: Attachment must be stored in private vendor documents.");
  }

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [po] = await tx
      .update(purchaseOrders)
      .set({
        supplierInvoiceNumber: input.supplierInvoiceNumber.trim(),
        supplierInvoiceDate: input.supplierInvoiceDate
          ? new Date(input.supplierInvoiceDate)
          : new Date(),
        attachmentStorageKey: input.attachmentStorageKey?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(purchaseOrders.id, input.purchaseOrderId))
      .returning({ id: purchaseOrders.id, vendorId: purchaseOrders.vendorId });

    if (!po) throw new Error("NOT_FOUND: Purchase order not found.");

    await recordVendorAudit(
      {
        vendorId: po.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: "po:invoice:capture",
        entityType: "purchase_order",
        entityId: po.id,
        metadata: { supplierInvoiceNumber: input.supplierInvoiceNumber.trim() },
      },
      tx
    );
  });
}

// ==============================================================================
// VENDOR-SIDE SUPPLIER PO OPERATIONS (Strictly Scoped to Supplier Vendor)
// ==============================================================================

export async function listVendorPurchaseOrders(
  vendorId: string,
  userId?: string | null
): Promise<PurchaseOrderListItemDTO[]> {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredCapability: "supplier",
    requiredPermission: VENDOR_PERMISSIONS.PO_READ,
  });

  const db = getDb();
  if (!db) return [];

  const rows = await db
    .select({
      id: purchaseOrders.id,
      poNumber: purchaseOrders.poNumber,
      vendorId: purchaseOrders.vendorId,
      status: purchaseOrders.status,
      totalMinor: purchaseOrders.totalMinor,
      supplierInvoiceNumber: purchaseOrders.supplierInvoiceNumber,
      createdAt: purchaseOrders.createdAt,
      issuedAt: purchaseOrders.issuedAt,
    })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.vendorId, ctx.vendorId)))
    .orderBy(desc(purchaseOrders.createdAt))
    .limit(100);

  return rows
    .filter((r) => r.status !== "draft")
    .map((r) => ({
      id: r.id,
      poNumber: r.poNumber,
      vendorId: r.vendorId,
      vendorName: ctx.businessName,
      status: r.status as PurchaseOrderStatus,
      totalMinor: r.totalMinor,
      supplierInvoiceNumber: r.supplierInvoiceNumber,
      createdAt: r.createdAt.toISOString(),
      issuedAt: r.issuedAt ? r.issuedAt.toISOString() : null,
    }));
}

export async function getVendorPurchaseOrderDetail(
  vendorId: string,
  poId: string,
  userId?: string | null
): Promise<PurchaseOrderDetailDTO | null> {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredCapability: "supplier",
    requiredPermission: VENDOR_PERMISSIONS.PO_READ,
  });

  const db = getDb();
  if (!db) return null;

  const [po] = await db
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.vendorId, ctx.vendorId)))
    .limit(1);

  if (!po || po.status === "draft") return null;

  const [items, events] = await Promise.all([
    db.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, po.id)),
    db
      .select()
      .from(purchaseOrderEvents)
      .where(eq(purchaseOrderEvents.purchaseOrderId, po.id))
      .orderBy(desc(purchaseOrderEvents.createdAt)),
  ]);

  return {
    id: po.id,
    poNumber: po.poNumber,
    vendorId: po.vendorId,
    vendorName: ctx.businessName,
    status: po.status as PurchaseOrderStatus,
    subtotalMinor: po.subtotalMinor,
    taxMinor: po.taxMinor,
    totalMinor: po.totalMinor,
    supplierInvoiceNumber: po.supplierInvoiceNumber,
    notes: po.notes,
    cancellationReason: po.cancellationReason,
    expectedDeliveryDate: po.expectedDeliveryDate ? po.expectedDeliveryDate.toISOString() : null,
    createdAt: po.createdAt.toISOString(),
    issuedAt: po.issuedAt ? po.issuedAt.toISOString() : null,
    acknowledgedAt: po.acknowledgedAt ? po.acknowledgedAt.toISOString() : null,
    items: items.map((i) => ({
      id: i.id,
      productId: i.productId,
      skuSnapshot: i.skuSnapshot,
      productNameSnapshot: i.productNameSnapshot,
      orderedQuantity: i.orderedQuantity,
      receivedQuantity: i.receivedQuantity,
      unitCostMinor: i.unitCostMinor,
      lineTotalMinor: i.lineTotalMinor,
    })),
    events: events.map((e) => ({
      id: e.id,
      actorType: e.actorType,
      oldStatus: e.oldStatus,
      newStatus: e.newStatus,
      note: e.note,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

export async function acknowledgeVendorPurchaseOrder(
  vendorId: string,
  poId: string,
  note?: string | null,
  userId?: string | null
): Promise<void> {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredCapability: "supplier",
    requiredPermission: VENDOR_PERMISSIONS.PO_ACKNOWLEDGE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.vendorId, ctx.vendorId)))
      .limit(1);

    if (!po) throw new Error("NOT_FOUND: Purchase order not found for your organization.");
    if (po.status !== "issued") {
      throw new Error(`INVALID_TRANSITION: Only issued purchase orders can be acknowledged.`);
    }

    await tx
      .update(purchaseOrders)
      .set({
        status: "acknowledged",
        acknowledgedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(purchaseOrders.id, po.id));

    await tx.insert(purchaseOrderEvents).values({
      purchaseOrderId: po.id,
      actorUserId: ctx.userId,
      actorType: "vendor_user",
      oldStatus: "issued",
      newStatus: "acknowledged",
      note: note?.trim() || "Acknowledged by supplier",
    });

    await recordVendorAudit(
      {
        vendorId: ctx.vendorId,
        actorUserId: ctx.userId,
        actorType: "vendor_user",
        action: "po:acknowledge",
        entityType: "purchase_order",
        entityId: po.id,
        metadata: { poNumber: po.poNumber },
      },
      tx
    );
  });
}
