import React from "react";
import { notFound, redirect } from "next/navigation";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import {
  getVendorProductDetailForEdit,
  listVendorCategoriesForForm,
} from "@/features/vendors/product-service";
import { getStorefrontBrands } from "@/server/catalogue/storefront-service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { AdminEditProductForm } from "@/components/admin/admin-edit-product-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Edit Spare Part — Vendor Portal — HS Spare Parts",
  description: "Modify your spare part details, return policy, pricing, and photos.",
};

interface VendorEditProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function VendorEditProductPage({
  params,
}: VendorEditProductPageProps) {
  const { id } = await params;
  const session = await getCurrentVendorSession();

  if (session.status === "unauthenticated") {
    redirect("/vendor/login");
  }

  if (session.status !== "active") {
    return <VendorStatusGate resolution={session} />;
  }

  const canWrite = hasVendorPermission(
    session.context.membershipRole,
    VENDOR_PERMISSIONS.PRODUCTS_WRITE
  );

  if (!canWrite) {
    return (
      <VendorPortalShell context={session.context} userEmail={session.userEmail}>
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-xs text-gray-500">
          You do not have permission to edit products for this vendor organization.
        </div>
      </VendorPortalShell>
    );
  }

  const [product, categories, storefrontBrands] = await Promise.all([
    getVendorProductDetailForEdit(id, session.context.userId),
    listVendorCategoriesForForm(),
    getStorefrontBrands(),
  ]);

  if (!product) {
    notFound();
  }

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <AdminEditProductForm
        initialProduct={product}
        categories={categories}
        brands={storefrontBrands.map((b) => ({ name: b.name, slug: b.queryParam }))}
        mode="vendor"
      />
    </VendorPortalShell>
  );
}
