"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { getCartAction } from "@/features/cart/actions";
import { getCustomerProfileAction } from "@/features/account/actions";
import {
  Search,
  ShoppingCart,
  Heart,
  User,
  Truck,
  Menu,
} from "lucide-react";
import { CategoryNavbar } from "./category-navbar";
import { MobileNav } from "./mobile-nav";
import { STORE_CONTACT_CONFIG } from "@/lib/constants/store-config";

export function Header() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const syncCart = async () => {
      try {
        const res = await getCartAction();
        if (active && res.success && res.cart) {
          setCartCount(res.cart.totalQuantity ?? res.cart.items.length);
        }
      } catch {
        // Non-blocking
      }
    };
    const syncUser = async () => {
      try {
        const res = await getCustomerProfileAction();
        if (active && res.success && res.data?.name) {
          setUserName(res.data.name);
        }
      } catch {
        // Non-blocking
      }
    };
    syncCart();
    syncUser();

    const handleCartUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ totalQuantity?: number; items?: unknown[] } | undefined>;
      if (custom.detail) {
        setCartCount(custom.detail.totalQuantity ?? custom.detail.items?.length ?? 0);
      } else {
        syncCart();
      }
    };
    window.addEventListener("hs-cart-updated", handleCartUpdated);
    return () => {
      active = false;
      window.removeEventListener("hs-cart-updated", handleCartUpdated);
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      window.location.href = `/search?q=${encodeURIComponent(searchQuery.trim())}`;
    }
  };

  return (
    <header className="w-full bg-ink-raised border-b border-gray-800 sticky top-0 z-40">
      {/* Main Brand & Search Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-3.5">
        <div className="flex items-center justify-between gap-2 sm:gap-8">
          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="p-1.5 sm:p-2 rounded-brand text-gray-300 hover:text-paper hover:bg-gray-800 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>

          {/* Brand Identity */}
          <Link href="/" className="flex items-center space-x-2 sm:space-x-3 group min-w-0 flex-shrink">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-brand bg-gradient-to-br from-ember to-ember-deep flex items-center justify-center font-black text-base sm:text-xl text-paper tracking-wider shadow-md group-hover:scale-105 transition-transform shrink-0">
              HS
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-sm sm:text-xl tracking-tight text-paper block truncate group-hover:text-gray-100 transition-colors">
                {STORE_CONTACT_CONFIG.companyName.toUpperCase()}
              </span>
              <span className="text-[9px] sm:text-[11px] text-ember font-semibold uppercase tracking-wider sm:tracking-widest block truncate">
                {STORE_CONTACT_CONFIG.tagline}
              </span>
            </div>
          </Link>

          {/* Search Bar UI */}
          <div className="flex-1 max-w-2xl hidden md:block">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by part name, brand, SKU or OEM number (e.g. Brembo pads, Swift shocker)..."
                className="w-full pl-4 pr-24 py-2.5 text-xs sm:text-sm bg-ink border border-gray-700 rounded-brand text-paper placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-1 focus:ring-ember transition-colors shadow-inner"
              />
              <button
                type="submit"
                className="absolute right-1 px-4 py-1.5 bg-ember hover:bg-ember-deep text-paper font-semibold text-xs rounded-brand inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
                aria-label="Submit search"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
            </form>
          </div>

          {/* Customer Action Links & Cart */}
          <div className="flex items-center space-x-0.5 sm:space-x-3 shrink-0">
            {/* Track Order - Desktop shortcut */}
            <Link
              href="/track-order"
              className="hidden xl:inline-flex flex-col items-center p-2 text-gray-300 hover:text-ember transition-colors text-xs"
              title="Track shipment status"
            >
              <Truck className="w-5 h-5 mb-0.5 text-gray-400" />
              <span>Track</span>
            </Link>

            {/* Wishlist Icon */}
            <Link
              href="/wishlist"
              className="relative p-2 text-gray-300 hover:text-ember transition-colors rounded-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
              aria-label="View Saved Wishlist"
            >
              <Heart className="w-5 h-5" />
              <span className="sr-only">Wishlist</span>
            </Link>

            {/* Account Icon */}
            <Link
              href="/account"
              className="flex items-center gap-2 p-2 text-gray-300 hover:text-ember transition-colors rounded-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
              aria-label="Customer Account"
            >
              <User className="w-5 h-5" />
              <span className="hidden lg:inline text-xs font-medium truncate max-w-[120px]">
                {userName || "Account"}
              </span>
            </Link>

            {/* Cart Icon with Item Counter */}
            <Link
              href="/cart"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-brand bg-ink border border-gray-700 hover:border-ember transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
              aria-label="Shopping Cart"
            >
              <div className="relative">
                <ShoppingCart className="w-5 h-5 text-ember group-hover:scale-105 transition-transform" />
                <span className="absolute -top-2 -right-2.5 w-4 h-4 rounded-full bg-ember text-paper font-bold text-[10px] flex items-center justify-center">
                  {cartCount}
                </span>
              </div>
            </Link>
          </div>
        </div>

        {/* Mobile Search Input (Visible on small screens) */}
        <div className="mt-3 md:hidden">
          <form onSubmit={handleSearchSubmit} className="relative flex items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search part, brand, OEM..."
              className="w-full pl-3 pr-20 py-2 text-xs bg-ink border border-gray-700 rounded-brand text-paper placeholder-gray-400 focus:outline-none focus:border-ember"
            />
            <button
              type="submit"
              className="absolute right-1 px-3 py-1 bg-ember text-paper text-xs font-medium rounded-brand"
            >
              Search
            </button>
          </form>
        </div>
      </div>

      {/* Main Horizontal Category Navigation */}
      <CategoryNavbar />

      {/* Mobile Navigation Drawer */}
      <MobileNav isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
    </header>
  );
}
