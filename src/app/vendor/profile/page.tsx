import React from "react";
import { redirect } from "next/navigation";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { VendorProfileClient } from "@/components/vendor/vendor-profile-client";

export const dynamic = "force-dynamic";

export default async function VendorProfilePage() {
  const session = await getCurrentVendorSession();

  if (session.status === "unauthenticated") {
    redirect("/vendor/login");
  }

  if (session.status !== "active") {
    return <VendorStatusGate resolution={session} />;
  }

  const canEdit = hasVendorPermission(
    session.context.membershipRole,
    VENDOR_PERMISSIONS.PROFILE_WRITE
  );

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <VendorProfileClient profile={session.profile} canEdit={canEdit} />
    </VendorPortalShell>
  );
}
