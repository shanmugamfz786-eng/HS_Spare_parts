import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShoppingBag, ExternalLink } from "lucide-react";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { listSellerOrders } from "@/features/vendors/marketplace-order-service";
import { hasActiveVendorCapability } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function VendorOrdersPage() {
  const session = await getCurrentVendorSession();
  if (session.status === "unauthenticated") redirect("/vendor/login");
  if (session.status !== "active") return <VendorStatusGate resolution={session} />;

  const isSeller = hasActiveVendorCapability(session.context.capabilities, "marketplace_seller");
  const orders = isSeller
    ? await listSellerOrders(session.context.vendorId, session.context.userId)
    : [];

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Marketplace Seller Orders</h1>
            <p className="text-xs text-gray-500">
              Manage customer order items allocated to your store, update fulfillment status, and enter shipment tracking.
            </p>
          </div>
        </div>

        {!isSeller ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-xs text-gray-500">
            Your organization does not have an active Marketplace Seller capability.
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-xs text-gray-500">
            No customer orders have been allocated to your organization yet.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                  <th className="py-3 px-4">Seller Order</th>
                  <th className="py-3 px-4">Customer Order</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Tracking</th>
                  <th className="py-3 px-4">Subtotal</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50/70">
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-900">
                      {o.sellerOrderNumber}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-gray-600">{o.orderNumber}</td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-800 uppercase">
                        {o.fulfillmentStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-gray-600">
                      {o.trackingNumber ? `${o.carrier || ""} ${o.trackingNumber}` : "—"}
                    </td>
                    <td className="py-3.5 px-4 font-bold">{formatMoney(o.subtotalMinor)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/vendor/orders/${o.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 hover:border-ember hover:text-ember"
                      >
                        <span>Fulfill</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </VendorPortalShell>
  );
}
