"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, Scale, ArrowUpDown, Loader2 } from "lucide-react";
import { adjustStockWithLedgerAction } from "@/features/vendors/inventory-integration-actions";

interface AdminInventoryLedgerClientProps {
  movements: Array<{
    id: string;
    productName: string;
    productSku: string;
    ownershipModel: string;
    reasonCode: string;
    quantityDelta: number;
    sourceType: string;
    note: string | null;
    createdAt: string;
  }>;
  grns: Array<{
    id: string;
    grnNumber: string;
    status: string;
    acceptedAt: string;
  }>;
  reconciliation: Array<{
    productId: string;
    productName: string;
    productSku: string;
    quantityOnHand: number;
    quantityReserved: number;
    ledgerSum: number;
    variance: number;
  }>;
  productOptions: Array<{ id: string; name: string; sku: string }>;
}

export function AdminInventoryLedgerClient({
  movements,
  grns,
  reconciliation,
  productOptions,
}: AdminInventoryLedgerClientProps) {
  const router = useRouter();
  const [productId, setProductId] = useState(productOptions[0]?.id ?? "");
  const [delta, setDelta] = useState("1");
  const [reasonCode, setReasonCode] = useState<
    "manual_adjustment" | "damaged_writeoff" | "reconciliation_fix"
  >("manual_adjustment");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await adjustStockWithLedgerAction({
      productId,
      ownershipModel: "hs_owned",
      quantityDelta: parseInt(delta, 10) || 0,
      reasonCode,
      note,
    });
    setBusy(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Adjustment failed." });
      return;
    }

    setNote("");
    setFeedback({ type: "success", message: "Inventory adjusted and ledger recorded." });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
          <Boxes className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-black text-gray-900">
            Inventory Movement Ledger &amp; Reconciliation
          </h1>
          <p className="text-xs text-gray-500">
            Track GRN receipts, HS-owned vs vendor-owned stock movements, and reconcile totals.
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

      {/* Controlled HS Stock Adjustment */}
      <form
        onSubmit={handleAdjust}
        className="bg-white rounded-2xl border border-gray-200/90 p-5 space-y-3 text-xs"
      >
        <div className="font-black text-gray-900 flex items-center gap-1.5">
          <ArrowUpDown className="w-4 h-4 text-ember" />
          <span>HS-Owned Stock Adjustment</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="sm:col-span-4 px-3 py-2 border border-gray-200 rounded-xl"
          >
            {productOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            placeholder="Delta (+/-)"
            className="sm:col-span-2 px-3 py-2 border border-gray-200 rounded-xl"
          />
          <select
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value as never)}
            className="sm:col-span-2 px-3 py-2 border border-gray-200 rounded-xl"
          >
            <option value="manual_adjustment">Manual Adjustment</option>
            <option value="damaged_writeoff">Damaged Write-off</option>
            <option value="reconciliation_fix">Reconciliation Fix</option>
          </select>
          <input
            type="text"
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Audit reason..."
            className="sm:col-span-2 px-3 py-2 border border-gray-200 rounded-xl"
          />
          <button
            type="submit"
            disabled={busy || !productId}
            className="sm:col-span-2 btn-primary px-4 py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Apply</span>
          </button>
        </div>
      </form>

      {/* Reconciliation Table */}
      <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 font-black text-xs uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
          <Scale className="w-4 h-4 text-ember" />
          <span>HS-Owned Stock Reconciliation ({reconciliation.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">On Hand</th>
                <th className="py-3 px-4">Reserved</th>
                <th className="py-3 px-4">Ledger Sum</th>
                <th className="py-3 px-4">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reconciliation.map((r) => (
                <tr key={r.productId}>
                  <td className="py-3 px-4">
                    <div className="font-bold text-gray-900">{r.productName}</div>
                    <div className="text-[11px] text-gray-500 font-mono">{r.productSku}</div>
                  </td>
                  <td className="py-3 px-4 font-bold">{r.quantityOnHand}</td>
                  <td className="py-3 px-4">{r.quantityReserved}</td>
                  <td className="py-3 px-4">{r.ledgerSum}</td>
                  <td className="py-3 px-4 font-mono font-bold">
                    <span className={r.variance === 0 ? "text-emerald-600" : "text-amber-600"}>
                      {r.variance}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movements & GRNs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-gray-100 font-black text-xs uppercase tracking-wider text-gray-700">
            Recent Inventory Movements ({movements.length})
          </div>
          <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
            {movements.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">No movements recorded yet.</div>
            ) : (
              movements.map((m) => (
                <div key={m.id} className="p-3.5 text-xs flex justify-between gap-3">
                  <div>
                    <div className="font-bold text-gray-900">{m.productName}</div>
                    <div className="text-[11px] text-gray-500">
                      {m.ownershipModel} • {m.reasonCode} • {m.note || m.sourceType}
                    </div>
                  </div>
                  <div
                    className={`font-mono font-black ${
                      m.quantityDelta > 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-gray-100 font-black text-xs uppercase tracking-wider text-gray-700">
            Recent GRNs ({grns.length})
          </div>
          <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
            {grns.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">No GRNs recorded yet.</div>
            ) : (
              grns.map((g) => (
                <div key={g.id} className="p-3.5 text-xs flex justify-between items-center">
                  <span className="font-mono font-bold text-gray-900">{g.grnNumber}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase">
                    {g.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
