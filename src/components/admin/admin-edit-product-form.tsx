"use client";

import React, { useState, useTransition, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  AlertCircle,
  CheckCircle2,
  Loader2,
  BadgeCheck,
  RefreshCw,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import {
  updateAdminProductAction,
  publishAdminProductAction,
} from "@/features/admin/actions";
import { vendorUpdateProductAction } from "@/features/vendors/product-actions";
import type { ProductImageInput, ProductFitmentInput } from "@/features/admin/schemas";
import type { AdminProductDetail, AdminCategoryItem } from "@/features/admin/service";
import { AdminProductImageUploader } from "@/components/admin/admin-product-image-uploader";
import {
  APPROVED_CATEGORIES,
  APPROVED_BRANDS,
  APPROVED_VEHICLE_MAKES,
  USED_CONDITION_GRADES,
  USED_CONDITION_GRADE_LABELS,
  generateStandardSku,
  resolveCanonicalCategorySlug,
  type ProductOrigin,
} from "@/lib/constants/approved-catalogue";
import { NAVBAR_CATEGORIES } from "@/lib/constants/navigation";
import { buildSmartProductDescription } from "@/lib/constants/product-description";

interface AdminEditProductFormProps {
  initialProduct: AdminProductDetail;
  categories?: AdminCategoryItem[];
  brands?: Array<{ name: string; slug: string }>;
  brandCarModels?: Record<string, string[]>;
  mode?: "admin" | "vendor";
}

export function AdminEditProductForm({
  initialProduct,
  categories,
  brands,
  brandCarModels = {},
  mode = "admin",
}: AdminEditProductFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Status state
  const [status, setStatus] = useState<string>(initialProduct.status || "active");

  // Origin (preserved silently for database schema integrity)
  const [origin] = useState<ProductOrigin>(
    initialProduct.origin || (initialProduct.isOem ? "genuine_oem" : "branded_aftermarket")
  );

  // Product Condition
  const [condition, setCondition] = useState<"new" | "used">(
    initialProduct.condition === "new" ? "new" : "used"
  );
  const [conditionGrade, setConditionGrade] = useState(initialProduct.conditionGrade || "A");
  const [conditionNotes, setConditionNotes] = useState(initialProduct.conditionNotes || "");

  // Basic Product Details
  const [name, setName] = useState(initialProduct.name || "");
  const [sku, setSku] = useState(initialProduct.sku || "");

  // Resolve initial category slug cleanly handling UUIDs or names
  const initialCategorySlug = useMemo(() => {
    const isUuid = (val?: string | null) =>
      Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

    if (initialProduct.categorySlug && !isUuid(initialProduct.categorySlug)) {
      return resolveCanonicalCategorySlug(initialProduct.categorySlug);
    }
    if (categories && categories.length > 0) {
      const match = categories.find(
        (c) =>
          c.id === initialProduct.categoryId ||
          c.slug === initialProduct.categoryId ||
          c.slug === initialProduct.categorySlug
      );
      if (match) return resolveCanonicalCategorySlug(match.slug);
    }
    if (initialProduct.categoryName) {
      const nameLower = initialProduct.categoryName.toLowerCase();
      const navMatch = NAVBAR_CATEGORIES.find((c) => c.name.toLowerCase() === nameLower);
      if (navMatch) return navMatch.slug;
      const apprMatch = APPROVED_CATEGORIES.find((c) => c.name.toLowerCase() === nameLower);
      if (apprMatch) return apprMatch.slug;
    }
    if (initialProduct.categoryId && !isUuid(initialProduct.categoryId)) {
      return resolveCanonicalCategorySlug(initialProduct.categoryId);
    }
    return "accessories";
  }, [initialProduct, categories]);

  const [category, setCategory] = useState(initialCategorySlug);
  const [subcategoryId, setSubcategoryId] = useState(initialProduct.subcategoryId || "");
  const [isCustomSubcategory, setIsCustomSubcategory] = useState(false);
  const [customSubcategory, setCustomSubcategory] = useState("");

  const [brand, setBrand] = useState(initialProduct.brandName || "Maruti Suzuki");
  const [isCustomBrand, setIsCustomBrand] = useState(false);
  const [customBrand, setCustomBrand] = useState("");

  // Parse existing fitment and specifications
  const firstFitment = useMemo(() => {
    return Array.isArray(initialProduct.fitments) && initialProduct.fitments.length > 0
      ? (initialProduct.fitments[0] as ProductFitmentInput)
      : null;
  }, [initialProduct.fitments]);

  const parsedSpec = useMemo(() => {
    const notes = firstFitment?.notes || "";
    let size = "";
    let pos = "";
    let col = "";

    const posMatch = notes.match(/Position:\s*([^•]+)/i);
    if (posMatch && posMatch[1]) pos = posMatch[1].trim();

    const sizeMatch = notes.match(/(?:Spec|Size):\s*([^•]+)/i);
    if (sizeMatch && sizeMatch[1]) size = sizeMatch[1].trim();

    const colMatch = notes.match(/Colour:\s*([^•]+)/i);
    if (colMatch && colMatch[1]) col = colMatch[1].trim();

    return { size, pos, col, rawNotes: notes };
  }, [firstFitment]);

  // Vehicle Compatibility & Specifications
  const [vehicleModel, setVehicleModel] = useState(firstFitment?.model || "");
  const [vehicleVariant, setVehicleVariant] = useState(firstFitment?.variant || "");
  const [vehicleYearStart, setVehicleYearStart] = useState(
    firstFitment?.yearStart ? String(firstFitment.yearStart) : ""
  );
  const [vehicleYearEnd, setVehicleYearEnd] = useState(
    firstFitment?.yearEnd ? String(firstFitment.yearEnd) : ""
  );
  const [vehicleFuel, setVehicleFuel] = useState(firstFitment?.fuelType || "");
  const [vehicleTransmission, setVehicleTransmission] = useState(firstFitment?.transmission || "");
  const [partPlacement, setPartPlacement] = useState(parsedSpec.pos || "");
  const [partNumber, setPartNumber] = useState(initialProduct.partNumber || initialProduct.oemNumber || "");
  const [dimensions, setDimensions] = useState(parsedSpec.size || "");
  const [colour, setColour] = useState(parsedSpec.col || "");

  // Pricing & Inventory
  const [priceRupees, setPriceRupees] = useState((initialProduct.priceMinor / 100).toString());
  const [stockQuantity, setStockQuantity] = useState(initialProduct.stockQuantity?.toString() || "1");
  const [lowStockThreshold, setLowStockThreshold] = useState(
    initialProduct.lowStockThreshold !== undefined ? String(initialProduct.lowStockThreshold) : "2"
  );
  const [returnable, setReturnable] = useState(initialProduct.returnable !== false);
  const [returnWindowDays, setReturnWindowDays] = useState(
    initialProduct.returnWindowDays ? String(initialProduct.returnWindowDays) : "7"
  );

  // Description
  const [description, setDescription] = useState(initialProduct.description || "");

  // Photos
  const [images, setImages] = useState<ProductImageInput[]>(
    initialProduct.images.map((img) => ({
      url: img.url,
      storageKey: img.storageKey || "",
      altText: img.altText || initialProduct.name,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    }))
  );
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [stagedDeletedStorageKeys, setStagedDeletedStorageKeys] = useState<string[]>([]);

  // Feedback State
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Dynamic category options (combining live DB categories and official navbar categories)
  const categoryOptions = useMemo(() => {
    const map = new Map<string, { slug: string; name: string }>();

    if (categories && categories.length > 0) {
      for (const c of categories) {
        map.set(c.slug.toLowerCase(), { slug: c.slug, name: c.name });
      }
    }

    for (const c of NAVBAR_CATEGORIES) {
      if (!map.has(c.slug.toLowerCase())) {
        map.set(c.slug.toLowerCase(), { slug: c.slug, name: c.name });
      }
    }

    const canon = resolveCanonicalCategorySlug(category).toLowerCase();
    if (!map.has(category.toLowerCase()) && !map.has(canon)) {
      map.set(category.toLowerCase(), {
        slug: category,
        name: initialProduct.categoryName || category.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
      });
    }

    return Array.from(map.values());
  }, [categories, category, initialProduct.categoryName]);

  // Dynamic subcategories for selected category
  const availableSubcategories = useMemo(() => {
    const canon = resolveCanonicalCategorySlug(category).toLowerCase();
    const catLower = category.toLowerCase();

    if (categories && categories.length > 0) {
      const liveMatch = categories.find(
        (c) =>
          c.slug.toLowerCase() === catLower ||
          c.slug.toLowerCase() === canon ||
          resolveCanonicalCategorySlug(c.slug).toLowerCase() === canon ||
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
        resolveCanonicalCategorySlug(c.slug).toLowerCase() === canon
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

  const handleUpdate = (e: React.FormEvent) => {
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

    const sellingNum = parseFloat(priceRupees);
    if (isNaN(sellingNum) || sellingNum <= 0) {
      setFeedback({ type: "error", message: "Please enter a valid Price (₹)." });
      return;
    }

    if (isUploadingImages) {
      setFeedback({ type: "error", message: "Please wait for photos to finish uploading." });
      return;
    }

    const priceMinor = Math.round(sellingNum * 100);
    const primaryImg = images.find((img) => img.isPrimary)?.url || images[0]?.url || null;

    const effectiveSku =
      sku.trim() ||
      initialProduct.sku ||
      generateStandardSku(category, effectiveBrand, Math.floor(1000 + Math.random() * 9000));

    const yStart = parseInt(vehicleYearStart, 10) || 2021;
    const yEnd = vehicleYearEnd ? parseInt(vehicleYearEnd, 10) : null;

    const fitmentNotesParts = [
      partPlacement ? `Position: ${partPlacement}` : null,
      dimensions.trim() ? `Spec: ${dimensions.trim()}` : null,
      colour.trim() ? `Colour: ${colour.trim()}` : null,
      partNumber.trim() ? `Part No: ${partNumber.trim()}` : null,
    ].filter(Boolean);

    const updatedFitments: ProductFitmentInput[] = vehicleModel.trim()
      ? [
          {
            make: effectiveBrand,
            model: vehicleModel.trim(),
            variant: vehicleVariant.trim() || null,
            yearStart: yStart,
            yearEnd: yEnd,
            fuelType: vehicleFuel.trim() || null,
            transmission: vehicleTransmission.trim() || null,
            engine: firstFitment?.engine || null,
            notes: fitmentNotesParts.join(" • ") || parsedSpec.rawNotes || null,
            verifiedStatus: "verified",
          },
        ]
      : Array.isArray(initialProduct.fitments)
      ? (initialProduct.fitments as ProductFitmentInput[])
      : [];

    const effectiveSubcategory = isCustomSubcategory
      ? customSubcategory.trim().toLowerCase().replace(/\s+/g, "-")
      : subcategoryId.trim();

    const yearRange = yEnd && yEnd !== yStart ? `${yStart}-${yEnd}` : `${yStart}`;
    const fitmentHint = `Fits ${effectiveBrand} ${vehicleModel} (${yearRange}) ${vehicleVariant} ${vehicleFuel}`.replace(/\s+/g, " ").trim();

    startTransition(async () => {
      const updateFn = mode === "vendor" ? vendorUpdateProductAction : updateAdminProductAction;
      const res = await updateFn({
        id: initialProduct.id,
        name: name.trim(),
        sku: effectiveSku.toUpperCase(),
        categoryId: category,
        subcategoryId: effectiveSubcategory || null,
        brandId: effectiveBrand,
        condition,
        origin,
        isOem: origin === "genuine_oem",
        partNumber: partNumber.trim() || null,
        oemNumber: partNumber.trim() || null,
        oemReference: partNumber.trim() || null,
        status: "active",
        priceMinor,
        compareAtPriceMinor: null,
        stockQuantity: parseInt(stockQuantity, 10) || 1,
        lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || 0),
        description: description.trim() || null,
        fitmentHint: fitmentHint || null,
        fitments: updatedFitments,
        primaryImageUrl: primaryImg,
        images,
        stagedDeletedStorageKeys,
        conditionGrade: condition === "used" && conditionGrade ? conditionGrade : null,
        inspectionStatus: condition === "used" ? "inspected" : null,
        conditionNotes: condition === "used" && conditionNotes ? conditionNotes : null,
        visibleWearOrDefects: null,
        testedStatus: null,
        warrantyDetails: null,
        returnable,
        returnWindowDays: returnable ? parseInt(returnWindowDays, 10) || 7 : null,
      });

      if (res.success) {
        setFeedback({
          type: "success",
          message: `Product "${name}" updated successfully!`,
        });
        setTimeout(() => {
          router.push(mode === "vendor" ? "/vendor/products" : "/admin/products");
        }, 1200);
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Failed to update product.",
        });
      }
    });
  };

  const handleStatusToggle = (targetStatus: "active" | "draft") => {
    setFeedback(null);
    startTransition(async () => {
      const res = await publishAdminProductAction(initialProduct.id, targetStatus);
      if (res.success) {
        setStatus(targetStatus);
        setFeedback({
          type: "success",
          message: `Product status successfully updated to ${targetStatus.toUpperCase()}.`,
        });
      } else {
        setFeedback({
          type: "error",
          message: res.error || `Failed to change status to ${targetStatus}.`,
        });
      }
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20">
      {/* Top Header & Status */}
      <div className="flex items-center justify-between">
        <Link
          href={mode === "vendor" ? "/vendor/products" : "/admin/products"}
          className="text-xs font-bold text-gray-500 hover:text-gray-900 transition-colors flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{mode === "vendor" ? "Back to My Products" : "Back to Products"}</span>
        </Link>

        <div className="flex items-center gap-2">
          {status === "active" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              Live on Storefront
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-800 border border-purple-200">
              <span className="w-2 h-2 rounded-full bg-purple-600" />
              Draft (Hidden)
            </span>
          )}

          {status === "active" && (
            <Link
              href={`/products/${initialProduct.id}`}
              target="_blank"
              className="text-xs font-bold text-ember hover:underline flex items-center gap-1 ml-2"
            >
              <span>View in Store</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Clean White Title Card */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-200/90 shadow-2xs">
        <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
          Edit Product
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Modify the spare part details, car compatibility, pricing, and photos.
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

      <form onSubmit={handleUpdate} className="space-y-5">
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
                {Array.from(
                  new Map(
                    (brands && brands.length > 0
                      ? [
                          ...brands.map((b) => [b.name.toLowerCase(), b.name] as const),
                          ...(initialProduct.brandName &&
                          initialProduct.brandName !== "Unknown Brand"
                            ? [[initialProduct.brandName.toLowerCase(), initialProduct.brandName] as const]
                            : []),
                        ]
                      : APPROVED_VEHICLE_MAKES.map((m) => [m.name.toLowerCase(), m.name] as const))
                  ).values()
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
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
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
                  const catObj = categoryOptions.find((c) => c.slug === category);
                  const subObj = availableSubcategories.find((s) => s.slug === subcategoryId);
                  setDescription(
                    buildSmartProductDescription({
                      name,
                      categorySlug: category,
                      categoryName: catObj?.name,
                      subcategoryName: subObj?.name,
                      brand: effectiveBrand,
                      model: vehicleModel,
                      condition,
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
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional — click Auto-Fill Description above or tap quick tags below..."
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
                  onClick={() =>
                    setDescription((prev) =>
                      prev.trim() ? `${prev.trim()} ${snippet}` : snippet
                    )
                  }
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
              value={stockQuantity}
              onChange={(e) => setStockQuantity(e.target.value)}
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
                ? "Saving Changes..."
                : "Save Product Changes"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
