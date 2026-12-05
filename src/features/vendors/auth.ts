import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  vendors,
  vendorCapabilities,
  vendorUsers,
  type VendorCapability,
  type VendorCapabilityStatus,
  type VendorStatus,
  type VendorUserRole,
  type VendorUserStatus,
} from "@/lib/db/schema/vendors";
import {
  AuthenticationError,
  AuthorizationError,
  PERMISSIONS,
  ROLES,
  hasPermission,
  hasRole,
} from "@/lib/auth/rbac";
import {
  getCurrentUser,
  type SafeUser,
} from "@/features/auth/service";
import { getInMemoryVendorById } from "@/server/catalogue/demo-state";
import {
  getPermissionsForVendorRole,
  hasActiveVendorCapability,
  hasVendorPermission,
  isVendorAccountActive,
  isVendorMembershipActive,
  type VendorPermissionKey,
} from "@/lib/auth/vendor-rbac";

export class VendorAuthenticationError extends AuthenticationError {
  constructor(message = "Vendor authentication required") {
    super(message);
    this.name = "VendorAuthenticationError";
  }
}

export class VendorAuthorizationError extends AuthorizationError {
  constructor(message = "Vendor access denied") {
    super(message);
    this.name = "VendorAuthorizationError";
  }
}

export interface VendorContext {
  userId: string;
  vendorId: string;
  vendorStatus: VendorStatus;
  businessName: string;
  membershipRole: VendorUserRole;
  membershipStatus: VendorUserStatus;
  capabilities: Array<{
    capability: VendorCapability;
    status: VendorCapabilityStatus;
  }>;
  permissions: VendorPermissionKey[];
}

export interface VendorAccessStore {
  findVendorMembership(
    userId: string,
    vendorId: string
  ): Promise<{
    vendor: { id: string; status: VendorStatus; businessName: string } | null;
    membership: { role: VendorUserRole; status: VendorUserStatus } | null;
    capabilities: Array<{ capability: VendorCapability; status: VendorCapabilityStatus }>;
  }>;
}

const defaultDrizzleVendorAccessStore: VendorAccessStore = {
  async findVendorMembership(userId: string, vendorId: string) {
    if (vendorId.startsWith("demo-vendor-")) {
      const mem = getInMemoryVendorById(vendorId);
      if (!mem) {
        return { vendor: null, membership: null, capabilities: [] };
      }
      return {
        vendor: {
          id: mem.id,
          status: mem.status as VendorStatus,
          businessName: mem.businessName,
        },
        membership: {
          role: "owner" as VendorUserRole,
          status: "active" as VendorUserStatus,
        },
        capabilities: mem.capabilities.map((c) => ({
          capability: c.capability as VendorCapability,
          status: c.status as VendorCapabilityStatus,
        })),
      };
    }

    const db = getDb();
    if (!db) {
      throw new Error("DATABASE_UNAVAILABLE: Database connection is not configured.");
    }

    const [vendorRow] = await db
      .select({
        id: vendors.id,
        status: vendors.status,
        businessName: vendors.businessName,
      })
      .from(vendors)
      .where(eq(vendors.id, vendorId))
      .limit(1);

    if (!vendorRow) {
      return { vendor: null, membership: null, capabilities: [] };
    }

    const [membershipRow] = await db
      .select({
        role: vendorUsers.role,
        status: vendorUsers.status,
      })
      .from(vendorUsers)
      .where(and(eq(vendorUsers.vendorId, vendorId), eq(vendorUsers.userId, userId)))
      .limit(1);

    const capRows = await db
      .select({
        capability: vendorCapabilities.capability,
        status: vendorCapabilities.status,
      })
      .from(vendorCapabilities)
      .where(eq(vendorCapabilities.vendorId, vendorId));

    return {
      vendor: {
        id: vendorRow.id,
        status: vendorRow.status as VendorStatus,
        businessName: vendorRow.businessName,
      },
      membership: membershipRow
        ? {
            role: membershipRow.role as VendorUserRole,
            status: membershipRow.status as VendorUserStatus,
          }
        : null,
      capabilities: capRows.map((c) => ({
        capability: c.capability as VendorCapability,
        status: c.status as VendorCapabilityStatus,
      })),
    };
  },
};

