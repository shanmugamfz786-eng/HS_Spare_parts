import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  vendors,
  vendorCapabilities,
  vendorUsers,
  vendorAddresses,
  vendorAuditLogs,
  VENDOR_STATUSES,
  VENDOR_CAPABILITIES,
  VENDOR_USER_ROLES,
  VENDOR_USER_STATUSES,
} from "@/lib/db/schema/vendors";
import {
  VENDOR_PERMISSIONS,
  getPermissionsForVendorRole,
  hasVendorPermission,
  hasActiveVendorCapability,
} from "@/lib/auth/vendor-rbac";
import { PERMISSIONS, ROLES } from "@/lib/auth/rbac";
import {
  assertVendorAccess,
  assertAdminVendorManagementAccess,
  VendorAuthenticationError,
  VendorAuthorizationError,
  type VendorAccessStore,
} from "@/features/vendors/auth";
import { sanitizeVendorAuditMetadata } from "@/features/vendors/audit";
import type { SafeUser } from "@/features/auth/service";

function makeMockStore(
  records: Record<
    string,
    {
      vendor: { id: string; status: "pending_review" | "active" | "suspended" | "rejected" | "inactive"; businessName: string };
      memberships: Record<string, { role: "owner" | "manager" | "staff"; status: "invited" | "active" | "suspended" | "removed" }>;
      capabilities: Array<{ capability: "supplier" | "marketplace_seller"; status: "pending" | "active" | "inactive" }>;
    }
  >
): VendorAccessStore {
  return {
    async findVendorMembership(userId: string, vendorId: string) {
      const rec = records[vendorId];
      if (!rec) {
        return { vendor: null, membership: null, capabilities: [] };
      }
      return {
        vendor: rec.vendor,
        membership: rec.memberships[userId] ?? null,
        capabilities: rec.capabilities,
      };
    },
  };
}

