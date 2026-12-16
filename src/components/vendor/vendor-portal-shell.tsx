"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Package,
  FileSpreadsheet,
  ShoppingBag,
  Landmark,
  LogOut,
  Menu,
  X,
  Store,
} from "lucide-react";
import { vendorLogoutAction } from "@/features/vendors/portal-actions";
import type { VendorContext } from "@/features/vendors/auth";

interface VendorPortalShellProps {
  context: VendorContext;
  userEmail: string;
  children: React.ReactNode;
}

const VENDOR_NAV_ITEMS = [
  { label: "Dashboard", href: "/vendor/dashboard", icon: LayoutDashboard },
  { label: "Products", href: "/vendor/products", icon: Package },
  { label: "Seller Orders", href: "/vendor/orders", icon: ShoppingBag },
  { label: "Finance", href: "/vendor/finance", icon: Landmark },
  { label: "Business Profile", href: "/vendor/profile", icon: Building2 },
];

export function VendorPortalShell({
  context,
  userEmail,
  children,
}: VendorPortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await vendorLogoutAction();
    router.push("/account");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#171B24] flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#090D18] text-white flex flex-col transition-transform duration-200 lg:fixed lg:inset-y-0 lg:left-0 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 border-b border-gray-800 flex items-center justify-between">
          <Link href="/vendor/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-ember flex items-center justify-center text-white">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-black tracking-wide uppercase">HS Spare Parts</div>
              <div className="text-[10px] text-gray-400 font-semibold">Vendor Portal</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-gray-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-4 border-b border-gray-800/80">
          <div className="text-xs font-bold text-white truncate">{context.businessName}</div>
          <div className="text-[11px] text-gray-400 truncate mt-0.5">{userEmail}</div>
          <div className="mt-2 flex flex-wrap gap-1">
            {context.capabilities
              .filter((c) => c.status === "active")
              .map((c) => (
                <span
                  key={c.capability}
                  className="px-2 py-0.5 rounded text-[10px] font-bold bg-ember/20 text-ember border border-ember/30"
                >
                  {c.capability === "supplier" ? "Supplier" : "Seller"}
                </span>
              ))}
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {VENDOR_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  active
                    ? "bg-ember text-white shadow-xs"
                    : "text-gray-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-gray-800">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-gray-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-gray-400" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="h-16 bg-white border-b border-gray-200/90 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-gray-200 text-gray-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-black text-gray-900">
              Vendor Operations Console
            </span>
          </div>

          <div className="text-xs font-semibold text-gray-500">
            Role: <span className="text-gray-900 uppercase font-bold">{context.membershipRole}</span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
