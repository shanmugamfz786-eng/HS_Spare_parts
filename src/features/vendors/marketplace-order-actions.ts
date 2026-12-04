"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/features/auth/service";
import { updateSellerOrderFulfillment } from "./marketplace-order-service";
import type { UpdateSellerFulfillmentInput } from "./marketplace-order-schemas";

interface ActionResult {
  success: boolean;
  error?: string;
}

export async function updateSellerOrderFulfillmentAction(
  input: UpdateSellerFulfillmentInput
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    await updateSellerOrderFulfillment(input, user?.id ?? null);
    revalidatePath("/vendor/orders");
    revalidatePath(`/vendor/orders/${input.sellerOrderId}`);
    revalidatePath("/admin/marketplace-orders");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update fulfillment.",
    };
  }
}
