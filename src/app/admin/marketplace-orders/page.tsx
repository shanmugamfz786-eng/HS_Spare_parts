import React from "react";
import { ShoppingBag } from "lucide-react";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole, hasPermission, PERMISSIONS } from "@/lib/auth/rbac";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { listAdminSellerOrders } from "@/features/vendors/marketplace-order-service";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function AdminMarketplaceOrdersPage() {
  const currentUser = await getCurrentAdminUser();

  const isAuthorized =
    currentUser &&
    !currentUser.roles.includes(ROLES.CUSTOMER) &&
    (hasRole(currentUser.roles, [ROLES.ADMINISTRATOR, ROLES.SUPER_ADMINISTRATOR]) ||
      hasPermission(currentUser.permissions, PERMISSIONS.ORDERS_MANAGE));

  if (!isAuthorized) {
    return <AdminAccessDenied />;
  }

  let sellerOrders: Awaited<ReturnType<typeof listAdminSellerOrders>> = [];
  try {
    sellerOrders = await listAdminSellerOrders("all", currentUser);
  } catch (err) {
    console.warn("[AdminMarketplaceOrders] DB read fallback:", err);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
          <ShoppingBag className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-black text-gray-900">Marketplace Seller Orders Oversight</h1>
          <p className="text-xs text-gray-500">
            Monitor seller sub-orders, fulfillment progress, and tracking numbers across marketplace sellers.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
        {sellerOrders.length === 0 ? (
          <div className="p-10 text-center text-xs text-gray-500">
            No marketplace seller sub-orders recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                  <th className="py-3 px-4">Seller Order</th>
                  <th className="py-3 px-4">Customer Order</th>
                  <th className="py-3 px-4">Seller</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Tracking</th>
                  <th className="py-3 px-4 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sellerOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-900">
                      {o.sellerOrderNumber}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-gray-600">{o.orderNumber}</td>
                    <td className="py-3.5 px-4 font-semibold text-gray-800">{o.vendorName}</td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-800 uppercase">
                        {o.fulfillmentStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-gray-600">
                      {o.trackingNumber ? `${o.carrier || ""} ${o.trackingNumber}` : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold">
                      {formatMoney(o.subtotalMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
