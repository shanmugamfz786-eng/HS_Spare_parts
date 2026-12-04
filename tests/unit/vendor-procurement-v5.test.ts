import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  purchaseOrders,
  purchaseOrderItems,
  purchaseOrderEvents,
  PURCHASE_ORDER_STATUSES,
} from "@/lib/db/schema/procurement";
import {
  isValidPurchaseOrderStatusTransition,
  generatePurchaseOrderNumber,
  createPurchaseOrderSchema,
  captureSupplierInvoiceSchema,
} from "@/features/vendors/procurement-schemas";
import {
  listAdminPurchaseOrders,
  createAdminPurchaseOrder,
  listVendorPurchaseOrders,
  acknowledgeVendorPurchaseOrder,
} from "@/features/vendors/procurement-service";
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

describe("Phase V5: Purchase & Procurement", () => {
  it("exports purchase_orders, purchase_order_items, and purchase_order_events tables", () => {
    expect(getTableName(purchaseOrders)).toBe("purchase_orders");
    expect(getTableName(purchaseOrderItems)).toBe("purchase_order_items");
    expect(getTableName(purchaseOrderEvents)).toBe("purchase_order_events");
    expect(PURCHASE_ORDER_STATUSES).toEqual([
      "draft",
      "issued",
      "acknowledged",
      "partially_received",
      "received",
      "cancelled",
    ]);
  });

  it("validates PO status transitions and rejects invalid jumps", () => {
    expect(isValidPurchaseOrderStatusTransition("draft", "issued")).toBe(true);
    expect(isValidPurchaseOrderStatusTransition("issued", "acknowledged")).toBe(true);
    expect(isValidPurchaseOrderStatusTransition("acknowledged", "partially_received")).toBe(true);
    expect(isValidPurchaseOrderStatusTransition("partially_received", "received")).toBe(true);

    expect(isValidPurchaseOrderStatusTransition("draft", "received")).toBe(false);
    expect(isValidPurchaseOrderStatusTransition("cancelled", "issued")).toBe(false);
    expect(isValidPurchaseOrderStatusTransition("received", "cancelled")).toBe(false);
  });

  it("validates PO line items and invoice capture schemas", () => {
    expect(generatePurchaseOrderNumber()).toMatch(/^PO-\d{4}-\d{4}$/);

    const poInput = createPurchaseOrderSchema.parse({
      vendorId: "11111111-1111-4111-8111-111111111111",
      items: [
        {
          productId: "22222222-2222-4222-8222-222222222222",
          orderedQuantity: 5,
          unitCostMinor: 45000,
        },
      ],
    });
    expect(poInput.items.length).toBe(1);

    // Zero quantity rejected
    expect(() =>
      createPurchaseOrderSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        items: [
          {
            productId: "22222222-2222-4222-8222-222222222222",
            orderedQuantity: 0,
            unitCostMinor: 45000,
          },
        ],
      })
    ).toThrow();

    const inv = captureSupplierInvoiceSchema.parse({
      purchaseOrderId: "11111111-1111-4111-8111-111111111111",
      supplierInvoiceNumber: "INV-2026-001",
    });
    expect(inv.supplierInvoiceNumber).toBe("INV-2026-001");
  });

  it("enforces admin and supplier vendor authorization", async () => {
    await expect(listAdminPurchaseOrders("all", customerUser)).rejects.toThrow();
    await expect(
      createAdminPurchaseOrder(
        {
          vendorId: "11111111-1111-4111-8111-111111111111",
          taxMinor: 0,
          issueImmediately: false,
          items: [
            {
              productId: "22222222-2222-4222-8222-222222222222",
              orderedQuantity: 2,
              unitCostMinor: 10000,
            },
          ],
        },
        customerUser
      )
    ).rejects.toThrow();

    await expect(
      listVendorPurchaseOrders("11111111-1111-4111-8111-111111111111", null)
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(
      acknowledgeVendorPurchaseOrder(
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "ok",
        null
      )
    ).rejects.toThrow(VendorAuthenticationError);
  });
});
