"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Truck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";
import {
  recordManualDispatchAction,
  updateShipmentStatusAction,
  updateAdminOrderStatusAction,
} from "@/features/fulfillment/admin-actions";
import type { OrderFulfillmentStatus, ShipmentStatus } from "@/features/fulfillment/types";

interface ShipmentSummary {
  id: string;
  carrier: string;
  trackingNumber: string;
  trackingUrl?: string | null;
  status: ShipmentStatus;
}

interface AdminCourierStatusBoxProps {
  orderId: string;
  currentStatus: OrderFulfillmentStatus;
  isDispatchEligible: boolean;
  shipments: ShipmentSummary[];
}

const ORDER_STATUS_OPTIONS: Array<{ value: OrderFulfillmentStatus; label: string }> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "returned", label: "Returned" },
];

export function AdminCourierStatusBox({
  orderId,
  currentStatus,
  isDispatchEligible,
  shipments,
}: AdminCourierStatusBoxProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [selectedOrderStatus, setSelectedOrderStatus] =
    useState<OrderFulfillmentStatus>(currentStatus);
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const activeShipment = shipments[0] || null;

  const handleOrderStatusChange = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAdminOrderStatusAction({
        orderId,
        status: selectedOrderStatus,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to update order status.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Order status updated to "${selectedOrderStatus}". Customer's My Orders page will show this status.`,
      });
      router.refresh();
    });
  };

  const handleSaveCourier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!carrier.trim() || !trackingNumber.trim()) {
      setFeedback({
        type: "error",
        message: "Please enter both Courier Name and Tracking Number.",
      });
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await recordManualDispatchAction({
        orderId,
        carrier: carrier.trim(),
        trackingNumber: trackingNumber.trim(),
        trackingUrl: trackingUrl.trim() || undefined,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to save courier details.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: "Courier details saved! Customer can now track this order.",
      });
      setCarrier("");
      setTrackingNumber("");
      setTrackingUrl("");
      router.refresh();
    });
  };

  const handleStatusUpdate = (nextStatus: ShipmentStatus) => {
    if (!activeShipment) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await updateShipmentStatusAction({
        shipmentId: activeShipment.id,
        orderId,
        status: nextStatus,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to update delivery status.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Order status updated to "${nextStatus.replace(/_/g, " ")}".`,
      });
      router.refresh();
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-ember" />
          <h3 className="text-sm font-bold text-gray-900">Order &amp; Courier Status</h3>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          {(activeShipment?.status || selectedOrderStatus).replace(/_/g, " ")}
        </span>
      </div>

      {/* Simple Direct Order Status Selector */}
      <form onSubmit={handleOrderStatusChange} className="space-y-2 pb-4 border-b border-gray-100 text-xs">
        <label className="block font-bold text-gray-700">
          Status (Shown on Customer My Orders)
        </label>
        <div className="flex items-center gap-2">
          <select
            value={selectedOrderStatus}
            onChange={(e) => setSelectedOrderStatus(e.target.value as OrderFulfillmentStatus)}
            className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:border-ember font-semibold text-gray-900"
          >
            {ORDER_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={isPending}
            className="btn-primary px-3.5 py-2 text-xs font-bold rounded-xl disabled:opacity-50"
          >
            {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save"}
          </button>
        </div>
      </form>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {activeShipment ? (
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-gray-500">Courier:</span>
              <span className="font-bold text-gray-900">{activeShipment.carrier}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Tracking No:</span>
              <span className="font-mono font-bold text-gray-900">
                {activeShipment.trackingNumber}
              </span>
            </div>
            {activeShipment.trackingUrl && (
              <div className="pt-1 flex justify-end">
                <a
                  href={activeShipment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-ember font-bold hover:underline"
                >
                  <span>Open Tracking Link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>

          {activeShipment.status !== "delivered" && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                Update Delivery Status
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(["in_transit", "out_for_delivery", "delivered"] as ShipmentStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isPending || activeShipment.status === st}
                      onClick={() => handleStatusUpdate(st)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold capitalize border transition-all cursor-pointer disabled:opacity-40 ${
                        st === "delivered"
                          ? "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700"
                          : "bg-white text-gray-800 border-gray-200 hover:border-ember hover:text-ember"
                      }`}
                    >
                      {st.replace(/_/g, " ")}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      ) : isDispatchEligible ? (
        <form onSubmit={handleSaveCourier} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Courier Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="e.g. ST Courier, DTDC, Professional Courier"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:border-ember"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Tracking Number <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="Enter AWB / LR tracking number"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:border-ember font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Tracking Link (Optional)
            </label>
            <input
              type="url"
              value={trackingUrl}
              onChange={(e) => setTrackingUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:border-ember"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="w-full btn-primary py-2.5 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Truck className="w-4 h-4" />
            )}
            <span>Save Courier & Mark Shipped</span>
          </button>
        </form>
      ) : (
        <p className="text-xs text-gray-500">
          Courier updates are available once payment is verified.
        </p>
      )}
    </div>
  );
}
