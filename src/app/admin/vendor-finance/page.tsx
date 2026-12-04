import React from "react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { getDb } from "@/lib/db";
import { vendors } from "@/lib/db/schema";
import { getAdminFinanceOverview } from "@/features/vendors/finance-service";
import { AdminVendorFinanceClient } from "@/components/admin/admin-vendor-finance-client";

export const dynamic = "force-dynamic";

export default async function AdminVendorFinancePage() {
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
  let overview: Awaited<ReturnType<typeof getAdminFinanceOverview>> = {
    invoices: [],
    rules: [],
    settlements: [],
    ledger: [],
  };
  let vendorRows: Array<{ id: string; name: string }> = [];

  try {
    [overview, vendorRows] = await Promise.all([
      getAdminFinanceOverview(currentUser),
      db ? db.select({ id: vendors.id, name: vendors.businessName }).from(vendors) : Promise.resolve([]),
    ]);
  } catch (err) {
    console.warn("[AdminVendorFinance] DB read fallback:", err);
  }

  return (
    <AdminVendorFinanceClient
      invoices={overview.invoices}
      rules={overview.rules}
      settlements={overview.settlements}
      ledger={overview.ledger}
      vendorOptions={vendorRows}
    />
  );
}
