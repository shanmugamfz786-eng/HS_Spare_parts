"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { ShieldCheck, ArrowRight, RotateCcw, AlertCircle, Trash2, Loader2, Truck, X } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { CartDTO } from "@/features/cart/schemas";

interface CartSummaryProps {
  cart: CartDTO;
  onClearCart?: () => Promise<void>;
}

export function CartSummary({ cart, onClearCart }: CartSummaryProps) {
  const [isPending, startTransition] = useTransition();
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const hasOutOfStockItems = cart.items.some((i) => !i.inStock);

  const handleConfirmClear = () => {
    if (!onClearCart) return;
    startTransition(async () => {
      await onClearCart();
      setShowClearConfirm(false);
    });
  };

  return (
    <div className="rounded-2xl bg-white border border-gray-200/90 p-6 space-y-6 sticky top-24 shadow-sm">
      <div className="flex items-center justify-between pb-4 border-b border-gray-100">
        <h2 className="text-base font-bold text-gray-900">Order Summary</h2>
        {onClearCart && (
          <button
            type="button"
            onClick={() => setShowClearConfirm(true)}
            disabled={isPending || cart.items.length === 0}
            className="text-xs text-gray-400 hover:text-red-500 inline-flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
            title="Clear entire cart"
          >
            {isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
            <span>Clear Cart</span>
          </button>
        )}
      </div>

      {/* Warnings & Alerts */}
      {cart.warnings.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>Cart Notices</span>
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-800">
            {cart.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Price Calculations */}
      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between text-gray-600">
          <span>Subtotal ({cart.totalQuantity} items)</span>
          <span className="font-bold text-gray-900">
            {formatMoney(cart.subtotalMinor)}
          </span>
        </div>

        <div className="flex items-center justify-between text-gray-600">
          <span className="flex items-center gap-1">
            <Truck className="w-3.5 h-3.5 text-ember" />
            <span>Estimated Shipping</span>
          </span>
          <span className="text-gray-500 font-medium">Calculated at checkout</span>
        </div>

        <div className="flex items-center justify-between text-gray-600">
          <span>Estimated GST (Inclusive)</span>
          <span className="text-gray-500 font-medium">Included in part prices</span>
        </div>

        <div className="pt-3 border-t border-gray-100 flex items-baseline justify-between text-base font-black text-gray-900">
          <span>Total</span>
          <span className="text-2xl text-gray-900">
            {formatMoney(cart.subtotalMinor)}
          </span>
        </div>
      </div>

      {/* Checkout CTA */}
      <div>
        {hasOutOfStockItems ? (
          <div className="space-y-2">
            <button
              type="button"
              disabled
              className="w-full py-3.5 px-4 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs uppercase tracking-wider cursor-not-allowed"
            >
              Resolve Out-of-Stock Items
            </button>
            <p className="text-[11px] text-red-600 text-center">
              Please remove out-of-stock items before proceeding to checkout.
            </p>
          </div>
        ) : (
          <Link
            href="/checkout"
            className="btn-primary w-full py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-md"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>

      {/* Trust Badges */}
      <div className="space-y-2 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-green-600 flex-shrink-0" />
          <span>OEM &amp; OES Quality Specifications</span>
        </div>
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-ember flex-shrink-0" />
          <span>10-Day Returns on Uninstalled Spares</span>
        </div>
      </div>

      {/* Clear Cart Confirmation Popup */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-sm w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#090D18] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-400" />
                <h3 className="text-sm font-black">Empty Shopping Cart?</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-gray-600 leading-relaxed">
                This will remove all <strong className="text-gray-900">{cart.totalQuantity} item(s)</strong> from your shopping cart. You can always add them back later.
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setShowClearConfirm(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleConfirmClear}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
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
