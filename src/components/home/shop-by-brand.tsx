import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Car } from "lucide-react";
import { getOptimizedCloudinaryUrl } from "@/lib/cloudinary-shared";

interface ShopByBrandProps {
  brands?: Array<{
    name: string;
    queryParam?: string;
    logoUrl?: string | null;
  }>;
}

function getBrandInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function ShopByBrand({ brands: customBrands = [] }: ShopByBrandProps = {}) {
  if (customBrands.length === 0) {
    return null;
  }

  return (
    <section className="py-8 sm:py-16 bg-white border-b border-gray-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-10 gap-3 sm:gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ember mb-2">
              <Car className="w-4 h-4 text-ember" />
              <span>Manufacturer Catalogues</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
              Shop by Car Brand
            </h2>
            <p className="text-sm text-gray-500 mt-1 max-w-xl">
              Precision-engineered replacement components calibrated for India&apos;s leading passenger vehicles.
            </p>
          </div>

          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-ember hover:text-ember-deep transition-colors group"
          >
            <span>View All Makes & Models</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        {/* Brands Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
          {customBrands.slice(0, 10).map((brand) => {
            const displayLogo = brand.logoUrl;
            const queryParam = brand.queryParam || brand.name;

            return (
              <Link
                key={brand.name}
                href={`/search?make=${encodeURIComponent(queryParam)}`}
                className="bg-[#F8F9FA] hover:bg-white rounded-xl border border-gray-200/90 hover:border-ember p-4 sm:p-5 flex flex-col items-center text-center shadow-xs hover:shadow-md transition-all duration-200 group"
              >
                {/* Brand Monogram Emblem or Custom Cloudinary Logo */}
                <div className="w-14 h-14 rounded-full bg-white border border-gray-200 flex items-center justify-center font-black text-sm text-gray-800 shadow-inner group-hover:border-ember group-hover:bg-ember/5 group-hover:text-ember transition-all mb-3 overflow-hidden relative">
                  {displayLogo ? (
                    <Image
                      src={getOptimizedCloudinaryUrl(displayLogo, "brandLogo") || displayLogo}
                      alt={`${brand.name} manufacturer logo`}
                      width={56}
                      height={56}
                      sizes="56px"
                      loading="lazy"
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <span>{getBrandInitials(brand.name)}</span>
                  )}
                </div>

              {/* Brand Title */}
              <h3 className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-ember transition-colors leading-tight">
                {brand.name}
              </h3>

              {/* Part Count */}
              <span className="text-[11px] text-gray-500 font-medium mt-1">
                Genuine Spares
              </span>
            </Link>
          );
        })}
        </div>
      </div>
    </section>
  );
}
