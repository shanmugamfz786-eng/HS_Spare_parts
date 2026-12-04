"use server";

import { revalidatePath } from "next/cache";
import {
  createCommissionRule,
  createSellerSettlement,
  createSupplierInvoice,
  markSellerSettlementPaid,
  recordSupplierPayment,
} from "./finance-service";
import type {
  CreateCommissionRuleInput,
  CreateSellerSettlementInput,
  CreateSupplierInvoiceInput,
  RecordSupplierPaymentInput,
  SettleSellerStatementInput,
} from "./finance-schemas";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function createSupplierInvoiceAction(
  input: CreateSupplierInvoiceInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const id = await createSupplierInvoice(input);
    revalidatePath("/admin/vendor-finance");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed." };
  }
}

export async function recordSupplierPaymentAction(
  input: RecordSupplierPaymentInput
): Promise<ActionResult> {
  try {
    await recordSupplierPayment(input);
    revalidatePath("/admin/vendor-finance");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed." };
  }
}

export async function createCommissionRuleAction(
  input: CreateCommissionRuleInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const id = await createCommissionRule(input);
    revalidatePath("/admin/vendor-finance");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed." };
  }
}

export async function createSellerSettlementAction(
  input: CreateSellerSettlementInput
): Promise<ActionResult<{ id: string; settlementNumber: string }>> {
  try {
    const data = await createSellerSettlement(input);
    revalidatePath("/admin/vendor-finance");
    return { success: true, data };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed." };
  }
}

export async function markSellerSettlementPaidAction(
  input: SettleSellerStatementInput
): Promise<ActionResult> {
  try {
    await markSellerSettlementPaid(input);
    revalidatePath("/admin/vendor-finance");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed." };
  }
}
