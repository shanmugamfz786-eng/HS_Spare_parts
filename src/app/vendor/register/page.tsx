"use client";

import React from "react";
import Link from "next/link";
import {
  Store,
  Building2,
  User,
  MapPin,
  Lock,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { VendorRegisterForm } from "@/components/vendor/vendor-auth-forms";

export default function VendorRegisterPage() {
  return (
    <div className="min-h-screen bg-[#EEF2F7] flex flex-col">
      {/* Top Portal Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/vendor/register" className="flex items-center gap-2.5">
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
              className="px-4 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50 transition-colors"
            >
              Login
            </Link>
            <Link
              href="/vendor/register"
              className="px-4 py-1.5 rounded-lg bg-[#0D2448] text-white text-xs font-semibold hover:bg-[#143366] transition-colors"
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 bg-gradient-to-br from-[#0D2448] via-[#133262] to-[#EEF2F7] py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Hero Column */}
          <div className="lg:col-span-3 text-white pt-4 lg:pt-8 space-y-5">
            <div className="space-y-2">
              <h1 className="text-3xl font-black leading-tight tracking-tight">
                Become Our <span className="text-amber-400">Trusted Vendor</span>
              </h1>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                Grow your business with HS Spare Parts
              </p>
            </div>

            <ul className="space-y-3 pt-1">
              {["Reach more customers", "Manage your products", "Grow together"].map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm font-medium text-white">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Center Registration Card */}
          <div className="lg:col-span-6 bg-white rounded-2xl shadow-xl border border-gray-200/90 p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0D2448] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">Vendor Registration</h2>
                <p className="text-xs text-gray-500">Create your vendor account</p>
              </div>
            </div>

            <VendorRegisterForm />
          </div>

          {/* Right Required Information Card */}
          <aside className="lg:col-span-3 bg-white/95 rounded-2xl shadow-md border border-gray-200/90 p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-gray-900">Required Information</h3>

            <div className="space-y-3.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-[#0D2448] mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold text-gray-800">Business Details</p>
                  <p className="text-gray-500">(Company Name, Type, Registration No.)</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <User className="w-4 h-4 text-[#0D2448] mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold text-gray-800">Contact Details</p>
                  <p className="text-gray-500">(Name, Mobile, Email)</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#0D2448] mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold text-gray-800">Address</p>
                  <p className="text-gray-500">(Complete Business Address)</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#0D2448] mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold text-gray-800">Account Setup</p>
                  <p className="text-gray-500">(Password)</p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex items-center gap-2.5 text-xs">
              <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
              <p className="text-gray-600 font-medium">Your information is secure with us</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
