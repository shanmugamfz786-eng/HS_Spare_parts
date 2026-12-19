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
  Sparkles,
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
import { buildSmartProductDescription } from "@/lib/constants/product-description";
import type { AdminCategoryItem } from "@/features/admin/service";

interface AdminNewProductFormProps {
  categories?: AdminCategoryItem[];
  brands?: Array<{ name: string; slug: string }>;
  brandCarModels?: Record<string, string[]>;
  mode?: "admin" | "vendor";
}

export function AdminNewProductForm({
  categories,
  brands,
  brandCarModels = {},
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
  const [descriptionTouched, setDescriptionTouched] = useState(false);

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
  const availableModels = useMemo(() => {
    const builtIn = activeMakeObj?.models || [];
    const customNames = brandCarModels[effectiveBrand.toLowerCase()] || [];
    if (customNames.length === 0) return builtIn;

    const existingLower = new Set(builtIn.map((m) => m.name.toLowerCase()));
    const merged = [...builtIn];
    for (const cName of customNames) {
      if (!existingLower.has(cName.toLowerCase())) {
        existingLower.add(cName.toLowerCase());
        merged.push({
          name: cName,
          slug: cName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          variants: [],
          yearStart: 2000,
          fuelTypes: ["Petrol", "Diesel", "CNG", "Electric"],
        });
      }
    }
    return merged;
  }, [activeMakeObj, brandCarModels, effectiveBrand]);
  const activeModelObj = useMemo(
    () => availableModels.find((m) => m.name.toLowerCase() === vehicleModel.toLowerCase()),
    [availableModels, vehicleModel]
  );

  const selectedCategoryObj = useMemo(
    () => categoryOptions.find((c) => c.slug === category),
    [categoryOptions, category]
  );
  const selectedSubcategoryObj = useMemo(
    () => availableSubcategories.find((s) => s.slug === subcategoryId),
    [availableSubcategories, subcategoryId]
  );

  // Auto-generate smart description as Name / Category / Brand / Model / Condition change
  useEffect(() => {
    if (descriptionTouched) return;
    if (!name.trim() && !effectiveBrand) return;
    setDescription(
      buildSmartProductDescription({
        name,
        categorySlug: category,
        categoryName: selectedCategoryObj?.name,
        subcategoryName: selectedSubcategoryObj?.name,
        brand: effectiveBrand,
        model: vehicleModel,
        condition: condition || "used",
      })
    );
  }, [
    name,
    category,
    selectedCategoryObj?.name,
    selectedSubcategoryObj?.name,
    effectiveBrand,
    vehicleModel,
    condition,
    descriptionTouched,
  ]);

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
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs space-y-5">
          {/* 1. Product Name */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              1. Product Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Front Brake Pad Set"
              className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
            />
          </div>

          {/* 2. Category & Subcategory */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1.5">
                2. Category <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
              >
                <option value="">Select Category</option>
                {(categories ?? []).map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1.5">
                Subcategory
              </label>
              {availableSubcategories.length > 0 ? (
                <select
                  value={subcategoryId}
                  onChange={(e) => {
                    setIsCustomSubcategory(false);
                    setCustomSubcategory("");
                    setSubcategoryId(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
                >
                  <option value="">Select Subcategory</option>
                  {availableSubcategories.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={subcategoryId}
                  onChange={(e) => setSubcategoryId(e.target.value)}
                  placeholder="Optional subcategory"
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
                />
              )}
            </div>
          </div>

          {/* 3. Car Brand & Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1.5">
                3. Car Brand <span className="text-red-500">*</span>
              </label>
              <select
                required={!isCustomBrand}
                value={isCustomBrand ? "__custom__" : brand}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__custom__") {
                    setIsCustomBrand(true);
                    setBrand("");
                    setVehicleModel("");
                  } else {
                    setIsCustomBrand(false);
                    setCustomBrand("");
                    setBrand(val);
                    setVehicleModel("");
                  }
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
              >
                <option value="">Select Brand</option>
                {(brands && brands.length > 0
                  ? brands.map((b) => b.name)
                  : APPROVED_VEHICLE_MAKES.map((m) => m.name)
                ).map((brandName) => (
                  <option key={brandName} value={brandName}>
                    {brandName}
                  </option>
                ))}
                <option value="__custom__">+ Other / Custom Brand</option>
              </select>
              {isCustomBrand && (
                <input
                  type="text"
                  required
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="Enter custom brand name"
                  className="mt-2 w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1.5">
                Car Model
              </label>
              {availableModels.length > 0 ? (
                <select
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
                >
                  <option value="">Select Model</option>
                  {availableModels.map((m) => (
                    <option key={m.slug} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="e.g. Swift, Nexon, Creta"
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
                />
              )}
            </div>
          </div>

          {/* 4. Product Price */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              4. Product Price (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g. 1499"
              className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
            />
          </div>

          {/* 5. Product Description */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-bold text-gray-800">
                5. Product Description
              </label>
              <button
                type="button"
                onClick={() => {
                  setDescriptionTouched(false);
                  setDescription(
                    buildSmartProductDescription({
                      name,
                      categorySlug: category,
                      categoryName: selectedCategoryObj?.name,
                      subcategoryName: selectedSubcategoryObj?.name,
                      brand: effectiveBrand,
                      model: vehicleModel,
                      condition: condition || "used",
                    })
                  );
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-ember/10 hover:bg-ember/20 text-ember text-[11px] font-bold transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-Fill Description</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => {
                setDescriptionTouched(true);
                setDescription(e.target.value);
              }}
              placeholder="Auto-fills as you enter Name, Category & Brand..."
              className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[
                "Genuine OEM part.",
                "Tested & working condition.",
                "Minor cosmetic marks from normal use.",
                "Ready to ship across India.",
              ].map((snippet) => (
                <button
                  key={snippet}
                  type="button"
                  onClick={() => {
                    setDescriptionTouched(true);
                    setDescription((prev) =>
                      prev.trim() ? `${prev.trim()} ${snippet}` : snippet
                    );
                  }}
                  className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  + {snippet}
                </button>
              ))}
            </div>
          </div>

          {/* 6. Product Images */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              6. Product Images
            </label>
            <AdminProductImageUploader
              images={images}
              onChange={setImages}
              onUploadingChange={setIsUploadingImages}
            />
          </div>

          {/* 7. Product Condition (New / Used) */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-2">
              7. Product Condition (New / Used)
            </label>
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <label
                className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                  condition === "new"
                    ? "border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="condition"
                  value="new"
                  checked={condition === "new"}
                  onChange={() => setCondition("new")}
                  className="accent-emerald-600"
                />
                <span className="text-xs font-bold text-gray-900">New</span>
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
                  name="condition"
                  value="used"
                  checked={condition === "used"}
                  onChange={() => setCondition("used")}
                  className="accent-amber-600"
                />
                <span className="text-xs font-bold text-gray-900">Used</span>
              </label>
            </div>
          </div>

          {/* 8. Stock Quantity */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              8. Stock Quantity <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              required
              min="0"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="e.g. 10"
              className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50/70 focus:bg-white focus:outline-none focus:border-ember max-w-xs"
            />
          </div>
        </div>

        {/* Submit */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-2xs flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={isPending || isUploadingImages}
            className="btn-primary px-7 py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer w-full sm:w-auto"
          >
            {(isPending || isUploadingImages) && (
              <Loader2 className="w-4 h-4 animate-spin" />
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
