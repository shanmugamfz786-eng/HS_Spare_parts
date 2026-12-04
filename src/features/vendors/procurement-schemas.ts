import { z } from "zod";
import type { PurchaseOrderStatus } from "@/lib/db/schema/procurement";

export const ALLOWED_PO_STATUS_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  draft: ["issued", "cancelled"],
  issued: ["acknowledged", "partially_received", "received", "cancelled"],
  acknowledged: ["partially_received", "received", "cancelled"],
  partially_received: ["received", "cancelled"],
  received: [],
  cancelled: [],
};

export function isValidPurchaseOrderStatusTransition(
  from: PurchaseOrderStatus,
  to: PurchaseOrderStatus
): boolean {
  if (from === to) return false;
  return ALLOWED_PO_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function generatePurchaseOrderNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PO-${year}-${rand}`;
}

export const poLineItemInputSchema = z.object({
  productId: z.string().uuid(),
  vendorProductId: z.string().uuid().optional().nullable(),
  orderedQuantity: z.number().int().min(1, "Quantity must be at least 1"),
  unitCostMinor: z.number().int().min(0, "Unit cost cannot be negative"),
});

export const createPurchaseOrderSchema = z.object({
  vendorId: z.string().uuid(),
  taxMinor: z.number().int().min(0).default(0),
  expectedDeliveryDate: z.string().optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  issueImmediately: z.boolean().optional().default(false),
  items: z.array(poLineItemInputSchema).min(1, "At least one line item is required"),
});

export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;

export const transitionPurchaseOrderSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  targetStatus: z.enum([
    "issued",
    "acknowledged",
    "partially_received",
    "received",
    "cancelled",
  ]),
  note: z.string().trim().max(1000).optional().nullable(),
});

export type TransitionPurchaseOrderInput = z.infer<typeof transitionPurchaseOrderSchema>;

export const captureSupplierInvoiceSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  supplierInvoiceNumber: z.string().trim().min(2, "Invoice number is required").max(100),
  supplierInvoiceDate: z.string().optional().nullable(),
  attachmentStorageKey: z.string().trim().max(255).optional().nullable(),
});

export type CaptureSupplierInvoiceInput = z.infer<typeof captureSupplierInvoiceSchema>;
