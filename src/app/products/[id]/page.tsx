import React from "react";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductByIdOrSlug } from "@/server/catalogue/catalogue-service";
import { getApprovedSellerOffersForProduct } from "@/features/vendors/seller-listing-service";
import { getCurrentUser } from "@/features/auth/service";
import { ProductGallery } from "@/components/catalogue/product-gallery";
import { ProductPurchaseActions } from "@/components/catalogue/product-purchase-actions";
import { ProductTabs } from "@/components/catalogue/product-tabs";
import { STORE_POLICY_CONFIG } from "@/lib/constants/store-config";
import { formatMoney } from "@/lib/money";
import {
  ShieldCheck,
  Info,
  Car,
  RotateCcw,
  Ban,
} from "lucide-react";

interface ProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const product = await getProductByIdOrSlug(id);

  if (!product) {
    return {
      title: "Spare Part Not Found",
      robots: { index: false, follow: false },
    };
  }

  const conditionLabel = product.condition === "used" ? "Pre-Owned" : "New";
  const title = `${product.name} (${conditionLabel}) — ${product.brandName}`;
  const description =
    product.description?.trim().slice(0, 160) ||
    `Buy ${product.name} (${conditionLabel}) by ${product.brandName} at HS Spare Parts. SKU: ${product.sku}.`;
  const primaryImage = product.images?.[0]?.url || "/images/hs-logo.png";

  return {
    title,
    description,
    alternates: {
      canonical: `/products/${product.id}`,
    },
    openGraph: {
      title,
      description,
      url: `https://www.hsspareparts.in/products/${product.id}`,
      type: "website",
      images: [{ url: primaryImage, alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [primaryImage],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { id } = await params;
  const getCachedProductDetail = unstable_cache(
    async () => {
      const prod = await getProductByIdOrSlug(id);
      if (!prod) return null;
      const offers = prod.isDemo
        ? []
        : await getApprovedSellerOffersForProduct(prod.id);
      return { product: prod, sellerOffers: offers };
    },
    ["product-detail", id],
    { revalidate: 60, tags: ["storefront-catalogue"] }
  );

  const [detail, currentUser] = await Promise.all([
    getCachedProductDetail(),
    getCurrentUser(),
  ]);

  if (!detail) {
    notFound();
  }

  const { product, sellerOffers } = detail;

  const savingsPercent =
    product.compareAtPriceMinor && product.compareAtPriceMinor > product.priceMinor
      ? Math.round(
          ((product.compareAtPriceMinor - product.priceMinor) / product.compareAtPriceMinor) * 100
        )
      : null;

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description || `${product.name} by ${product.brandName}`,
    brand: {
      "@type": "Brand",
      name: product.brandName,
    },
    ...(product.images?.[0]?.url ? { image: [product.images[0].url] } : {}),
    offers: {
      "@type": "Offer",
      url: `https://www.hsspareparts.in/products/${product.id}`,
      priceCurrency: "INR",
      price: (product.priceMinor / 100).toFixed(2),
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition:
        product.condition === "used"
          ? "https://schema.org/UsedCondition"
          : "https://schema.org/NewCondition",
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-10 overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-4 sm:mb-6">
        <ol className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-gray-500">
          <li>
            <Link href="/" className="hover:text-ember transition-colors">
              Home
            </Link>
          </li>
          <li>/</li>
          <li>
            <Link href="/categories" className="hover:text-ember transition-colors">
              Categories
            </Link>
          </li>
          <li>/</li>
          <li>
            <Link
              href={`/categories/${product.categorySlug}`}
              className="hover:text-ember transition-colors"
            >
              {product.categoryName}
            </Link>
          </li>
          <li>/</li>
          <li className="text-gray-900 font-bold truncate max-w-[180px] sm:max-w-xs">{product.name}</li>
        </ol>
      </nav>

      {/* Demo Catalogue Transparency Alert */}
      {product.isDemo && (
        <div className="mb-6 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block text-gray-900">
              Demo Catalogue Item
            </span>
            <span className="text-gray-600">
              This product record is a demonstration layout component. Specifications and fitments
              demonstrate the catalogue schema structure. Real inventory and catalogue compatibility
              records will be populated directly from PostgreSQL.
            </span>
          </div>
        </div>
      )}

      {/* Primary Product Card: Gallery & Purchasing Console */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-4 sm:p-10 mb-8 sm:mb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
          {/* Left Column: Product Image Gallery */}
          <div className="lg:col-span-6 min-w-0">
            <ProductGallery
              images={product.images}
              productName={product.name}
              brandName={product.brandName}
              sku={product.sku}
              categorySlug={product.categorySlug}
              isOem={product.isOem}
              inStock={Boolean(product.inStock)}
            />
          </div>

          {/* Right Column: Key Details & Purchasing Actions */}
          <div className="lg:col-span-6 min-w-0 flex flex-col justify-between">
            <div>
              {/* Brand, Category & Condition Badges */}
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-ember">
                    {product.brandName}
                  </span>
                  <span className="text-gray-300">•</span>
                  <span className="text-xs font-semibold text-gray-500">{product.categoryName}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {product.condition === "used" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-amber-900 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-300 shadow-xs">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span>Pre-Owned</span>
                    </span>
                  ) : product.condition === "new" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-300 shadow-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span>Brand New</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-700 bg-gray-100 px-2.5 py-0.5 rounded-full border border-gray-300 shadow-xs">
                      <span>Condition Unclassified</span>
                    </span>
                  )}

                  {product.isOem ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-800 bg-gray-100 px-2.5 py-0.5 rounded-full border border-gray-200">
                      <ShieldCheck className="w-3.5 h-3.5 text-gray-600" />
                      <span>OEM Spec</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full border border-gray-200">
                      Aftermarket
                    </span>
                  )}
                </div>
              </div>

              {/* Product Title */}
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mb-3 leading-tight">
                {product.name}
              </h1>

              {/* OEM Reference if entered */}
              {(product.oemNumber || product.oemReference) && (
                <div className="flex items-center gap-2 text-xs text-gray-600 mb-4 font-mono">
                  <span className="bg-gray-100 text-gray-700 px-2.5 py-1 rounded-lg border border-gray-200">
                    OEM Part No: <strong>{product.oemNumber || product.oemReference}</strong>
                  </span>
                </div>
              )}

              {/* Price Box */}
              <div className="p-4 sm:p-5 rounded-xl bg-[#F8F9FA] border border-gray-200/90 mb-5">
                <div className="flex flex-wrap items-baseline gap-3 mb-1">
                  <span className="text-2xl sm:text-4xl font-black text-gray-900">
                    {formatMoney(product.priceMinor)}
                  </span>
                  {product.compareAtPriceMinor && (
                    <span className="text-base text-gray-400 line-through">
                      {formatMoney(product.compareAtPriceMinor)}
                    </span>
                  )}
                  {savingsPercent && (
                    <span className="text-xs font-bold text-green-800 bg-green-100 px-2 py-0.5 rounded-full">
                      Save {savingsPercent}%
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-500">
                  {STORE_POLICY_CONFIG.taxPolicy}
                </span>
              </div>

              {/* Condition Notes (only shown if notes were actually recorded) */}
              {product.conditionNotes && (
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 mb-5 text-xs text-amber-950">
                  <span className="font-bold block mb-1">Condition Notes:</span>
                  <p className="text-amber-900/90 leading-relaxed">{product.conditionNotes}</p>
                </div>
              )}

              {/* Return Policy Badge */}
              <div className="flex flex-wrap items-center gap-2 mb-5">
                {product.returnable !== false && (product.returnWindowDays ?? 7) > 0 ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-full border border-blue-200">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{product.returnWindowDays ?? 7}-Day Returnable</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-700 bg-gray-100 px-3 py-1.5 rounded-full border border-gray-200">
                    <Ban className="w-3.5 h-3.5 text-gray-500" />
                    <span>Non-Returnable</span>
                  </div>
                )}
              </div>

              {/* Primary Fitment Scope Hint */}
              {product.fitmentHint && (
                <div className="rounded-xl bg-[#F8F9FA] border border-gray-200 p-4 mb-6 flex items-start gap-3">
                  <Car className="w-5 h-5 text-ember flex-shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-bold text-gray-900 block mb-0.5">
                      Vehicle Fitment Scope
                    </span>
                    <span className="text-gray-600">{product.fitmentHint}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Purchasing Console */}
            <div className="space-y-4 pt-6 border-t border-gray-200">
              <ProductPurchaseActions
                productId={product.id}
                inStock={Boolean(product.inStock)}
                isDemo={Boolean(product.isDemo)}
                isAuthenticated={Boolean(currentUser)}
              />

              {sellerOffers.length > 0 && (
                <div className="pt-4 border-t border-gray-100 space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-gray-700">
                    Marketplace Seller Offers ({sellerOffers.length})
                  </div>
                  <div className="space-y-2">
                    {sellerOffers.map((offer) => (
                      <div
                        key={offer.listingId}
                        className="p-3 rounded-xl bg-[#F8F9FA] border border-gray-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-gray-900">{offer.sellerName}</div>
                          <div className="text-[11px] text-gray-500 uppercase">
                            {offer.condition} • {offer.availableQuantity} in stock
                          </div>
                        </div>
                        <div className="font-black text-gray-900">
                          {formatMoney(offer.listingPriceMinor)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Structured Information Tabs */}
      <div className="mb-12">
        <ProductTabs product={product} />
      </div>
    </div>
  );
}
