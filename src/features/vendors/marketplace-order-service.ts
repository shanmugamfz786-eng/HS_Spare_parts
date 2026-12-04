import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders, orderItems } from "@/lib/db/schema/orders";
import { vendors } from "@/lib/db/schema/vendors";
import {
  sellerOrders,
  orderItemAllocations,
  sellerOrderEvents,
  type SellerOrderStatus,
} from "@/lib/db/schema/marketplace-orders";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess, assertVendorAccess } from "./auth";
import { VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { recordVendorAudit } from "./audit";
import {
  generateSellerOrderNumber,
  isValidSellerOrderTransition,
  updateSellerFulfillmentSchema,
  type UpdateSellerFulfillmentInput,
} from "./marketplace-order-schemas";

export interface SellerOrderListItemDTO {
  id: string;
  sellerOrderNumber: string;
  orderId: string;
  orderNumber: string;
  vendorId: string;
  vendorName: string;
  fulfillmentStatus: SellerOrderStatus;
  subtotalMinor: number;
  carrier: string | null;
  trackingNumber: string | null;
  createdAt: string;
}

export interface SellerOrderDetailDTO extends SellerOrderListItemDTO {
  trackingUrl: string | null;
  notes: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  items: Array<{
    allocationId: string;
    orderItemId: string;
    productNameSnapshot: string;
    skuSnapshot: string;
    allocatedQuantity: number;
    fulfilledQuantity: number;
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

export interface OrderItemAllocationInput {
  orderItemId: string;
  ownershipModel: "hs_owned" | "vendor_owned";
  vendorId?: string | null;
  sellerListingId?: string | null;
  quantity: number;
  lineTotalMinor: number;
}

/**
 * Groups vendor-owned order lines by vendorId into seller_orders and records
 * explicit HS-owned vs vendor-owned order_item_allocations.
 */
export async function allocateOrderItemsToSellers(
  orderId: string,
  items: OrderItemAllocationInput[],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  txOrDb?: any
): Promise<{ sellerOrderIds: string[] }> {
  const db = txOrDb ?? getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const vendorGroups = new Map<string, OrderItemAllocationInput[]>();
  const hsItems: OrderItemAllocationInput[] = [];

  for (const item of items) {
    if (item.ownershipModel === "vendor_owned" && item.vendorId) {
      const arr = vendorGroups.get(item.vendorId) ?? [];
      arr.push(item);
      vendorGroups.set(item.vendorId, arr);
    } else {
      hsItems.push(item);
    }
  }

  // Record HS-owned allocations explicitly
  if (hsItems.length > 0) {
    await db.insert(orderItemAllocations).values(
      hsItems.map((h) => ({
        orderId,
        orderItemId: h.orderItemId,
        ownershipModel: "hs_owned" as const,
        vendorId: null,
        sellerOrderId: null,
        sellerListingId: null,
        allocatedQuantity: h.quantity,
        fulfilledQuantity: 0,
        lineTotalMinor: h.lineTotalMinor,
      }))
    );
  }

  const createdSellerOrderIds: string[] = [];

  for (const [vendorId, vItems] of vendorGroups.entries()) {
    const subtotalMinor = vItems.reduce((sum, i) => sum + i.lineTotalMinor, 0);
    const sellerOrderNumber = generateSellerOrderNumber();

    const [so] = await db
      .insert(sellerOrders)
      .values({
        sellerOrderNumber,
        orderId,
        vendorId,
        fulfillmentStatus: "pending",
        subtotalMinor,
      })
      .returning({ id: sellerOrders.id });

    if (so) {
      createdSellerOrderIds.push(so.id);

      await db.insert(orderItemAllocations).values(
        vItems.map((vi) => ({
          orderId,
          orderItemId: vi.orderItemId,
          ownershipModel: "vendor_owned" as const,
          vendorId,
          sellerOrderId: so.id,
          sellerListingId: vi.sellerListingId ?? null,
          allocatedQuantity: vi.quantity,
          fulfilledQuantity: 0,
          lineTotalMinor: vi.lineTotalMinor,
        }))
      );

      await db.insert(sellerOrderEvents).values({
        sellerOrderId: so.id,
        actorType: "system",
        oldStatus: null,
        newStatus: "pending",
        note: "Order items allocated to marketplace seller",
      });
    }
  }

  return { sellerOrderIds: createdSellerOrderIds };
}

// ==============================================================================
// SELLER-SIDE ORDER MANAGEMENT (Strictly Isolated by vendorId)
// ==============================================================================

export async function listSellerOrders(
  vendorId: string,
  userId?: string | null
): Promise<SellerOrderListItemDTO[]> {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredCapability: "marketplace_seller",
    requiredPermission: VENDOR_PERMISSIONS.ORDERS_READ,
  });

  const db = getDb();
  if (!db) return [];

  const rows = await db
    .select({
      id: sellerOrders.id,
      sellerOrderNumber: sellerOrders.sellerOrderNumber,
      orderId: sellerOrders.orderId,
      orderNumber: orders.orderNumber,
      vendorId: sellerOrders.vendorId,
      fulfillmentStatus: sellerOrders.fulfillmentStatus,
      subtotalMinor: sellerOrders.subtotalMinor,
      carrier: sellerOrders.carrier,
      trackingNumber: sellerOrders.trackingNumber,
      createdAt: sellerOrders.createdAt,
    })
    .from(sellerOrders)
    .innerJoin(orders, eq(sellerOrders.orderId, orders.id))
    .where(eq(sellerOrders.vendorId, ctx.vendorId))
    .orderBy(desc(sellerOrders.createdAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.id,
    sellerOrderNumber: r.sellerOrderNumber,
    orderId: r.orderId,
    orderNumber: r.orderNumber,
    vendorId: r.vendorId,
    vendorName: ctx.businessName,
    fulfillmentStatus: r.fulfillmentStatus as SellerOrderStatus,
    subtotalMinor: r.subtotalMinor,
    carrier: r.carrier,
    trackingNumber: r.trackingNumber,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getSellerOrderDetail(
  vendorId: string,
  sellerOrderId: string,
  userId?: string | null
): Promise<SellerOrderDetailDTO | null> {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredCapability: "marketplace_seller",
    requiredPermission: VENDOR_PERMISSIONS.ORDERS_READ,
  });

  const db = getDb();
  if (!db) return null;

  const [so] = await db
    .select({
      id: sellerOrders.id,
      sellerOrderNumber: sellerOrders.sellerOrderNumber,
      orderId: sellerOrders.orderId,
      orderNumber: orders.orderNumber,
      vendorId: sellerOrders.vendorId,
      fulfillmentStatus: sellerOrders.fulfillmentStatus,
      subtotalMinor: sellerOrders.subtotalMinor,
      carrier: sellerOrders.carrier,
      trackingNumber: sellerOrders.trackingNumber,
      trackingUrl: sellerOrders.trackingUrl,
      notes: sellerOrders.notes,
      shippedAt: sellerOrders.shippedAt,
      deliveredAt: sellerOrders.deliveredAt,
      createdAt: sellerOrders.createdAt,
    })
    .from(sellerOrders)
    .innerJoin(orders, eq(sellerOrders.orderId, orders.id))
    .where(and(eq(sellerOrders.id, sellerOrderId), eq(sellerOrders.vendorId, ctx.vendorId)))
    .limit(1);

  if (!so) return null;

  const [allocs, events] = await Promise.all([
    db
      .select({
        allocationId: orderItemAllocations.id,
        orderItemId: orderItemAllocations.orderItemId,
        productNameSnapshot: orderItems.productNameSnapshot,
        skuSnapshot: orderItems.skuSnapshot,
        allocatedQuantity: orderItemAllocations.allocatedQuantity,
        fulfilledQuantity: orderItemAllocations.fulfilledQuantity,
        lineTotalMinor: orderItemAllocations.lineTotalMinor,
      })
      .from(orderItemAllocations)
      .innerJoin(orderItems, eq(orderItemAllocations.orderItemId, orderItems.id))
      .where(eq(orderItemAllocations.sellerOrderId, so.id)),

    db
      .select()
      .from(sellerOrderEvents)
      .where(eq(sellerOrderEvents.sellerOrderId, so.id))
      .orderBy(desc(sellerOrderEvents.createdAt)),
  ]);

  return {
    id: so.id,
    sellerOrderNumber: so.sellerOrderNumber,
    orderId: so.orderId,
    orderNumber: so.orderNumber,
    vendorId: so.vendorId,
    vendorName: ctx.businessName,
    fulfillmentStatus: so.fulfillmentStatus as SellerOrderStatus,
    subtotalMinor: so.subtotalMinor,
    carrier: so.carrier,
    trackingNumber: so.trackingNumber,
    trackingUrl: so.trackingUrl,
    notes: so.notes,
    shippedAt: so.shippedAt ? so.shippedAt.toISOString() : null,
    deliveredAt: so.deliveredAt ? so.deliveredAt.toISOString() : null,
    createdAt: so.createdAt.toISOString(),
    items: allocs,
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

export async function updateSellerOrderFulfillment(
  rawInput: UpdateSellerFulfillmentInput,
  userId?: string | null
): Promise<void> {
  const input = updateSellerFulfillmentSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId,
    requiredCapability: "marketplace_seller",
    requiredPermission: VENDOR_PERMISSIONS.ORDERS_FULFILL,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [so] = await tx
      .select()
      .from(sellerOrders)
      .where(
        and(eq(sellerOrders.id, input.sellerOrderId), eq(sellerOrders.vendorId, ctx.vendorId))
      )
      .limit(1);

    if (!so) {
      throw new Error("NOT_FOUND: Seller order not found for your organization.");
    }

    const oldStatus = so.fulfillmentStatus as SellerOrderStatus;
    if (!isValidSellerOrderTransition(oldStatus, input.targetStatus)) {
      throw new Error(
        `INVALID_TRANSITION: Cannot move seller order from '${oldStatus}' to '${input.targetStatus}'.`
      );
    }

    await tx
      .update(sellerOrders)
      .set({
        fulfillmentStatus: input.targetStatus,
        carrier: input.carrier !== undefined ? input.carrier?.trim() || null : so.carrier,
        trackingNumber:
          input.trackingNumber !== undefined
            ? input.trackingNumber?.trim() || null
            : so.trackingNumber,
        trackingUrl:
          input.trackingUrl !== undefined ? input.trackingUrl?.trim() || null : so.trackingUrl,
        shippedAt: input.targetStatus === "shipped" ? so.shippedAt ?? new Date() : so.shippedAt,
        deliveredAt:
          input.targetStatus === "delivered" ? so.deliveredAt ?? new Date() : so.deliveredAt,
        updatedAt: new Date(),
      })
      .where(eq(sellerOrders.id, so.id));

    if (input.targetStatus === "shipped" || input.targetStatus === "delivered") {
      const allocs = await tx
        .select()
        .from(orderItemAllocations)
        .where(eq(orderItemAllocations.sellerOrderId, so.id));

      for (const a of allocs) {
        await tx
          .update(orderItemAllocations)
          .set({ fulfilledQuantity: a.allocatedQuantity, updatedAt: new Date() })
          .where(eq(orderItemAllocations.id, a.id));
      }
    }

    await tx.insert(sellerOrderEvents).values({
      sellerOrderId: so.id,
      actorUserId: ctx.userId,
      actorType: "vendor_user",
      oldStatus,
      newStatus: input.targetStatus,
      note: input.note?.trim() || null,
    });

    await recordVendorAudit(
      {
        vendorId: ctx.vendorId,
        actorUserId: ctx.userId,
        actorType: "vendor_user",
        action: `seller_order:${input.targetStatus}`,
        entityType: "seller_order",
        entityId: so.id,
        metadata: {
          sellerOrderNumber: so.sellerOrderNumber,
          oldStatus,
          newStatus: input.targetStatus,
        },
      },
      tx
    );
  });
}

// ==============================================================================
// ADMIN OVERSIGHT & CUSTOMER CONSOLIDATED VIEW
// ==============================================================================

export async function listAdminSellerOrders(
  statusFilter = "all",
  userOverride?: SafeUser | null
): Promise<SellerOrderListItemDTO[]> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  assertAdminVendorManagementAccess(user);

  const db = getDb();
  if (!db) return [];

  const rows = await db
    .select({
      id: sellerOrders.id,
      sellerOrderNumber: sellerOrders.sellerOrderNumber,
      orderId: sellerOrders.orderId,
      orderNumber: orders.orderNumber,
      vendorId: sellerOrders.vendorId,
      vendorName: vendors.businessName,
      fulfillmentStatus: sellerOrders.fulfillmentStatus,
      subtotalMinor: sellerOrders.subtotalMinor,
      carrier: sellerOrders.carrier,
      trackingNumber: sellerOrders.trackingNumber,
      createdAt: sellerOrders.createdAt,
    })
    .from(sellerOrders)
    .innerJoin(orders, eq(sellerOrders.orderId, orders.id))
    .innerJoin(vendors, eq(sellerOrders.vendorId, vendors.id))
    .where(statusFilter !== "all" ? eq(sellerOrders.fulfillmentStatus, statusFilter) : undefined)
    .orderBy(desc(sellerOrders.createdAt))
    .limit(100);

  return rows.map((r) => ({
    ...r,
    fulfillmentStatus: r.fulfillmentStatus as SellerOrderStatus,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getCustomerOrderConsolidatedFulfillment(
  orderId: string,
  customerUserId: string
) {
  const db = getDb();
  if (!db) return [];

  const [orderRow] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, customerUserId)))
    .limit(1);

  if (!orderRow) return [];

  return db
    .select({
      sellerOrderNumber: sellerOrders.sellerOrderNumber,
      sellerName: vendors.businessName,
      fulfillmentStatus: sellerOrders.fulfillmentStatus,
      carrier: sellerOrders.carrier,
      trackingNumber: sellerOrders.trackingNumber,
      trackingUrl: sellerOrders.trackingUrl,
    })
    .from(sellerOrders)
    .innerJoin(vendors, eq(sellerOrders.vendorId, vendors.id))
    .where(eq(sellerOrders.orderId, orderId));
}
