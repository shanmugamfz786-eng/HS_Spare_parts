import { z } from "zod";

/**
 * Computes commission in integer minor units (paise) from gross sales and basis points.
 * rateBasisPoints: 500 = 5.00%, 1000 = 10.00%.
 */
export function calculateCommissionMinor(
  grossSalesMinor: number,
  rateBasisPoints: number
): number {
  if (grossSalesMinor < 0 || rateBasisPoints < 0 || rateBasisPoints > 10000) {
    throw new Error("INVALID_COMMISSION_INPUT: Gross sales and rate basis points must be valid.");
  }
  return Math.round((grossSalesMinor * rateBasisPoints) / 10000);
}

/**
 * Computes net seller payable in integer minor units.
 */
export function calculateSellerNetPayableMinor(
  grossSalesMinor: number,
  commissionMinor: number,
  deductionsMinor = 0
): number {
  const net = grossSalesMinor - commissionMinor - deductionsMinor;
  return Math.max(0, net);
}

export function generateSettlementNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `STL-${year}-${rand}`;
}

export const createSupplierInvoiceSchema = z.object({
  vendorId: z.string().uuid(),
  purchaseOrderId: z.string().uuid().optional().nullable(),
  invoiceNumber: z.string().trim().min(2, "Invoice number is required").max(100),
  totalMinor: z.number().int().min(1, "Invoice total must be greater than zero"),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type CreateSupplierInvoiceInput = z.infer<typeof createSupplierInvoiceSchema>;

export const recordSupplierPaymentSchema = z.object({
  supplierInvoiceId: z.string().uuid(),
  amountMinor: z.number().int().min(1, "Payment amount must be positive"),
  paymentMethod: z.string().trim().min(2).max(50).default("bank_transfer_manual"),
  paymentReference: z.string().trim().min(2, "Payment reference is required").max(150),
  notes: z.string().trim().max(500).optional().nullable(),
});

export type RecordSupplierPaymentInput = z.infer<typeof recordSupplierPaymentSchema>;

export const createCommissionRuleSchema = z.object({
  vendorId: z.string().uuid().optional().nullable(),
  ruleName: z.string().trim().min(2, "Rule name is required").max(150),
  rateBasisPoints: z.number().int().min(0).max(10000),
});

export type CreateCommissionRuleInput = z.infer<typeof createCommissionRuleSchema>;

export const createSellerSettlementSchema = z.object({
  vendorId: z.string().uuid(),
  commissionRuleId: z.string().uuid(),
  periodStart: z.string(),
  periodEnd: z.string(),
  grossSalesMinor: z.number().int().min(0),
  deductionsMinor: z.number().int().min(0).default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type CreateSellerSettlementInput = z.infer<typeof createSellerSettlementSchema>;

export const settleSellerStatementSchema = z.object({
  settlementId: z.string().uuid(),
  paymentReference: z.string().trim().min(2, "Payment reference is required").max(150),
});

export type SettleSellerStatementInput = z.infer<typeof settleSellerStatementSchema>;
