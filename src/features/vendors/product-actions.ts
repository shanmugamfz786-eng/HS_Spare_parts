"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema/catalogue";
import { vendorUsers } from "@/lib/db/schema/vendors";
import { vendorProducts } from "@/lib/db/schema/vendor-products";
import {
  sellerListings,
  goodsReceiptItems,
  purchaseOrderItems,
  inventoryMovements,
} from "@/lib/db/schema";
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
    const [ownedMapping] = await db
      .select({ id: vendorProducts.id })
      .from(vendorProducts)
      .where(
        and(
          eq(vendorProducts.vendorId, vu.vendorId),
          eq(vendorProducts.productId, productId)
        )
      )
      .limit(1);

    if (!ownedMapping) {
      return { success: false, error: "Product not found in your vendor catalogue." };
    }

    await db.transaction(async (tx) => {
      const regCheck = await tx.execute(sql`
        SELECT
          to_regclass('public.seller_listings') AS seller_listings,
          to_regclass('public.goods_receipt_items') AS goods_receipt_items,
          to_regclass('public.purchase_order_items') AS purchase_order_items,
          to_regclass('public.inventory_movements') AS inventory_movements
      `);
      const regs = (regCheck.rows[0] ?? {}) as Record<string, unknown>;

      if (regs.seller_listings) {
        await tx.delete(sellerListings).where(eq(sellerListings.productId, productId));
      }
      if (regs.goods_receipt_items) {
        await tx.delete(goodsReceiptItems).where(eq(goodsReceiptItems.productId, productId));
      }
      if (regs.purchase_order_items) {
        await tx.delete(purchaseOrderItems).where(eq(purchaseOrderItems.productId, productId));
      }
      if (regs.inventory_movements) {
        await tx.delete(inventoryMovements).where(eq(inventoryMovements.productId, productId));
      }

      await tx
        .delete(vendorProducts)
        .where(
          and(
            eq(vendorProducts.vendorId, vu.vendorId),
            eq(vendorProducts.productId, productId)
          )
        );
    });

    try {
      await db.delete(products).where(eq(products.id, productId));
    } catch {
      // If historical orders reference this product, archive it instead of failing FK constraints
      await db
        .update(products)
        .set({ status: "archived", updatedAt: new Date() })
        .where(eq(products.id, productId));
    }

    revalidatePath("/vendor/products");
    revalidatePath("/products");
    revalidatePath("/");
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
