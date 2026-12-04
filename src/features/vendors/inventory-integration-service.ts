import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { inventory, products } from "@/lib/db/schema/catalogue";
import { purchaseOrders, purchaseOrderItems, purchaseOrderEvents } from "@/lib/db/schema/procurement";
import { vendorProducts } from "@/lib/db/schema/vendor-products";
import {
  goodsReceipts,
  goodsReceiptItems,
  inventoryMovements,
} from "@/lib/db/schema/vendor-inventory";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess } from "./auth";
import { recordVendorAudit } from "./audit";
import {
  createGrnInputSchema,
  generateGrnNumber,
  stockAdjustmentInputSchema,
  type CreateGrnInput,
  type StockAdjustmentInput,
} from "./inventory-integration-schemas";

async function requireAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

/**
 * Processes a Goods Received Note (GRN) against an issued/acknowledged PO.
 * - Idempotent via idempotencyKey (prevents duplicate receipt processing).
 * - Never increases HS-owned stock before receiving is accepted (acceptedQuantity > 0).
 * - Prevents over-receiving (receivedQuantity <= orderedQuantity - alreadyReceived).
 * - Records immutable inventory_movements for all accepted quantities.
 */
export async function receiveGoodsForPurchaseOrder(
  rawInput: CreateGrnInput,
  userOverride?: SafeUser | null
): Promise<{ id: string; grnNumber: string; deduplicated: boolean }> {
  const admin = await requireAdmin(userOverride);
  const input = createGrnInputSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  // Idempotency check
  const [existingGrn] = await db
    .select({ id: goodsReceipts.id, grnNumber: goodsReceipts.grnNumber })
    .from(goodsReceipts)
    .where(eq(goodsReceipts.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existingGrn) {
    return { id: existingGrn.id, grnNumber: existingGrn.grnNumber, deduplicated: true };
  }

  return db.transaction(async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, input.purchaseOrderId))
      .limit(1);

    if (!po) throw new Error("NOT_FOUND: Purchase order not found.");

    if (!["issued", "acknowledged", "partially_received"].includes(po.status)) {
      throw new Error(
        `INVALID_STATE: Cannot receive goods for purchase order in '${po.status}' status.`
      );
    }

    const poItems = await tx
      .select()
      .from(purchaseOrderItems)
      .where(eq(purchaseOrderItems.purchaseOrderId, po.id));

    const poItemMap = new Map(poItems.map((i) => [i.id, i]));
    const grnNumber = generateGrnNumber();

    const [grn] = await tx
      .insert(goodsReceipts)
      .values({
        grnNumber,
        purchaseOrderId: po.id,
        vendorId: po.vendorId,
        idempotencyKey: input.idempotencyKey,
        status: "accepted",
        notes: input.notes?.trim() || null,
        receivedBy: admin.id,
      })
      .returning();

    if (!grn) throw new Error("Failed to create GRN.");

    for (const line of input.items) {
      const poItem = poItemMap.get(line.purchaseOrderItemId);
      if (!poItem) {
        throw new Error(`NOT_FOUND: PO line item ${line.purchaseOrderItemId} not found.`);
      }

      const remaining = poItem.orderedQuantity - poItem.receivedQuantity;
      if (line.receivedQuantity > remaining) {
        throw new Error(
          `OVER_RECEIPT: Cannot receive ${line.receivedQuantity} units for ${poItem.skuSnapshot}; only ${remaining} remaining.`
        );
      }

      // Atomic conditional update on PO line item
      const updatedPoi = await tx
        .update(purchaseOrderItems)
        .set({
          receivedQuantity: sql`${purchaseOrderItems.receivedQuantity} + ${line.receivedQuantity}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(purchaseOrderItems.id, poItem.id),
            sql`(${purchaseOrderItems.orderedQuantity} - ${purchaseOrderItems.receivedQuantity}) >= ${line.receivedQuantity}`
          )
        )
        .returning({ id: purchaseOrderItems.id });

      if (updatedPoi.length !== 1) {
        throw new Error("CONCURRENT_RECEIPT: Concurrent update detected on PO line item.");
      }

      await tx.insert(goodsReceiptItems).values({
        goodsReceiptId: grn.id,
        purchaseOrderItemId: poItem.id,
        productId: poItem.productId,
        receivedQuantity: line.receivedQuantity,
        acceptedQuantity: line.acceptedQuantity,
        rejectedQuantity: line.rejectedQuantity,
        damagedQuantity: line.damagedQuantity,
        notes: line.notes?.trim() || null,
      });

      // Only accepted quantities increase HS-owned inventory
      if (line.acceptedQuantity > 0) {
        const [invRow] = await tx
          .select({ id: inventory.id })
          .from(inventory)
          .where(and(eq(inventory.productId, poItem.productId), isNull(inventory.variantId)))
          .limit(1);

        if (invRow) {
          await tx
            .update(inventory)
            .set({
              quantityOnHand: sql`${inventory.quantityOnHand} + ${line.acceptedQuantity}`,
              updatedAt: new Date(),
            })
            .where(eq(inventory.id, invRow.id));
        } else {
          await tx.insert(inventory).values({
            productId: poItem.productId,
            variantId: null,
            quantityOnHand: line.acceptedQuantity,
            quantityReserved: 0,
            reorderLevel: 5,
          });
        }

        await tx.insert(inventoryMovements).values({
          productId: poItem.productId,
          vendorId: po.vendorId,
          vendorProductId: poItem.vendorProductId,
          ownershipModel: "hs_owned",
          reasonCode: "grn_receipt",
          quantityDelta: line.acceptedQuantity,
          sourceType: "grn",
          sourceId: grn.id,
          note: `GRN ${grnNumber} accepted against PO ${po.poNumber}`,
          actorUserId: admin.id,
        });
      }
    }

    // Recompute PO completion status
    const refreshedItems = await tx
      .select()
      .from(purchaseOrderItems)
      .where(eq(purchaseOrderItems.purchaseOrderId, po.id));

    const allReceived = refreshedItems.every(
      (i) => i.receivedQuantity >= i.orderedQuantity
    );
    const nextPoStatus = allReceived ? "received" : "partially_received";

    await tx
      .update(purchaseOrders)
      .set({ status: nextPoStatus, updatedAt: new Date() })
      .where(eq(purchaseOrders.id, po.id));

    await tx.insert(purchaseOrderEvents).values({
      purchaseOrderId: po.id,
      actorUserId: admin.id,
      actorType: "admin",
      oldStatus: po.status,
      newStatus: nextPoStatus,
      note: `Goods receipt ${grnNumber} accepted`,
    });

    await recordVendorAudit(
      {
        vendorId: po.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: "grn:accept",
        entityType: "goods_receipt",
        entityId: grn.id,
        metadata: { grnNumber, poNumber: po.poNumber, nextPoStatus },
      },
      tx
    );

    return { id: grn.id, grnNumber, deduplicated: false };
  });
}

/**
 * Adjusts either HS-owned stock or Vendor-owned stock with negative-stock prevention
 * and immutable inventory_movements logging. Never mixes the two pools.
 */
export async function adjustStockWithLedger(
  rawInput: StockAdjustmentInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = stockAdjustmentInputSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    if (input.ownershipModel === "hs_owned") {
      const [invRow] = await tx
        .select()
        .from(inventory)
        .where(and(eq(inventory.productId, input.productId), isNull(inventory.variantId)))
        .limit(1);

      if (!invRow) {
        if (input.quantityDelta < 0) {
          throw new Error("NEGATIVE_STOCK: Cannot decrement non-existent HS inventory.");
        }
        await tx.insert(inventory).values({
          productId: input.productId,
          variantId: null,
          quantityOnHand: input.quantityDelta,
          quantityReserved: 0,
        });
      } else {
        const updated = await tx
          .update(inventory)
          .set({
            quantityOnHand: sql`${inventory.quantityOnHand} + ${input.quantityDelta}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(inventory.id, invRow.id),
              sql`(${inventory.quantityOnHand} + ${input.quantityDelta}) >= ${inventory.quantityReserved}`
            )
          )
          .returning({ id: inventory.id });

        if (updated.length !== 1) {
          throw new Error(
            "NEGATIVE_STOCK: Adjustment would reduce HS on-hand stock below reserved quantity."
          );
        }
      }

      await tx.insert(inventoryMovements).values({
        productId: input.productId,
        ownershipModel: "hs_owned",
        reasonCode: input.reasonCode,
        quantityDelta: input.quantityDelta,
        sourceType: input.reasonCode === "reconciliation_fix" ? "reconciliation" : "adjustment",
        sourceId: input.productId,
        note: input.note,
        actorUserId: admin.id,
      });
    } else {
      if (!input.vendorProductId) {
        throw new Error("MISSING_VENDOR_PRODUCT: vendorProductId is required for vendor_owned stock.");
      }

      const [vp] = await tx
        .select()
        .from(vendorProducts)
        .where(
          and(
            eq(vendorProducts.id, input.vendorProductId),
            eq(vendorProducts.productId, input.productId),
            eq(vendorProducts.ownershipModel, "vendor_owned")
          )
        )
        .limit(1);

      if (!vp) {
        throw new Error("NOT_FOUND: Matching vendor-owned product mapping not found.");
      }

      const updatedVp = await tx
        .update(vendorProducts)
        .set({
          vendorStockQuantity: sql`${vendorProducts.vendorStockQuantity} + ${input.quantityDelta}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(vendorProducts.id, vp.id),
            sql`(${vendorProducts.vendorStockQuantity} + ${input.quantityDelta}) >= 0`
          )
        )
        .returning({ id: vendorProducts.id });

      if (updatedVp.length !== 1) {
        throw new Error("NEGATIVE_STOCK: Vendor stock quantity cannot become negative.");
      }

      await tx.insert(inventoryMovements).values({
        productId: input.productId,
        vendorId: vp.vendorId,
        vendorProductId: vp.id,
        ownershipModel: "vendor_owned",
        reasonCode: input.reasonCode,
        quantityDelta: input.quantityDelta,
        sourceType: input.reasonCode === "reconciliation_fix" ? "reconciliation" : "adjustment",
        sourceId: vp.id,
        note: input.note,
        actorUserId: admin.id,
      });
    }
  });
}

/**
 * Concurrency-safe atomic decrement/reservation for vendor-owned marketplace stock.
 */
export async function reserveVendorOwnedStock(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  vendorProductId: string,
  quantity: number
): Promise<void> {
  if (quantity <= 0) throw new Error("INVALID_QUANTITY");

  const updated = await tx
    .update(vendorProducts)
    .set({
      vendorStockQuantity: sql`${vendorProducts.vendorStockQuantity} - ${quantity}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(vendorProducts.id, vendorProductId),
        eq(vendorProducts.ownershipModel, "vendor_owned"),
        eq(vendorProducts.isActive, true),
        sql`${vendorProducts.vendorStockQuantity} >= ${quantity}`
      )
    )
    .returning({ id: vendorProducts.id });

  if (!updated || updated.length !== 1) {
    throw new Error("INSUFFICIENT_VENDOR_STOCK: Requested quantity exceeds available vendor stock.");
  }
}

