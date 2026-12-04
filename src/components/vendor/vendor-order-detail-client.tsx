"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Truck, Loader2 } from "lucide-react";
import type { SellerOrderDetailDTO } from "@/features/vendors/marketplace-order-service";
import { updateSellerOrderFulfillmentAction } from "@/features/vendors/marketplace-order-actions";
import { formatMoney } from "@/lib/money";

export function VendorOrderDetailClient({
  order,
  vendorId,
  canFulfill,
}: {
  order: SellerOrderDetailDTO;
  vendorId: string;
  canFulfill: boolean;
}) {
  const router = useRouter();
  const [carrier, setCarrier] = useState(order.carrier ?? "");
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [trackingUrl, setTrackingUrl] = useState(order.trackingUrl ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const nextOptions: Record<string, Array<"confirmed" | "packed" | "shipped" | "delivered" | "cancelled">> = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["packed", "cancelled"],
    packed: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
  };

  const allowedNext = nextOptions[order.fulfillmentStatus] ?? [];

  const handleTransition = async (
    targetStatus: "confirmed" | "packed" | "shipped" | "delivered" | "cancelled"
  ) => {
    setFeedback(null);
    setBusy(true);
    const res = await updateSellerOrderFulfillmentAction({
      vendorId,
      sellerOrderId: order.id,
      targetStatus,
      carrier: carrier || null,
      trackingNumber: trackingNumber || null,
      trackingUrl: trackingUrl || null,
      note: note || null,
    });
    setBusy(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update fulfillment." });
      return;
    }

    setNote("");
    setFeedback({ type: "success", message: `Order updated to '${targetStatus}'.` });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <Link
          href="/vendor/orders"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-ember"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Seller Orders</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-lg bg-[#090D18] text-white font-mono text-xs font-bold">
            {order.sellerOrderNumber}
          </span>
          <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-800 text-xs font-bold uppercase">
            {order.fulfillmentStatus}
          </span>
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

      {canFulfill && allowedNext.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4 text-xs">
          <div className="font-black text-gray-900 flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-ember" />
            <span>Fulfillment &amp; Shipment Tracking</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="Carrier (e.g. Delhivery / BlueDart)"
              className="px-3 py-2 border border-gray-200 rounded-xl"
            />
            <input
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="Tracking Number"
              className="px-3 py-2 border border-gray-200 rounded-xl font-mono"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Fulfillment Note (Optional)"
              className="px-3 py-2 border border-gray-200 rounded-xl"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {allowedNext.map((st) => (
              <button
                key={st}
                type="button"
                disabled={busy}
                onClick={() => handleTransition(st)}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer ${
                  st === "cancelled"
                    ? "bg-red-600 text-white"
                    : "btn-primary"
                }`}
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Mark as {st}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Items */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">Allocated</th>
              <th className="py-3 px-4">Fulfilled</th>
              <th className="py-3 px-4 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {order.items.map((item) => (
              <tr key={item.allocationId}>
                <td className="py-3 px-4">
                  <div className="font-bold text-gray-900">{item.productNameSnapshot}</div>
                  <div className="text-[11px] text-gray-500 font-mono">{item.skuSnapshot}</div>
                </td>
                <td className="py-3 px-4 font-bold">{item.allocatedQuantity}</td>
                <td className="py-3 px-4">{item.fulfilledQuantity}</td>
                <td className="py-3 px-4 text-right font-bold">
                  {formatMoney(item.lineTotalMinor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
