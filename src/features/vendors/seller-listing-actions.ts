"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/features/auth/service";
import {
  moderateSellerListing,
  submitSellerListing,
  toggleSellerListingActive,
} from "./seller-listing-service";
import type {
  ModerateSellerListingInput,
  SubmitSellerListingInput,
  ToggleSellerListingActiveInput,
} from "./seller-listing-schemas";

interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function submitSellerListingAction(
  input: SubmitSellerListingInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await getCurrentUser();
    const id = await submitSellerListing(input, user?.id ?? null);
    revalidatePath("/admin/seller-listings");
    return { success: true, data: { id } };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Submission failed." };
  }
}

export async function toggleSellerListingActiveAction(
  input: ToggleSellerListingActiveInput
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    await toggleSellerListingActive(input, user?.id ?? null);
    revalidatePath("/admin/seller-listings");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Toggle failed." };
  }
}

export async function moderateSellerListingAction(
  input: ModerateSellerListingInput
): Promise<ActionResult> {
  try {
    await moderateSellerListing(input);
    revalidatePath("/admin/seller-listings");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Moderation failed." };
  }
}
