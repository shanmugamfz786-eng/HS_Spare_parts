import { describe, it, expect } from "vitest";
import {
  vendorRegisterSchema,
  vendorLoginSchema,
  vendorProfileUpdateSchema,
  updateVendorOwnProfile,
} from "@/features/vendors/portal-service";
import { VendorAuthenticationError } from "@/features/vendors/auth";

describe("Phase V3: Separate Vendor Portal & Authentication", () => {
  describe("Vendor Auth & Profile Schemas", () => {
    it("validates strong password and capabilities on vendor registration", () => {
      const valid = vendorRegisterSchema.parse({
        businessName: "Sri Murugan Auto Spares",
        contactPerson: "Karthik",
        email: "karthik@spares.in",
        phone: "+91 9876543210",
        password: "Strong@Password1",
        capabilities: ["supplier"],
      });
      expect(valid.businessName).toBe("Sri Murugan Auto Spares");

      // Weak password rejected
      expect(() =>
        vendorRegisterSchema.parse({
          businessName: "Sri Murugan Auto Spares",
          contactPerson: "Karthik",
          email: "karthik@spares.in",
          phone: "+91 9876543210",
          password: "weak",
          capabilities: ["supplier"],
        })
      ).toThrow();

      // Empty capabilities rejected
      expect(() =>
        vendorRegisterSchema.parse({
          businessName: "Sri Murugan Auto Spares",
          contactPerson: "Karthik",
          email: "karthik@spares.in",
          phone: "+91 9876543210",
          password: "Strong@Password1",
          capabilities: [],
        })
      ).toThrow();
    });

    it("validates vendor login and profile update schemas", () => {
      const login = vendorLoginSchema.parse({
        email: "vendor@example.com",
        password: "any-non-empty-password",
      });
      expect(login.email).toBe("vendor@example.com");

      const profile = vendorProfileUpdateSchema.parse({
        vendorId: "11111111-1111-4111-8111-111111111111",
        contactPerson: "Arun Kumar",
        businessPhone: "+91 9876543210",
        taxIdentifier: "33AABCU9603R1ZM",
      });
      expect(profile.vendorId).toBe("11111111-1111-4111-8111-111111111111");

      // Invalid UUID rejected
      expect(() =>
        vendorProfileUpdateSchema.parse({
          vendorId: "not-a-uuid",
          contactPerson: "Arun Kumar",
          businessPhone: "+91 9876543210",
        })
      ).toThrow();
    });
  });

  describe("Fail-Closed Portal Guards", () => {
    it("rejects unauthenticated profile update attempts", async () => {
      await expect(
        updateVendorOwnProfile(
          {
            vendorId: "11111111-1111-4111-8111-111111111111",
            contactPerson: "Hacker",
            businessPhone: "9999999999",
          },
          null
        )
      ).rejects.toThrow(VendorAuthenticationError);
    });
  });
});
