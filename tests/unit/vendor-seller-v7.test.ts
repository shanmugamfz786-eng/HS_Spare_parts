import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  sellerListings,
  SELLER_LISTING_MODERATION_STATUSES,
} from "@/lib/db/schema/marketplace";
import {
  submitSellerListingSchema,
  moderateSellerListingSchema,
} from "@/features/vendors/seller-listing-schemas";
import {
  listSellerOwnListings,
  submitSellerListing,
  toggleSellerListingActive,
  listAdminSellerListings,
  moderateSellerListing,
} from "@/features/vendors/seller-listing-service";
import { VendorAuthenticationError } from "@/features/vendors/auth";
import { PERMISSIONS, ROLES } from "@/lib/auth/rbac";
import type { SafeUser } from "@/features/auth/service";

const customerUser: SafeUser = {
  id: "u-cust",
  email: "cust@example.com",
  name: "Customer",
  phone: null,
  status: "active",
  roles: [ROLES.CUSTOMER],
  permissions: [PERMISSIONS.STORE_BROWSE],
  createdAt: new Date(),
};

describe("Phase V7: Marketplace Seller Management", () => {
  it("exports seller_listings table and moderation statuses", () => {
    expect(getTableName(sellerListings)).toBe("seller_listings");
    expect(SELLER_LISTING_MODERATION_STATUSES).toEqual([
      "pending_review",
      "approved",
      "rejected",
    ]);
  });

  it("validates seller listing price (> 0) and non-negative quantity", () => {
    const valid = submitSellerListingSchema.parse({
      vendorId: "11111111-1111-4111-8111-111111111111",
      productId: "22222222-2222-4222-8222-222222222222",
      condition: "new",
      listingPriceMinor: 250000,
      availableQuantity: 10,
    });
    expect(valid.listingPriceMinor).toBe(250000);

    expect(() =>
      submitSellerListingSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        productId: "22222222-2222-4222-8222-222222222222",
        listingPriceMinor: 0,
        availableQuantity: 10,
      })
    ).toThrow();

    expect(() =>
      submitSellerListingSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        productId: "22222222-2222-4222-8222-222222222222",
        listingPriceMinor: 1000,
        availableQuantity: -1,
      })
    ).toThrow();

    const mod = moderateSellerListingSchema.parse({
      listingId: "33333333-3333-4333-8333-333333333333",
      decision: "approved",
    });
    expect(mod.decision).toBe("approved");
  });

  it("enforces seller and admin authorization boundaries", async () => {
    await expect(
      listSellerOwnListings("11111111-1111-4111-8111-111111111111", null)
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(
      submitSellerListing(
        {
          vendorId: "11111111-1111-4111-8111-111111111111",
          productId: "22222222-2222-4222-8222-222222222222",
          condition: "new",
          listingPriceMinor: 150000,
          availableQuantity: 5,
        },
        null
      )
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(
      toggleSellerListingActive(
        {
          vendorId: "11111111-1111-4111-8111-111111111111",
          listingId: "33333333-3333-4333-8333-333333333333",
          isActive: true,
        },
        null
      )
    ).rejects.toThrow(VendorAuthenticationError);

    await expect(listAdminSellerListings("all", customerUser)).rejects.toThrow();
    await expect(
      moderateSellerListing(
        {
          listingId: "33333333-3333-4333-8333-333333333333",
          decision: "approved",
        },
        customerUser
      )
    ).rejects.toThrow();
  });
});
