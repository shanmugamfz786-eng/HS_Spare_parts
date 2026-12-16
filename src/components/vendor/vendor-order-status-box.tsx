"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Truck, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { updateVendorDirectOrderStatusAction } from "@/features/vendors/marketplace-order-actions";

const ORDER_STATUS_OPTIONS = [
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "returned", label: "Returned" },
];

export function VendorOrderStatusBox({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState(currentStatus || "confirmed");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateVendorDirectOrderStatusAction({ orderId, status });
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error || "Failed to update order status.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Order status updated to "${status}". Customer & Admin pages will show this status.`,
      });
      router.refresh();
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-ember" />
          <h2 className="text-sm font-bold text-gray-900">Order Status</h2>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          {status.replace(/_/g, " ")}
        </span>
      </div>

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

      <form onSubmit={handleSave} className="space-y-2 text-xs">
        <label className="block font-bold text-gray-700">
          Status (Shown on Customer My Orders &amp; Admin Orders)
        </label>
        <div className="flex items-center gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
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
            className="btn-primary px-4 py-2 text-xs font-bold rounded-xl disabled:opacity-50"
          >
            {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
