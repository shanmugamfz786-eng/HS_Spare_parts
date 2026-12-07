"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Store,
  Search,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  PauseCircle,
  ExternalLink,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Trash2,
} from "lucide-react";
import type { AdminVendorListItemDTO } from "@/features/vendors/admin-service";
import {
  createAdminVendorAction,
  deleteAdminVendorAction,
} from "@/features/vendors/admin-actions";
import type { VendorCapability, VendorStatus } from "@/lib/db/schema/vendors";

interface AdminVendorsClientProps {
  initialItems: AdminVendorListItemDTO[];
  initialTotalCount: number;
  initialPage: number;
  initialPageSize: number;
  initialTotalPages: number;
  initialSearch: string;
  initialStatus: string;
  initialCapability: string;
}

const STATUS_BADGES: Record<
  VendorStatus,
  { label: string; className: string; icon: React.ElementType }
> = {
  active: {
    label: "Active",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
  pending_review: {
    label: "Pending Review",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    icon: Clock,
  },
  suspended: {
    label: "Suspended",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    icon: AlertTriangle,
  },
  rejected: {
    label: "Rejected",
    className: "bg-red-50 text-red-700 border-red-200",
    icon: XCircle,
  },
  inactive: {
    label: "Inactive",
    className: "bg-gray-100 text-gray-600 border-gray-200",
    icon: PauseCircle,
  },
};

export function AdminVendorsClient({
  initialItems,
  initialTotalCount,
  initialPage,
  initialTotalPages,
  initialSearch,
  initialStatus,
  initialCapability,
}: AdminVendorsClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [capabilityFilter, setCapabilityFilter] = useState(initialCapability);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [vendorToDelete, setVendorToDelete] = useState<AdminVendorListItemDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteVendor = async () => {
    if (!vendorToDelete) return;
    setDeleteError(null);
    setIsDeleting(true);
    const res = await deleteAdminVendorAction(vendorToDelete.id);
    setIsDeleting(false);
    if (!res.success) {
      setDeleteError(res.error || "Failed to delete vendor.");
      return;
    }
    setVendorToDelete(null);
    window.location.reload();
  };
  const [businessName, setBusinessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [taxIdentifier, setTaxIdentifier] = useState("");
  const [capabilities, setCapabilities] = useState<VendorCapability[]>(["supplier"]);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const applyFilters = (nextPage = 1, nextStatus = statusFilter, nextCap = capabilityFilter, nextSearch = search) => {
    const params = new URLSearchParams();
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextStatus !== "all") params.set("status", nextStatus);
    if (nextCap !== "all") params.set("capability", nextCap);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.push(qs ? `/admin/vendors?${qs}` : "/admin/vendors");
  };

  const toggleCapability = (cap: VendorCapability) => {
    setCapabilities((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (capabilities.length === 0) {
      setFormError("Select at least one capability (Supplier or Marketplace Seller).");
      return;
    }

    if (!password || password.trim().length < 6) {
      setFormError("Vendor portal password must be at least 6 characters.");
      return;
    }

    setIsSubmitting(true);
    const res = await createAdminVendorAction({
      businessName,
      contactPerson: contactPerson || null,
      businessEmail,
      businessPhone: businessPhone || null,
      taxIdentifier: taxIdentifier || null,
      capabilities,
      password: password.trim(),
    });
    setIsSubmitting(false);

    if (!res.success || !res.data) {
      setFormError(res.error || "Failed to create vendor.");
      return;
    }

    setPassword("");
    setIsCreateOpen(false);
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-ember to-ember-deep flex items-center justify-center text-white shadow-sm shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight">
                Vendor Directory
              </h1>
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                {initialTotalCount} Total
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Register suppliers and marketplace sellers, assign capabilities, and manage verification records.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setIsCreateOpen(true);
          }}
          className="btn-primary px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer self-stretch sm:self-auto shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Register Vendor</span>
        </button>
      </div>

      {/* Quick KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-gray-200/90 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total Vendors</p>
          <p className="text-2xl font-black text-gray-900 mt-1">{initialTotalCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200/90 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Active</p>
          <p className="text-2xl font-black text-gray-900 mt-1">
            {initialItems.filter((v) => v.status === "active").length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200/90 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Pending Review</p>
          <p className="text-2xl font-black text-gray-900 mt-1">
            {initialItems.filter((v) => v.status === "pending_review").length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200/90 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Suppliers</p>
          <p className="text-2xl font-black text-gray-900 mt-1">
            {initialItems.filter((v) => v.capabilities.some((c) => c.capability === "supplier" && c.status !== "inactive")).length}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters(1);
          }}
          className="relative flex-1"
        >
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by business name, email, vendor code, or contact..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            applyFilters(1, e.target.value, capabilityFilter);
          }}
          className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50 text-gray-800 font-medium focus:outline-none focus:border-ember"
        >
          <option value="all">All Statuses</option>
          <option value="pending_review">Pending Review</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
          <option value="inactive">Inactive</option>
        </select>

        <select
          value={capabilityFilter}
          onChange={(e) => {
            setCapabilityFilter(e.target.value);
            applyFilters(1, statusFilter, e.target.value);
          }}
          className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-50 text-gray-800 font-medium focus:outline-none focus:border-ember"
        >
          <option value="all">All Capabilities</option>
          <option value="supplier">Supplier</option>
          <option value="marketplace_seller">Marketplace Seller</option>
        </select>

        <button
          type="button"
          onClick={() => applyFilters(1)}
          className="px-4 py-2 rounded-xl bg-[#090D18] text-white text-xs font-bold hover:bg-gray-800 transition-colors cursor-pointer"
        >
          Filter
        </button>
      </div>

      {/* Vendors Table */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden">
        {initialItems.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Store className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-sm font-bold text-gray-900">No vendors found</p>
            <p className="text-xs text-gray-500">
              Try adjusting your search filters or register a new vendor organization.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-gray-100">
              {initialItems.map((v) => {
                const badge = STATUS_BADGES[v.status] || STATUS_BADGES.pending_review;
                const BadgeIcon = badge.icon;
                return (
                  <div key={v.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/admin/vendors/${v.id}`}
                          className="font-bold text-sm text-gray-900 hover:text-ember transition-colors block truncate"
                        >
                          {v.businessName}
                        </Link>
                        <p className="text-[11px] text-gray-500 truncate">{v.businessEmail}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.className}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
                      <span>{v.contactPerson || "—"} {v.businessPhone ? `• ${v.businessPhone}` : ""}</span>
                      <span className="font-mono text-gray-500">{v.vendorCode || "Pending"}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1">
                        {v.capabilities
                          .filter((c) => c.status !== "inactive")
                          .map((c) => (
                            <span
                              key={c.capability}
                              className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-semibold"
                            >
                              {c.capability === "supplier" ? "Supplier" : "Marketplace"}
                            </span>
                          ))}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Link
                          href={`/admin/vendors/${v.id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-ember hover:underline"
                        >
                          <span>Manage</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setVendorToDelete(v);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] tracking-wider font-bold">
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Capabilities</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {initialItems.map((v) => {
                  const badge = STATUS_BADGES[v.status] || STATUS_BADGES.pending_review;
                  const BadgeIcon = badge.icon;
                  return (
                    <tr key={v.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center font-black text-xs text-gray-700 shrink-0">
                            {v.businessName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/admin/vendors/${v.id}`}
                              className="font-bold text-gray-900 hover:text-ember transition-colors block truncate"
                            >
                              {v.businessName}
                            </Link>
                            <span className="text-[11px] text-gray-500 truncate block">{v.businessEmail}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-gray-700">
                        {v.vendorCode || <span className="text-gray-400 italic">Pending</span>}
                      </td>
                      <td className="py-3.5 px-4 text-gray-700">
                        <div>{v.contactPerson || "—"}</div>
                        {v.businessPhone && (
                          <div className="text-[11px] text-gray-400">{v.businessPhone}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {v.capabilities
                            .filter((c) => c.status !== "inactive")
                            .map((c) => (
                              <span
                                key={c.capability}
                                className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200"
                              >
                                {c.capability === "supplier" ? "Supplier" : "Marketplace Seller"}
                              </span>
                            ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.className}`}
                        >
                          <BadgeIcon className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/admin/vendors/${v.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:border-ember hover:text-ember text-[11px] font-bold text-gray-700 transition-colors"
                          >
                            <span>Manage</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setVendorToDelete(v);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[11px] font-bold text-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination */}
        {initialTotalPages > 1 && (
          <div className="px-4 py-3 border-t border-gray-100 bg-[#F8F9FA] flex items-center justify-between text-xs text-gray-600">
            <span>
              Page {initialPage} of {initialTotalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={initialPage <= 1}
                onClick={() => applyFilters(initialPage - 1)}
                className="p-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40 hover:border-gray-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={initialPage >= initialTotalPages}
                onClick={() => applyFilters(initialPage + 1)}
                className="p-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40 hover:border-gray-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Vendor Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-[#090D18] text-white shrink-0">
              <h2 className="text-sm font-black tracking-tight">Register New Vendor</h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 flex-1 overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Business Name
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Sri Murugan Auto Spares Pvt Ltd"
                  className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Business Email
                  </label>
                  <input
                    type="email"
                    required
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                    placeholder="orders@vendor.com"
                    className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Business Phone
                  </label>
                  <input
                    type="text"
                    value={businessPhone}
                    onChange={(e) => setBusinessPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Primary contact name"
                    className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Tax / GST Identifier (Optional)
                  </label>
                  <input
                    type="text"
                    value={taxIdentifier}
                    onChange={(e) => setTaxIdentifier(e.target.value)}
                    placeholder="e.g. 33AABCU9603R1ZM"
                    className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Assigned Capabilities
                </label>
                <div className="flex gap-3">
                  <label className="flex items-center gap-2 text-xs text-gray-800 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={capabilities.includes("supplier")}
                      onChange={() => toggleCapability("supplier")}
                      className="text-ember focus:ring-ember rounded"
                    />
                    <span className="font-semibold">Supplier (Procurement)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-800 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={capabilities.includes("marketplace_seller")}
                      onChange={() => toggleCapability("marketplace_seller")}
                      className="text-ember focus:ring-ember rounded"
                    />
                    <span className="font-semibold">Marketplace Seller</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Vendor Portal Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters for vendor login"
                    className="w-full px-3 py-2 pr-10 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Vendor</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Vendor Confirmation Modal */}
      {vendorToDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-gray-900">Delete Vendor?</h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Are you sure you want to permanently delete{" "}
                    <span className="font-bold text-gray-900">{vendorToDelete.businessName}</span>?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVendorToDelete(null)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {deleteError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {deleteError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVendorToDelete(null)}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteVendor}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Delete Vendor</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
