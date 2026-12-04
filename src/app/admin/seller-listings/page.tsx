import React from "react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { listAdminSellerListings } from "@/features/vendors/seller-listing-service";
import { AdminSellerListingsClient } from "@/components/admin/admin-seller-listings-client";

export const dynamic = "force-dynamic";

export default async function AdminSellerListingsPage() {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR]) ||
      hasPermission(currentUser.permissions, PERMISSIONS.ADMIN_ACCESS));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  let listings: Awaited<ReturnType<typeof listAdminSellerListings>> = [];
  try {
    listings = await listAdminSellerListings("all", currentUser);
  } catch (err) {
    console.warn("[AdminSellerListings] DB read fallback:", err);
  }

  return <AdminSellerListingsClient initialListings={listings} />;
}
