import React from "react";
import { redirect } from "next/navigation";
import { Landmark } from "lucide-react";
import { getCurrentVendorSession } from "@/features/vendors/portal-service";
import { getVendorOwnFinanceSummary } from "@/features/vendors/finance-service";
import { VendorPortalShell } from "@/components/vendor/vendor-portal-shell";
import { VendorStatusGate } from "@/components/vendor/vendor-status-gate";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function VendorFinancePage() {
  const session = await getCurrentVendorSession();
  if (session.status === "unauthenticated") redirect("/vendor/login");
  if (session.status !== "active") return <VendorStatusGate resolution={session} />;

  const summary = await getVendorOwnFinanceSummary(
    session.context.vendorId,
    session.context.userId
  );

  return (
    <VendorPortalShell context={session.context} userEmail={session.userEmail}>
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Financial Statements &amp; Payables</h1>
            <p className="text-xs text-gray-500">
              View your supplier invoice payment status and marketplace seller settlement statements.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100 font-black text-xs uppercase text-gray-700">
              Supplier Invoices ({summary.invoices.length})
            </div>
            {summary.invoices.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">No supplier invoices recorded.</div>
            ) : (
              <div className="divide-y divide-gray-100">
                {summary.invoices.map((inv) => (
                  <div key={inv.id} className="p-4 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-mono font-bold text-gray-900">{inv.invoiceNumber}</div>
                      <div className="text-[11px] text-gray-500 uppercase">{inv.status}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{formatMoney(inv.totalMinor)}</div>
                      <div className="text-[11px] text-emerald-700">
                        Paid: {formatMoney(inv.paidMinor)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100 font-black text-xs uppercase text-gray-700">
              Seller Settlements ({summary.settlements.length})
            </div>
            {summary.settlements.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">No seller settlements yet.</div>
            ) : (
              <div className="divide-y divide-gray-100">
                {summary.settlements.map((s) => (
                  <div key={s.id} className="p-4 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-mono font-bold text-gray-900">{s.settlementNumber}</div>
                      <div className="text-[11px] text-gray-500 uppercase">
                        {s.status} {s.paymentReference ? `• Ref: ${s.paymentReference}` : ""}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-900">
                        Net: {formatMoney(s.netPayableMinor)}
                      </div>
                      <div className="text-[11px] text-gray-500">
                        Gross: {formatMoney(s.grossSalesMinor)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </VendorPortalShell>
  );
}
