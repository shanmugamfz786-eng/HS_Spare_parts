"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Tags, CheckCircle2, XCircle } from "lucide-react";
import type { SellerListingDTO } from "@/features/vendors/seller-listing-service";
import { moderateSellerListingAction } from "@/features/vendors/seller-listing-actions";
import { formatMoney } from "@/lib/money";

export function AdminSellerListingsClient({
  initialListings,
}: {
  initialListings: SellerListingDTO[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const handleModerate = async (listingId: string, decision: "approved" | "rejected") => {
    setFeedback(null);
    setBusy(true);
    const res = await moderateSellerListingAction({ listingId, decision });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Moderation failed." });
      return;
    }
    setFeedback({ type: "success", message: `Seller listing ${decision}.` });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
          <Tags className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-black text-gray-900">Marketplace Seller Listings Moderation</h1>
          <p className="text-xs text-gray-500">
            Review, approve, or reject marketplace seller offers before they appear on the storefront.
          </p>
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

      <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
        {initialListings.length === 0 ? (
          <div className="p-10 text-center text-xs text-gray-500">
            No marketplace seller listings submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Seller</th>
                  <th className="py-3 px-4">Condition</th>
                  <th className="py-3 px-4">Price / Qty</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {initialListings.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-gray-900">{l.productName}</div>
                      <div className="text-[11px] text-gray-500 font-mono">{l.productSku}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-gray-800">{l.vendorName}</td>
                    <td className="py-3 px-4 uppercase font-bold text-[11px]">{l.condition}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold">{formatMoney(l.listingPriceMinor)}</div>
                      <div className="text-[11px] text-gray-500">Qty: {l.availableQuantity}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-800 uppercase">
                        {l.isActive ? "Live" : l.moderationStatus.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {l.moderationStatus === "pending_review" && (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleModerate(l.id, "approved")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleModerate(l.id, "rejected")}
                            className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Reject</span>
                          </button>
                        </div>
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
  );
}