describe("Phase V1: Vendor Architecture & Foundation", () => {
  describe("Schema & Table Conventions", () => {
    it("exports all 5 foundational vendor tables with expected SQL names", () => {
      expect(getTableName(vendors)).toBe("vendors");
      expect(getTableName(vendorCapabilities)).toBe("vendor_capabilities");
      expect(getTableName(vendorUsers)).toBe("vendor_users");
      expect(getTableName(vendorAddresses)).toBe("vendor_addresses");
      expect(getTableName(vendorAuditLogs)).toBe("vendor_audit_logs");
    });

    it("defines expected vendor statuses, capabilities, and membership roles", () => {
      expect(VENDOR_STATUSES).toEqual([
        "pending_review",
        "active",
        "suspended",
        "rejected",
        "inactive",
      ]);
      expect(VENDOR_CAPABILITIES).toEqual(["supplier", "marketplace_seller"]);
      expect(VENDOR_USER_ROLES).toEqual(["owner", "manager", "staff"]);
      expect(VENDOR_USER_STATUSES).toEqual(["invited", "active", "suspended", "removed"]);
    });
  });

  describe("Vendor RBAC & Admin Separation", () => {
    it("keeps vendor permissions completely disjoint from admin permissions", () => {
      const adminPermValues = new Set<string>(Object.values(PERMISSIONS));
      const vendorPermValues = Object.values(VENDOR_PERMISSIONS);

      for (const vp of vendorPermValues) {
        expect(adminPermValues.has(vp)).toBe(false);
      }
    });

    it("enforces role hierarchy between owner, manager, and staff", () => {
      expect(hasVendorPermission("owner", VENDOR_PERMISSIONS.TEAM_MANAGE)).toBe(true);
      expect(hasVendorPermission("manager", VENDOR_PERMISSIONS.TEAM_MANAGE)).toBe(false);
      expect(hasVendorPermission("manager", VENDOR_PERMISSIONS.PRODUCTS_WRITE)).toBe(true);
      expect(hasVendorPermission("staff", VENDOR_PERMISSIONS.PRODUCTS_WRITE)).toBe(false);
      expect(hasVendorPermission("staff", VENDOR_PERMISSIONS.PRODUCTS_READ)).toBe(true);
      expect(getPermissionsForVendorRole("owner").length).toBeGreaterThan(
        getPermissionsForVendorRole("staff").length
      );
    });

    it("blocks customer and non-admin users from admin vendor management APIs", () => {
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

      expect(() => assertAdminVendorManagementAccess(null)).toThrow();
      expect(() => assertAdminVendorManagementAccess(customerUser)).toThrow();
      expect(assertAdminVendorManagementAccess(adminUser).id).toBe("u-admin");
    });
  });

  describe("Cross-Vendor Isolation & Capability Guards", () => {
    const store = makeMockStore({
      "vendor-a": {
        vendor: { id: "vendor-a", status: "active", businessName: "Alpha Auto Spares" },
        memberships: {
          "user-a": { role: "owner", status: "active" },
          "user-a-suspended": { role: "staff", status: "suspended" },
        },
        capabilities: [
          { capability: "supplier", status: "active" },
          { capability: "marketplace_seller", status: "inactive" },
        ],
      },
      "vendor-b": {
        vendor: { id: "vendor-b", status: "active", businessName: "Beta Motors" },
        memberships: {
          "user-b": { role: "manager", status: "active" },
        },
        capabilities: [
          { capability: "supplier", status: "active" },
          { capability: "marketplace_seller", status: "active" },
        ],
      },
      "vendor-suspended": {
        vendor: { id: "vendor-suspended", status: "suspended", businessName: "Suspended Co" },
        memberships: {
          "user-s": { role: "owner", status: "active" },
        },
        capabilities: [{ capability: "supplier", status: "active" }],
      },
    });

    it("rejects unauthenticated access", async () => {
      await expect(
        assertVendorAccess({ vendorId: "vendor-a", userId: null, store })
      ).rejects.toThrow(VendorAuthenticationError);
    });

    it("prevents Vendor A user from accessing Vendor B records (cross-vendor isolation)", async () => {
      await expect(
        assertVendorAccess({ vendorId: "vendor-b", userId: "user-a", store })
      ).rejects.toThrow(VendorAuthorizationError);

      await expect(
        assertVendorAccess({ vendorId: "vendor-a", userId: "user-b", store })
      ).rejects.toThrow(VendorAuthorizationError);
    });

    it("denies access when vendor organization or user membership is inactive/suspended", async () => {
      await expect(
        assertVendorAccess({ vendorId: "vendor-a", userId: "user-a-suspended", store })
      ).rejects.toThrow(VendorAuthorizationError);

      await expect(
        assertVendorAccess({ vendorId: "vendor-suspended", userId: "user-s", store })
      ).rejects.toThrow(VendorAuthorizationError);
    });

    it("enforces independent supplier and marketplace_seller capabilities", async () => {
      // Vendor A has supplier active, marketplace_seller inactive
      const supplierCtx = await assertVendorAccess({
        vendorId: "vendor-a",
        userId: "user-a",
        requiredCapability: "supplier",
        requiredPermission: VENDOR_PERMISSIONS.PO_READ,
        store,
      });
      expect(supplierCtx.vendorId).toBe("vendor-a");

      await expect(
        assertVendorAccess({
          vendorId: "vendor-a",
          userId: "user-a",
          requiredCapability: "marketplace_seller",
          store,
        })
      ).rejects.toThrow(VendorAuthorizationError);

      // Vendor B has both capabilities active
      const sellerCtx = await assertVendorAccess({
        vendorId: "vendor-b",
        userId: "user-b",
        requiredCapability: "marketplace_seller",
        requiredPermission: VENDOR_PERMISSIONS.LISTINGS_WRITE,
        store,
      });
      expect(sellerCtx.vendorId).toBe("vendor-b");
      expect(hasActiveVendorCapability(sellerCtx.capabilities, "supplier")).toBe(true);
      expect(hasActiveVendorCapability(sellerCtx.capabilities, "marketplace_seller")).toBe(true);
    });
  });

  describe("Audit Log Redaction", () => {
    it("redacts secrets, tokens, banking details, and private document URLs", () => {
      const sanitized = sanitizeVendorAuditMetadata({
        businessName: "Alpha Spares",
        password: "secret-password",
        token: "jwt-123",
        bankAccount: "1234567890",
        ifscCode: "HDFC0001234",
        nested: {
          documentUrl: "https://private/doc.pdf",
          status: "active",
        },
      });

      expect(sanitized.businessName).toBe("Alpha Spares");
      expect(sanitized.password).toBe("[REDACTED]");
      expect(sanitized.token).toBe("[REDACTED]");
      expect(sanitized.bankAccount).toBe("[REDACTED]");
      expect(sanitized.ifscCode).toBe("[REDACTED]");
      expect((sanitized.nested as Record<string, unknown>).documentUrl).toBe("[REDACTED]");
      expect((sanitized.nested as Record<string, unknown>).status).toBe("active");
    });
  });
});
