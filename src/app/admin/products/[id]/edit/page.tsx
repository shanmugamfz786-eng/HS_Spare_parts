import React from "react";
import { notFound } from "next/navigation";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, PERMISSIONS, hasRole, hasPermission } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { getAdminProductById, getAdminBrands, getAdminCategories, getBrandCarModels } from "@/features/admin/service";
import { AdminEditProductForm } from "@/components/admin/admin-edit-product-form";

const NON_INDIAN_BRANDS = new Set([
  "bmw", "mercedes-benz", "mercedes", "brembo", "denso", "valeo",
  "mann-filter", "mann", "gates", "kyb", "ngk", "gabriel", "bosch",
  "volkswagen", "skoda", "ford", "renault", "nissan", "hyundai",
  "hyundai-mobis", "toyota", "toyota-genuine", "honda", "honda-genuine", "kia",
]);

export const metadata = {
  title: "Edit Product — Admin Console — HS Spare Parts",
  description: "Modify spare part specifications, condition disclosures, and image gallery.",
};

interface AdminEditProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function AdminEditProductPage({ params }: AdminEditProductPageProps) {
  const { id } = await params;
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [
      ROLES.ADMINISTRATOR,
      ROLES.SUPER_ADMINISTRATOR,
      ROLES.CATALOGUE_MANAGER,
    ]) || hasPermission(currentUser.permissions, PERMISSIONS.CATALOGUE_WRITE));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  const [product, categories, adminBrands, brandCarModels] = await Promise.all([
    getAdminProductById(id, currentUser),
    getAdminCategories(currentUser),
    getAdminBrands(currentUser),
    getBrandCarModels({ allowPublic: true }),
  ]);

  if (!product) {
    notFound();
  }

  const activeBrands = adminBrands
    .filter(
      (b) =>
        b.status === "active" &&
        !NON_INDIAN_BRANDS.has(b.slug.toLowerCase()) &&
        !NON_INDIAN_BRANDS.has(b.name.toLowerCase())
    )
    .map((b) => ({ name: b.name, slug: b.slug }));

  return (
    <AdminEditProductForm
      initialProduct={product}
      categories={categories}
      brands={activeBrands}
      brandCarModels={brandCarModels}
    />
  );
}
