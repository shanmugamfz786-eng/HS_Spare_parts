import React from "react";
import { getAdminProducts, getAdminCategories } from "@/features/admin/service";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, PERMISSIONS, hasRole, hasPermission } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminProductsClient } from "@/components/admin/admin-products-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Products & Inventory | HS Admin",
  description: "Browse, search, edit, and manage all automotive replacement spare parts.",
};

export default async function AdminProductsPage() {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [
      ROLES.ADMINISTRATOR,
      ROLES.SUPER_ADMINISTRATOR,
      ROLES.CATALOGUE_MANAGER,
    ]) || hasPermission(currentUser.permissions, PERMISSIONS.CATALOGUE_READ));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  const [products, categories] = await Promise.all([
    getAdminProducts(),
    getAdminCategories(),
  ]);

  return <AdminProductsClient initialProducts={products} categories={categories} />;
}
