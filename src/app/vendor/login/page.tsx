"use client";

import React from "react";
import Link from "next/link";
import { Store, Lock, CheckCircle2, Handshake } from "lucide-react";
import { VendorLoginForm } from "@/components/vendor/vendor-auth-forms";

export default function VendorLoginPage() {
  return (
    <div className="min-h-screen bg-[#EEF2F7] flex flex-col">
      {/* Top Portal Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/vendor/login" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0D2448] text-amber-400 flex items-center justify-center shadow-sm">
              <Store className="w-5 h-5" />
            </div>
            <div className="leading-none">
              <span className="block text-sm font-black tracking-tight text-[#0D2448]">
                HS Spare Parts
              </span>
              <span className="block text-[10px] font-bold tracking-widest text-gray-500 uppercase">
                Vendor Partner Portal
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/vendor/login"
              className="px-4 py-1.5 rounded-lg bg-[#0D2448] text-white text-xs font-semibold hover:bg-[#143366] transition-colors"
            >
              Login
            </Link>
            <Link
              href="/vendor/register"
              className="px-4 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50 transition-colors"
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-10 px-4 sm:px-6 lg:px-8 flex items-center">
        <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Vendor Benefits Card */}
          <aside className="lg:col-span-3 bg-white rounded-2xl border border-gray-200/90 shadow-sm p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <h2 className="text-base font-extrabold text-gray-900">Vendor Benefits</h2>
              <ul className="space-y-3">
                {[
                  "Manage your product listings",
                  "Update stock availability",
                  "Track your submissions",
                  "Grow your business",
                ].map((benefit) => (
                  <li
                    key={benefit}
                    className="flex items-start gap-2.5 text-xs text-gray-700 font-medium"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-gray-100 flex items-center justify-center">
              <div className="w-20 h-20 rounded-2xl bg-blue-50 text-[#0D2448] flex items-center justify-center">
                <Handshake className="w-10 h-10" />
              </div>
            </div>
          </aside>

          {/* Center Vendor Login Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-gray-200/90 shadow-lg p-6 sm:p-8 flex flex-col justify-center space-y-5">
            <div className="text-center space-y-1.5">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#0D2448] flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-black text-gray-900 tracking-tight">Vendor Login</h1>
              <p className="text-xs text-gray-500">Access your vendor dashboard</p>
            </div>

            <VendorLoginForm />
          </div>

          {/* Right Branded Banner Panel */}
          <div className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-[#0D2448] via-[#133262] to-[#081730] text-white p-8 flex flex-col justify-center items-start space-y-4 shadow-md">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-400">
              <Store className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black tracking-tight">HS Spare Parts</h2>
              <p className="text-sm font-semibold text-amber-300 leading-relaxed">
                Together for a Stronger Automotive Community
              </p>
            </div>
            <p className="text-xs text-blue-100/80 leading-relaxed">
              Manage wholesale purchase orders, marketplace product listings, inventory stock, and
              payout statements from one dedicated partner portal.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
