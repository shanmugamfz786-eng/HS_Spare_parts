import { z } from "zod";
import {
  VENDOR_STATUSES,
  VENDOR_CAPABILITIES,
  VENDOR_ADDRESS_TYPES,
  VENDOR_DOCUMENT_TYPES,
  VENDOR_DOCUMENT_STATUSES,
  type VendorStatus,
} from "@/lib/db/schema/vendors";

export const ALLOWED_VENDOR_STATUS_TRANSITIONS: Record<VendorStatus, VendorStatus[]> = {
  pending_review: ["active", "rejected", "inactive"],
  active: ["suspended", "inactive"],
  suspended: ["active", "inactive"],
  rejected: ["pending_review", "active"],
  inactive: ["active", "pending_review"],
};

export function isValidVendorStatusTransition(
  currentStatus: VendorStatus,
  targetStatus: VendorStatus
): boolean {
  if (currentStatus === targetStatus) return false;
  return ALLOWED_VENDOR_STATUS_TRANSITIONS[currentStatus]?.includes(targetStatus) ?? false;
}

export function slugifyVendorName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function generateVendorCode(businessName: string, idSuffix?: string): string {
  const prefix = businessName
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, "X");
  const suffix = (idSuffix || Math.floor(1000 + Math.random() * 9000).toString())
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4);
  return `VND-${prefix}-${suffix}`;
}

export const listVendorsQuerySchema = z.object({
  search: z.string().max(120).optional().default(""),
  status: z.enum(["all", ...VENDOR_STATUSES]).optional().default("all"),
  capability: z.enum(["all", ...VENDOR_CAPABILITIES]).optional().default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListVendorsQuery = z.infer<typeof listVendorsQuerySchema>;

export const vendorAddressInputSchema = z.object({
  id: z.string().uuid().optional(),
  vendorId: z.string().uuid(),
  addressType: z.enum(VENDOR_ADDRESS_TYPES).default("registered"),
  contactName: z.string().max(255).optional().nullable(),
  phone: z.string().max(50).optional().nullable(),
  addressLine1: z.string().trim().min(3, "Address line 1 is required").max(500),
  addressLine2: z.string().max(500).optional().nullable(),
  city: z.string().trim().min(2, "City is required").max(100),
  stateRegion: z.string().trim().min(2, "State/Region is required").max(100),
  postalCode: z.string().trim().min(4, "Postal code is required").max(20),
  countryCode: z.string().trim().min(2).max(10).default("IN"),
  isDefault: z.boolean().optional().default(false),
});

export type VendorAddressInput = z.infer<typeof vendorAddressInputSchema>;

export const createVendorInputSchema = z.object({
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(255),
  slug: z.string().trim().max(255).optional(),
  contactPerson: z.string().trim().max(255).optional().nullable(),
  businessEmail: z.string().trim().email("Valid business email is required").max(255),
  businessPhone: z.string().trim().max(50).optional().nullable(),
  taxIdentifier: z.string().trim().max(100).optional().nullable(),
  capabilities: z
    .array(z.enum(VENDOR_CAPABILITIES))
    .min(1, "Select at least one capability (Supplier or Marketplace Seller)"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128)
    .optional()
    .nullable(),
  adminNotes: z.string().max(2000).optional().nullable(),
  initialAddress: vendorAddressInputSchema.omit({ id: true, vendorId: true }).optional(),
});

export type CreateVendorInput = z.infer<typeof createVendorInputSchema>;

export const updateVendorInputSchema = z.object({
  id: z.string().uuid(),
  businessName: z.string().trim().min(2).max(255),
  contactPerson: z.string().trim().max(255).optional().nullable(),
  businessEmail: z.string().trim().email().max(255),
  businessPhone: z.string().trim().max(50).optional().nullable(),
  taxIdentifier: z.string().trim().max(100).optional().nullable(),
  capabilities: z
    .array(z.enum(VENDOR_CAPABILITIES))
    .min(1, "At least one capability must be assigned"),
  adminNotes: z.string().max(2000).optional().nullable(),
});

export type UpdateVendorInput = z.infer<typeof updateVendorInputSchema>;

export const transitionVendorStatusSchema = z.object({
  vendorId: z.string().uuid(),
  targetStatus: z.enum(VENDOR_STATUSES),
  reason: z.string().trim().max(1000).optional().nullable(),
});

export type TransitionVendorStatusInput = z.infer<typeof transitionVendorStatusSchema>;

export const vendorDocumentInputSchema = z.object({
  vendorId: z.string().uuid(),
  documentType: z.enum(VENDOR_DOCUMENT_TYPES),
  documentLabel: z.string().trim().min(2, "Document label is required").max(255),
  documentNumberMasked: z.string().trim().max(100).optional().nullable(),
  storageKey: z.string().trim().min(5, "Valid private storage key is required").max(255),
  mimeType: z.string().trim().max(100).optional().nullable(),
  fileSizeBytes: z.number().int().min(1).max(25 * 1024 * 1024).optional().nullable(),
});

export type VendorDocumentInput = z.infer<typeof vendorDocumentInputSchema>;

export const reviewVendorDocumentSchema = z.object({
  vendorId: z.string().uuid(),
  documentId: z.string().uuid(),
  verificationStatus: z.enum(["verified", "rejected"] as [
    Extract<(typeof VENDOR_DOCUMENT_STATUSES)[number], "verified" | "rejected">,
    ...Extract<(typeof VENDOR_DOCUMENT_STATUSES)[number], "verified" | "rejected">[],
  ]),
  reviewNotes: z.string().trim().max(1000).optional().nullable(),
});

export type ReviewVendorDocumentInput = z.infer<typeof reviewVendorDocumentSchema>;
