import React from "react";
import { getAdminCategories } from "@/features/admin/service";
import { AdminCategoriesManagementClient } from "@/components/admin/admin-categories-management-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Category Management | HS Admin",
  description: "Create and manage top-level product categories for HS Spare Parts.",
};

export default async function AdminCategoriesPage() {
  const categories = await getAdminCategories();

  return <AdminCategoriesManagementClient initialCategories={categories} />;
}
