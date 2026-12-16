import React from "react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, PERMISSIONS, hasRole, hasPermission } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminNewProductForm } from "@/components/admin/admin-new-product-form";
import { getAdminBrands, getAdminCategories, getBrandCarModels } from "@/features/admin/service";

const NON_INDIAN_BRANDS = new Set([
  "bmw", "mercedes-benz", "mercedes", "brembo", "denso", "valeo",
  "mann-filter", "mann", "gates", "kyb", "ngk", "gabriel", "bosch",
  "volkswagen", "skoda", "ford", "renault", "nissan", "hyundai",
  "hyundai-mobis", "toyota", "toyota-genuine", "honda", "honda-genuine", "kia",
]);

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Add Product — Admin Console — HS Spare Parts",
  description: "Register a new spare part listing with explicit condition classification.",
};

export default async function AdminNewProductPage() {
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

  const [categories, adminBrands, brandCarModels] = await Promise.all([
    getAdminCategories(),
    getAdminBrands(),
    getBrandCarModels({ allowPublic: true }),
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
    <AdminNewProductForm
      categories={categories}
      brands={activeBrands}
      brandCarModels={brandCarModels}
    />
  );
}
