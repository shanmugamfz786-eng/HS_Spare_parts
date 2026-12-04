import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  vendorProducts,
  vendorProductRequests,
  PRODUCT_OWNERSHIP_MODELS,
  VENDOR_PRODUCT_CONDITIONS,
  VENDOR_PRODUCT_APPROVAL_STATUSES,
} from "@/lib/db/schema/vendor-products";
import {
  adminCreateVendorProductSchema,
  vendorSubmitAssociationRequestSchema,
  vendorSubmitNewProductRequestSchema,
  vendorSubmitChangeRequestSchema,
} from "@/features/vendors/product-schemas";
import {
  listAdminVendorProducts,
  createAdminVendorProductMapping,
  listVendorOwnProducts,
  submitVendorAssociationRequest,
} from "@/features/vendors/product-service";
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

describe("Phase V4: Supplier & Product Management", () => {
  describe("Schema & Ownership/Condition Models", () => {
    it("exports vendor_products and vendor_product_requests tables", () => {
      expect(getTableName(vendorProducts)).toBe("vendor_products");
      expect(getTableName(vendorProductRequests)).toBe("vendor_product_requests");
      expect(PRODUCT_OWNERSHIP_MODELS).toEqual(["hs_owned", "vendor_owned"]);
      expect(VENDOR_PRODUCT_CONDITIONS).toEqual(["new", "used"]);
      expect(VENDOR_PRODUCT_APPROVAL_STATUSES).toEqual([
        "pending_review",
        "approved",
        "rejected",
      ]);
    });
  });

  describe("Validation & Negative Quantity Guards", () => {
    it("supports both hs_owned and vendor_owned and rejects negative price or stock", () => {
      const hsOwned = adminCreateVendorProductSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        productId: "22222222-2222-4222-8222-222222222222",
        ownershipModel: "hs_owned",
        condition: "used",
        vendorPriceMinor: 150000,
        vendorStockQuantity: 4,
      });
      expect(hsOwned.ownershipModel).toBe("hs_owned");
      expect(hsOwned.condition).toBe("used");

      // Negative stock rejected
      expect(() =>
        adminCreateVendorProductSchema.parse({
          vendorId: "11111111-1111-4111-8111-111111111111",
          productId: "22222222-2222-4222-8222-222222222222",
          vendorStockQuantity: -1,
        })
      ).toThrow();

      // Negative price rejected
      expect(() =>
        vendorSubmitAssociationRequestSchema.parse({
          vendorId: "11111111-1111-4111-8111-111111111111",
          targetProductId: "22222222-2222-4222-8222-222222222222",
          proposedPriceMinor: -50,
        })
      ).toThrow();
    });

    it("validates new product and controlled change request schemas", () => {
      const newReq = vendorSubmitNewProductRequestSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        productName: "Bosch Front Brake Pad Set",
        brandName: "Bosch",
        categoryName: "Brakes",
        ownershipModel: "vendor_owned",
        condition: "new",
        proposedPriceMinor: 120000,
        proposedStockQuantity: 10,
      });
      expect(newReq.ownershipModel).toBe("vendor_owned");

      const changeReq = vendorSubmitChangeRequestSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        vendorProductId: "33333333-3333-4333-8333-333333333333",
        proposedPriceMinor: 115000,
        proposedStockQuantity: 8,
      });
      expect(changeReq.proposedStockQuantity).toBe(8);
    });
  });

  describe("Authorization Enforcement", () => {
    it("blocks unauthorized users from admin and vendor product operations", async () => {
      await expect(listAdminVendorProducts({}, customerUser)).rejects.toThrow();
      await expect(
        createAdminVendorProductMapping(
          {
            vendorId: "11111111-1111-4111-8111-111111111111",
            productId: "22222222-2222-4222-8222-222222222222",
            ownershipModel: "hs_owned",
            condition: "new",
            vendorStockQuantity: 5,
            autoApprove: true,
          },
          customerUser
        )
      ).rejects.toThrow();

      await expect(
        listVendorOwnProducts("11111111-1111-4111-8111-111111111111", null)
      ).rejects.toThrow(VendorAuthenticationError);

      await expect(
        submitVendorAssociationRequest(
          {
            vendorId: "11111111-1111-4111-8111-111111111111",
            targetProductId: "22222222-2222-4222-8222-222222222222",
            ownershipModel: "vendor_owned",
            condition: "new",
            proposedStockQuantity: 5,
          },
          null
        )
      ).rejects.toThrow(VendorAuthenticationError);
    });
  });
});
