import React from "react";
import { notFound, redirect } from "next/navigation";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import {
  getVendorProductDetailForEdit,
  listVendorCategoriesForForm,
} from "@/features/vendors/product-service";
import { getAdminBrands, getBrandCarModels } from "@/features/admin/service";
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

  const [product, categories, adminBrands, brandCarModels] = await Promise.all([
    getVendorProductDetailForEdit(id, session.context.userId),
    listVendorCategoriesForForm(),
    getAdminBrands(null, { allowPublic: true }),
    getBrandCarModels({ allowPublic: true }),
  ]);

  if (!product) {
    notFound();
  }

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
      <AdminEditProductForm
        initialProduct={product}
        categories={categories}
        brands={activeBrands}
        brandCarModels={brandCarModels}
        mode="vendor"
      />
    </VendorPortalShell>
  );
}
