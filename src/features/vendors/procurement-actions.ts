"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/features/auth/service";
import {
  acknowledgeVendorPurchaseOrder,
  captureSupplierInvoiceReference,
  createAdminPurchaseOrder,
  transitionAdminPurchaseOrderStatus,
} from "./procurement-service";
import type {
  CaptureSupplierInvoiceInput,
  CreatePurchaseOrderInput,
  TransitionPurchaseOrderInput,
} from "./procurement-schemas";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function createAdminPurchaseOrderAction(
  input: CreatePurchaseOrderInput
): Promise<ActionResult<{ id: string; poNumber: string }>> {
  try {
    const res = await createAdminPurchaseOrder(input);
    revalidatePath("/admin/procurement");
    return { success: true, data: res };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to create PO." };
  }
}

export async function transitionAdminPurchaseOrderStatusAction(
  input: TransitionPurchaseOrderInput
): Promise<ActionResult> {
  try {
    await transitionAdminPurchaseOrderStatus(input);
    revalidatePath("/admin/procurement");
    revalidatePath(`/admin/procurement/${input.purchaseOrderId}`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to update PO." };
  }
}

export async function captureSupplierInvoiceAction(
  input: CaptureSupplierInvoiceInput
): Promise<ActionResult> {
  try {
    await captureSupplierInvoiceReference(input);
    revalidatePath(`/admin/procurement/${input.purchaseOrderId}`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to save invoice." };
  }
}

export async function acknowledgeVendorPurchaseOrderAction(
  vendorId: string,
  poId: string,
  note?: string | null
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    await acknowledgeVendorPurchaseOrder(vendorId, poId, note, user?.id ?? null);
    revalidatePath("/vendor/purchase-orders");
    revalidatePath(`/vendor/purchase-orders/${poId}`);
    revalidatePath(`/admin/procurement/${poId}`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Acknowledge failed." };
  }
}
