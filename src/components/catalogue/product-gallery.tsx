"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Package, X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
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
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const lightboxTouchStartX = useRef<number | null>(null);
  const lightboxTouchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const hasMultiple = displayImages.length > 1;

  const resetZoom = () => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        resetZoom();
      } else if (e.key === "ArrowLeft" && hasMultiple) {
        setSelectedIndex((prev) => (prev === 0 ? displayImages.length - 1 : prev - 1));
        resetZoom();
      } else if (e.key === "ArrowRight" && hasMultiple) {
        setSelectedIndex((prev) => (prev === displayImages.length - 1 ? 0 : prev + 1));
        resetZoom();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, hasMultiple, displayImages.length]);

  const goPrev = () => {
    if (!hasMultiple) return;
    setSelectedIndex((prev) => (prev === 0 ? displayImages.length - 1 : prev - 1));
    resetZoom();
  };

  const goNext = () => {
    if (!hasMultiple) return;
    setSelectedIndex((prev) => (prev === displayImages.length - 1 ? 0 : prev + 1));
    resetZoom();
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
        <div
          onClick={() => {
            if (optimizedActiveImage) {
              resetZoom();
              setLightboxOpen(true);
            }
          }}
          role={optimizedActiveImage ? "button" : undefined}
          tabIndex={optimizedActiveImage ? 0 : undefined}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && optimizedActiveImage) {
              e.preventDefault();
              resetZoom();
              setLightboxOpen(true);
            }
          }}
          aria-label={optimizedActiveImage ? "Click to zoom product image" : undefined}
          className={`relative w-full h-[220px] sm:h-[360px] flex items-center justify-center ${
            optimizedActiveImage ? "cursor-zoom-in" : ""
          }`}
        >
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

      {/* Full-Screen Zoomable Image Lightbox */}
      {lightboxOpen && activeImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col select-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxOpen(false);
              resetZoom();
            }
          }}
        >
          {/* Top Controls Bar */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-black/80 text-white">
            <div className="text-xs font-bold truncate max-w-[50vw]">
              {productName}
              {hasMultiple && (
                <span className="ml-2 text-gray-400 font-mono">
                  ({selectedIndex + 1}/{displayImages.length})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = Math.max(1, Number((zoomScale - 0.5).toFixed(1)));
                  setZoomScale(next);
                  if (next === 1) setPanOffset({ x: 0, y: 0 });
                }}
                disabled={zoomScale <= 1}
                aria-label="Zoom out"
                className="p-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-700 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono font-bold w-12 text-center">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoomScale((prev) => Math.min(3, Number((prev + 0.5).toFixed(1))))
                }
                disabled={zoomScale >= 3}
                aria-label="Zoom in"
                className="p-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-700 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoomScale > 1 && (
                <button
                  type="button"
                  onClick={resetZoom}
                  aria-label="Reset zoom"
                  className="p-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-700 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLightboxOpen(false);
                  resetZoom();
                }}
                aria-label="Close image viewer"
                className="p-2 rounded-lg bg-ember hover:bg-ember/90 text-white cursor-pointer ml-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Zoom, Pan & Swipe Stage */}
          <div
            className="relative flex-1 overflow-hidden flex items-center justify-center touch-none"
            onTouchStart={(e) => {
              if (zoomScale > 1 || !hasMultiple) return;
              const touch = e.touches[0];
              if (!touch) return;
              lightboxTouchStartX.current = touch.clientX;
              lightboxTouchStartY.current = touch.clientY;
            }}
            onTouchEnd={(e) => {
              if (
                zoomScale > 1 ||
                !hasMultiple ||
                lightboxTouchStartX.current === null ||
                lightboxTouchStartY.current === null
              ) {
                return;
              }
              const touch = e.changedTouches[0];
              if (!touch) return;
              const dx = touch.clientX - lightboxTouchStartX.current;
              const dy = touch.clientY - lightboxTouchStartY.current;
              lightboxTouchStartX.current = null;
              lightboxTouchStartY.current = null;
              if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) {
                  goNext();
                } else {
                  goPrev();
                }
              }
            }}
            onPointerDown={(e) => {
              if (zoomScale <= 1) return;
              dragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                panX: panOffset.x,
                panY: panOffset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!dragStartRef.current || zoomScale <= 1) return;
              setPanOffset({
                x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
                y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
              });
            }}
            onPointerUp={() => {
              dragStartRef.current = null;
            }}
            onPointerCancel={() => {
              dragStartRef.current = null;
            }}
            onDoubleClick={() => {
              if (zoomScale > 1) {
                resetZoom();
              } else {
                setZoomScale(2);
              }
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeImageUrl}
              alt={`${productName} full view ${selectedIndex + 1}`}
              draggable={false}
              style={{
                transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                transition: dragStartRef.current ? "none" : "transform 0.2s ease-out",
              }}
              className={`max-h-[82vh] max-w-[92vw] object-contain ${
                zoomScale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
              }`}
            />

            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 hover:bg-black border border-gray-700 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 hover:bg-black border border-gray-700 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          <div className="py-2 text-center text-[11px] text-gray-400 bg-black/80 border-t border-gray-800">
            Tap + / - or double-tap image to zoom • Drag to pan when zoomed in
          </div>
        </div>
      )}
    </div>
  );
}
