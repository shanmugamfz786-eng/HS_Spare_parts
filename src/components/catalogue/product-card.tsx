"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/money";
import { Tag, ShoppingCart, Info, Loader2, Package, Check, Heart } from "lucide-react";
import { addToCartAction } from "@/features/cart/actions";
import { addToWishlistAction } from "@/features/wishlist/actions";
import type { ProductCardDTO } from "@/features/catalogue/schemas";
import { getOptimizedCloudinaryUrl } from "@/lib/cloudinary-shared";

interface ProductCardProps {
  product: ProductCardDTO;
  className?: string;
}

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  brake: "/images/brakes.jpg",
  "suspension-steering": "/images/suspension.jpg",
  "engine-parts": "/images/engine.jpg",
  transmission: "/images/transmission.jpg",
  hvac: "/images/cooling.jpg",
  electrical: "/images/electrical.jpg",
  "body-parts": "/images/body.jpg",
  accessories: "/images/accessories.jpg",
};

export function ProductCard({ product, className = "" }: ProductCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [added, setAdded] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startTransition(async () => {
      const res = await addToWishlistAction({ productId: product.id });
      if (!res.success) {
        if (res.error?.toLowerCase().includes("sign in") || res.error?.toLowerCase().includes("auth")) {
          router.push("/account?mode=customer");
          return;
        }
        setErrorMsg(res.error || "Failed to save to wishlist.");
        return;
      }
      setWishlisted(true);
    });
  };

  const handleQuickAdd = () => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await addToCartAction({ productId: product.id, quantity: 1 });
      if (res.requiresAuth) {
        router.push("/account?mode=customer");
        return;
      }
      if (res.success) {
        setAdded(true);
        window.dispatchEvent(new CustomEvent("hs-cart-updated", { detail: res.cart }));
        router.refresh();
        setTimeout(() => setAdded(false), 2500);
      } else {
        setErrorMsg(res.error || "Failed to add to cart.");
      }
    });
  };

  const savingsPercent =
    product.compareAtPriceMinor && product.compareAtPriceMinor > product.priceMinor
      ? Math.round(
          ((product.compareAtPriceMinor - product.priceMinor) / product.compareAtPriceMinor) * 100
        )
      : null;

  const cardImage = product.primaryImageUrl || null;
  const optimizedCardImage = cardImage
    ? getOptimizedCloudinaryUrl(cardImage, "productThumbnail") || cardImage
    : null;

  return (
    <div
      className={`surface-card bg-paper text-charcoal rounded-card border border-border flex flex-col justify-between shadow-card hover:shadow-xl transition-all duration-200 group overflow-hidden ${className}`}
    >
      <div>
        {/* Visual Media Header with Realistic Component Photography */}
        <div className="bg-[#090D18] p-4 rounded-t-card border-b border-border relative overflow-hidden flex flex-col items-center justify-center min-h-[180px]">
          {product.inStock === false && (
            <div className="absolute top-0 left-0 right-0 z-20 bg-gray-950/90 text-white text-center py-1.5 text-[10px] font-black uppercase tracking-widest border-b border-gray-700">
              OUT OF STOCK
            </div>
          )}
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label="Add to wishlist"
            className={`absolute ${product.inStock === false ? "top-8" : "top-2.5"} right-2.5 z-20 w-8 h-8 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
              wishlisted
                ? "bg-red-500/20 border-red-400 text-red-400"
                : "bg-gray-900/70 border-gray-700 text-gray-300 hover:text-red-400 hover:border-red-400"
            }`}
          >
            <Heart className={`w-4 h-4 ${wishlisted ? "fill-red-400" : ""}`} />
          </button>
          {/* Top Badges */}
          <div className={`absolute ${product.inStock === false ? "top-8" : "top-2.5"} left-2.5 right-2.5 flex items-center justify-between pointer-events-none z-10`}>
            <div className="flex items-center gap-1.5 flex-wrap">
              {product.condition === "used" ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm">
                  PRE-OWNED
                </span>
              ) : product.condition === "new" ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm">
                  NEW
                </span>
              ) : null}
            </div>

            {savingsPercent && (
              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-ember text-paper">
                Save {savingsPercent}%
              </span>
            )}
          </div>

          {/* Photo */}
          <Link
            href={`/products/${product.id}`}
            className="relative w-full h-32 flex items-center justify-center overflow-hidden my-2 block"
          >
            {optimizedCardImage ? (
              <Image
                src={optimizedCardImage}
                alt={product.name}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                loading="lazy"
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 drop-shadow-md"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 text-gray-500">
                <Package className="w-8 h-8 text-gray-600" />
                <span className="text-[11px] font-medium text-gray-500">No Image</span>
              </div>
            )}
          </Link>
        </div>

        {/* Content Body */}
        <Link href={`/products/${product.id}`} className="p-4 block focus:outline-none">
          <div className="flex items-center justify-between text-[11px] text-muted mb-1">
            <span className="font-bold text-ember uppercase tracking-wider">
              {product.brandName}
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-charcoal/80">
              {product.condition === "used"
                ? "Pre-Owned"
                : product.condition === "new"
                ? "Brand New"
                : "Condition Unspecified"}
            </span>
          </div>

          <h3 className="text-xs sm:text-sm font-bold text-charcoal line-clamp-2 mb-1.5 group-hover:text-ember transition-colors">
            {product.name}
          </h3>

          {/* Compatibility & Reference Hint */}
          {product.fitmentHint && (
            <p className="text-[11px] text-muted line-clamp-1 mb-1.5">
              {product.fitmentHint}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted font-mono mb-2">
            {product.partNumber && (
              <span className="truncate">Part: <strong className="text-charcoal">{product.partNumber}</strong></span>
            )}
            {(product.oemNumber || product.oemReference) && (
              <div className="flex items-center gap-1 truncate">
                <Tag className="w-3 h-3 text-muted flex-shrink-0" />
                <span className="truncate">OEM: <strong className="text-charcoal">{product.oemNumber || product.oemReference}</strong></span>
              </div>
            )}
          </div>
        </Link>
      </div>

      {/* Footer Pricing & CTA */}
      <div className="p-4 pt-0">
        <Link href={`/products/${product.id}`} className="pt-3 border-t border-border flex items-baseline justify-between mb-3 focus:outline-none">
          <div>
            <span className="text-sm sm:text-base font-black text-charcoal">
              {formatMoney(product.priceMinor)}
            </span>
            {product.compareAtPriceMinor && (
              <span className="text-xs text-muted line-through ml-2">
                {formatMoney(product.compareAtPriceMinor)}
              </span>
            )}
            <span className="text-[10px] text-muted block">Inclusive of GST</span>
          </div>

          {product.isDemo && (
            <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 flex items-center gap-1">
              <Info className="w-3 h-3" />
              <span>Sample</span>
            </span>
          )}
        </Link>

        {errorMsg && (
          <p className="text-[11px] text-red-600 font-medium mb-2">{errorMsg}</p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Link
            href={`/products/${product.id}`}
            className="btn-secondary py-2 px-3 text-xs font-bold rounded-lg text-center flex items-center justify-center hover:border-ember hover:text-ember transition-colors"
          >
            Details
          </Link>

          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={isPending}
            className={`py-2 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1 shadow-sm disabled:opacity-50 transition-colors cursor-pointer ${
              added
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "btn-primary"
            }`}
          >
            {isPending ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : added ? (
              <Check className="w-3 h-3" />
            ) : (
              <ShoppingCart className="w-3 h-3" />
            )}
            <span>{added ? "Added" : "Add"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
