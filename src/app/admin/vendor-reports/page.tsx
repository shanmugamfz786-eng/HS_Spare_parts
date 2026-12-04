import React from "react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import {
  getAdminVendorReportData,
  type VendorReportType,
} from "@/features/vendors/reports-service";
import { AdminVendorReportsClient } from "@/components/admin/admin-vendor-reports-client";

export const dynamic = "force-dynamic";

export default async function AdminVendorReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    reportType?: string;
    search?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  }>;
}) {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR]) ||
      hasPermission(currentUser.permissions, PERMISSIONS.ADMIN_ACCESS));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  const resolved = await searchParams;
  const reportType = (resolved.reportType || "vendors") as VendorReportType;
  const search = resolved.search || "";
  const status = resolved.status || "all";
  const dateFrom = resolved.dateFrom || "";
  const dateTo = resolved.dateTo || "";

  let data: Awaited<ReturnType<typeof getAdminVendorReportData>> = {
    reportType,
    headers: [],
    rows: [],
    totalRows: 0,
  };

  try {
    data = await getAdminVendorReportData(
      { reportType, search, status, dateFrom, dateTo, page: 1, pageSize: 50 },
      currentUser
    );
  } catch (err) {
    console.warn("[AdminVendorReports] DB read fallback:", err);
  }

  return (
    <AdminVendorReportsClient
      reportType={data.reportType}
      headers={data.headers}
      rows={data.rows}
      initialSearch={search}
      initialStatus={status}
      initialDateFrom={dateFrom}
      initialDateTo={dateTo}
    />
  );
}
