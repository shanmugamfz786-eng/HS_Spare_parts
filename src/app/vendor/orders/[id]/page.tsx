import React from "react";
import { notFound, redirect } from "next/navigation";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { getSellerOrderDetail } from "@/features/vendors/marketplace-order-service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { VendorOrderDetailClient } from "@/components/vendor/vendor-order-detail-client";

export const dynamic = "force-dynamic";

export default async function VendorOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentVendorSession();
  if (session.status === "unauthenticated") redirect("/vendor/login");
  if (session.status !== "active") return <VendorStatusGate resolution={session} />;

  const { id } = await params;
  const order = await getSellerOrderDetail(
    session.context.vendorId,
    id,
    session.context.userId
  );
  if (!order) notFound();

  const canFulfill = hasVendorPermission(
    session.context.membershipRole,
    VENDOR_PERMISSIONS.ORDERS_FULFILL
  );

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <VendorOrderDetailClient
        order={order}
        vendorId={session.context.vendorId}
        canFulfill={canFulfill}
      />
    </VendorPortalShell>
  );
}
