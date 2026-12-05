import React from "react";
import { HeroSection } from "@/components/home/hero-section";
import { ShopByBrand } from "@/components/home/shop-by-brand";
import { FeaturedProducts } from "@/components/home/featured-products";
import {
  getStorefrontBrands,
} from "@/server/catalogue/storefront-service";
import { searchProducts } from "@/server/catalogue/catalogue-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [brands, latestSearch] = await Promise.all([
    getStorefrontBrands(),
    searchProducts({ page: 1, pageSize: 24, sort: "newest" }),
  ]);

  return (
    <div className="w-full flex flex-col bg-white">
      {/* 1. Full-Width Dark Hero Banner with Red Car */}
      <HeroSection />

      {/* 2. Shop by Car Brand */}
      <ShopByBrand brands={brands} />

      {/* 3. Latest Products */}
      <FeaturedProducts initialProducts={latestSearch.products} />
    </div>
  );
}
