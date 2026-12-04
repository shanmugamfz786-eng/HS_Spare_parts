import { z } from "zod";
import type { SellerOrderStatus } from "@/lib/db/schema/marketplace-orders";

export const ALLOWED_SELLER_ORDER_TRANSITIONS: Record<SellerOrderStatus, SellerOrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function isValidSellerOrderTransition(
  from: SellerOrderStatus,
  to: SellerOrderStatus
): boolean {
  if (from === to) return false;
  return ALLOWED_SELLER_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function generateSellerOrderNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `SO-${year}-${rand}`;
}

export const updateSellerFulfillmentSchema = z.object({
  vendorId: z.string().uuid(),
  sellerOrderId: z.string().uuid(),
  targetStatus: z.enum(["confirmed", "packed", "shipped", "delivered", "cancelled"]),
  carrier: z.string().trim().max(100).optional().nullable(),
  trackingNumber: z.string().trim().max(100).optional().nullable(),
  trackingUrl: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
});

export type UpdateSellerFulfillmentInput = z.infer<typeof updateSellerFulfillmentSchema>;
