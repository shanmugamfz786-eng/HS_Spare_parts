import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { listAdminVendors } from "@/features/vendors/admin-service";
import { AdminVendorsClient } from "@/components/admin/admin-vendors-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vendor Management — HS Spare Parts Admin",
  description: "Register, review, approve, and manage supplier and marketplace seller organizations.",
};

interface AdminVendorsPageProps {
  searchParams: Promise<{
    search?: string;
    status?: string;
    capability?: string;
    page?: string;
  }>;
}

export default async function AdminVendorsPage({ searchParams }: AdminVendorsPageProps) {
  noStore();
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
  const search = resolved.search ?? "";
  const status = resolved.status ?? "all";
  const capability = resolved.capability ?? "all";
  const page = Number(resolved.page ?? "1") || 1;

  let data: Awaited<ReturnType<typeof listAdminVendors>> = {
    items: [],
    totalCount: 0,
    page,
    pageSize: 20,
    totalPages: 0,
  };

  let loadError: string | null = null;
  try {
    data = await listAdminVendors(
      {
        search,
        status: status as never,
        capability: capability as never,
        page,
        pageSize: 20,
      },
      currentUser
    );
  } catch (err) {
    loadError = err instanceof Error ? err.message : String(err);
    console.warn("[AdminVendors] DB read fallback:", loadError);
  }

  return (
    <>
      {loadError && (
        <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
          Failed to load vendors: {loadError}
        </div>
      )}
      <AdminVendorsClient
        initialItems={data.items}
        initialTotalCount={data.totalCount}
        initialPage={data.page}
        initialPageSize={data.pageSize}
        initialTotalPages={data.totalPages}
        initialSearch={search}
        initialStatus={status}
        initialCapability={capability}
      />
    </>
  );
}
