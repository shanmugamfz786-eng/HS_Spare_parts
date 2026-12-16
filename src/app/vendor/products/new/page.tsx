import React from "react";
import { redirect } from "next/navigation";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { listVendorCategoriesForForm } from "@/features/vendors/product-service";
import { getAdminBrands, getBrandCarModels } from "@/features/admin/service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { AdminNewProductForm } from "@/components/admin/admin-new-product-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Add Spare Part — Vendor Portal — HS Spare Parts",
  description: "Add a new automotive spare part directly to your vendor catalog.",
};

export default async function VendorNewProductPage() {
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
          You do not have permission to add products for this vendor organization.
        </div>
      </VendorPortalShell>
    );
  }

  const [categories, adminBrands, brandCarModels] = await Promise.all([
    listVendorCategoriesForForm(),
    getAdminBrands(null, { allowPublic: true }),
    getBrandCarModels({ allowPublic: true }),
  ]);

  const NON_INDIAN_BRANDS = new Set([
    "bmw", "mercedes-benz", "mercedes", "brembo", "denso", "valeo",
    "mann-filter", "mann", "gates", "kyb", "ngk", "gabriel", "bosch",
    "volkswagen", "skoda", "ford", "renault", "nissan", "hyundai",
    "hyundai-mobis", "toyota", "toyota-genuine", "honda", "honda-genuine", "kia",
  ]);

  const activeBrands = adminBrands
    .filter(
      (b) =>
        b.status === "active" &&
        !NON_INDIAN_BRANDS.has(b.slug.toLowerCase()) &&
        !NON_INDIAN_BRANDS.has(b.name.toLowerCase())
    )
    .map((b) => ({ name: b.name, slug: b.slug }));

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <AdminNewProductForm
        categories={categories}
        brands={activeBrands}
        brandCarModels={brandCarModels}
        mode="vendor"
      />
    </VendorPortalShell>
  );
}
