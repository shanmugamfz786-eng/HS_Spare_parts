"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Download, Search } from "lucide-react";
import type { VendorReportType } from "@/features/vendors/reports-service";

interface AdminVendorReportsClientProps {
  reportType: VendorReportType;
  headers: string[];
  rows: Array<Record<string, unknown>>;
  initialSearch: string;
  initialStatus: string;
  initialDateFrom: string;
  initialDateTo: string;
}

const REPORT_LABELS: Record<VendorReportType, string> = {
  vendors: "Vendor Account & Status Report",
  vendor_products: "Vendor-Product Association Report",
  purchase_orders: "Purchase Order Report",
  goods_receipts: "Goods Receipt (GRN) Report",
  inventory_movements: "Inventory Movement Report",
  seller_listings: "Marketplace Seller Listing Report",
  seller_orders: "Marketplace Seller Order Report",
  supplier_invoices: "Supplier Invoice & Outstanding Report",
  seller_settlements: "Commission & Seller Settlement Report",
};

export function AdminVendorReportsClient({
  reportType,
  headers,
  rows,
  initialSearch,
  initialStatus,
  initialDateFrom,
  initialDateTo,
}: AdminVendorReportsClientProps) {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<VendorReportType>(reportType);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);
  const [dateFrom, setDateFrom] = useState(initialDateFrom);
  const [dateTo, setDateTo] = useState(initialDateTo);

  const apply = (nextType = selectedType) => {
    const params = new URLSearchParams();
    params.set("reportType", nextType);
    if (search.trim()) params.set("search", search.trim());
    if (status !== "all") params.set("status", status);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    router.push(`/admin/vendor-reports?${params.toString()}`);
  };

  const exportUrl = `/api/admin/vendor-reports/export?reportType=${encodeURIComponent(
    selectedType
  )}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ember/10 border border-ember/20 flex items-center justify-center text-ember">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Vendor Reports &amp; Analytics</h1>
            <p className="text-xs text-gray-500">
              Factual operational reports reconciled directly from database records (INR / UTC).
            </p>
          </div>
        </div>

        <a
          href={exportUrl}
          className="btn-primary px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </a>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-200/90 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
        <select
          value={selectedType}
          onChange={(e) => {
            const val = e.target.value as VendorReportType;
            setSelectedType(val);
            apply(val);
          }}
          className="md:col-span-4 px-3 py-2 border border-gray-200 rounded-xl font-bold text-gray-900"
        >
          {Object.entries(REPORT_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>

        <div className="md:col-span-3 relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl"
          />
        </div>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="md:col-span-2 px-2.5 py-2 border border-gray-200 rounded-xl"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="md:col-span-2 px-2.5 py-2 border border-gray-200 rounded-xl"
        />

        <button
          type="button"
          onClick={() => apply()}
          className="md:col-span-1 px-3 py-2 rounded-xl bg-[#090D18] text-white font-bold cursor-pointer"
        >
          Go
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-gray-500">
            No factual records found for this report filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                  {headers.map((h) => (
                    <th key={h} className="py-3 px-4">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-gray-50/70">
                    {headers.map((h) => (
                      <td key={h} className="py-3 px-4 font-medium text-gray-800 whitespace-nowrap">
                        {String(row[h] ?? "—")}
                      </td>
                    ))}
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
