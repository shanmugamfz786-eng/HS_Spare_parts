import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  vendorDocuments,
  VENDOR_DOCUMENT_TYPES,
  VENDOR_DOCUMENT_STATUSES,
} from "@/lib/db/schema/vendors";
import {
  isValidVendorDocumentAssetPublicId,
  CLOUDINARY_FOLDERS,
} from "@/lib/cloudinary-shared";
import {
  isValidVendorStatusTransition,
  generateVendorCode,
  slugifyVendorName,
  createVendorInputSchema,
  vendorDocumentInputSchema,
} from "@/features/vendors/schemas";
import {
  listAdminVendors,
  createAdminVendor,
  addAdminVendorDocument,
} from "@/features/vendors/admin-service";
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

const adminUser: SafeUser = {
  id: "u-admin",
  email: "admin@example.com",
  name: "Admin",
  phone: null,
  status: "active",
  roles: [ROLES.ADMINISTRATOR],
  permissions: [PERMISSIONS.ADMIN_ACCESS],
  createdAt: new Date(),
};

describe("Phase V2: Vendor Registration & Admin Management", () => {
  describe("Vendor Documents Schema & Private Storage", () => {
    it("exports vendor_documents table and constants", () => {
      expect(getTableName(vendorDocuments)).toBe("vendor_documents");
      expect(VENDOR_DOCUMENT_TYPES).toContain("gst_certificate");
      expect(VENDOR_DOCUMENT_STATUSES).toEqual(["pending", "verified", "rejected"]);
    });

    it("restricts vendor documents to private folder and blocks public folders or traversal", () => {
      expect(
        isValidVendorDocumentAssetPublicId(`${CLOUDINARY_FOLDERS.vendorDocuments}/v1/gst.pdf`)
      ).toBe(true);
      expect(
        isValidVendorDocumentAssetPublicId(`${CLOUDINARY_FOLDERS.products}/public.jpg`)
      ).toBe(false);
      expect(
        isValidVendorDocumentAssetPublicId(`${CLOUDINARY_FOLDERS.vendorDocuments}/../secret.pdf`)
      ).toBe(false);
    });
  });

  describe("Status Transitions & Identifiers", () => {
    it("validates allowed vendor lifecycle transitions", () => {
      expect(isValidVendorStatusTransition("pending_review", "active")).toBe(true);
      expect(isValidVendorStatusTransition("pending_review", "rejected")).toBe(true);
      expect(isValidVendorStatusTransition("active", "suspended")).toBe(true);
      expect(isValidVendorStatusTransition("suspended", "active")).toBe(true);
      expect(isValidVendorStatusTransition("rejected", "pending_review")).toBe(true);

      // Disallowed transitions
      expect(isValidVendorStatusTransition("active", "active")).toBe(false);
      expect(isValidVendorStatusTransition("pending_review", "suspended")).toBe(false);
      expect(isValidVendorStatusTransition("rejected", "suspended")).toBe(false);
    });

    it("generates clean slugs and vendor codes", () => {
      expect(slugifyVendorName("Sri Murugan Auto Spares Pvt. Ltd.")).toBe(
        "sri-murugan-auto-spares-pvt-ltd"
      );
      expect(generateVendorCode("Alpha Motors", "9a12bc")).toBe("VND-ALPH-9A12");
    });

    it("validates create vendor and document schemas", () => {
      const parsed = createVendorInputSchema.parse({
        businessName: "Kaveri Auto Parts",
        businessEmail: "sales@kaveri.in",
        capabilities: ["supplier", "marketplace_seller"],
      });
      expect(parsed.capabilities).toEqual(["supplier", "marketplace_seller"]);

      expect(() =>
        createVendorInputSchema.parse({
          businessName: "Kaveri",
          businessEmail: "sales@kaveri.in",
          capabilities: [],
        })
      ).toThrow();

      const docParsed = vendorDocumentInputSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        documentType: "gst_certificate",
        documentLabel: "GST Certificate",
        storageKey: "hs-spare-parts/vendor-documents-private/gst-123",
      });
      expect(docParsed.documentType).toBe("gst_certificate");
    });
  });

  describe("Authorization Enforcement", () => {
    it("blocks unauthorized users from listing, creating, or uploading vendor documents", async () => {
      await expect(listAdminVendors({}, customerUser)).rejects.toThrow();
      await expect(listAdminVendors({}, null)).rejects.toThrow();

      await expect(
        createAdminVendor(
          {
            businessName: "Test Vendor",
            businessEmail: "test@vendor.com",
            capabilities: ["supplier"],
          },
          customerUser
        )
      ).rejects.toThrow();

      await expect(
        addAdminVendorDocument(
          {
            vendorId: "11111111-1111-4111-8111-111111111111",
            documentType: "gst_certificate",
            documentLabel: "GST",
            storageKey: "hs-spare-parts/products/public-wrong-folder",
          },
          adminUser
        )
      ).rejects.toThrow(/INVALID_STORAGE_KEY/);
    });
  });
});
