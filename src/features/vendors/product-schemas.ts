import { z } from "zod";
import {
  PRODUCT_OWNERSHIP_MODELS,
  VENDOR_PRODUCT_CONDITIONS,
} from "@/lib/db/schema/vendor-products";

export const adminCreateVendorProductSchema = z.object({
  vendorId: z.string().uuid(),
  productId: z.string().uuid(),
  ownershipModel: z.enum(PRODUCT_OWNERSHIP_MODELS).default("hs_owned"),
  condition: z.enum(VENDOR_PRODUCT_CONDITIONS).default("new"),
  conditionGrade: z.string().trim().max(16).optional().nullable(),
  conditionNotes: z.string().trim().max(1000).optional().nullable(),
  vendorProductCode: z.string().trim().max(100).optional().nullable(),
  vendorSku: z.string().trim().max(100).optional().nullable(),
  manufacturerPartNumber: z.string().trim().max(100).optional().nullable(),
  vendorPriceMinor: z.number().int().min(0, "Price cannot be negative").optional().nullable(),
  vendorStockQuantity: z.number().int().min(0, "Stock quantity cannot be negative").default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
  autoApprove: z.boolean().optional().default(true),
});

export type AdminCreateVendorProductInput = z.infer<typeof adminCreateVendorProductSchema>;

export const adminReviewVendorProductSchema = z.object({
  vendorProductId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reviewNotes: z.string().trim().max(1000).optional().nullable(),
});

export type AdminReviewVendorProductInput = z.infer<typeof adminReviewVendorProductSchema>;

export const adminToggleVendorProductActiveSchema = z.object({
  vendorProductId: z.string().uuid(),
  isActive: z.boolean(),
});

export type AdminToggleVendorProductActiveInput = z.infer<
  typeof adminToggleVendorProductActiveSchema
>;

export const vendorSubmitAssociationRequestSchema = z.object({
  vendorId: z.string().uuid(),
  targetProductId: z.string().uuid(),
  ownershipModel: z.enum(PRODUCT_OWNERSHIP_MODELS).default("vendor_owned"),
  condition: z.enum(VENDOR_PRODUCT_CONDITIONS).default("new"),
  conditionGrade: z.string().trim().max(16).optional().nullable(),
  conditionNotes: z.string().trim().max(1000).optional().nullable(),
  vendorProductCode: z.string().trim().max(100).optional().nullable(),
  vendorSku: z.string().trim().max(100).optional().nullable(),
  manufacturerPartNumber: z.string().trim().max(100).optional().nullable(),
  proposedPriceMinor: z.number().int().min(0, "Price cannot be negative").optional().nullable(),
  proposedStockQuantity: z.number().int().min(0, "Stock cannot be negative").default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type VendorSubmitAssociationRequestInput = z.infer<
  typeof vendorSubmitAssociationRequestSchema
>;

export const vendorSubmitNewProductRequestSchema = z.object({
  vendorId: z.string().uuid(),
  productName: z.string().trim().min(3, "Product name is required").max(255),
  brandName: z.string().trim().min(2, "Brand name is required").max(120),
  categoryName: z.string().trim().min(2, "Category is required").max(120),
  oemNumber: z.string().trim().max(100).optional().nullable(),
  ownershipModel: z.enum(PRODUCT_OWNERSHIP_MODELS).default("vendor_owned"),
  condition: z.enum(VENDOR_PRODUCT_CONDITIONS).default("new"),
  conditionGrade: z.string().trim().max(16).optional().nullable(),
  conditionNotes: z.string().trim().max(1000).optional().nullable(),
  proposedPriceMinor: z.number().int().min(0, "Price cannot be negative").optional().nullable(),
  proposedStockQuantity: z.number().int().min(0, "Stock cannot be negative").default(0),
  description: z.string().trim().max(2000).optional().nullable(),
});

export type VendorSubmitNewProductRequestInput = z.infer<
  typeof vendorSubmitNewProductRequestSchema
>;

export const vendorSubmitChangeRequestSchema = z.object({
  vendorId: z.string().uuid(),
  vendorProductId: z.string().uuid(),
  proposedPriceMinor: z.number().int().min(0, "Price cannot be negative").optional().nullable(),
  proposedStockQuantity: z.number().int().min(0, "Stock cannot be negative").optional().nullable(),
  vendorProductCode: z.string().trim().max(100).optional().nullable(),
  vendorSku: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type VendorSubmitChangeRequestInput = z.infer<
  typeof vendorSubmitChangeRequestSchema
>;

export const adminReviewProductRequestSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reviewNotes: z.string().trim().max(1000).optional().nullable(),
});

export type AdminReviewProductRequestInput = z.infer<typeof adminReviewProductRequestSchema>;
