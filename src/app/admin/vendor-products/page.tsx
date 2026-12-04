import React from "react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { getDb } from "@/lib/db";
import { vendors, products } from "@/lib/db/schema";
import {
  listAdminVendorProducts,
  listAdminVendorProductRequests,
} from "@/features/vendors/product-service";
import { AdminVendorProductsClient } from "@/components/admin/admin-vendor-products-client";

export const dynamic = "force-dynamic";

export default async function AdminVendorProductsPage() {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR]) ||
      hasPermission(currentUser.permissions, PERMISSIONS.ADMIN_ACCESS));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  const db = getDb();
  let mappings: Awaited<ReturnType<typeof listAdminVendorProducts>> = [];
  let requests: Awaited<ReturnType<typeof listAdminVendorProductRequests>> = [];
  let vendorRows: Array<{ id: string; name: string }> = [];
  let productRows: Array<{ id: string; name: string; sku: string }> = [];

  try {
    [mappings, requests, vendorRows, productRows] = await Promise.all([
      listAdminVendorProducts({}, currentUser),
      listAdminVendorProductRequests("pending_review", currentUser),
      db
        ? db.select({ id: vendors.id, name: vendors.businessName }).from(vendors)
        : Promise.resolve([]),
      db
        ? db.select({ id: products.id, name: products.name, sku: products.sku }).from(products).limit(100)
        : Promise.resolve([]),
    ]);
  } catch (err) {
    console.warn("[AdminVendorProducts] DB read fallback:", err instanceof Error ? err.message : String(err));
  }

  return (
    <AdminVendorProductsClient
      initialMappings={mappings}
      initialRequests={requests}
      vendorOptions={vendorRows}
      productOptions={productRows}
    />
  );
}
