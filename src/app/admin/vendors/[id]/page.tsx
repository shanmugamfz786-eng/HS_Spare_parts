import React from "react";
import { notFound } from "next/navigation";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { getAdminVendorDetail } from "@/features/vendors/admin-service";
import { AdminVendorDetailClient } from "@/components/admin/admin-vendor-detail-client";

export const dynamic = "force-dynamic";

interface AdminVendorDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminVendorDetailPage({ params }: AdminVendorDetailPageProps) {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR]) ||
      hasPermission(currentUser.permissions, PERMISSIONS.ADMIN_ACCESS));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  const { id } = await params;
  const vendor = await getAdminVendorDetail(id, currentUser);

  if (!vendor) {
    notFound();
  }

  return <AdminVendorDetailClient vendor={vendor} />;
}
