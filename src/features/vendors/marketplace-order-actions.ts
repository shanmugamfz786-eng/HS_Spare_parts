"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders, orderStatusHistory } from "@/lib/db/schema/orders";
import { getCurrentUser } from "@/features/auth/service";
import { getCurrentVendorSession } from "./portal-service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { invalidateOrdersCache } from "@/features/fulfillment/service";
import {
  getVendorCustomerOrderDetail,
  updateSellerOrderFulfillment,
} from "./marketplace-order-service";
import type { UpdateSellerFulfillmentInput } from "./marketplace-order-schemas";

interface ActionResult {
  success: boolean;
  error?: string;
}

export async function updateSellerOrderFulfillmentAction(
  input: UpdateSellerFulfillmentInput
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    await updateSellerOrderFulfillment(input, user?.id ?? null);
    revalidatePath("/vendor/orders");
    revalidatePath(`/vendor/orders/${input.sellerOrderId}`);
    revalidatePath("/admin/marketplace-orders");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update fulfillment.",
    };
  }
}

const vendorOrderStatusSchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
  status: z.enum([
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "delivered",
    "cancelled",
    "returned",
  ]),
});

export async function updateVendorDirectOrderStatusAction(
  rawInput: unknown
): Promise<ActionResult> {
  try {
    const session = await getCurrentVendorSession();
    if (session.status !== "active") {
      return { success: false, error: "Active vendor session required." };
    }

    if (
      !hasVendorPermission(
        session.context.membershipRole,
        VENDOR_PERMISSIONS.ORDERS_FULFILL
      )
    ) {
      return {
        success: false,
        error: "You do not have permission to update order status.",
      };
    }

    const parsed = vendorOrderStatusSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors.map((e) => e.message).join(" "),
      };
    }

    // Verify order contains at least one product belonging to this vendor
    const ownedOrder = await getVendorCustomerOrderDetail(
      session.context.vendorId,
      parsed.data.orderId,
      session.context.userId
    );
    if (!ownedOrder) {
      return { success: false, error: "Order not found or access denied." };
    }

    const db = getDb();
    if (!db) {
      return { success: false, error: "Database connection unavailable." };
    }

    await db
      .update(orders)
      .set({
        fulfillmentStatus: parsed.data.status,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, parsed.data.orderId));

    try {
      await db.insert(orderStatusHistory).values({
        orderId: parsed.data.orderId,
        oldStatus: ownedOrder.fulfillmentStatus,
        newStatus: parsed.data.status,
        note: `Order status updated to "${parsed.data.status}" by vendor (${session.context.businessName}).`,
      });
    } catch {
      // Non-fatal history write
    }

    invalidateOrdersCache();

    try {
      revalidatePath("/vendor/orders");
      revalidatePath(`/vendor/orders/${parsed.data.orderId}`);
      revalidatePath("/admin/orders");
      revalidatePath(`/admin/orders/${parsed.data.orderId}`);
      revalidatePath("/account/orders");
      revalidatePath(`/account/orders/${ownedOrder.orderNumber}`);
    } catch {
      // Ignored outside request lifecycle
    }

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update order status.",
    };
  }
}
