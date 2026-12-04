import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  goodsReceipts,
  goodsReceiptItems,
  inventoryMovements,
  INVENTORY_MOVEMENT_REASONS,
} from "@/lib/db/schema/vendor-inventory";
import {
  createGrnInputSchema,
  stockAdjustmentInputSchema,
  generateGrnNumber,
} from "@/features/vendors/inventory-integration-schemas";
import {
  receiveGoodsForPurchaseOrder,
  adjustStockWithLedger,
  listInventoryMovementsAndReconciliation,
} from "@/features/vendors/inventory-integration-service";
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

describe("Phase V6: Inventory Integration & GRN", () => {
  it("exports goods_receipts, goods_receipt_items, and inventory_movements tables", () => {
    expect(getTableName(goodsReceipts)).toBe("goods_receipts");
    expect(getTableName(goodsReceiptItems)).toBe("goods_receipt_items");
    expect(getTableName(inventoryMovements)).toBe("inventory_movements");
    expect(INVENTORY_MOVEMENT_REASONS).toContain("grn_receipt");
    expect(INVENTORY_MOVEMENT_REASONS).toContain("reconciliation_fix");
  });

  it("enforces GRN quantity invariant (received = accepted + rejected + damaged)", () => {
    expect(generateGrnNumber()).toMatch(/^GRN-\d{4}-\d{4}$/);

    const valid = createGrnInputSchema.parse({
      purchaseOrderId: "11111111-1111-4111-8111-111111111111",
      idempotencyKey: "grn-idem-key-001",
      items: [
        {
          purchaseOrderItemId: "22222222-2222-4222-8222-222222222222",
          receivedQuantity: 10,
          acceptedQuantity: 8,
          rejectedQuantity: 1,
          damagedQuantity: 1,
        },
      ],
    });
    expect(valid.items[0]?.acceptedQuantity).toBe(8);

    // Mismatched sum rejected
    expect(() =>
      createGrnInputSchema.parse({
        purchaseOrderId: "11111111-1111-4111-8111-111111111111",
        idempotencyKey: "grn-idem-key-002",
        items: [
          {
            purchaseOrderItemId: "22222222-2222-4222-8222-222222222222",
            receivedQuantity: 10,
            acceptedQuantity: 9,
            rejectedQuantity: 0,
            damagedQuantity: 0,
          },
        ],
      })
    ).toThrow();
  });

  it("validates stock adjustment schemas and rejects zero delta", () => {
    const valid = stockAdjustmentInputSchema.parse({
      productId: "11111111-1111-4111-8111-111111111111",
      ownershipModel: "hs_owned",
      quantityDelta: -2,
      reasonCode: "damaged_writeoff",
      note: "Damaged during warehouse inspection",
    });
    expect(valid.quantityDelta).toBe(-2);

    expect(() =>
      stockAdjustmentInputSchema.parse({
        productId: "11111111-1111-4111-8111-111111111111",
        ownershipModel: "hs_owned",
        quantityDelta: 0,
        reasonCode: "manual_adjustment",
        note: "Zero delta",
      })
    ).toThrow();
  });

  it("blocks unauthorized users from GRN, adjustments, and reconciliation", async () => {
    await expect(listInventoryMovementsAndReconciliation(customerUser)).rejects.toThrow();

    await expect(
      receiveGoodsForPurchaseOrder(
        {
          purchaseOrderId: "11111111-1111-4111-8111-111111111111",
          idempotencyKey: "grn-unauth-001",
          items: [
            {
              purchaseOrderItemId: "22222222-2222-4222-8222-222222222222",
              receivedQuantity: 5,
              acceptedQuantity: 5,
              rejectedQuantity: 0,
              damagedQuantity: 0,
            },
          ],
        },
        customerUser
      )
    ).rejects.toThrow();

    await expect(
      adjustStockWithLedger(
        {
          productId: "11111111-1111-4111-8111-111111111111",
          ownershipModel: "hs_owned",
          quantityDelta: 5,
          reasonCode: "manual_adjustment",
          note: "Unauthorized attempt",
        },
        customerUser
      )
    ).rejects.toThrow();
  });
});
