"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  Plus,
  Search,
  Filter,
  ExternalLink,
  Edit,
  Trash2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
  Tag,
  FolderTree,
  Boxes,
  Wrench,
  ArrowUpDown,
  Car,
} from "lucide-react";
import type { AdminProductListItem, AdminCategoryItem } from "@/features/admin/service";
import { deleteAdminProductAction, deleteAllAdminProductsAction } from "@/features/admin/actions";
import { formatMoney } from "@/lib/money";

interface AdminProductsClientProps {
  initialProducts: AdminProductListItem[];
  categories: AdminCategoryItem[];
}

export function AdminProductsClient({
  initialProducts,
  categories,
}: AdminProductsClientProps) {
  const router = useRouter();
  const [products, setProducts] = useState<AdminProductListItem[]>(initialProducts);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  // Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCondition, setSelectedCondition] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedStockFilter, setSelectedStockFilter] = useState<"all" | "out_of_stock" | "in_stock">("all");
  const [sortBy, setSortBy] = useState<"name" | "price-asc" | "price-desc">("name");

  // Delete Modal State
  const [productToDelete, setProductToDelete] = useState<AdminProductListItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Statistics
  const stats = useMemo(() => {
    const total = products.length;
    const active = products.filter((p) => p.status === "active").length;
    const used = products.filter((p) => p.condition === "used").length;
    const newParts = products.filter((p) => p.condition === "new").length;
    return { total, active, used, newParts };
  }, [products]);

  const outOfStockProducts = useMemo(() => {
    return products.filter((p) => (p.stockQuantity ?? 0) <= 0);
  }, [products]);
  const availableBrands = useMemo(() => {
    const brandSet = new Set<string>();
    for (const p of products) {
      if (p.brandName) brandSet.add(p.brandName);
    }
    return Array.from(brandSet).sort();
  }, [products]);

  // Filtered and Sorted Products
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        // Search Filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matches =
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.brandName.toLowerCase().includes(q) ||
            p.categoryName.toLowerCase().includes(q) ||
            (p.subcategoryId && p.subcategoryId.toLowerCase().includes(q)) ||
            (p.fitmentHint && p.fitmentHint.toLowerCase().includes(q));
          if (!matches) return false;
        }

        // Condition Filter
        if (selectedCondition !== "all" && p.condition !== selectedCondition) {
          return false;
        }

        // Category Filter
        if (selectedCategory !== "all") {
          const pCatSlug = (p.categorySlug || p.categoryName).toLowerCase();
          if (pCatSlug !== selectedCategory.toLowerCase()) return false;
        }

        // Status Filter
        if (selectedStatus !== "all" && p.status !== selectedStatus) {
          return false;
        }

        // Stock Filter
        if (selectedStockFilter === "out_of_stock" && (p.stockQuantity ?? 0) > 0) {
          return false;
        }
        if (selectedStockFilter === "in_stock" && (p.stockQuantity ?? 0) <= 0) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "price-asc") return a.priceMinor - b.priceMinor;
        if (sortBy === "price-desc") return b.priceMinor - a.priceMinor;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      });
  }, [products, searchQuery, selectedCondition, selectedCategory, selectedStatus, selectedStockFilter, sortBy]);

  const handleConfirmDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await deleteAdminProductAction(productToDelete.id);
      if (!res.success) {
        setDeleteError(res.error || "Failed to delete product.");
        return;
      }

      setProducts((prev) => prev.filter((p) => p.id !== productToDelete.id));
      setActionSuccess(`Product "${productToDelete.name}" deleted successfully!`);
      setTimeout(() => setActionSuccess(null), 5000);
      setProductToDelete(null);
      router.refresh();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : "Unexpected error deleting product.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    setIsDeletingAll(true);
    setDeleteAllError(null);

    try {
      const res = await deleteAllAdminProductsAction();
      if (!res.success) {
        setDeleteAllError(res.error || "Failed to delete all products.");
        return;
      }

      setProducts([]);
      setShowDeleteAllModal(false);
      setActionSuccess("All products removed successfully!");
      setTimeout(() => setActionSuccess(null), 5000);
      router.refresh();
    } catch (err: unknown) {
      setDeleteAllError(err instanceof Error ? err.message : "Unexpected error deleting all products.");
    } finally {
      setIsDeletingAll(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    selectedCondition !== "all" ||
    selectedCategory !== "all" ||
    selectedStatus !== "all" ||
    selectedStockFilter !== "all";

  const clearAllFilters = () => {
    setSearchQuery("");
    setSelectedCondition("all");
    setSelectedCategory("all");
    setSelectedStatus("all");
    setSelectedStockFilter("all");
    setSortBy("name");
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                Products & Inventory
              </h1>
              <p className="text-xs sm:text-sm text-gray-500">
                Browse, search, edit, and manage all automotive replacement spare parts.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {products.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleteAllError(null);
                setShowDeleteAllModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All</span>
            </button>
          )}
          <Link
            href="/admin/products/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ember text-white text-xs font-bold hover:bg-ember/90 transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add New Product</span>
          </Link>
        </div>
      </div>

      {/* Success Alert */}
      {actionSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-gray-500 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Products</span>
            <Boxes className="w-4 h-4 text-gray-400" />
          </div>
          <div className="text-2xl font-black text-gray-900">{stats.total}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">In catalogue catalog</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-600 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-700">{stats.active}</div>
          <div className="text-[11px] text-emerald-600 mt-0.5">Published & purchasable</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-amber-600 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Used / Pre-Owned</span>
            <Wrench className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-700">{stats.used}</div>
          <div className="text-[11px] text-amber-600 mt-0.5">Inspected OEM used parts</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-blue-600 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Brand New</span>
            <Tag className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-blue-700">{stats.newParts}</div>
          <div className="text-[11px] text-blue-600 mt-0.5">Factory sealed genuine parts</div>
        </div>
      </div>

      {/* Out of Stock Alert Banner */}
      {outOfStockProducts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-extrabold text-red-900">
                {outOfStockProducts.length} spare part{outOfStockProducts.length > 1 ? "s are" : " is"} currently Out of Stock
              </p>
              <p className="text-[11px] text-red-700 mt-0.5">
                {outOfStockProducts.slice(0, 3).map((p) => p.name).join(", ")}
                {outOfStockProducts.length > 3 ? ` +${outOfStockProducts.length - 3} more` : ""} — still visible on storefront as Out of Stock until you restock.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setSelectedStockFilter((prev) =>
                prev === "out_of_stock" ? "all" : "out_of_stock"
              )
            }
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer self-start sm:self-center"
          >
            {selectedStockFilter === "out_of_stock" ? "Show All Products" : "View Out of Stock"}
          </button>
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by part name, SKU, brand, model, category..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:border-ember focus:ring-1 focus:ring-ember/20 transition-all text-gray-900 bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Condition Filter */}
          <select
            value={selectedCondition}
            onChange={(e) => setSelectedCondition(e.target.value)}
            className="w-full md:w-44 px-3 py-2 text-xs rounded-xl border border-gray-200 text-gray-700 font-medium focus:outline-none focus:border-ember bg-white cursor-pointer"
          >
            <option value="all">All Conditions</option>
            <option value="new">Brand New</option>
            <option value="used">Used (Pre-owned)</option>
            <option value="refurbished">Refurbished</option>
          </select>

          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full md:w-48 px-3 py-2 text-xs rounded-xl border border-gray-200 text-gray-700 font-medium focus:outline-none focus:border-ember bg-white cursor-pointer"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full md:w-36 px-3 py-2 text-xs rounded-xl border border-gray-200 text-gray-700 font-medium focus:outline-none focus:border-ember bg-white cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          {/* Sort Selector */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "name" | "price-asc" | "price-desc")}
            className="w-full md:w-40 px-3 py-2 text-xs rounded-xl border border-gray-200 text-gray-700 font-medium focus:outline-none focus:border-ember bg-white cursor-pointer"
          >
            <option value="name">Sort by Name</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs text-ember hover:underline font-bold px-2 py-1 whitespace-nowrap cursor-pointer shrink-0"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs font-semibold text-gray-500 pt-1">
          <span>
            Showing <strong className="text-gray-900">{filteredProducts.length}</strong> of{" "}
            <strong className="text-gray-900">{products.length}</strong> products
          </span>
        </div>
      </div>

      {/* Products Table */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-400 mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-gray-900">No products found</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            {hasActiveFilters
              ? "No products match the selected search filters. Try resetting the filters."
              : "There are currently no products in the inventory catalogue."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold hover:bg-gray-200 transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/80 text-gray-500 font-bold border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Product Details</th>
                  <th className="py-3 px-3">Brand & Fitment</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Condition</th>
                  <th className="py-3 px-3">Price</th>
                  <th className="py-3 px-3">Stock</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.map((prod) => {
                  const conditionBadge =
                    prod.condition === "used" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        Used
                      </span>
                    ) : (prod.condition as string) === "refurbished" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                        Refurbished
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        Brand New
                      </span>
                    );

                  const statusBadge =
                    prod.status === "active" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : prod.status === "draft" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500">
                        <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                        Draft
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                        Archived
                      </span>
                    );

                  return (
                    <tr key={prod.id} className="hover:bg-gray-50/70 transition-colors">
                      {/* Product Thumbnail + Title + SKU */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-gray-400" />
                            )}
                          </div>
                          <div className="min-w-0 max-w-xs">
                            <span
                              className="font-bold text-gray-900 block truncate text-xs hover:text-ember transition-colors"
                              title={prod.name}
                            >
                              {prod.name}
                            </span>
                            <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-mono mt-0.5">
                              <span>SKU: {prod.sku}</span>
                              {prod.subcategoryId && (
                                <>
                                  <span>•</span>
                                  <span className="text-gray-600 font-sans capitalize">
                                    {prod.subcategoryId.replace(/-/g, " ")}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Brand & Fitment */}
                      <td className="py-3 px-3">
                        <div className="min-w-0">
                          <span className="font-bold text-gray-900 block truncate">
                            {prod.brandName || "Generic"}
                          </span>
                          {prod.fitmentHint && (
                            <span className="text-[10px] text-gray-500 block truncate max-w-xs" title={prod.fitmentHint}>
                              {prod.fitmentHint}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-gray-100 text-gray-700">
                          {prod.categoryName || "Automotive"}
                        </span>
                      </td>

                      {/* Condition */}
                      <td className="py-3 px-3">
                        {conditionBadge}
                      </td>

                      {/* Price */}
                      <td className="py-3 px-3 font-bold text-gray-900">
                        {formatMoney(prod.priceMinor)}
                      </td>

                      {/* Stock */}
                      <td className="py-3 px-3">
                        {(prod.stockQuantity ?? 0) <= 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            Out of Stock (0)
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {prod.stockQuantity} in stock
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3">
                        {statusBadge}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Storefront Link */}
                          <Link
                            href={`/products/${prod.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                            title="View on storefront"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>

                          {/* Edit Product */}
                          <Link
                            href={`/admin/products/${prod.id}/edit`}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-ember hover:bg-orange-50 transition-colors"
                            title="Edit product"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </Link>

                          {/* Delete Product */}
                          <button
                            type="button"
                            onClick={() => {
                              setProductToDelete(prod);
                              setDeleteError(null);
                            }}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete product"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation Modal */}
      {productToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full border border-gray-200 p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold text-gray-900 leading-tight">
                  Delete Spare Part?
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Are you sure you want to permanently delete{" "}
                  <strong className="text-gray-800">&ldquo;{productToDelete.name}&rdquo;</strong>?
                  This action cannot be undone.
                </p>
              </div>
            </div>

            {/* Product Summary Box */}
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1 text-gray-600">
              <div className="flex justify-between">
                <span className="font-semibold text-gray-500">SKU:</span>
                <span className="font-mono text-gray-900">{productToDelete.sku}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-gray-500">Brand:</span>
                <span className="font-bold text-gray-900">{productToDelete.brandName}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-gray-500">Price:</span>
                <span className="font-bold text-gray-900">{formatMoney(productToDelete.priceMinor)}</span>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setProductToDelete(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isDeleting ? "Deleting..." : "Delete Part"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Products Confirmation Modal */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full border border-gray-200 p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold text-gray-900 leading-tight">
                  Delete All Spare Parts?
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  This will permanently delete all <strong>{products.length}</strong> products from the admin catalogue. This action cannot be undone.
                </p>
              </div>
            </div>

            {deleteAllError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteAllError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingAll}
                onClick={() => {
                  setShowDeleteAllModal(false);
                  setDeleteAllError(null);
                }}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingAll}
                onClick={handleConfirmDeleteAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeletingAll && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isDeletingAll ? "Deleting All..." : "Delete All Products"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
