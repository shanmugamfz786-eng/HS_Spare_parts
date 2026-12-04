"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Landmark, Plus, CheckCircle2, Loader2 } from "lucide-react";
import {
  createCommissionRuleAction,
  createSellerSettlementAction,
  createSupplierInvoiceAction,
  markSellerSettlementPaidAction,
  recordSupplierPaymentAction,
} from "@/features/vendors/finance-actions";
import { formatMoney } from "@/lib/money";

interface AdminVendorFinanceClientProps {
  invoices: Array<{
    id: string;
    vendorName: string;
    invoiceNumber: string;
    totalMinor: number;
    paidMinor: number;
    status: string;
  }>;
  rules: Array<{
    id: string;
    ruleName: string;
    rateBasisPoints: number;
    isActive: boolean;
  }>;
  settlements: Array<{
    id: string;
    settlementNumber: string;
    vendorName: string;
    grossSalesMinor: number;
    commissionMinor: number;
    netPayableMinor: number;
    status: string;
    paymentReference: string | null;
  }>;
  ledger: Array<{
    id: string;
    workflowType: string;
    eventType: string;
    amountMinor: number;
    note: string | null;
    createdAt: Date;
  }>;
  vendorOptions: Array<{ id: string; name: string }>;
}

export function AdminVendorFinanceClient({
  invoices,
  rules,
  settlements,
  ledger,
  vendorOptions,
}: AdminVendorFinanceClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"supplier_ap" | "settlements" | "ledger">("supplier_ap");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Supplier Invoice Form
  const [invVendorId, setInvVendorId] = useState(vendorOptions[0]?.id ?? "");
  const [invNumber, setInvNumber] = useState("");
  const [invTotalRupees, setInvTotalRupees] = useState("");

  // Commission Rule Form
  const [ruleName, setRuleName] = useState("");
  const [rulePercent, setRulePercent] = useState("");

  // Settlement Form
  const [stlVendorId, setStlVendorId] = useState(vendorOptions[0]?.id ?? "");
  const [stlRuleId, setStlRuleId] = useState(rules[0]?.id ?? "");
  const [stlGrossRupees, setStlGrossRupees] = useState("");

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await createSupplierInvoiceAction({
      vendorId: invVendorId,
      invoiceNumber: invNumber,
      totalMinor: Math.round((parseFloat(invTotalRupees) || 0) * 100),
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed." });
      return;
    }
    setInvNumber("");
    setInvTotalRupees("");
    setFeedback({ type: "success", message: "Supplier invoice recorded." });
    router.refresh();
  };

  const handleRecordPayment = async (invoiceId: string, remainingMinor: number) => {
    const ref = prompt("Enter manual bank/UPI payment reference:");
    if (!ref) return;
    setBusy(true);
    const res = await recordSupplierPaymentAction({
      supplierInvoiceId: invoiceId,
      amountMinor: remainingMinor,
      paymentMethod: "bank_transfer_manual",
      paymentReference: ref,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed." });
      return;
    }
    setFeedback({ type: "success", message: "Manual supplier payment recorded." });
    router.refresh();
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const bps = Math.round((parseFloat(rulePercent) || 0) * 100);
    const res = await createCommissionRuleAction({
      ruleName,
      rateBasisPoints: bps,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed." });
      return;
    }
    setRuleName("");
    setRulePercent("");
    setFeedback({ type: "success", message: "Commission rule configured." });
    router.refresh();
  };

  const handleCreateSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const res = await createSellerSettlementAction({
      vendorId: stlVendorId,
      commissionRuleId: stlRuleId,
      periodStart: weekAgo.toISOString(),
      periodEnd: now.toISOString(),
      grossSalesMinor: Math.round((parseFloat(stlGrossRupees) || 0) * 100),
      deductionsMinor: 0,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed." });
      return;
    }
    setStlGrossRupees("");
    setFeedback({ type: "success", message: `Settlement ${res.data?.settlementNumber} generated.` });
    router.refresh();
  };

  const handleSettle = async (settlementId: string) => {
    const ref = prompt("Enter manual settlement payout reference:");
    if (!ref) return;
    setBusy(true);
    const res = await markSellerSettlementPaidAction({ settlementId, paymentReference: ref });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed." });
      return;
    }
    setFeedback({ type: "success", message: "Seller settlement marked settled." });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
          <Landmark className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-black text-gray-900">Vendor Financial Management</h1>
          <p className="text-xs text-gray-500">
            Strictly separated Supplier Accounts Payable and Marketplace Seller Settlement workflows (manual reference recording).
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

      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setTab("supplier_ap")}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === "supplier_ap" ? "bg-[#090D18] text-white" : "bg-white border border-gray-200"
          }`}
        >
          Supplier Accounts Payable ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("settlements")}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === "settlements" ? "bg-[#090D18] text-white" : "bg-white border border-gray-200"
          }`}
        >
          Seller Settlements &amp; Commission ({settlements.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("ledger")}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === "ledger" ? "bg-[#090D18] text-white" : "bg-white border border-gray-200"
          }`}
        >
          Financial Ledger ({ledger.length})
        </button>
      </div>

      {tab === "supplier_ap" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateInvoice} className="bg-white rounded-2xl border border-gray-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <select
              value={invVendorId}
              onChange={(e) => setInvVendorId(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-xl"
            >
              {vendorOptions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={invNumber}
              onChange={(e) => setInvNumber(e.target.value)}
              placeholder="Supplier Invoice #"
              className="px-3 py-2 border border-gray-200 rounded-xl font-mono"
            />
            <input
              type="number"
              min="1"
              required
              value={invTotalRupees}
              onChange={(e) => setInvTotalRupees(e.target.value)}
              placeholder="Amount (₹)"
              className="px-3 py-2 border border-gray-200 rounded-xl"
            />
            <button type="submit" disabled={busy || !invVendorId} className="btn-primary px-4 py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Add Invoice</span>
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Total / Paid</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 px-4 font-mono font-bold">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4">{inv.vendorName}</td>
                    <td className="py-3 px-4">
                      {formatMoney(inv.totalMinor)} / {formatMoney(inv.paidMinor)}
                    </td>
                    <td className="py-3 px-4 uppercase font-bold text-[11px]">{inv.status}</td>
                    <td className="py-3 px-4 text-right">
                      {inv.paidMinor < inv.totalMinor && (
                        <button
                          type="button"
                          onClick={() => handleRecordPayment(inv.id, inv.totalMinor - inv.paidMinor)}
                          className="px-3 py-1 rounded-lg bg-[#090D18] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Record Payment Ref
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "settlements" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onSubmit={handleCreateRule} className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
              <div className="font-black text-gray-900">Configure Client Commission Rule</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Rule Name"
                  className="px-3 py-2 border border-gray-200 rounded-xl"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  required
                  value={rulePercent}
                  onChange={(e) => setRulePercent(e.target.value)}
                  placeholder="Commission %"
                  className="px-3 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary px-4 py-2 rounded-xl font-bold cursor-pointer">
                Save Commission Rule
              </button>
            </form>

            <form onSubmit={handleCreateSettlement} className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
              <div className="font-black text-gray-900">Generate Seller Settlement</div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={stlVendorId}
                  onChange={(e) => setStlVendorId(e.target.value)}
                  className="px-2.5 py-2 border border-gray-200 rounded-xl"
                >
                  {vendorOptions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <select
                  value={stlRuleId}
                  onChange={(e) => setStlRuleId(e.target.value)}
                  className="px-2.5 py-2 border border-gray-200 rounded-xl"
                >
                  {rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.ruleName} ({(r.rateBasisPoints / 100).toFixed(2)}%)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  required
                  value={stlGrossRupees}
                  onChange={(e) => setStlGrossRupees(e.target.value)}
                  placeholder="Gross ₹"
                  className="px-2.5 py-2 border border-gray-200 rounded-xl"
                />
              </div>
              <button type="submit" disabled={busy || !stlRuleId} className="btn-primary px-4 py-2 rounded-xl font-bold cursor-pointer">
                Generate Statement
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                  <th className="py-3 px-4">Settlement #</th>
                  <th className="py-3 px-4">Seller</th>
                  <th className="py-3 px-4">Gross / Comm / Net</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {settlements.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-mono font-bold">{s.settlementNumber}</td>
                    <td className="py-3 px-4">{s.vendorName}</td>
                    <td className="py-3 px-4">
                      {formatMoney(s.grossSalesMinor)} / -{formatMoney(s.commissionMinor)} /{" "}
                      <strong>{formatMoney(s.netPayableMinor)}</strong>
                    </td>
                    <td className="py-3 px-4 uppercase font-bold text-[11px]">{s.status}</td>
                    <td className="py-3 px-4 text-right">
                      {s.status !== "settled" && (
                        <button
                          type="button"
                          onClick={() => handleSettle(s.id)}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Record Settlement</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "ledger" && (
        <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
          {ledger.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">No financial ledger events yet.</div>
          ) : (
            ledger.map((ev) => (
              <div key={ev.id} className="p-3.5 text-xs flex justify-between items-center">
                <div>
                  <span className="font-bold text-gray-900">{ev.eventType}</span>
                  <span className="ml-2 text-gray-500">({ev.workflowType})</span>
                  {ev.note && <div className="text-[11px] text-gray-500">{ev.note}</div>}
                </div>
                <span className="font-mono font-bold text-gray-900">
                  {formatMoney(ev.amountMinor)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
