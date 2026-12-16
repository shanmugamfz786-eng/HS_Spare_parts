import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin, Package, Phone, Mail, User } from "lucide-react";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import {
  getSellerOrderDetail,
  getVendorCustomerOrderDetail,
} from "@/features/vendors/marketplace-order-service";
import { hasVendorPermission, VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { VendorOrderDetailClient } from "@/components/vendor/vendor-order-detail-client";
import { VendorOrderStatusBox } from "@/components/vendor/vendor-order-status-box";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function VendorOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getCurrentVendorSession();
  if (session.status === "unauthenticated") redirect("/vendor/login");
  if (session.status !== "active") return <VendorStatusGate resolution={session} />;

  const { id } = await params;

  let sellerOrder = null;
  try {
    sellerOrder = await getSellerOrderDetail(
      session.context.vendorId,
      id,
      session.context.userId
    );
  } catch {
    sellerOrder = null;
  }

  if (sellerOrder) {
    const canFulfill = hasVendorPermission(
      session.context.membershipRole,
      VENDOR_PERMISSIONS.ORDERS_FULFILL
    );

    return (
      <VendorPortalShell context={session.context} userEmail={session.userEmail}>
        <VendorOrderDetailClient
          order={sellerOrder}
          vendorId={session.context.vendorId}
          canFulfill={canFulfill}
        />
      </VendorPortalShell>
    );
  }

  const customerOrder = await getVendorCustomerOrderDetail(
    session.context.vendorId,
    id,
    session.context.userId
  );

  if (!customerOrder) notFound();

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <div className="space-y-6 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <Link
              href="/vendor/orders"
              className="text-xs font-bold text-gray-500 hover:text-gray-900 inline-flex items-center gap-1.5 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Customer Orders</span>
            </Link>
            <h1 className="text-xl font-black text-gray-900">
              Order #{customerOrder.orderNumber}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
              Payment: {customerOrder.paymentStatus}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-800 border border-gray-200 capitalize">
              {customerOrder.fulfillmentStatus.replace("_", " ")}
            </span>
          </div>
        </div>

        {/* Customer & Shipping Details Card */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
            <User className="w-4 h-4 text-ember" />
            <span>Customer &amp; Shipping Details</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-gray-900 text-sm">
                {customerOrder.shippingAddress.fullName}
              </div>
              {customerOrder.shippingAddress.phone && (
                <div className="flex items-center gap-1.5 text-gray-600">
                  <Phone className="w-3.5 h-3.5 text-gray-400" />
                  <span>{customerOrder.shippingAddress.phone}</span>
                </div>
              )}
              {customerOrder.customerEmail && (
                <div className="flex items-center gap-1.5 text-gray-600">
                  <Mail className="w-3.5 h-3.5 text-gray-400" />
                  <span>{customerOrder.customerEmail}</span>
                </div>
              )}
            </div>
            <div className="flex items-start gap-2 text-gray-700 leading-relaxed">
              <MapPin className="w-4 h-4 text-ember shrink-0 mt-0.5" />
              <div>
                {customerOrder.shippingAddress.line1}
                {customerOrder.shippingAddress.line2 && (
                  <>, {customerOrder.shippingAddress.line2}</>
                )}
                <br />
                {customerOrder.shippingAddress.city}, {customerOrder.shippingAddress.state} —{" "}
                <strong className="font-mono">{customerOrder.shippingAddress.pincode}</strong>
                <br />
                {customerOrder.shippingAddress.country}
              </div>
            </div>
          </div>
        </div>

        {/* Order Status Selector */}
        <VendorOrderStatusBox
          orderId={customerOrder.orderId}
          currentStatus={customerOrder.fulfillmentStatus}
        />

        {/* Ordered Spare Parts Table */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-ember" />
              <span>Your Ordered Spare Parts ({customerOrder.items.length})</span>
            </h2>
            <span className="text-sm font-black text-gray-900 font-mono">
              Subtotal: {formatMoney(customerOrder.subtotalMinor, customerOrder.currency)}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                <th className="py-3 px-4">Part Name</th>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4 text-center">Qty</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {customerOrder.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3.5 px-4 font-semibold text-gray-900">{item.productName}</td>
                  <td className="py-3.5 px-4 font-mono text-gray-500">{item.sku}</td>
                  <td className="py-3.5 px-4 text-center font-bold">{item.quantity}</td>
                  <td className="py-3.5 px-4 text-right font-mono">
                    {formatMoney(item.unitPriceMinor, customerOrder.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold font-mono">
                    {formatMoney(item.lineTotalMinor, customerOrder.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </VendorPortalShell>
  );
}
