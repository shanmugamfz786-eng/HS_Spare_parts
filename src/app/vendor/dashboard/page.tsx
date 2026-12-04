import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CheckCircle2,
  Building2,
  ShieldCheck,
  Package,
  Store,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { listVendorOwnProducts } from "@/features/vendors/product-service";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";

export const dynamic = "force-dynamic";

export default async function VendorDashboardPage() {
  const session = await getCurrentVendorSession();

  if (session.status === "unauthenticated") {
    redirect("/vendor/login");
  }

  if (session.status !== "active") {
    return <VendorStatusGate resolution={session} />;
  }

  const { context, profile, userEmail } = session;
  const activeCapabilities = context.capabilities.filter((c) => c.status === "active");
  const vendorProductsData = await listVendorOwnProducts(context.vendorId, context.userId);
  const lowStockParts = vendorProductsData.mappings
    .filter((m) => m.vendorStockQuantity <= m.lowStockThreshold)
    .sort((a, b) => a.vendorStockQuantity - b.vendorStockQuantity);

  return (
    <VendorPortalShell context={context} userEmail={userEmail}>
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-gray-900 tracking-tight">
                Welcome, {profile.businessName}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" />
                <span>Active</span>
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Vendor Code:{" "}
              <span className="font-mono font-bold text-gray-800">
                {profile.vendorCode || "Assigned upon activation"}
              </span>
            </p>
          </div>

          <Link
            href="/vendor/profile"
            className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Building2 className="w-4 h-4" />
            <span>Manage Business Profile</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-ember" />
              <span>Account Capabilities</span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeCapabilities.map((cap) => (
                <span
                  key={cap.capability}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-gray-100 text-gray-800 border border-gray-200"
                >
                  {cap.capability === "supplier" ? "Wholesale Supplier" : "Marketplace Seller"}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider">
              <Package className="w-4 h-4 text-ember" />
              <span>Registered Addresses</span>
            </div>
            <div className="text-2xl font-black text-gray-900">{profile.addresses.length}</div>
            <p className="text-[11px] text-gray-500">Warehouse &amp; business locations</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider">
              <Store className="w-4 h-4 text-ember" />
              <span>Membership Role</span>
            </div>
            <div className="text-xl font-black text-gray-900 uppercase">
              {context.membershipRole}
            </div>
            <p className="text-[11px] text-gray-500">{context.permissions.length} portal permissions</p>
          </div>
        </div>

        {/* Low Stock & Out of Stock Alerts */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-gray-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  Low Stock &amp; Out of Stock Spare Parts
                </h2>
                <p className="text-[11px] text-gray-500">
                  Spare parts at or below your Stock Alert threshold
                </p>
              </div>
            </div>
            <Link
              href="/vendor/products"
              className="text-xs font-bold text-ember hover:text-ember/80 flex items-center gap-1 transition-colors px-2.5 py-1 rounded-lg bg-orange-50/60"
            >
              <span>Manage Products</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-4">
            {lowStockParts.length === 0 ? (
              <div className="py-10 text-center text-gray-400">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 stroke-1 mb-2" />
                <p className="text-xs font-bold text-gray-800">
                  All spare part stock levels are healthy
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Parts at or below your Stock Alert threshold will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-100 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="pb-2.5">Spare Part</th>
                      <th className="pb-2.5">SKU</th>
                      <th className="pb-2.5 text-center">Remaining</th>
                      <th className="pb-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {lowStockParts.slice(0, 8).map((part) => (
                      <tr key={part.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3 font-semibold text-gray-900 max-w-[220px] truncate">
                          <Link
                            href={`/vendor/products/${part.productId}/edit`}
                            className="hover:text-ember transition-colors"
                          >
                            {part.productName}
                          </Link>
                        </td>
                        <td className="py-3 font-mono text-[11px] text-gray-500">
                          {part.productSku}
                        </td>
                        <td className="py-3 text-center font-bold text-gray-900">
                          {part.vendorStockQuantity}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                              part.vendorStockQuantity <= 0
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {part.vendorStockQuantity <= 0 ? "Out of Stock" : "Low Stock"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </VendorPortalShell>
  );
}
