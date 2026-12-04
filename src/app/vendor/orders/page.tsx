import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShoppingBag, ExternalLink, MapPin, Phone, Mail, Package } from "lucide-react";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { listVendorCustomerOrders } from "@/features/vendors/marketplace-order-service";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function VendorOrdersPage() {
  const session = await getCurrentVendorSession();
  if (session.status === "unauthenticated") redirect("/vendor/login");
  if (session.status !== "active") return <VendorStatusGate resolution={session} />;

  const orders = await listVendorCustomerOrders(session.context.vendorId, session.context.userId);

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-gray-900">Customer Orders</h1>
              <p className="text-xs text-gray-500">
                Customer orders for spare parts uploaded by your organization, including full customer &amp; shipping details.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl bg-gray-100 text-xs font-bold text-gray-700">
            {orders.length} {orders.length === 1 ? "Order" : "Orders"}
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
              <Package className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-gray-900">No customer orders yet</p>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              When a customer purchases any spare part uploaded by your organization, the order and full customer details will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold tracking-wider">
                    <th className="py-3.5 px-4">Order #</th>
                    <th className="py-3.5 px-4">Customer Details</th>
                    <th className="py-3.5 px-4">Ordered Spare Parts</th>
                    <th className="py-3.5 px-4 text-center">Payment</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Subtotal</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {orders.map((o) => {
                    const isPaid = o.paymentStatus === "succeeded";
                    return (
                      <tr key={o.orderId} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-4 px-4 align-top">
                          <div className="font-mono font-bold text-gray-900">{o.orderNumber}</div>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            {new Date(o.placedAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                        </td>
                        <td className="py-4 px-4 align-top space-y-1">
                          <div className="font-bold text-gray-900">{o.customerName}</div>
                          {o.customerPhone && (
                            <div className="flex items-center gap-1 text-[11px] text-gray-600">
                              <Phone className="w-3 h-3 text-gray-400" />
                              <span>{o.customerPhone}</span>
                            </div>
                          )}
                          {o.customerEmail && (
                            <div className="flex items-center gap-1 text-[11px] text-gray-500">
                              <Mail className="w-3 h-3 text-gray-400" />
                              <span className="truncate max-w-[180px]">{o.customerEmail}</span>
                            </div>
                          )}
                          {(o.shippingCity || o.shippingPincode) && (
                            <div className="flex items-center gap-1 text-[11px] text-gray-500">
                              <MapPin className="w-3 h-3 text-gray-400" />
                              <span>
                                {[o.shippingCity, o.shippingState, o.shippingPincode]
                                  .filter(Boolean)
                                  .join(", ")}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-4 align-top space-y-1">
                          {o.items.map((item) => (
                            <div key={item.id} className="text-[11px] text-gray-800">
                              <span className="font-semibold">{item.productName}</span>{" "}
                              <span className="text-gray-400 font-mono">× {item.quantity}</span>
                            </div>
                          ))}
                        </td>
                        <td className="py-4 px-4 text-center align-top">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              isPaid
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {isPaid ? "Paid" : o.paymentStatus}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-center align-top">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-800 uppercase">
                            {o.fulfillmentStatus.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right align-top font-black text-gray-900 font-mono whitespace-nowrap">
                          {formatMoney(o.subtotalMinor, o.currency)}
                        </td>
                        <td className="py-4 px-4 text-right align-top">
                          <Link
                            href={`/vendor/orders/${o.sellerOrderId || o.orderId}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 hover:border-ember hover:text-ember"
                          >
                            <span>View Details</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </VendorPortalShell>
  );
}
