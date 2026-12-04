import React from "react";
import { redirect } from "next/navigation";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { listVendorOwnProducts } from "@/features/vendors/product-service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { VendorProductsClient } from "@/components/vendor/vendor-products-client";

export const dynamic = "force-dynamic";

export default async function VendorProductsPage() {
  const session = await getCurrentVendorSession();

  if (session.status === "unauthenticated") {
    redirect("/vendor/login");
  }

  if (session.status !== "active") {
    return <VendorStatusGate resolution={session} />;
  }

  const data = await listVendorOwnProducts(session.context.vendorId, session.context.userId);
  const canWrite = hasVendorPermission(
    session.context.membershipRole,
    VENDOR_PERMISSIONS.PRODUCTS_WRITE
  );

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <VendorProductsClient
        vendorId={session.context.vendorId}
        canWrite={canWrite}
        mappings={data.mappings}
        requests={data.requests}
        catalogueOptions={data.catalogueOptions}
      />
    </VendorPortalShell>
  );
}
