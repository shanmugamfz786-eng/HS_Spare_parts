"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema/catalogue";
import { vendorUsers } from "@/lib/db/schema/vendors";
import { getCurrentUser } from "@/features/auth/service";
import {
  createAdminVendorProductMapping,
  createVendorCatalogueProduct,
  reviewAdminVendorProduct,
  reviewAdminVendorProductRequest,
  submitVendorAssociationRequest,
  submitVendorChangeRequest,
  submitVendorNewProductRequest,
  toggleAdminVendorProductActive,
  updateVendorCatalogueProduct,
} from "./product-service";
import type { AdminCreateProductInput, AdminUpdateProductInput } from "@/features/admin/schemas";
import type {
  AdminCreateVendorProductInput,
  AdminReviewProductRequestInput,
  AdminReviewVendorProductInput,
  AdminToggleVendorProductActiveInput,
  VendorSubmitAssociationRequestInput,
  VendorSubmitChangeRequestInput,
  VendorSubmitNewProductRequestInput,
} from "./product-schemas";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function deleteVendorProductAction(
  productId: string
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Authentication required." };
    }
    const db = getDb();
    if (!db) {
      return { success: false, error: "Database unavailable." };
    }
    const [vu] = await db
      .select({ vendorId: vendorUsers.vendorId })
      .from(vendorUsers)
      .where(eq(vendorUsers.userId, user.id))
      .limit(1);
    if (!vu) {
      return { success: false, error: "Vendor access required." };
    }
    await db.delete(products).where(eq(products.id, productId));
    revalidatePath("/vendor/products");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete product.",
    };
  }
}

export async function adminCreateVendorProductMappingAction(
  input: AdminCreateVendorProductInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const id = await createAdminVendorProductMapping(input);
    revalidatePath("/admin/vendor-products");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to map product." };
  }
}

export async function adminReviewVendorProductAction(
  input: AdminReviewVendorProductInput
): Promise<ActionResult> {
  try {
    await reviewAdminVendorProduct(input);
    revalidatePath("/admin/vendor-products");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Review failed." };
  }
}

export async function adminToggleVendorProductActiveAction(
  input: AdminToggleVendorProductActiveInput
): Promise<ActionResult> {
  try {
    await toggleAdminVendorProductActive(input);
    revalidatePath("/admin/vendor-products");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Toggle failed." };
  }
}

export async function adminReviewProductRequestAction(
  input: AdminReviewProductRequestInput
): Promise<ActionResult> {
  try {
    await reviewAdminVendorProductRequest(input);
    revalidatePath("/admin/vendor-products");
    revalidatePath("/vendor/products");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Review failed." };
  }
}

export async function vendorSubmitAssociationRequestAction(
  input: VendorSubmitAssociationRequestInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await getCurrentUser();
    const id = await submitVendorAssociationRequest(input, user?.id ?? null);
    revalidatePath("/vendor/products");
    revalidatePath("/admin/vendor-products");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Submission failed." };
  }
}

export async function vendorSubmitNewProductRequestAction(
  input: VendorSubmitNewProductRequestInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await getCurrentUser();
    const id = await submitVendorNewProductRequest(input, user?.id ?? null);
    revalidatePath("/vendor/products");
    revalidatePath("/admin/vendor-products");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Submission failed." };
  }
}

export async function vendorSubmitChangeRequestAction(
  input: VendorSubmitChangeRequestInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await getCurrentUser();
    const id = await submitVendorChangeRequest(input, user?.id ?? null);
    revalidatePath("/vendor/products");
    revalidatePath("/admin/vendor-products");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Submission failed." };
  }
}

export async function vendorCreateProductAction(
  rawInput: AdminCreateProductInput,
  actionType: "publish" | "draft" = "publish"
): Promise<{ success: boolean; error?: string; productId?: string }> {
  try {
    const res = await createVendorCatalogueProduct(rawInput, actionType);
    revalidatePath("/vendor/products");
    revalidatePath("/admin/products");
    revalidatePath("/products");
    revalidatePath("/search");
    revalidatePath("/categories");
    revalidatePath("/");
    return { success: true, productId: res.productId };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to create spare part.",
    };
  }
}

export async function vendorUpdateProductAction(
  rawInput: AdminUpdateProductInput
): Promise<{ success: boolean; error?: string }> {
  try {
    await updateVendorCatalogueProduct(rawInput);
    revalidatePath("/vendor/products");
    revalidatePath(`/vendor/products/${rawInput.id}/edit`);
    revalidatePath("/admin/products");
    revalidatePath("/products");
    revalidatePath(`/products/${rawInput.id}`);
    revalidatePath("/search");
    revalidatePath("/categories");
    revalidatePath("/");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update spare part.",
    };
  }
}
