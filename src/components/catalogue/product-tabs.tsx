"use client";

import React, { useState } from "react";
import { FileText, ShieldCheck, Car, Wrench } from "lucide-react";
import type { ProductDetailDTO } from "@/features/catalogue/schemas";

interface ProductTabsProps {
  product: ProductDetailDTO;
}

export function ProductTabs({ product }: ProductTabsProps) {
  const [activeTab, setActiveTab] = useState<"specifications" | "description">(
    product.specifications.length > 0 ? "specifications" : "description"
  );

  const hasDescription = Boolean(product.description?.trim());
  const hasSpecs = product.specifications && product.specifications.length > 0;
  const hasFitments = product.fitments && product.fitments.length > 0;

  // Compile active non-empty specifications list
  const specItems: Array<{ label: string; value: string }> = [];

  if (product.brandName && product.brandName !== "Unknown Brand") {
    specItems.push({ label: "Brand / Manufacturer", value: product.brandName });
  }

  if (product.categoryName && product.categoryName !== "General") {
    specItems.push({ label: "Category", value: product.categoryName });
  }

  if (product.subcategoryId) {
    const cleanSub = product.subcategoryId
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    specItems.push({ label: "Subcategory", value: cleanSub });
  }

  if (product.carModel) {
    const fullCar = `${product.brandName || ""} ${product.carModel}${
      product.carVariant ? ` (${product.carVariant})` : ""
    }`.trim();
    specItems.push({ label: "Car Model & Variant", value: fullCar });
  }

  if (product.yearFrom) {
    const years = `${product.yearFrom}${
      product.yearTo ? ` – ${product.yearTo}` : " Onwards"
    }`;
    specItems.push({ label: "Compatible Years", value: years });
  }

  if (product.fuelType) {
    specItems.push({ label: "Fuel Type", value: product.fuelType });
  }

  if (product.transmission) {
    specItems.push({ label: "Transmission", value: product.transmission });
  }

  if (product.engineCapacity) {
    specItems.push({ label: "Engine Capacity", value: product.engineCapacity });
  }

  if (product.partPlacement) {
    specItems.push({ label: "Fitting Position / Placement", value: product.partPlacement });
  }

  if (product.oemNumber) {
    specItems.push({ label: "OEM Part Number", value: product.oemNumber });
  }

  if (product.dimensions) {
    specItems.push({ label: "Technical Dimensions / Size", value: product.dimensions });
  }

  if (product.colour) {
    specItems.push({ label: "Colour / Finish", value: product.colour });
  }

  if (product.condition) {
    const condLabel = product.condition === "new" ? "Brand New" : "Used / Pre-Owned";
    const grade = product.conditionGrade ? ` (Grade ${product.conditionGrade})` : "";
    specItems.push({ label: "Condition", value: `${condLabel}${grade}` });
  }

  if (product.conditionNotes) {
    specItems.push({ label: "Condition Notes", value: product.conditionNotes });
  }

  // Also include any extra specifications not already covered
  if (product.specifications && product.specifications.length > 0) {
    const existingLabels = new Set(specItems.map((s) => s.label.toLowerCase()));
    for (const s of product.specifications) {
      const sNameLower = s.name.toLowerCase();
      if (
        !existingLabels.has(sNameLower) &&
        !sNameLower.includes("condition") &&
        !existingLabels.has(s.name)
      ) {
        specItems.push({ label: s.name, value: s.value });
      }
    }
  }

  return (
    <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm overflow-hidden">
      {/* Tabs Header */}
      <div className="flex items-center gap-1 border-b border-gray-200/90 bg-[#F8F9FA] px-4 pt-3 overflow-x-auto scrollbar-thin">
        {specItems.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab("specifications")}
            className={`inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "specifications"
                ? "border-ember text-ember bg-white rounded-t-xl shadow-xs"
                : "border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 rounded-t-xl"
            }`}
          >
            <ShieldCheck
              className={`w-4 h-4 ${
                activeTab === "specifications" ? "text-ember" : "text-gray-400"
              }`}
            />
            <span>Specifications &amp; Compatibility</span>
          </button>
        )}

        {hasDescription && (
          <button
            type="button"
            onClick={() => setActiveTab("description")}
            className={`inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "description"
                ? "border-ember text-ember bg-white rounded-t-xl shadow-xs"
                : "border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 rounded-t-xl"
            }`}
          >
            <FileText
              className={`w-4 h-4 ${
                activeTab === "description" ? "text-ember" : "text-gray-400"
              }`}
            />
            <span>Description</span>
          </button>
        )}
      </div>

      {/* Tab Panels */}
      <div className="p-6 sm:p-8">
        {/* Specifications Tab */}
        {activeTab === "specifications" && specItems.length > 0 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base font-bold text-gray-900 mb-1">
                Vehicle Specifications &amp; Compatibility Details
              </h3>
              <p className="text-xs text-gray-500">
                Verified replacement parameters and specifications for this component.
              </p>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-500 uppercase text-[10px] tracking-wider font-bold">
                    <th className="py-3 px-4 w-1/3">Property</th>
                    <th className="py-3 px-4 w-2/3">Specification Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {specItems.map((spec, i) => (
                    <tr
                      key={i}
                      className={i % 2 === 0 ? "bg-white" : "bg-[#F8F9FA]/50 hover:bg-gray-50"}
                    >
                      <td className="py-3 px-4 font-semibold text-gray-700">
                        {spec.label}
                      </td>
                      <td className="py-3 px-4 text-gray-900 font-medium">
                        {spec.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Vehicle Compatibility Records if defined */}
            {hasFitments && (
              <div className="pt-4 border-t border-gray-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-3 flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-ember" />
                  <span>Compatible Vehicle Models</span>
                </h4>
                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-500 uppercase text-[10px] tracking-wider font-bold">
                        <th className="py-2.5 px-4">Make &amp; Model</th>
                        <th className="py-2.5 px-4">Years</th>
                        <th className="py-2.5 px-4">Variant / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {product.fitments.map((fit, idx) => (
                        <tr key={idx} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">
                            {fit.makeName} {fit.modelName}
                          </td>
                          <td className="py-2.5 px-4 text-gray-600">
                            {fit.yearStart
                              ? `${fit.yearStart} – ${fit.yearEnd || "Present"}`
                              : "All Years"}
                          </td>
                          <td className="py-2.5 px-4 text-gray-600">
                            {[fit.variantGeneration, fit.notes].filter(Boolean).join(" • ") || "Direct Fit"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Description Tab */}
        {activeTab === "description" && hasDescription && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-gray-900">
              Product Description
            </h3>
            <p className="text-xs sm:text-sm text-gray-700 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
