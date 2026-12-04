"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ShoppingCart, ArrowLeft, Loader2, CheckCircle2, AlertCircle, X, Trash2, ShieldCheck, Truck, Lock } from "lucide-react";
import { CartItemRow } from "@/components/cart/cart-item-row";
import { CartSummary } from "@/components/cart/cart-summary";
import {
  getCartAction,
  updateCartItemQuantityAction,
  removeFromCartAction,
  clearCartAction,
} from "@/features/cart/actions";
import type { CartDTO } from "@/features/cart/schemas";

export default function CartPage() {
  const [cart, setCart] = useState<CartDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const fetchCart = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    const result = await getCartAction();
    if (result.success && result.cart) {
      setCart(result.cart);
    } else {
      setErrorMessage(result.error || "Failed to load shopping cart.");
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchCart();
  }, []);

  const handleUpdateQuantity = async (cartItemId: string, quantity: number) => {
    const result = await updateCartItemQuantityAction({ cartItemId, quantity });
    if (result.success && result.cart) {
      setCart(result.cart);
      showToast("success", "Cart quantity updated.");
    } else if (result.error) {
      showToast("error", result.error);
    }
  };

  const handleRemoveItem = async (cartItemId: string) => {
    const result = await removeFromCartAction({ cartItemId });
    if (result.success && result.cart) {
      setCart(result.cart);
      showToast("success", "Item removed from cart.");
    } else if (result.error) {
      showToast("error", result.error);
    }
  };

  const handleClearCart = async () => {
    setIsClearing(true);
    const result = await clearCartAction();
    setIsClearing(false);
    setShowEmptyConfirm(false);
    if (result.success && result.cart) {
      setCart(result.cart);
      showToast("success", "Shopping cart cleared.");
    } else if (result.error) {
      showToast("error", result.error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Page Header + Checkout Stepper */}
      <div className="mb-8 bg-white rounded-2xl border border-gray-200/90 p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="mb-1.5">
            <ol className="flex items-center space-x-2 text-xs text-gray-500">
              <li>
                <Link href="/" className="hover:text-ember transition-colors">
                  Home
                </Link>
              </li>
              <li>/</li>
              <li className="text-gray-900 font-bold">Shopping Cart</li>
            </ol>
          </nav>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
              Shopping Cart
            </h1>
            {!isLoading && cart && cart.totalQuantity > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-50 text-ember border border-orange-200">
                {cart.totalQuantity} {cart.totalQuantity === 1 ? "item" : "items"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="py-20 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-ember mx-auto mb-3" />
          <p className="text-xs text-gray-500">Loading your shopping cart...</p>
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMessage && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center max-w-lg mx-auto my-8">
          <h2 className="text-base font-bold text-red-700 mb-2">Cart Error</h2>
          <p className="text-xs text-red-600 mb-4">{errorMessage}</p>
          <button
            type="button"
            onClick={fetchCart}
            className="btn-primary py-2 px-4 text-xs font-semibold rounded-lg"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !errorMessage && cart && cart.items.length === 0 && (
        <div className="rounded-2xl bg-white border border-gray-200/90 p-10 sm:p-14 text-center max-w-xl mx-auto my-8 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember mx-auto mb-5">
            <ShoppingCart className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-gray-900 mb-2">Your Cart is Currently Empty</h2>
          <p className="text-xs text-gray-500 mb-6 leading-relaxed max-w-md mx-auto">
            You haven&apos;t added any automotive parts to your cart yet. Browse our genuine OEM and aftermarket spares.
          </p>
          <Link
            href="/"
            className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-xs font-bold uppercase tracking-wider shadow-md rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Explore Home Page</span>
          </Link>
        </div>
      )}

      {/* Active Cart Grid */}
      {!isLoading && !errorMessage && cart && cart.items.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Cart Items List */}
          <div className="lg:col-span-2 space-y-4">
            {/* Trust Strip */}
            <div className="bg-white rounded-xl border border-gray-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold text-gray-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Verified Spare Parts</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-ember" />
                <span>Express Dispatch Ready</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[#0D2448]" />
                <span>Server-Validated Pricing</span>
              </span>
            </div>

            <div className="space-y-3">
              {cart.items.map((item) => (
                <CartItemRow
                  key={item.id}
                  item={item}
                  onUpdateQuantity={handleUpdateQuantity}
                  onRemove={handleRemoveItem}
                />
              ))}
            </div>

            {/* Sub-actions */}
            <div className="flex items-center justify-between pt-4">
              <Link
                href="/categories"
                className="inline-flex items-center gap-2 text-xs font-semibold text-ember hover:text-ember-deep transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Continue Shopping</span>
              </Link>

              <button
                type="button"
                onClick={() => setShowEmptyConfirm(true)}
                className="text-xs text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
              >
                Empty Cart
              </button>
            </div>
          </div>

          {/* Right Column: Order Summary */}
          <div className="lg:col-span-1">
            <CartSummary cart={cart} onClearCart={handleClearCart} />
          </div>
        </div>
      )}

      {/* Floating Cart Toast Popup */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-[#090D18] text-white rounded-2xl shadow-2xl border border-gray-800 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-gray-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Empty Cart Confirmation Popup */}
      {showEmptyConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-sm w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#090D18] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-400" />
                <h3 className="text-sm font-black">Empty Shopping Cart?</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEmptyConfirm(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-gray-600 leading-relaxed">
                Are you sure you want to remove all items from your cart?
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={() => setShowEmptyConfirm(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={handleClearCart}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isClearing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Yes, Empty Cart</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