export interface AssertVendorAccessOptions {
  vendorId: string;
  userId?: string | null;
  requiredPermission?: VendorPermissionKey;
  requiredCapability?: VendorCapability;
  store?: VendorAccessStore;
}

/**
 * Enforces strict server-side vendor-scoped authorization and cross-vendor isolation.
 * - Never falls back to DEV_ADMIN_USER.
 * - Verifies user belongs to the target vendorId with an active membership.
 * - Verifies the vendor organization itself is active.
 * - Verifies required capability (supplier / marketplace_seller) and vendor role permission.
 */
export async function assertVendorAccess(
  options: AssertVendorAccessOptions
): Promise<VendorContext> {
  let resolvedUserId = options.userId;
  if (resolvedUserId === undefined) {
    const user = await getCurrentUser();
    resolvedUserId = user?.id ?? null;
  }

  if (!resolvedUserId) {
    throw new VendorAuthenticationError("Authentication required to access vendor resources.");
  }

  if (!options.vendorId) {
    throw new VendorAuthorizationError("Target vendor identifier is required.");
  }

  const store = options.store ?? defaultDrizzleVendorAccessStore;
  const { vendor, membership, capabilities } = await store.findVendorMembership(
    resolvedUserId,
    options.vendorId
  );

  // Cross-vendor isolation: if membership does not exist for this vendorId, deny immediately
  if (!vendor || !membership) {
    throw new VendorAuthorizationError(
      "Access denied: you do not have an active membership for this vendor organization."
    );
  }

  if (!isVendorMembershipActive(membership.status)) {
    throw new VendorAuthorizationError(
      `Access denied: your vendor membership status is '${membership.status}'.`
    );
  }

  if (!isVendorAccountActive(vendor.status)) {
    throw new VendorAuthorizationError(
      `Access denied: vendor organization status is '${vendor.status}'.`
    );
  }

  if (
    options.requiredCapability &&
    !hasActiveVendorCapability(capabilities, options.requiredCapability)
  ) {
    throw new VendorAuthorizationError(
      `Access denied: vendor lacks active '${options.requiredCapability}' capability.`
    );
  }

  if (
    options.requiredPermission &&
    !hasVendorPermission(membership.role, options.requiredPermission)
  ) {
    throw new VendorAuthorizationError(
      `Access denied: vendor role '${membership.role}' lacks permission '${options.requiredPermission}'.`
    );
  }

  return {
    userId: resolvedUserId,
    vendorId: vendor.id,
    vendorStatus: vendor.status,
    businessName: vendor.businessName,
    membershipRole: membership.role,
    membershipStatus: membership.status,
    capabilities,
    permissions: getPermissionsForVendorRole(membership.role),
  };
}

/**
 * Ensures only authorized HS Spare Parts administrators can perform admin-side vendor operations.
 * Vendor users without admin roles are strictly rejected.
 */
export function assertAdminVendorManagementAccess(user: SafeUser | null): SafeUser {
  if (!user) {
    throw new AuthenticationError("Authentication required for administrative vendor management.");
  }

  if (user.roles.includes(ROLES.CUSTOMER) && user.roles.length === 1) {
    throw new AuthorizationError("Access denied: customer accounts cannot access admin vendor APIs.");
  }

  const allowed =
    hasRole(user.roles, [ROLES.SUPER_ADMINISTRATOR, ROLES.ADMINISTRATOR]) &&
    hasPermission(user.permissions, PERMISSIONS.ADMIN_ACCESS);

  if (!allowed) {
    throw new AuthorizationError("Access denied: administrator privileges required.");
  }

  return user;
}
