"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Package } from "lucide-react";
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
  const activeImageUrl: string | null =
    displayImages[selectedIndex] ?? displayImages[0] ?? null;
  const optimizedActiveImage: string | null = activeImageUrl
    ? getOptimizedCloudinaryUrl(activeImageUrl, "productGallery") || activeImageUrl
    : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Active Main Product Image */}
      <div className="bg-[#090D18] rounded-2xl border border-gray-800 p-4 sm:p-6 flex items-center justify-center min-h-[360px] sm:min-h-[440px] relative overflow-hidden shadow-md group">
        {!inStock && (
          <div className="absolute top-0 left-0 right-0 z-20 bg-gray-950/90 text-white text-center py-2.5 text-xs font-black uppercase tracking-widest border-b border-gray-700 backdrop-blur-xs">
            OUT OF STOCK
          </div>
        )}
        {/* Main Image */}
        <div className="relative w-full h-[280px] sm:h-[360px] flex items-center justify-center">
          {optimizedActiveImage ? (
            <Image
              src={optimizedActiveImage}
              alt={productName}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              priority={selectedIndex === 0}
              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 drop-shadow-[0_15px_30px_rgba(0,0,0,0.8)]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
              <Package className="w-12 h-12 text-gray-600" />
              <span className="text-xs font-medium text-gray-500">No Image Uploaded</span>
            </div>
          )}
        </div>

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
