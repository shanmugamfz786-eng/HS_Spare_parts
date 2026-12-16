import React from "react";
import { unstable_cache } from "next/cache";
import { HeroSection } from "@/components/home/hero-section";
import { ShopByBrand } from "@/components/home/shop-by-brand";
import { FeaturedProducts } from "@/components/home/featured-products";
import { getAdminBrands } from "@/features/admin/service";
import { searchProducts } from "@/server/catalogue/catalogue-service";

export const dynamic = "force-dynamic";

const getCachedHomeData = unstable_cache(
  async () => {
    const [adminBrands, latestSearch] = await Promise.all([
      getAdminBrands(null, { allowPublic: true }),
      searchProducts({ page: 1, pageSize: 24, sort: "newest" }),
    ]);
    return { adminBrands, latestSearch };
  },
  ["home-page-data"],
  { revalidate: 60, tags: ["storefront-catalogue", "storefront-brands"] }
);

export default async function HomePage() {
  const { adminBrands, latestSearch } = await getCachedHomeData();

  const brands = adminBrands
    .filter((b) => b.status === "active")
    .map((b) => ({
      name: b.name,
      queryParam: b.name,
      logoUrl: b.logoUrl ?? null,
    }));

  return (
    <div className="w-full flex flex-col bg-white overflow-x-hidden">
      {/* 1. Full-Width Dark Hero Banner with Red Car */}
      <HeroSection />

      {/* 2. Shop by Car Brand */}
      <ShopByBrand brands={brands} />

      {/* 3. Latest Products */}
      <FeaturedProducts initialProducts={latestSearch.products} />
    </div>
  );
}
