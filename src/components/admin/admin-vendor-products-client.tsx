"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Link2,
  Plus,
  CheckCircle2,
  XCircle,
  Search,
  Power,
  Loader2,
  X,
  ClipboardCheck,
} from "lucide-react";
import type {
  AdminVendorProductItemDTO,
  VendorProductRequestDTO,
} from "@/features/vendors/product-service";
import {
  adminCreateVendorProductMappingAction,
  adminReviewProductRequestAction,
  adminToggleVendorProductActiveAction,
} from "@/features/vendors/product-actions";
import { formatMoney } from "@/lib/money";

interface AdminVendorProductsClientProps {
  initialMappings: AdminVendorProductItemDTO[];
  initialRequests: VendorProductRequestDTO[];
  vendorOptions: Array<{ id: string; name: string }>;
  productOptions: Array<{ id: string; name: string; sku: string }>;
}

export function AdminVendorProductsClient({
  initialMappings,
  initialRequests,
  vendorOptions,
  productOptions,
}: AdminVendorProductsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"mappings" | "requests">(
    initialRequests.length > 0 ? "requests" : "mappings"
  );
  const [search, setSearch] = useState("");
  const [ownershipFilter, setOwnershipFilter] = useState("all");
  const [conditionFilter, setConditionFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Create mapping modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [vendorId, setVendorId] = useState(vendorOptions[0]?.id ?? "");
  const [productId, setProductId] = useState(productOptions[0]?.id ?? "");
  const [ownershipModel, setOwnershipModel] = useState<"hs_owned" | "vendor_owned">("hs_owned");
  const [condition, setCondition] = useState<"new" | "used">("new");
  const [vendorProductCode, setVendorProductCode] = useState("");
  const [priceRupees, setPriceRupees] = useState("");
  const [stockQty, setStockQty] = useState("0");

  const filteredMappings = initialMappings.filter((m) => {
    if (ownershipFilter !== "all" && m.ownershipModel !== ownershipFilter) return false;
    if (conditionFilter !== "all" && m.condition !== conditionFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        m.productName.toLowerCase().includes(q) ||
        m.productSku.toLowerCase().includes(q) ||
        m.vendorName.toLowerCase().includes(q) ||
        (m.vendorProductCode || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const priceMinor = priceRupees ? Math.round(parseFloat(priceRupees) * 100) : null;
    const res = await adminCreateVendorProductMappingAction({
      vendorId,
      productId,
      ownershipModel,
      condition,
      vendorProductCode: vendorProductCode || null,
      vendorPriceMinor: priceMinor,
      vendorStockQuantity: parseInt(stockQty, 10) || 0,
      autoApprove: true,
    });
    setBusy(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to create mapping." });
      return;
    }

    setIsAddOpen(false);
    setFeedback({ type: "success", message: "Vendor-product mapping created and approved." });
    router.refresh();
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    setBusy(true);
    const res = await adminToggleVendorProductActiveAction({ vendorProductId: id, isActive });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update status." });
      return;
    }
    router.refresh();
  };

  const handleReviewRequest = async (requestId: string, decision: "approved" | "rejected") => {
    setBusy(true);
    const res = await adminReviewProductRequestAction({ requestId, decision });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to review request." });
      return;
    }
    setFeedback({ type: "success", message: `Request ${decision}.` });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember shrink-0">
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900 tracking-tight">
              Vendor Products ({initialMappings.length})
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              View and manage spare parts listed by active vendors.
            </p>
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

      <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200/90 p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product, SKU, vendor, or vendor code..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:border-ember"
              />
            </div>

            <select
              value={ownershipFilter}
              onChange={(e) => setOwnershipFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50 font-medium"
            >
              <option value="all">All Ownership Models</option>
              <option value="hs_owned">HS-Owned Stock</option>
              <option value="vendor_owned">Vendor-Owned Stock</option>
            </select>

            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50 font-medium"
            >
              <option value="all">All Conditions</option>
              <option value="new">New</option>
              <option value="used">Used / Pre-Owned</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
            {filteredMappings.length === 0 ? (
              <div className="p-10 text-center text-xs text-gray-500">
                No vendor-product mappings match your filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] tracking-wider font-bold">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Vendor</th>
                      <th className="py-3 px-4">Ownership</th>
                      <th className="py-3 px-4">Condition</th>
                      <th className="py-3 px-4">Vendor Price / Stock</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredMappings.map((m) => (
                      <tr key={m.id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-gray-900">{m.productName}</div>
                          <div className="text-[11px] text-gray-500 font-mono">{m.productSku}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-800">{m.vendorName}</div>
                          {m.vendorProductCode && (
                            <div className="text-[11px] text-gray-500 font-mono">
                              Code: {m.vendorProductCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              m.ownershipModel === "hs_owned"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-purple-50 text-purple-700 border-purple-200"
                            }`}
                          >
                            {m.ownershipModel === "hs_owned" ? "HS-Owned" : "Vendor-Owned"}
                          </span>
                        </td>
                        <td className="py-3 px-4 uppercase font-bold text-[11px] text-gray-700">
                          {m.condition}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-gray-900">
                            {m.vendorPriceMinor !== null ? formatMoney(m.vendorPriceMinor) : "—"}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            Reported Stock: {m.vendorStockQuantity}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              m.isActive
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {m.isActive ? "Active" : m.approvalStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {m.approvalStatus === "approved" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleToggleActive(m.id, !m.isActive)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 hover:border-ember hover:text-ember cursor-pointer"
                            >
                              <Power className="w-3 h-3" />
                              <span>{m.isActive ? "Deactivate" : "Activate"}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

      {/* Map Vendor Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#090D18] text-white flex items-center justify-between">
              <h2 className="text-sm font-black">Map Vendor to Catalogue Product</h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateMapping} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Vendor</label>
                <select
                  required
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {vendorOptions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Catalogue Product</label>
                <select
                  required
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                >
                  {productOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Ownership Model</label>
                  <select
                    value={ownershipModel}
                    onChange={(e) =>
                      setOwnershipModel(e.target.value as "hs_owned" | "vendor_owned")
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  >
                    <option value="hs_owned">HS-Owned Stock</option>
                    <option value="vendor_owned">Vendor-Owned Stock</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Condition</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as "new" | "used")}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  >
                    <option value="new">New</option>
                    <option value="used">Used / Pre-Owned</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Vendor Code</label>
                  <input
                    type="text"
                    value={vendorProductCode}
                    onChange={(e) => setVendorProductCode(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                    placeholder="e.g. 1500"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 font-bold text-gray-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-primary px-5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Mapping</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
