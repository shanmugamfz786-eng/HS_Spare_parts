import { z } from "zod";
import { PRODUCT_OWNERSHIP_MODELS } from "@/lib/db/schema/vendor-products";

export const grnLineItemInputSchema = z
  .object({
    purchaseOrderItemId: z.string().uuid(),
    receivedQuantity: z.number().int().min(1, "Received quantity must be at least 1"),
    acceptedQuantity: z.number().int().min(0),
    rejectedQuantity: z.number().int().min(0).default(0),
    damagedQuantity: z.number().int().min(0).default(0),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (d) => d.receivedQuantity === d.acceptedQuantity + d.rejectedQuantity + d.damagedQuantity,
    {
      message: "Received quantity must equal Accepted + Rejected + Damaged quantities.",
    }
  );

export const createGrnInputSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(6).max(128),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(grnLineItemInputSchema).min(1, "At least one item must be received"),
});

export type CreateGrnInput = z.infer<typeof createGrnInputSchema>;

export const stockAdjustmentInputSchema = z.object({
  productId: z.string().uuid(),
  ownershipModel: z.enum(PRODUCT_OWNERSHIP_MODELS),
  vendorProductId: z.string().uuid().optional().nullable(),
  quantityDelta: z.number().int().refine((n) => n !== 0, "Delta cannot be zero"),
  reasonCode: z.enum(["manual_adjustment", "damaged_writeoff", "reconciliation_fix"]),
  note: z.string().trim().min(3, "Reason note is required").max(500),
});

export type StockAdjustmentInput = z.infer<typeof stockAdjustmentInputSchema>;

export function generateGrnNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `GRN-${year}-${rand}`;
}
