import React from "react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { listInventoryMovementsAndReconciliation } from "@/features/vendors/inventory-integration-service";
import { AdminInventoryLedgerClient } from "@/components/admin/admin-inventory-ledger-client";

export const dynamic = "force-dynamic";

export default async function AdminInventoryLedgerPage() {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR]) ||
      hasPermission(currentUser.permissions, PERMISSIONS.INVENTORY_ADJUST));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  const db = getDb();
  let data: Awaited<ReturnType<typeof listInventoryMovementsAndReconciliation>> = {
    movements: [],
    grns: [],
    reconciliation: [],
  };
  let productRows: Array<{ id: string; name: string; sku: string }> = [];

  try {
    [data, productRows] = await Promise.all([
      listInventoryMovementsAndReconciliation(currentUser),
      db
        ? db.select({ id: products.id, name: products.name, sku: products.sku }).from(products).limit(100)
        : Promise.resolve([]),
    ]);
  } catch (err) {
    console.warn("[AdminInventoryLedger] DB read fallback:", err);
  }

  return (
    <AdminInventoryLedgerClient
      movements={data.movements}
      grns={data.grns}
      reconciliation={data.reconciliation}
      productOptions={productRows}
    />
  );
}
