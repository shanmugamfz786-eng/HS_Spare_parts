import { z } from "zod";
import { VENDOR_PRODUCT_CONDITIONS } from "@/lib/db/schema/vendor-products";

export const submitSellerListingSchema = z.object({
  vendorId: z.string().uuid(),
  productId: z.string().uuid(),
  sellerSku: z.string().trim().max(100).optional().nullable(),
  condition: z.enum(VENDOR_PRODUCT_CONDITIONS).default("new"),
  conditionGrade: z.string().trim().max(16).optional().nullable(),
  conditionNotes: z.string().trim().max(1000).optional().nullable(),
  listingPriceMinor: z.number().int().min(1, "Listing price must be greater than zero"),
  availableQuantity: z.number().int().min(0, "Quantity cannot be negative").default(0),
});

export type SubmitSellerListingInput = z.infer<typeof submitSellerListingSchema>;

export const moderateSellerListingSchema = z.object({
  listingId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reviewNotes: z.string().trim().max(1000).optional().nullable(),
});

export type ModerateSellerListingInput = z.infer<typeof moderateSellerListingSchema>;

export const toggleSellerListingActiveSchema = z.object({
  vendorId: z.string().uuid(),
  listingId: z.string().uuid(),
  isActive: z.boolean(),
});

export type ToggleSellerListingActiveInput = z.infer<typeof toggleSellerListingActiveSchema>;
