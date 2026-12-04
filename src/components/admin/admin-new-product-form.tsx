"use client";

import React, { useState, useTransition, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Check,
  ShieldCheck,
  Wrench,
  BadgeCheck,
  RefreshCw,
} from "lucide-react";
import { createAdminProductAction } from "@/features/admin/actions";
import { vendorCreateProductAction } from "@/features/vendors/product-actions";
import type {
  ProductImageInput,
  ProductFitmentInput,
} from "@/features/admin/schemas";
import { AdminProductImageUploader } from "@/components/admin/admin-product-image-uploader";
import {
  APPROVED_CATEGORIES,
  APPROVED_BRANDS,
  APPROVED_VEHICLE_MAKES,
  resolveCanonicalCategorySlug,
  USED_CONDITION_GRADES,
  USED_CONDITION_GRADE_LABELS,
  INSPECTION_STATUSES,
  INSPECTION_STATUS_LABELS,
  type ProductOrigin,
} from "@/lib/constants/approved-catalogue";
import { NAVBAR_CATEGORIES } from "@/lib/constants/navigation";
import type { AdminCategoryItem } from "@/features/admin/service";

interface AdminNewProductFormProps {
  categories?: AdminCategoryItem[];
  brands?: Array<{ name: string; slug: string }>;
  mode?: "admin" | "vendor";
}

