"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Package } from "lucide-react";
import type { ProductImageDTO } from "@/features/catalogue/schemas";
import { getOptimizedCloudinaryUrl } from "@/lib/cloudinary-shared";

interface ProductGalleryProps {
  images?: ProductImageDTO[];
  productName: string;
  brandName: string;
  sku: string;
  categorySlug?: string;
  isOem?: boolean;
  inStock?: boolean;
}

export function ProductGallery({
  images = [],
  productName,
  brandName,
  sku,
  categorySlug = "brake",
  isOem = true,
  inStock = true,
}: ProductGalleryProps) {
  const displayImages: string[] = images.map((img) => img.url).filter(Boolean);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const hasMultiple = displayImages.length > 1;

  const goPrev = () => {
    if (!hasMultiple) return;
    setSelectedIndex((prev) => (prev === 0 ? displayImages.length - 1 : prev - 1));
  };

  const goNext = () => {
    if (!hasMultiple) return;
    setSelectedIndex((prev) => (prev === displayImages.length - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!hasMultiple) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!hasMultiple || touchStartX.current === null || touchStartY.current === null) {
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    // Only trigger swipe when horizontal movement clearly exceeds vertical scroll
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const activeImageUrl: string | null =
    displayImages[selectedIndex] ?? displayImages[0] ?? null;
  const optimizedActiveImage: string | null = activeImageUrl
    ? getOptimizedCloudinaryUrl(activeImageUrl, "productGallery") || activeImageUrl
    : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Active Main Product Image (Swipeable on mobile + Arrow controls) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="bg-[#090D18] rounded-2xl border border-gray-800 p-4 sm:p-6 flex items-center justify-center min-h-[260px] sm:min-h-[440px] relative overflow-hidden shadow-md group select-none touch-pan-y"
      >
        {!inStock && (
          <div className="absolute top-0 left-0 right-0 z-20 bg-gray-950/90 text-white text-center py-2.5 text-xs font-black uppercase tracking-widest border-b border-gray-700 backdrop-blur-xs">
            OUT OF STOCK
          </div>
        )}
        {/* Main Image */}
        <div className="relative w-full h-[220px] sm:h-[360px] flex items-center justify-center">
          {optimizedActiveImage ? (
            <Image
              src={optimizedActiveImage}
              alt={`${productName} view ${selectedIndex + 1}`}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              priority={selectedIndex === 0}
              draggable={false}
              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 drop-shadow-[0_15px_30px_rgba(0,0,0,0.8)]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
              <Package className="w-12 h-12 text-gray-600" />
              <span className="text-xs font-medium text-gray-500">No Image Uploaded</span>
            </div>
          )}
        </div>

        {/* Left / Right Swipe Arrows */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous product image"
              className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 border border-gray-700 text-white flex items-center justify-center transition-all cursor-pointer backdrop-blur-xs"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next product image"
              className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 border border-gray-700 text-white flex items-center justify-center transition-all cursor-pointer backdrop-blur-xs"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Image Counter & Dots Indicator */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-gray-700/80 backdrop-blur-xs">
              {displayImages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  aria-label={`Go to image ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === selectedIndex
                      ? "w-4 bg-ember"
                      : "w-1.5 bg-gray-400/70 hover:bg-white"
                  }`}
                />
              ))}
            </div>
            <span className="absolute bottom-3 right-3 z-20 px-2 py-0.5 rounded-full bg-black/60 border border-gray-700/80 text-[10px] font-bold text-gray-200 backdrop-blur-xs">
              {selectedIndex + 1} / {displayImages.length}
            </span>
          </>
        )}

        {/* Ambient Floor Glow */}
        <div className="absolute -bottom-6 w-3/4 h-8 bg-ember/15 blur-2xl rounded-full pointer-events-none" />
      </div>

      {/* Thumbnail Selector Gallery Bar */}
      {displayImages.length > 1 && (
        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-thin">
          {displayImages.map((imgUrl, idx) => {
            const isSelected = idx === selectedIndex;
            const optimizedThumb =
              getOptimizedCloudinaryUrl(imgUrl, "productThumbnail") || imgUrl;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl border-2 overflow-hidden flex-shrink-0 transition-all bg-[#090D18] ${
                  isSelected
                    ? "border-ember shadow-md shadow-ember/30 scale-102"
                    : "border-gray-200 hover:border-gray-400 opacity-70 hover:opacity-100"
                }`}
                aria-label={`Select product image view ${idx + 1}`}
              >
                <Image
                  src={optimizedThumb}
                  alt={`${productName} thumbnail ${idx + 1}`}
                  fill
                  sizes="96px"
                  loading="lazy"
                  className="w-full h-full object-cover object-center"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
