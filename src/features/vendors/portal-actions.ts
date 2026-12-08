"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { checkSharedRateLimit, resetSharedRateLimit } from "@/lib/auth/rate-limit";
import { setSessionCookie } from "@/lib/auth/session";
import { getCurrentUser, signOutUser, authenticateCustomer } from "@/features/auth/service";
import { ROLES, hasRole } from "@/lib/auth/rbac";
import {
  authenticateVendorUser,
  getCurrentVendorSession,
  registerVendorAccount,
  updateVendorOwnProfile,
  vendorLoginSchema,
  vendorProfileUpdateSchema,
  vendorRegisterSchema,
  type VendorProfileUpdateInput,
} from "./portal-service";
import { recordVendorAudit } from "./audit";

export interface VendorPortalActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function vendorLoginAction(
  email: string,
  password: string
): Promise<VendorPortalActionResult<{ vendorId: string }>> {
  const parsed = vendorLoginSchema.safeParse({ email, password });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid login input.",
    };
  }

  const rateLimitKey = `vendor_login:${parsed.data.email.toLowerCase()}`;
  const db = getDb();
  const rateCheck = await checkSharedRateLimit(db, rateLimitKey, {
    maxAttempts: 5,
    windowSeconds: 15 * 60,
  });

  if (!rateCheck.success) {
    return {
      success: false,
      error: rateCheck.isServiceUnavailable
        ? "Authentication service is temporarily unavailable."
        : `Too many login attempts. Please try again in ${rateCheck.resetInSeconds} seconds.`,
    };
  }

  try {
    const res = await authenticateVendorUser(parsed.data.email, parsed.data.password);
    await setSessionCookie(res.sessionToken);
    await resetSharedRateLimit(db, rateLimitKey);
    return { success: true, data: { vendorId: res.vendorId } };
  } catch (err: unknown) {
    try {
      const adminRes = await authenticateCustomer(parsed.data.email, parsed.data.password);
      if (hasRole(adminRes.user.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR])) {
        await setSessionCookie(adminRes.sessionToken);
        await resetSharedRateLimit(db, rateLimitKey);
        return { success: true, data: { vendorId: "", isAuthorizedAdmin: true } as { vendorId: string; isAuthorizedAdmin?: boolean } };
      }
    } catch {
      // Fall through to original vendor error
    }
    return {
      success: false,
      error: err instanceof Error ? err.message : "Authentication failed.",
    };
  }
}

export async function vendorRegisterAction(input: {
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  password: string;
  capabilities: Array<"supplier" | "marketplace_seller">;
  companyRegistrationNumber?: string;
  businessEntityType?: string;
  legalName?: string;
  productFocus?: string;
  gstStatus?: string;
  addressLine1?: string;
  district?: string;
  stateRegion?: string;
  city?: string;
  postalCode?: string;
  bankAccountHolderName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
}): Promise<VendorPortalActionResult<{ vendorId: string }>> {
  const parsed = vendorRegisterSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Please check your registration details.",
    };
  }

  const rateLimitKey = `vendor_register:${parsed.data.email.toLowerCase()}`;
  const db = getDb();
  const rateCheck = await checkSharedRateLimit(db, rateLimitKey, {
    maxAttempts: 5,
    windowSeconds: 15 * 60,
  });

  if (!rateCheck.success) {
    return {
      success: false,
      error: rateCheck.isServiceUnavailable
        ? "Registration service is temporarily unavailable."
        : `Too many attempts. Please try again in ${rateCheck.resetInSeconds} seconds.`,
    };
  }

  try {
    const res = await registerVendorAccount(parsed.data);
    await setSessionCookie(res.sessionToken);
    await resetSharedRateLimit(db, rateLimitKey);
    return { success: true, data: { vendorId: res.vendorId } };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Registration failed.",
    };
  }
}

export async function vendorLogoutAction(): Promise<void> {
  try {
    const session = await getCurrentVendorSession();
    if (session.status === "active") {
      await recordVendorAudit({
        vendorId: session.context.vendorId,
        actorUserId: session.context.userId,
        actorType: "vendor_user",
        action: "vendor:auth:logout",
        entityType: "vendor_user",
        entityId: session.context.userId,
      });
    }
  } catch {
    // Non-blocking audit
  }
  await signOutUser();
}

export async function updateVendorProfileAction(
  input: VendorProfileUpdateInput
): Promise<VendorPortalActionResult> {
  const parsed = vendorProfileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid profile details.",
    };
  }

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { success: false, error: "Authentication required." };
  }

  try {
    await updateVendorOwnProfile(parsed.data, currentUser.id);
    revalidatePath("/vendor/profile");
    revalidatePath("/vendor/dashboard");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update profile.",
    };
  }
}
