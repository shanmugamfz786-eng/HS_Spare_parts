"use server";

import { revalidatePath } from "next/cache";
import {
  createAdminVendor,
  updateAdminVendor,
  deleteAdminVendor,
  transitionAdminVendorStatus,
  upsertAdminVendorAddress,
  addAdminVendorDocument,
  reviewAdminVendorDocument,
} from "./admin-service";
import type {
  CreateVendorInput,
  UpdateVendorInput,
  TransitionVendorStatusInput,
  VendorAddressInput,
  VendorDocumentInput,
  ReviewVendorDocumentInput,
} from "./schemas";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function createAdminVendorAction(
  input: CreateVendorInput
): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const created = await createAdminVendor(input);
    revalidatePath("/admin/vendors");
    return { success: true, data: { id: created.id, slug: created.slug } };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to create vendor.",
    };
  }
}

export async function deleteAdminVendorAction(
  vendorId: string
): Promise<ActionResult> {
  try {
    await deleteAdminVendor(vendorId);
    revalidatePath("/admin/vendors");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete vendor.",
    };
  }
}

export async function updateAdminVendorAction(
  input: UpdateVendorInput
): Promise<ActionResult> {
  try {
    await updateAdminVendor(input);
    revalidatePath("/admin/vendors");
    revalidatePath(`/admin/vendors/${input.id}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update vendor.",
    };
  }
}

export async function transitionAdminVendorStatusAction(
  input: TransitionVendorStatusInput
): Promise<ActionResult<{ status: string; vendorCode: string | null }>> {
  try {
    const res = await transitionAdminVendorStatus(input);
    revalidatePath("/admin/vendors");
    revalidatePath(`/admin/vendors/${input.vendorId}`);
    return { success: true, data: res };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update vendor status.",
    };
  }
}

export async function upsertAdminVendorAddressAction(
  input: VendorAddressInput
): Promise<ActionResult> {
  try {
    await upsertAdminVendorAddress(input);
    revalidatePath(`/admin/vendors/${input.vendorId}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save vendor address.",
    };
  }
}

export async function addAdminVendorDocumentAction(
  input: VendorDocumentInput
): Promise<ActionResult> {
  try {
    await addAdminVendorDocument(input);
    revalidatePath(`/admin/vendors/${input.vendorId}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to attach vendor document.",
    };
  }
}

export async function reviewAdminVendorDocumentAction(
  input: ReviewVendorDocumentInput
): Promise<ActionResult> {
  try {
    await reviewAdminVendorDocument(input);
    revalidatePath(`/admin/vendors/${input.vendorId}`);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to review vendor document.",
    };
  }
}
