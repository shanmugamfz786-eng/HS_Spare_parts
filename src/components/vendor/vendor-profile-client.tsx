"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, MapPin, Save, Loader2 } from "lucide-react";
import type { VendorPortalProfileDTO } from "@/features/vendors/portal-service";
import { updateVendorProfileAction } from "@/features/vendors/portal-actions";

interface VendorProfileClientProps {
  profile: VendorPortalProfileDTO;
  canEdit: boolean;
}

export function VendorProfileClient({ profile, canEdit }: VendorProfileClientProps) {
  const router = useRouter();
  const [contactPerson, setContactPerson] = useState(profile.contactPerson ?? "");
  const [businessPhone, setBusinessPhone] = useState(profile.businessPhone ?? "");
  const [taxIdentifier, setTaxIdentifier] = useState(profile.taxIdentifier ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    const res = await updateVendorProfileAction({
      vendorId: profile.id,
      contactPerson,
      businessPhone,
      taxIdentifier: taxIdentifier || null,
    });
    setSaving(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update profile." });
      return;
    }

    setFeedback({ type: "success", message: "Business profile updated successfully." });
    router.refresh();
  };

  return (
    <div className="space-y-6">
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

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-ember" />
            <div>
              <h1 className="text-base font-black text-gray-900">Business Profile</h1>
              <p className="text-xs text-gray-500">
                Organization identity is managed by HS Spare Parts Admin; contact details can be updated below.
              </p>
            </div>
          </div>

          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Changes</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Business Name</label>
            <input
              type="text"
              disabled
              value={profile.businessName}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-100 text-gray-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Business Email</label>
            <input
              type="text"
              disabled
              value={profile.businessEmail}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-100 text-gray-600"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Contact Person</label>
            <input
              type="text"
              disabled={!canEdit}
              required
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember disabled:bg-gray-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Business Phone</label>
            <input
              type="text"
              disabled={!canEdit}
              required
              value={businessPhone}
              onChange={(e) => setBusinessPhone(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-ember disabled:bg-gray-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Tax / GST Identifier</label>
            <input
              type="text"
              disabled={!canEdit}
              value={taxIdentifier}
              onChange={(e) => setTaxIdentifier(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl font-mono focus:outline-none focus:border-ember disabled:bg-gray-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Vendor Code</label>
            <input
              type="text"
              disabled
              value={profile.vendorCode || "Pending"}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-gray-100 text-gray-600 font-mono"
            />
          </div>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-6 space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-ember" />
          <h2 className="text-sm font-black text-gray-900">Registered Business Addresses</h2>
        </div>

        {profile.addresses.length === 0 ? (
          <p className="text-xs text-gray-500">No business addresses on file.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profile.addresses.map((addr) => (
              <div key={addr.id} className="p-3.5 rounded-xl border border-gray-200 bg-[#F8F9FA] text-xs space-y-1">
                <div className="font-bold text-gray-900 uppercase text-[10px]">
                  {addr.addressType} {addr.isDefault ? "• Default" : ""}
                </div>
                <p className="text-gray-800">{addr.addressLine1}</p>
                <p className="text-gray-600">
                  {addr.city}, {addr.stateRegion} - {addr.postalCode}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
