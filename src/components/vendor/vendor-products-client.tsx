"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  Plus,
  Search,
  Edit3,
  CheckCircle2,
  Loader2,
  X,
  Boxes,
  BadgeCheck,
  Wrench,
  AlertTriangle,
  AlertCircle,
  Trash2,
} from "lucide-react";
import {
  vendorSubmitChangeRequestAction,
  deleteVendorProductAction,
} from "@/features/vendors/product-actions";
import { formatMoney } from "@/lib/money";

interface VendorProductItem {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  ownershipModel: string;
  condition: string;
  vendorProductCode: string | null;
  vendorPriceMinor: number | null;
  vendorStockQuantity: number;
  approvalStatus: string;
  isActive: boolean;
  reviewNotes: string | null;
}

interface VendorProductsClientProps {
  vendorId: string;
  canWrite: boolean;
  mappings: VendorProductItem[];
  requests?: unknown[];
  catalogueOptions?: unknown[];
}

export function VendorProductsClient({
  vendorId,
  canWrite,
  mappings,
}: VendorProductsClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [conditionFilter, setConditionFilter] = useState<"all" | "new" | "used">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [stockFilter, setStockFilter] = useState<"all" | "out_of_stock">("all");

  const [productToDelete, setProductToDelete] = useState<VendorProductItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await deleteVendorProductAction(productToDelete.productId);
      if (!res.success) {
        setDeleteError(res.error || "Failed to delete product.");
        setIsDeleting(false);
        return;
      }
      const deletedName = productToDelete.productName;
      setProductToDelete(null);
      setIsDeleting(false);
      setFeedback({ type: "success", message: `Product "${deletedName}" deleted successfully.` });
      router.refresh();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete product.");
      setIsDeleting(false);
    }
  };

  // Quick Price & Stock Edit Modal
  const [editingItem, setEditingItem] = useState<VendorProductItem | null>(null);
  const [editPriceRupees, setEditPriceRupees] = useState("");
  const [editStockQty, setEditStockQty] = useState("0");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const stats = useMemo(() => {
    const total = mappings.length;
    const active = mappings.filter((m) => m.isActive).length;
    const newParts = mappings.filter((m) => m.condition === "new").length;
    const usedParts = mappings.filter((m) => m.condition === "used").length;
    return { total, active, newParts, usedParts };
  }, [mappings]);

  const outOfStockItems = useMemo(() => {
    return mappings.filter((m) => m.vendorStockQuantity <= 0);
  }, [mappings]);

  const filteredMappings = useMemo(() => {
    return mappings.filter((m) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          m.productName.toLowerCase().includes(q) ||
          m.productSku.toLowerCase().includes(q) ||
          (m.vendorProductCode && m.vendorProductCode.toLowerCase().includes(q));
        if (!matches) return false;
      }
      if (conditionFilter !== "all" && m.condition !== conditionFilter) return false;
      if (statusFilter === "active" && !m.isActive) return false;
      if (statusFilter === "inactive" && m.isActive) return false;
      if (stockFilter === "out_of_stock" && m.vendorStockQuantity > 0) return false;
      return true;
    });
  }, [mappings, searchQuery, conditionFilter, statusFilter, stockFilter]);

  const openEditModal = (item: VendorProductItem) => {
    setEditingItem(item);
    setEditPriceRupees(
      item.vendorPriceMinor !== null ? String((item.vendorPriceMinor / 100).toFixed(2)) : ""
    );
    setEditStockQty(String(item.vendorStockQuantity));
    setFeedback(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    setBusy(true);
    setFeedback(null);
    const parsedPrice = parseFloat(editPriceRupees);
    const res = await vendorSubmitChangeRequestAction({
      vendorId,
      vendorProductId: editingItem.id,
      proposedPriceMinor: !isNaN(parsedPrice) && parsedPrice >= 0 ? Math.round(parsedPrice * 100) : null,
      proposedStockQuantity: Math.max(0, parseInt(editStockQty, 10) || 0),
    });
    setBusy(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update spare part." });
      return;
    }

    setEditingItem(null);
    setFeedback({ type: "success", message: "Price & stock updated successfully." });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Spare Parts Catalogue</h1>
            <p className="text-xs text-gray-500">
              Add and manage your automotive spare parts, pricing, and stock availability.
            </p>
          </div>
        </div>

        {canWrite && (
          <Link
            href="/vendor/products/new"
            className="btn-primary px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Spare Part</span>
          </Link>
        )}
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#0D2448] flex items-center justify-center shrink-0">
            <Boxes className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500">Total Parts</p>
            <p className="text-lg font-black text-gray-900">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500">Active</p>
            <p className="text-lg font-black text-gray-900">{stats.active}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <BadgeCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500">New Parts</p>
            <p className="text-lg font-black text-gray-900">{stats.newParts}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 flex items-center gap-3 shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500">Pre-Owned</p>
            <p className="text-lg font-black text-gray-900">{stats.usedParts}</p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Out of Stock Alert Banner */}
      {outOfStockItems.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-extrabold text-red-900">
                {outOfStockItems.length} spare part{outOfStockItems.length > 1 ? "s are" : " is"} currently Out of Stock
              </p>
              <p className="text-[11px] text-red-700 mt-0.5">
                {outOfStockItems.slice(0, 3).map((m) => m.productName).join(", ")}
                {outOfStockItems.length > 3 ? ` +${outOfStockItems.length - 3} more` : ""} — still visible on storefront as Out of Stock until you restock.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setStockFilter((prev) => (prev === "out_of_stock" ? "all" : "out_of_stock"))
            }
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer self-start sm:self-center"
          >
            {stockFilter === "out_of_stock" ? "Show All Parts" : "View Out of Stock"}
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-gray-200/90 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by spare part name or SKU..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value as "all" | "new" | "used")}
            className="px-3 py-2 text-xs font-semibold border border-gray-200 rounded-xl bg-white text-gray-700 focus:outline-none focus:border-ember"
          >
            <option value="all">All Conditions</option>
            <option value="new">New Only</option>
            <option value="used">Used / Pre-Owned</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
            className="px-3 py-2 text-xs font-semibold border border-gray-200 rounded-xl bg-white text-gray-700 focus:outline-none focus:border-ember"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive / Draft</option>
          </select>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <span className="font-black text-xs uppercase tracking-wider text-gray-700">
            My Spare Parts ({filteredMappings.length})
          </span>
        </div>

        {filteredMappings.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">
                {mappings.length === 0 ? "No spare parts added yet" : "No matching spare parts found"}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {mappings.length === 0
                  ? "Add your first spare part with pricing, vehicle fitment, and stock."
                  : "Try adjusting your search or filter criteria."}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px]">
                  <th className="py-3 px-4">Spare Part &amp; SKU</th>
                  <th className="py-3 px-4">Condition</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Stock Qty</th>
                  <th className="py-3 px-4">Status</th>
                  {canWrite && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredMappings.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-gray-900">{m.productName}</div>
                      <div className="text-[11px] text-gray-500 font-mono">{m.productSku}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          m.condition === "new"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {m.condition}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">
                      {m.vendorPriceMinor !== null ? formatMoney(m.vendorPriceMinor) : "—"}
                    </td>
                    <td className="py-3 px-4 font-semibold text-gray-800">
                      {m.vendorStockQuantity <= 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          Out of Stock (0)
                        </span>
                      ) : (
                        <span>{m.vendorStockQuantity}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          m.isActive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-gray-100 text-gray-600 border border-gray-200"
                        }`}
                      >
                        {m.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/vendor/products/${m.productId}/edit`}
                            className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:border-gray-900 hover:text-gray-900 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Product</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setProductToDelete(m);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Price / Stock Update Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#090D18] text-white flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black">Update Price &amp; Stock</h2>
                <p className="text-[11px] text-gray-400 truncate max-w-xs">
                  {editingItem.productName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Selling Price (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editPriceRupees}
                  onChange={(e) => setEditPriceRupees(e.target.value)}
                  placeholder="e.g. 1450.00"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Available Stock Qty</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editStockQty}
                  onChange={(e) => setEditStockQty(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-primary px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Matches Admin Products Modal) */}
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
                  <strong className="text-gray-800">&ldquo;{productToDelete.productName}&rdquo;</strong>?
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1 text-gray-600">
              <div className="flex justify-between">
                <span className="font-semibold text-gray-500">SKU:</span>
                <span className="font-mono text-gray-900">{productToDelete.productSku}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-gray-500">Condition:</span>
                <span className="font-bold text-gray-900 uppercase">{productToDelete.condition}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-gray-500">Price:</span>
                <span className="font-bold text-gray-900">
                  {productToDelete.vendorPriceMinor != null
                    ? formatMoney(productToDelete.vendorPriceMinor)
                    : "—"}
                </span>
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
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isDeleting ? "Deleting..." : "Delete Permanently"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