export async function listInventoryMovementsAndReconciliation(userOverride?: SafeUser | null) {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) return { movements: [], grns: [], reconciliation: [] };

  const [movements, grns, hsRows] = await Promise.all([
    db
      .select({
        id: inventoryMovements.id,
        productId: inventoryMovements.productId,
        productName: products.name,
        productSku: products.sku,
        ownershipModel: inventoryMovements.ownershipModel,
        reasonCode: inventoryMovements.reasonCode,
        quantityDelta: inventoryMovements.quantityDelta,
        sourceType: inventoryMovements.sourceType,
        note: inventoryMovements.note,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .innerJoin(products, eq(inventoryMovements.productId, products.id))
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(100),

    db
      .select({
        id: goodsReceipts.id,
        grnNumber: goodsReceipts.grnNumber,
        purchaseOrderId: goodsReceipts.purchaseOrderId,
        status: goodsReceipts.status,
        acceptedAt: goodsReceipts.acceptedAt,
      })
      .from(goodsReceipts)
      .orderBy(desc(goodsReceipts.acceptedAt))
      .limit(50),

    db
      .select({
        productId: inventory.productId,
        productName: products.name,
        productSku: products.sku,
        quantityOnHand: inventory.quantityOnHand,
        quantityReserved: inventory.quantityReserved,
        ledgerSum: sql<number>`COALESCE((
          SELECT SUM(im.quantity_delta)
          FROM ${inventoryMovements} im
          WHERE im.product_id = ${inventory.productId} AND im.ownership_model = 'hs_owned'
        ), 0)`,
      })
      .from(inventory)
      .innerJoin(products, eq(inventory.productId, products.id))
      .where(isNull(inventory.variantId))
      .limit(100),
  ]);

  return {
    movements: movements.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
    grns: grns.map((g) => ({
      ...g,
      acceptedAt: g.acceptedAt.toISOString(),
    })),
    reconciliation: hsRows.map((r) => ({
      ...r,
      ledgerSum: Number(r.ledgerSum),
      variance: r.quantityOnHand - Number(r.ledgerSum),
    })),
  };
}
