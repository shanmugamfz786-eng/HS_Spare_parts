"use client";

import React from "react";
import Link from "next/link";
import { Clock, AlertTriangle, XCircle, ShieldAlert, Home } from "lucide-react";
import type { VendorSessionResolution } from "@/features/vendors/portal-service";

interface VendorStatusGateProps {
  resolution: Exclude<VendorSessionResolution, { status: "active" } | { status: "unauthenticated" }>;
}

export function VendorStatusGate({ resolution }: VendorStatusGateProps) {
  let icon = ShieldAlert;
  let title = "Vendor Access Restricted";
  let description = "Your account cannot access vendor portal operations at this time.";
  let badgeClass = "bg-amber-50 text-amber-800 border-amber-200";

  if (resolution.status === "no_vendor_account") {
    title = "No Vendor Organization Linked";
    description = `The signed-in account (${resolution.userEmail}) is not linked to a vendor organization. Please sign out and log in with a vendor account or register a new vendor application.`;
    badgeClass = "bg-gray-100 text-gray-700 border-gray-200";
  } else if (resolution.status === "inactive_membership") {
    icon = AlertTriangle;
    title = "Vendor Membership Inactive";
    description = `Your membership for ${resolution.vendorName} is currently '${resolution.membershipStatus}'. Contact your vendor administrator or HS Spare Parts support.`;
    badgeClass = "bg-rose-50 text-rose-700 border-rose-200";
  } else if (resolution.status === "inactive_vendor") {
    if (resolution.vendorStatus === "pending_review") {
      icon = Clock;
      title = "Application Pending Review";
      description = `${resolution.vendorName} is currently under administrative review. You will be able to access vendor portal operations once approved by HS Spare Parts.`;
      badgeClass = "bg-amber-50 text-amber-800 border-amber-200";
    } else if (resolution.vendorStatus === "rejected") {
      icon = XCircle;
      title = "Vendor Application Rejected";
      description = `${resolution.vendorName} was not approved.${resolution.rejectionReason ? ` Reason: ${resolution.rejectionReason}` : ""}`;
      badgeClass = "bg-red-50 text-red-700 border-red-200";
    } else {
      icon = AlertTriangle;
      title = `Vendor Account ${resolution.vendorStatus.toUpperCase()}`;
      description = `${resolution.vendorName} is currently '${resolution.vendorStatus}'. Protected portal features are disabled.`;
      badgeClass = "bg-rose-50 text-rose-700 border-rose-200";
    }
  }

  const Icon = icon;

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div className={`w-12 h-12 rounded-2xl border mx-auto flex items-center justify-center ${badgeClass}`}>
          <Icon className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h1 className="text-lg font-black text-gray-900">{title}</h1>
          <p className="text-xs text-gray-600 leading-relaxed">{description}</p>
        </div>

        <Link
          href="/"
          className="w-full py-2.5 px-4 rounded-xl bg-[#090D18] hover:bg-gray-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Home className="w-4 h-4" />
          <span>Go to Home Page</span>
        </Link>
      </div>
    </div>
  );
}
