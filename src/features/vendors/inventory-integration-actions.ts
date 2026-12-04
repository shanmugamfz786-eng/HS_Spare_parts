"use server";

import { revalidatePath } from "next/cache";
import {
  adjustStockWithLedger,
  receiveGoodsForPurchaseOrder,
} from "./inventory-integration-service";
import type {
  CreateGrnInput,
  StockAdjustmentInput,
} from "./inventory-integration-schemas";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function receiveGoodsForPurchaseOrderAction(
  input: CreateGrnInput
): Promise<ActionResult<{ id: string; grnNumber: string; deduplicated: boolean }>> {
  try {
    const res = await receiveGoodsForPurchaseOrder(input);
    revalidatePath(`/admin/procurement/${input.purchaseOrderId}`);
    revalidatePath("/admin/procurement");
    revalidatePath("/admin/inventory-ledger");
    revalidatePath("/admin/products");
    return { success: true, data: res };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "GRN failed." };
  }
}

export async function adjustStockWithLedgerAction(
  input: StockAdjustmentInput
): Promise<ActionResult> {
  try {
    await adjustStockWithLedger(input);
    revalidatePath("/admin/inventory-ledger");
    revalidatePath("/admin/products");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Stock adjustment failed.",
    };
  }
}