export function AdminNewProductForm({
  categories,
  brands,
  mode = "admin",
}: AdminNewProductFormProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramCategory = searchParams.get("category");
  const paramSubcategoryId = searchParams.get("subcategoryId");
  const paramBrand = searchParams.get("brand");
  const paramMake = searchParams.get("make");
  const paramModel = searchParams.get("model");
  const paramName = searchParams.get("name");
  const returnTo =
    searchParams.get("returnTo") || (mode === "vendor" ? "/vendor/products" : "/admin/products");

  const [isPending, startTransition] = useTransition();

  // Initial brand matching
  const initialBrandName = useMemo(() => {
    const raw = paramMake || paramBrand;
    if (!raw) return brands?.[0]?.name || "Maruti Suzuki";
    if (brands && brands.length > 0) {
      const matched = brands.find(
        (b) => b.name.toLowerCase() === raw.toLowerCase() || b.slug.toLowerCase() === raw.toLowerCase()
      );
      if (matched) return matched.name;
    }
    const foundMake = APPROVED_VEHICLE_MAKES.find(
      (m) =>
        m.name.toLowerCase() === raw.toLowerCase() ||
        m.slug.toLowerCase() === raw.toLowerCase()
    );
    if (foundMake) return foundMake.name;
    const foundBrand = APPROVED_BRANDS.find(
      (b) =>
        b.name.toLowerCase() === raw.toLowerCase() ||
        b.slug.toLowerCase() === raw.toLowerCase()
    );
    return foundBrand ? foundBrand.name : raw;
  }, [paramMake, paramBrand]);

  // Essential Product Fields
  const [name, setName] = useState(paramName || "");

  const [brand, setBrand] = useState(initialBrandName);
  const [isCustomBrand, setIsCustomBrand] = useState(false);
  const [customBrand, setCustomBrand] = useState("");

  // Category and Subcategory options
  const categoryOptions = useMemo(() => {
    const map = new Map<string, { slug: string; name: string }>();

    // 1. Live categories passed from DB/admin
    if (categories && categories.length > 0) {
      for (const c of categories) {
        if (!map.has(c.slug.toLowerCase())) {
          map.set(c.slug.toLowerCase(), { slug: c.slug, name: c.name });
        }
      }
    }

    // 2. Official Storefront Navbar categories
    for (const c of NAVBAR_CATEGORIES) {
      if (!map.has(c.slug.toLowerCase())) {
        map.set(c.slug.toLowerCase(), { slug: c.slug, name: c.name });
      }
    }

    return Array.from(map.values());
  }, [categories]);

  const [category, setCategory] = useState(paramCategory || "suspension-steering");
  const [subcategoryId, setSubcategoryId] = useState(paramSubcategoryId || "");
  const [isCustomSubcategory, setIsCustomSubcategory] = useState(false);
  const [customSubcategory, setCustomSubcategory] = useState("");

  // Vehicle Compatibility & Full Car Specifications
  const [vehicleModel, setVehicleModel] = useState(paramModel || "");
  const [vehicleVariant, setVehicleVariant] = useState("");
  const [vehicleYearStart, setVehicleYearStart] = useState("");
  const [vehicleYearEnd, setVehicleYearEnd] = useState("");
  const [vehicleFuel, setVehicleFuel] = useState("");
  const [vehicleTransmission, setVehicleTransmission] = useState("");
  const [partPlacement, setPartPlacement] = useState("");
  const [partNumber, setPartNumber] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [colour, setColour] = useState("");

  // Product Classification: Origin & Condition
  const [origin, setOrigin] = useState<ProductOrigin>("genuine_oem");
  const [condition, setCondition] = useState<"used" | "new" | "">("used");

  // Used Product Inspection Disclosures State
  const [conditionGrade, setConditionGrade] = useState("A");
  const [inspectionStatus, setInspectionStatus] = useState<"pending" | "inspected" | "failed" | "">("inspected");
  const [testedStatus, setTestedStatus] = useState("100% Tested & Verified");
  const [warrantyDetails, setWarrantyDetails] = useState("30-Day Testing Replacement");
  const [visibleWearOrDefects, setVisibleWearOrDefects] = useState("");
  const [conditionNotes, setConditionNotes] = useState("");

  // Price & Stock
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("2");
  const [returnable, setReturnable] = useState(true);
  const [returnWindowDays, setReturnWindowDays] = useState("7");

  // Description
  const [description, setDescription] = useState("");

  // Photos
  const [images, setImages] = useState<ProductImageInput[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);

  // Feedback state
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Available subcategories list based on selected category
  const availableSubcategories = useMemo(() => {
    const catLower = category.toLowerCase();
    const canon = resolveCanonicalCategorySlug(category).toLowerCase();

    // Check passed live categories first
    if (categories && categories.length > 0) {
      const liveMatch = categories.find(
        (c) =>
          c.slug.toLowerCase() === catLower ||
          c.slug.toLowerCase() === canon ||
          c.id === category
      );
      if (liveMatch && liveMatch.subcategories && liveMatch.subcategories.length > 0) {
        return liveMatch.subcategories;
      }
    }

    const nav = NAVBAR_CATEGORIES.find(
      (c) =>
        c.slug.toLowerCase() === catLower ||
        c.slug.toLowerCase() === canon ||
        c.id.toLowerCase() === catLower
    );
    if (nav && nav.subcategories && nav.subcategories.length > 0) {
      return nav.subcategories;
    }

    return [];
  }, [category, categories]);

  // Handle switching category
  const handleCategoryChange = (newCat: string) => {
    setCategory(newCat);
    setIsCustomSubcategory(false);
    setCustomSubcategory("");

    const catLower = newCat.toLowerCase();
    const canon = resolveCanonicalCategorySlug(newCat).toLowerCase();
    let subs: Array<{ slug: string; name: string }> = [];

    if (categories && categories.length > 0) {
      const live = categories.find(
        (c) =>
          c.slug.toLowerCase() === catLower ||
          c.slug.toLowerCase() === canon ||
          c.id === newCat
      );
      if (live && live.subcategories && live.subcategories.length > 0) {
        subs = live.subcategories;
      }
    }
    if (subs.length === 0) {
      const nav = NAVBAR_CATEGORIES.find(
        (c) =>
          c.slug.toLowerCase() === catLower ||
          c.slug.toLowerCase() === canon ||
          c.id.toLowerCase() === catLower
      );
      if (nav && nav.subcategories && nav.subcategories.length > 0) {
        subs = nav.subcategories;
      }
    }

    if (subs.length > 0 && subs[0]) {
      setSubcategoryId(subs[0].slug);
    } else {
      setSubcategoryId("");
    }
  };

  // Set initial subcategory if not selected
  useEffect(() => {
    if (!subcategoryId && !isCustomSubcategory && availableSubcategories.length > 0 && availableSubcategories[0]) {
      setSubcategoryId(availableSubcategories[0].slug);
    }
  }, [availableSubcategories, subcategoryId, isCustomSubcategory]);

  // Dynamic car models and variants based on selected brand
  const effectiveBrand = isCustomBrand ? customBrand.trim() : brand.trim();
  const activeMakeObj = useMemo(
    () => APPROVED_VEHICLE_MAKES.find((m) => m.name.toLowerCase() === effectiveBrand.toLowerCase()),
    [effectiveBrand]
  );
  const availableModels = useMemo(
    () => activeMakeObj?.models || [],
    [activeMakeObj]
  );
  const activeModelObj = useMemo(
    () => availableModels.find((m) => m.name.toLowerCase() === vehicleModel.toLowerCase()),
    [availableModels, vehicleModel]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!effectiveBrand) {
      setFeedback({ type: "error", message: "Please select or enter a Brand." });
      return;
    }

    if (!name.trim()) {
      setFeedback({ type: "error", message: "Please enter the Product Name." });
      return;
    }

    if (!condition) {
      setFeedback({ type: "error", message: "Please select Condition (Used or New)." });
      return;
    }

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum <= 0) {
      setFeedback({ type: "error", message: "Please enter a valid Price (₹)." });
      return;
    }

    if (isUploadingImages) {
      setFeedback({ type: "error", message: "Please wait for photos to finish uploading." });
      return;
    }

    const priceMinor = Math.round(priceNum * 100);
    const primaryImg = images.find((img) => img.isPrimary)?.url || images[0]?.url || null;

    // Auto-generate clean SKU
    const brandPrefix = effectiveBrand.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase();
    const modelPrefix = (vehicleModel || "PART").replace(/[^a-zA-Z0-9]/g, "").slice(0, 5).toUpperCase();
    const generatedSku = `${brandPrefix}-${modelPrefix}-${Math.floor(1000 + Math.random() * 9000)}`;

    const yStart = parseInt(vehicleYearStart, 10) || 2021;
    const yEnd = vehicleYearEnd ? parseInt(vehicleYearEnd, 10) : null;

    const fitmentNotesParts = [
      partPlacement ? `Position: ${partPlacement}` : null,
      dimensions.trim() ? `Spec: ${dimensions.trim()}` : null,
      colour.trim() ? `Colour: ${colour.trim()}` : null,
      partNumber.trim() ? `Part No: ${partNumber.trim()}` : null,
    ].filter(Boolean);

    // Build vehicle fitment record
    const fitments: ProductFitmentInput[] = vehicleModel.trim()
      ? [
          {
            make: effectiveBrand,
            model: vehicleModel.trim(),
            variant: vehicleVariant.trim() || null,
            yearStart: yStart,
            yearEnd: yEnd,
            fuelType: vehicleFuel.trim() || null,
            transmission: vehicleTransmission.trim() || null,
            engine: null,
            notes: fitmentNotesParts.join(" • ") || null,
            verifiedStatus: "verified",
          },
        ]
      : [];

    const effectiveSubcategory = isCustomSubcategory
      ? customSubcategory.trim().toLowerCase().replace(/\s+/g, "-")
      : subcategoryId.trim();

    if (!effectiveSubcategory && category !== "stock-clearance") {
      setFeedback({ type: "error", message: "Please select or enter a Subcategory." });
      return;
    }

    const yearRange = yEnd && yEnd !== yStart ? `${yStart}-${yEnd}` : `${yStart}`;
    const fitmentHint = `Fits ${effectiveBrand} ${vehicleModel} (${yearRange}) ${vehicleVariant} ${vehicleFuel}`.replace(/\s+/g, " ").trim();
    const subcategorySlug = effectiveSubcategory || "general-parts";

    startTransition(async () => {
      const submitFn = mode === "vendor" ? vendorCreateProductAction : createAdminProductAction;
      const res = await submitFn({
        name: name.trim(),
        sku: generatedSku,
        categoryId: category,
        subcategoryId: subcategorySlug,
        brandId: effectiveBrand,
        condition: condition as "new" | "used",
        origin,
        isOem: origin === "genuine_oem",
        partNumber: partNumber.trim() || null,
        oemNumber: partNumber.trim() || null,
        priceMinor,
        stockQuantity: parseInt(stock, 10) || 1,
        lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || 0),
        description: description.trim() || null,
        fitmentHint,
        fitments,
        primaryImageUrl: primaryImg,
        images,
        conditionGrade: condition === "used" && conditionGrade ? conditionGrade : null,
        inspectionStatus: condition === "used" && inspectionStatus ? (inspectionStatus as "pending" | "inspected" | "failed") : null,
        testedStatus: condition === "used" && testedStatus ? testedStatus : null,
        visibleWearOrDefects: condition === "used" && visibleWearOrDefects ? visibleWearOrDefects : null,
        conditionNotes: condition === "used" && conditionNotes ? conditionNotes : null,
        warrantyDetails: warrantyDetails.trim() || null,
        returnable,
        returnWindowDays: returnable ? parseInt(returnWindowDays, 10) || 7 : null,
      });

      if (res.success) {
        setFeedback({
          type: "success",
          message: `Product "${name}" successfully added to catalogue!`,
        });
        router.push(mode === "vendor" ? "/vendor/products" : "/admin/products");
        router.refresh();
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Failed to add product. Please check the inputs.",
        });
      }
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <Link
          href={returnTo}
          className="text-xs font-bold text-gray-500 hover:text-gray-900 transition-colors flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{mode === "vendor" ? "Back to My Products" : "Back to Brands & Categories"}</span>
        </Link>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-gray-200/90 shadow-2xs">
        <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
          Add Product to Catalogue
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Fill in the required spare part details, car compatibility, pricing, and photos.
        </p>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center gap-2.5 shadow-2xs ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span className="font-semibold">{feedback.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* ==================================================================== */}
        {/* SECTION 1: PRODUCT CONDITION                                         */}
        {/* ==================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-4">
          <div className="border-b border-gray-100 pb-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-ember/10 text-ember flex items-center justify-center text-xs font-black">
                1
              </span>
              <span>Product Condition</span>
            </h2>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-800 mb-2">
              Product Condition
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-lg">
              <label
                className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                  condition === "new"
                    ? "border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="productCondition"
                  value="new"
                  checked={condition === "new"}
                  onChange={() => setCondition("new")}
                  className="text-emerald-600 focus:ring-emerald-500"
                />
                <div className="flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-bold text-xs text-gray-900">Brand New</span>
                </div>
              </label>

              <label
                className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                  condition === "used"
                    ? "border-amber-600 bg-amber-50/50 shadow-xs ring-1 ring-amber-500"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="productCondition"
                  value="used"
                  checked={condition === "used"}
                  onChange={() => setCondition("used")}
                  className="text-amber-600 focus:ring-amber-500"
                />
                <div className="flex items-center gap-1.5">
                  <RefreshCw className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="font-bold text-xs text-gray-900">Used / Pre-Owned</span>
                </div>
              </label>
            </div>
          </div>

          {/* Optional Pre-Owned Details if Used */}
          {condition === "used" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-gray-100">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Condition Grade (Optional)
                </label>
                <select
                  value={conditionGrade}
                  onChange={(e) => setConditionGrade(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                >
                  {USED_CONDITION_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {USED_CONDITION_GRADE_LABELS[g]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Condition Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Minor scratches, tested 100% operational"
                  value={conditionNotes}
                  onChange={(e) => setConditionNotes(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>
            </div>
          )}
        </div>

        {/* =================================================================== */}
        {/* CARD 2: PRODUCT BASIC DETAILS                                       */}
        {/* =================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2.5">
            Product Details
          </h2>

          {/* Product Name */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              Product Name / Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Maruti Suzuki Swift 2021 ZXi+ Genuine Used Alloy Wheels"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 font-medium focus:outline-none focus:border-ember focus:ring-1 focus:ring-ember placeholder:text-gray-400"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
            {/* Brand */}
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">
                Brand
              </label>

              {isCustomBrand ? (
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="e.g. Maruti Suzuki"
                    value={customBrand}
                    onChange={(e) => setCustomBrand(e.target.value)}
                    className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                  />
                  <button
                    type="button"
                    onClick={() => setIsCustomBrand(false)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-ember hover:underline cursor-pointer"
                  >
                    Select list
                  </button>
                </div>
              ) : (
                <select
                  value={brand}
                  onChange={(e) => {
                    if (e.target.value === "__custom__") {
                      setIsCustomBrand(true);
                    } else {
                      setBrand(e.target.value);
                    }
                  }}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                >
                  {brands && brands.length > 0 ? (
                    brands.map((b) => (
                      <option key={b.slug} value={b.name}>
                        {b.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <optgroup label="Vehicle Manufacturers">
                        {APPROVED_VEHICLE_MAKES.map((m) => (
                          <option key={m.slug} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Component Brands">
                        {APPROVED_BRANDS.map((b) => (
                          <option key={b.slug} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  )}
                  <option value="__custom__">+ Enter Custom Brand...</option>
                </select>
              )}
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember capitalize"
              >
                {categoryOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Subcategory */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-gray-800">
                  Subcategory
                </label>
                {isCustomSubcategory && (
                  <button
                    type="button"
                    onClick={() => setIsCustomSubcategory(false)}
                    className="text-[11px] font-bold text-ember hover:underline cursor-pointer"
                  >
                    Select list
                  </button>
                )}
              </div>

              {isCustomSubcategory ? (
                <input
                  type="text"
                  required
                  placeholder="e.g. Alloy Wheels or custom type"
                  value={customSubcategory}
                  onChange={(e) => setCustomSubcategory(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              ) : (
                <select
                  value={subcategoryId}
                  onChange={(e) => {
                    if (e.target.value === "__custom__") {
                      setIsCustomSubcategory(true);
                    } else {
                      setSubcategoryId(e.target.value);
                    }
                  }}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                >
                  {availableSubcategories.length === 0 ? (
                    <option value="">No subcategories (Direct Category)</option>
                  ) : (
                    <>
                      <option value="">Select Subcategory...</option>
                      {availableSubcategories.map((sub) => (
                        <option key={sub.slug} value={sub.slug}>
                          {sub.name}
                        </option>
                      ))}
                    </>
                  )}
                  <option value="__custom__">+ Enter Custom Subcategory...</option>
                </select>
              )}
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* CARD 3: VEHICLE COMPATIBILITY & FULL CAR SPECIFICATIONS             */}
        {/* =================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-5">
          <div className="border-b border-gray-100 pb-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-ember/10 text-ember flex items-center justify-center text-xs font-black">
                3
              </span>
              <span>Vehicle Compatibility &amp; Full Car Specifications</span>
            </h2>
          </div>

          {/* Sub-section 1: Car Model & Years */}
          <div className="space-y-3">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
              1. Car Model &amp; Year
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Model */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Car Model
                </label>
                <input
                  type="text"
                  placeholder="e.g. Swift, Baleno, Creta, City (Optional)"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  list="vehicle-models-list"
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
                <datalist id="vehicle-models-list">
                  {availableModels.map((m) => (
                    <option key={m.slug} value={m.name} />
                  ))}
                </datalist>
              </div>

              {/* Variant */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Variant / Trim
                </label>
                <input
                  type="text"
                  placeholder="e.g. ZXi+, All Variants, SX, V"
                  value={vehicleVariant}
                  onChange={(e) => setVehicleVariant(e.target.value)}
                  list="vehicle-variants-list"
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
                <datalist id="vehicle-variants-list">
                  <option value="All Variants" />
                  {activeModelObj?.variants.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Year From */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Model Year (From)
                </label>
                <input
                  type="number"
                  min="1980"
                  max="2035"
                  placeholder="e.g. 2018 (Optional)"
                  value={vehicleYearStart}
                  onChange={(e) => setVehicleYearStart(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>

              {/* Year To */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Model Year (To) (Optional)
                </label>
                <input
                  type="number"
                  min="1980"
                  max="2035"
                  placeholder="e.g. 2024 (leave blank if present)"
                  value={vehicleYearEnd}
                  onChange={(e) => setVehicleYearEnd(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>
            </div>
          </div>

          {/* Sub-section 2: Drivetrain Specifications */}
          <div className="space-y-3 pt-2 border-t border-gray-100">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
              2. Drivetrain Spec
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Fuel Type */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Fuel Type
                </label>
                <select
                  value={vehicleFuel}
                  onChange={(e) => setVehicleFuel(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                >
                  <option value="">Any Fuel Type</option>
                  <option value="Petrol">Petrol</option>
                  <option value="Diesel">Diesel</option>
                  <option value="CNG">CNG</option>
                  <option value="Electric">Electric (EV)</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>

              {/* Transmission */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Transmission
                </label>
                <select
                  value={vehicleTransmission}
                  onChange={(e) => setVehicleTransmission(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                >
                  <option value="">Any Transmission</option>
                  <option value="Manual">Manual</option>
                  <option value="Automatic">Automatic (AT)</option>
                  <option value="AMT">AMT</option>
                  <option value="CVT">CVT</option>
                  <option value="DCT / DSG">DCT / DSG</option>
                </select>
              </div>
            </div>
          </div>

          {/* Sub-section 3: Part Fitting Position & Specifications */}
          <div className="space-y-3 pt-2 border-t border-gray-100">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
              3. Fitting Position &amp; Part Dimensions
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Position / Side */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Fitting Position / Placement
                </label>
                <select
                  value={partPlacement}
                  onChange={(e) => setPartPlacement(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                >
                  <option value="">Universal / Any Position</option>
                  <option value="Front">Front</option>
                  <option value="Rear">Rear</option>
                  <option value="Front Left (Passenger/Co-Driver)">Front Left</option>
                  <option value="Front Right (Driver Side)">Front Right</option>
                  <option value="Rear Left">Rear Left</option>
                  <option value="Rear Right">Rear Right</option>
                  <option value="Front Pair (Set of 2)">Front Pair (Set of 2)</option>
                  <option value="Rear Pair (Set of 2)">Rear Pair (Set of 2)</option>
                  <option value="Full Set (Set of 4)">Full Set (Set of 4)</option>
                  <option value="Engine Bay">Engine Bay</option>
                  <option value="Underbody / Exhaust">Underbody / Exhaust</option>
                  <option value="Interior / Cabin">Interior / Cabin</option>
                </select>
              </div>

              {/* Part OEM Number */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  OEM / Part Number (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 43210-M79M00"
                  value={partNumber}
                  onChange={(e) => setPartNumber(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Dimensions / Technical Spec */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Technical Spec / Dimensions (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 15 Inch, 256mm disc, 4 Holes PCD 100"
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>

              {/* Colour / Finish */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Colour / Finish (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Silver, Gloss Black, Chrome"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* CARD 4: PRICING & INVENTORY                                         */}
        {/* =================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2.5">
            Pricing &amp; Inventory
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
            {/* Price */}
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">
                Selling Price (₹)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs">
                  ₹
                </span>
                <input
                  type="number"
                  step="1"
                  min="1"
                  required
                  placeholder="18000"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full bg-white border border-gray-300 rounded-xl pl-8 pr-3.5 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:border-ember"
                />
              </div>
            </div>

            {/* Stock */}
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">
                Available Stock Quantity
              </label>
              <input
                type="number"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:border-ember"
              />
            </div>

            {/* Low Stock Alert Threshold */}
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">
                Stock Alert At (Qty)
              </label>
              <input
                type="number"
                min="0"
                placeholder="2"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:border-ember"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Dashboard alerts when stock &le; this number
              </p>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* CARD 4: RETURN POLICY                                               */}
        {/* =================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-4">
          <div className="border-b border-gray-100 pb-2.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                Return Policy
              </h2>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Set whether this part can be returned and within how many days of delivery.
              </p>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                returnable && (parseInt(returnWindowDays, 10) || 0) > 0
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "bg-gray-100 text-gray-700 border-gray-200"
              }`}
            >
              {returnable && (parseInt(returnWindowDays, 10) || 0) > 0
                ? `${parseInt(returnWindowDays, 10)}-Day Returnable`
                : "Non-Returnable"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">
                Return Option
              </label>
              <select
                value={returnable ? "returnable" : "non_returnable"}
                onChange={(e) => {
                  const isRet = e.target.value === "returnable";
                  setReturnable(isRet);
                  if (isRet && (!returnWindowDays || parseInt(returnWindowDays, 10) <= 0)) {
                    setReturnWindowDays("7");
                  }
                }}
                className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:border-ember"
              >
                <option value="returnable">Yes — Returnable</option>
                <option value="non_returnable">No — Non-Returnable</option>
              </select>
            </div>

            {returnable && (
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  Return Window (Days)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="90"
                    required={returnable}
                    placeholder="7"
                    value={returnWindowDays}
                    onChange={(e) => setReturnWindowDays(e.target.value)}
                    className="w-full bg-white border border-gray-300 rounded-xl pl-3.5 pr-14 py-2 text-xs font-bold text-gray-900 focus:outline-none focus:border-ember"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-gray-400">
                    Days
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* =================================================================== */}
        {/* CARD 4: DESCRIPTION                                                 */}
        {/* =================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-3">
          <label className="block text-xs font-bold text-gray-800">
            Description / Notes
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mention part condition, vehicle compatibility notes, included fittings/accessories, or warranty details..."
            className="w-full bg-white border border-gray-300 rounded-xl p-3 text-xs text-gray-900 font-medium focus:outline-none focus:border-ember leading-relaxed placeholder:text-gray-400"
          />
        </div>

        {/* =================================================================== */}
        {/* CARD 5: PHOTOS                                                      */}
        {/* =================================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-3">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Photos &amp; Images
            </h2>
            <p className="text-[11px] text-gray-500">
              Upload photos of the spare part.
            </p>
          </div>

          <AdminProductImageUploader
            images={images}
            onChange={setImages}
            onUploadingChange={setIsUploadingImages}
            disabled={isPending}
          />
        </div>

        {/* =================================================================== */}
        {/* BOTTOM ACTION BAR                                                   */}
        {/* =================================================================== */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={isPending || isUploadingImages}
            className="btn-primary px-7 py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer w-full sm:w-auto"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isUploadingImages ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4 stroke-[2.5]" />
            )}
            <span>
              {isUploadingImages
                ? "Uploading..."
                : isPending
                ? "Adding Product..."
                : "Add Product to Catalogue"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
