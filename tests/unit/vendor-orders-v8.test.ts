import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  sellerOrders,
  orderItemAllocations,
  sellerOrderEvents,
  SELLER_ORDER_STATUSES,
} from "@/lib/db/schema/marketplace-orders";
import {
  isValidSellerOrderTransition,
  generateSellerOrderNumber,
  updateSellerFulfillmentSchema,
} from "@/features/vendors/marketplace-order-schemas";
import {
  listSellerOrders,
  getSellerOrderDetail,
  updateSellerOrderFulfillment,
  listAdminSellerOrders,
} from "@/features/vendors/marketplace-order-service";
import { VendorAuthenticationError } from "@/features/vendors/auth";
import { PERMISSIONS, ROLES } from "@/lib/auth/rbac";
import type { SafeUser } from "@/features/auth/service";

const customerUser: SafeUser = {
  id: "u-cust",
  email: "cust@example.com",
  name: "Customer",
  phone: null,
  status: "active",
  roles: [ROLES.CUSTOMER],
  permissions: [PERMISSIONS.STORE_BROWSE],
  createdAt: new Date(),
};

describe("Phase V8: Marketplace Order Management", () => {
  it("exports seller_orders, order_item_allocations, and seller_order_events tables", () => {
    expect(getTableName(sellerOrders)).toBe("seller_orders");
    expect(getTableName(orderItemAllocations)).toBe("order_item_allocations");
    expect(getTableName(sellerOrderEvents)).toBe("seller_order_events");
    expect(SELLER_ORDER_STATUSES).toEqual([
      "pending",
      "confirmed",
      "packed",
      "shipped",
      "delivered",
      "cancelled",
    ]);
  });

  it("validates seller fulfillment transitions and tracking schema", () => {
    expect(generateSellerOrderNumber()).toMatch(/^SO-\d{4}-\d{5}$/);
    expect(isValidSellerOrderTransition("pending", "confirmed")).toBe(true);
    expect(isValidSellerOrderTransition("confirmed", "packed")).toBe(true);
    expect(isValidSellerOrderTransition("packed", "shipped")).toBe(true);
    expect(isValidSellerOrderTransition("shipped", "delivered")).toBe(true);

    expect(isValidSellerOrderTransition("pending", "delivered")).toBe(false);
    expect(isValidSellerOrderTransition("delivered", "cancelled")).toBe(false);
    expect(isValidSellerOrderTransition("cancelled", "confirmed")).toBe(false);

    const parsed = updateSellerFulfillmentSchema.parse({
      vendorId: "11111111-1111-4111-8111-111111111111",
      sellerOrderId: "22222222-2222-4222-8222-222222222222",
      targetStatus: "shipped",
      carrier: "Delhivery",
      trackingNumber: "DLV123456789",
    });
    expect(parsed.carrier).toBe("Delhivery");
  });

  it("enforces seller and admin authorization on marketplace orders", async () => {
    await expect(
      listSellerOrders("11111111-1111-4111-8111-111111111111", null)
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(
      getSellerOrderDetail(
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        null
      )
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(
      updateSellerOrderFulfillment(
        {
          vendorId: "11111111-1111-4111-8111-111111111111",
          sellerOrderId: "22222222-2222-4222-8222-222222222222",
          targetStatus: "confirmed",
        },
        null
      )
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(listAdminSellerOrders("all", customerUser)).rejects.toThrow();
  });
});
