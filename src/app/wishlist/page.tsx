"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import {
  Heart,
  Trash2,
  ShoppingCart,
  ArrowLeft,
  Loader2,
  PackageX,
  CheckCircle2,
  AlertCircle,
  X,
  Wrench,
  ShieldCheck,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { getWishlistAction, removeFromWishlistAction } from "@/features/wishlist/actions";
import { addToCartAction } from "@/features/cart/actions";
import type { WishlistDTO } from "@/features/wishlist/schemas";

export default function WishlistPage() {
  const [wishlist, setWishlist] = useState<WishlistDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
    showCartLink?: boolean;
  } | null>(null);

  const showToast = (
    type: "success" | "error",
    message: string,
    showCartLink = false
  ) => {
    setToast({ type, message, showCartLink });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const fetchWishlist = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await getWishlistAction();
      if (result.success && result.wishlist) {
        setWishlist(result.wishlist);
      } else {
        setErrorMessage(result.error || "Failed to load wishlist.");
      }
    } catch {
      setErrorMessage("Could not load wishlist right now. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWishlist();
  }, []);

  const handleRemove = async (productId: string) => {
    startTransition(async () => {
      const result = await removeFromWishlistAction({ productId });
      if (result.success && result.wishlist) {
        setWishlist(result.wishlist);
        showToast("success", "Removed item from your wishlist.");
      } else if (result.error) {
        showToast("error", result.error);
      }
    });
  };

  const handleAddToCart = async (productId: string, productName: string) => {
    startTransition(async () => {
      const result = await addToCartAction({ productId, quantity: 1 });
      if (result.success) {
        showToast("success", `Added "${productName}" to your cart.`, true);
      } else if (result.error) {
        showToast("error", result.error);
      }
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Page Header Card */}
      <div className="mb-8 bg-white rounded-2xl border border-gray-200/90 p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="mb-1.5">
            <ol className="flex items-center space-x-2 text-xs text-gray-500">
              <li>
                <Link href="/" className="hover:text-ember transition-colors">
                  Home
                </Link>
              </li>
              <li>/</li>
              <li className="text-gray-900 font-bold">Saved Wishlist</li>
            </ol>
          </nav>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
              Your Saved Wishlist
            </h1>
            {!isLoading && wishlist && wishlist.items.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-50 text-ember border border-orange-200">
                {wishlist.items.length}{" "}
                {wishlist.items.length === 1 ? "part" : "parts"}
              </span>
            )}
          </div>
        </div>

        <Link
          href="/categories"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-ember transition-colors self-start sm:self-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Browse Spare Parts</span>
        </Link>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="py-20 text-center bg-white rounded-2xl border border-gray-200/90 shadow-2xs">
          <Loader2 className="w-8 h-8 animate-spin text-ember mx-auto mb-3" />
          <p className="text-xs font-semibold text-gray-500">
            Loading your saved spare parts...
          </p>
        </div>
      )}

      {/* Unauthenticated State */}
      {!isLoading && errorMessage && errorMessage.toLowerCase().includes("sign in") && (
        <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm p-10 sm:p-12 text-center max-w-lg mx-auto my-8">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember mx-auto mb-4">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-black text-gray-900 mb-2">
            Save Parts to Your Wishlist
          </h2>
          <p className="text-xs text-gray-600 mb-6 leading-relaxed">
            Sign in to your customer account to save automotive spare parts, track stock availability, and move items to your cart anytime.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              href="/account?returnTo=/wishlist"
              className="btn-primary py-2.5 px-6 text-xs font-bold uppercase tracking-wider rounded-xl shadow-sm"
            >
              Sign In
            </Link>
            <Link
              href="/"
              className="px-5 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50"
            >
              Continue Browsing
            </Link>
          </div>
        </div>
      )}

      {/* Non-Auth Error State */}
      {!isLoading &&
        errorMessage &&
        !errorMessage.toLowerCase().includes("sign in") && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-8 text-center max-w-lg mx-auto my-8">
            <AlertCircle className="w-8 h-8 text-red-600 mx-auto mb-3" />
            <h2 className="text-base font-bold text-red-800 mb-1.5">
              Unable to Load Wishlist
            </h2>
            <p className="text-xs text-red-600 mb-5">{errorMessage}</p>
            <button
              type="button"
              onClick={fetchWishlist}
              className="btn-primary py-2 px-5 text-xs font-bold rounded-xl cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

      {/* Empty Wishlist State */}
      {!isLoading && !errorMessage && wishlist && wishlist.items.length === 0 && (
        <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm p-10 sm:p-14 text-center max-w-xl mx-auto my-8">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember mx-auto mb-5">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-gray-900 mb-2">
            Your Wishlist is Empty
          </h2>
          <p className="text-xs text-gray-500 mb-6 leading-relaxed max-w-md mx-auto">
            Save spare parts while browsing so you can quickly verify vehicle fitment, monitor stock, and order when ready.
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

      {/* Saved Items Grid */}
      {!isLoading && !errorMessage && wishlist && wishlist.items.length > 0 && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Genuine &amp; Verified Spare Parts</span>
            </span>
            <span className="text-gray-400">
              Move saved parts directly to your cart when ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {wishlist.items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-gray-200/90 shadow-2xs p-5 flex flex-col justify-between hover:border-gray-300 hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[10px] font-mono font-semibold uppercase px-2.5 py-0.5 rounded-md bg-gray-100 border border-gray-200 text-gray-700">
                      {item.sku}
                    </span>
                    {item.inStock ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        In Stock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        <PackageX className="w-3 h-3" />
                        <span>Out of Stock</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-start gap-3 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center shrink-0 text-gray-400">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider text-ember mb-0.5">
                        {item.brand}
                      </p>
                      <h3 className="text-sm font-bold text-gray-900 line-clamp-2">
                        <Link
                          href={`/products/${item.productId}`}
                          className="hover:text-ember transition-colors"
                        >
                          {item.name}
                        </Link>
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between mb-4">
                    <div className="text-lg font-black text-gray-900 font-mono">
                      {formatMoney(item.priceMinor)}
                    </div>
                    <span className="text-[10px] text-gray-400">
                      Saved {new Date(item.addedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddToCart(item.productId, item.name)}
                    disabled={isPending || !item.inStock}
                    className="flex-1 btn-primary py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>{item.inStock ? "Move to Cart" : "Out of Stock"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRemove(item.productId)}
                    disabled={isPending}
                    className="p-2.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl border border-gray-200 transition-colors cursor-pointer"
                    title="Remove from Wishlist"
                    aria-label={`Remove ${item.name} from wishlist`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Floating Toast Popup */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-[#090D18] text-white rounded-2xl shadow-2xl border border-gray-800 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold min-w-0">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span className="truncate">{toast.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {toast.showCartLink && (
              <Link
                href="/cart"
                className="text-[11px] font-bold text-ember hover:underline whitespace-nowrap"
              >
                View Cart →
              </Link>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-gray-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
