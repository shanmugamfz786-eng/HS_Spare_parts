"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Store,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MapPin,
  FileText,
  History,
  Save,
  Plus,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import type { AdminVendorDetailDTO } from "@/features/vendors/admin-service";
import {
  updateAdminVendorAction,
  transitionAdminVendorStatusAction,
  upsertAdminVendorAddressAction,
  addAdminVendorDocumentAction,
  reviewAdminVendorDocumentAction,
} from "@/features/vendors/admin-actions";
import type {
  VendorAddressType,
  VendorCapability,
  VendorDocumentType,
  VendorStatus,
} from "@/lib/db/schema/vendors";

interface AdminVendorDetailClientProps {
  vendor: AdminVendorDetailDTO;
}

export function AdminVendorDetailClient({ vendor }: AdminVendorDetailClientProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Profile form state
  const [businessName, setBusinessName] = useState(vendor.businessName);
  const [contactPerson, setContactPerson] = useState(vendor.contactPerson ?? "");
  const [businessEmail, setBusinessEmail] = useState(vendor.businessEmail);
  const [businessPhone, setBusinessPhone] = useState(vendor.businessPhone ?? "");
  const [taxIdentifier, setTaxIdentifier] = useState(vendor.taxIdentifier ?? "");
  const [adminNotes, setAdminNotes] = useState(vendor.adminNotes ?? "");
  const [capabilities, setCapabilities] = useState<VendorCapability[]>(
    vendor.capabilities.filter((c) => c.status !== "inactive").map((c) => c.capability)
  );

  // Status transition reason
  const [statusReason, setStatusReason] = useState("");

  // Add address form
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrType, setAddrType] = useState<VendorAddressType>("registered");
  const [addrLine1, setAddrLine1] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrState, setAddrState] = useState("");
  const [addrPostal, setAddrPostal] = useState("");

  // Add document form
  const [showDocForm, setShowDocForm] = useState(false);
  const [docType, setDocType] = useState<VendorDocumentType>("gst_certificate");
  const [docLabel, setDocLabel] = useState("GST Registration Certificate");
  const [docMasked, setDocMasked] = useState("");
  const [docStorageKey, setDocStorageKey] = useState("hs-spare-parts/vendor-documents-private/");

  const toggleCapability = (cap: VendorCapability) => {
    setCapabilities((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await updateAdminVendorAction({
      id: vendor.id,
      businessName,
      contactPerson: contactPerson || null,
      businessEmail,
      businessPhone: businessPhone || null,
      taxIdentifier: taxIdentifier || null,
      capabilities,
      adminNotes: adminNotes || null,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update vendor." });
      return;
    }
    setFeedback({ type: "success", message: "Vendor profile updated." });
    router.refresh();
  };

  const handleTransition = async (targetStatus: VendorStatus) => {
    setFeedback(null);
    setBusy(true);
    const res = await transitionAdminVendorStatusAction({
      vendorId: vendor.id,
      targetStatus,
      reason: statusReason || null,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Status change failed." });
      return;
    }
    setStatusReason("");
    setFeedback({
      type: "success",
      message: `Vendor status updated to ${targetStatus}${res.data?.vendorCode ? ` (Code: ${res.data.vendorCode})` : ""}.`,
    });
    router.refresh();
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await upsertAdminVendorAddressAction({
      vendorId: vendor.id,
      addressType: addrType,
      addressLine1: addrLine1,
      city: addrCity,
      stateRegion: addrState,
      postalCode: addrPostal,
      countryCode: "IN",
      isDefault: vendor.addresses.length === 0,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to add address." });
      return;
    }
    setShowAddressForm(false);
    setAddrLine1("");
    setAddrCity("");
    setAddrState("");
    setAddrPostal("");
    setFeedback({ type: "success", message: "Business address added." });
    router.refresh();
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await addAdminVendorDocumentAction({
      vendorId: vendor.id,
      documentType: docType,
      documentLabel: docLabel,
      documentNumberMasked: docMasked || null,
      storageKey: docStorageKey,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to attach document." });
      return;
    }
    setShowDocForm(false);
    setDocMasked("");
    setFeedback({ type: "success", message: "Restricted document record added." });
    router.refresh();
  };

  const handleReviewDoc = async (documentId: string, verificationStatus: "verified" | "rejected") => {
    setFeedback(null);
    setBusy(true);
    const res = await reviewAdminVendorDocumentAction({
      vendorId: vendor.id,
      documentId,
      verificationStatus,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Document review failed." });
      return;
    }
    setFeedback({ type: "success", message: `Document marked as ${verificationStatus}.` });
    router.refresh();
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Link
          href="/admin/vendors"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-ember transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Vendor Directory</span>
        </Link>

        <div className="flex items-center gap-2">
          {vendor.vendorCode && (
            <span className="px-2.5 py-1 rounded-lg bg-[#090D18] text-white font-mono text-xs font-bold">
              {vendor.vendorCode}
            </span>
          )}
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-800 border border-gray-200 uppercase">
            {vendor.status.replace("_", " ")}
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

      {/* Status & Lifecycle Controls */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-ember" />
          <h2 className="text-sm font-black text-gray-900">Approval &amp; Lifecycle Controls</h2>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Optional review note / rejection or suspension reason..."
            className="flex-1 px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
          />

          <div className="flex flex-wrap gap-2">
            {vendor.status !== "active" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransition("active")}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{vendor.status === "suspended" ? "Reactivate" : "Approve & Activate"}</span>
              </button>
            )}

            {vendor.status === "pending_review" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransition("rejected")}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject</span>
              </button>
            )}

            {vendor.status === "active" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransition("suspended")}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Suspend</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Business Profile & Capabilities */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-ember" />
            <h2 className="text-sm font-black text-gray-900">Business Profile &amp; Capabilities</h2>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Profile</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Business Name</label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Business Email</label>
            <input
              type="email"
              required
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Contact Person</label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Business Phone</label>
            <input
              type="text"
              value={businessPhone}
              onChange={(e) => setBusinessPhone(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Tax / GST Identifier</label>
            <input
              type="text"
              value={taxIdentifier}
              onChange={(e) => setTaxIdentifier(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Capabilities</label>
            <div className="flex gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={capabilities.includes("supplier")}
                  onChange={() => toggleCapability("supplier")}
                />
                <span className="font-semibold">Supplier</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={capabilities.includes("marketplace_seller")}
                  onChange={() => toggleCapability("marketplace_seller")}
                />
                <span className="font-semibold">Marketplace Seller</span>
              </label>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Admin Notes</label>
          <textarea
            rows={2}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember"
          />
        </div>
      </form>

      {/* Business Addresses */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-ember" />
            <h2 className="text-sm font-black text-gray-900">Business Addresses</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddressForm(!showAddressForm)}
            className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:border-ember hover:text-ember inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Address</span>
          </button>
        </div>

        {showAddressForm && (
          <form onSubmit={handleAddAddress} className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={addrType}
                onChange={(e) => setAddrType(e.target.value as VendorAddressType)}
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              >
                <option value="registered">Registered Office</option>
                <option value="warehouse">Warehouse</option>
                <option value="pickup">Pickup Point</option>
                <option value="billing">Billing</option>
              </select>
              <input
                type="text"
                required
                value={addrLine1}
                onChange={(e) => setAddrLine1(e.target.value)}
                placeholder="Street Address"
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              />
              <input
                type="text"
                required
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="City"
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              />
              <input
                type="text"
                required
                value={addrState}
                onChange={(e) => setAddrState(e.target.value)}
                placeholder="State"
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              />
              <input
                type="text"
                required
                value={addrPostal}
                onChange={(e) => setAddrPostal(e.target.value)}
                placeholder="PIN Code"
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer">
              Save Address
            </button>
          </form>
        )}

        {vendor.addresses.length === 0 ? (
          <p className="text-xs text-gray-500">No addresses recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {vendor.addresses.map((a) => (
              <div key={a.id} className="p-3.5 rounded-xl border border-gray-200 bg-[#F8F9FA] text-xs space-y-1">
                <div className="font-bold text-gray-900 uppercase text-[10px] tracking-wider">
                  {a.addressType} {a.isDefault ? "• Default" : ""}
                </div>
                <p className="text-gray-800">{a.addressLine1}</p>
                <p className="text-gray-600">
                  {a.city}, {a.stateRegion} - {a.postalCode}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restricted Business & Tax Documents */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-ember" />
            <h2 className="text-sm font-black text-gray-900">Restricted Verification Documents</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowDocForm(!showDocForm)}
            className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:border-ember hover:text-ember inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Document Record</span>
          </button>
        </div>

        {showDocForm && (
          <form onSubmit={handleAddDocument} className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as VendorDocumentType)}
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              >
                <option value="gst_certificate">GST Certificate</option>
                <option value="pan_card">PAN Card</option>
                <option value="business_registration">Business Registration</option>
                <option value="trade_license">Trade License</option>
                <option value="cancelled_cheque">Cancelled Cheque</option>
                <option value="other">Other</option>
              </select>
              <input
                type="text"
                required
                value={docLabel}
                onChange={(e) => setDocLabel(e.target.value)}
                placeholder="Document Label"
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              />
              <input
                type="text"
                value={docMasked}
                onChange={(e) => setDocMasked(e.target.value)}
                placeholder="Masked Reference (e.g. ****1234)"
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
              />
              <input
                type="text"
                required
                value={docStorageKey}
                onChange={(e) => setDocStorageKey(e.target.value)}
                placeholder="hs-spare-parts/vendor-documents-private/..."
                className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white font-mono"
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer">
              Save Restricted Record
            </button>
          </form>
        )}

        {vendor.documents.length === 0 ? (
          <p className="text-xs text-gray-500">No verification documents attached yet.</p>
        ) : (
          <div className="space-y-2">
            {vendor.documents.map((doc) => (
              <div
                key={doc.id}
                className="p-3 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-gray-900">{doc.documentLabel}</div>
                  <div className="text-[11px] text-gray-500 font-mono">
                    {doc.documentType} {doc.documentNumberMasked ? `• Ref: ${doc.documentNumberMasked}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 uppercase">
                    {doc.verificationStatus}
                  </span>
                  {doc.verificationStatus === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewDoc(doc.id, "verified")}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewDoc(doc.id, "rejected")}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit History */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-ember" />
          <h2 className="text-sm font-black text-gray-900">Change History &amp; Audit Log</h2>
        </div>

        {vendor.auditLogs.length === 0 ? (
          <p className="text-xs text-gray-500">No audit records yet.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {vendor.auditLogs.map((log) => (
              <div key={log.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-xs flex justify-between gap-3">
                <div>
                  <span className="font-bold text-gray-900">{log.action}</span>
                  <span className="text-gray-500 ml-2">({log.actorType})</span>
                </div>
                <span className="text-[11px] text-gray-400 font-mono">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
