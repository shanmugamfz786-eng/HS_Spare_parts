import "server-only";
import type {
  VendorCapability,
  VendorCapabilityStatus,
  VendorStatus,
  VendorUserRole,
  VendorUserStatus,
} from "@/lib/db/schema/vendors";

/**
 * Vendor-scoped permissions, strictly separate from Admin RBAC (PERMISSIONS).
 * Granting a user a vendor membership NEVER grants admin or storefront-wide privileges.
 */
export const VENDOR_PERMISSIONS = {
  PROFILE_READ: "vendor:profile:read",
  PROFILE_WRITE: "vendor:profile:write",
  ADDRESSES_MANAGE: "vendor:addresses:manage",
  TEAM_MANAGE: "vendor:team:manage",
  PRODUCTS_READ: "vendor:products:read",
  PRODUCTS_WRITE: "vendor:products:write",
  PO_READ: "vendor:po:read",
  PO_ACKNOWLEDGE: "vendor:po:acknowledge",
  LISTINGS_READ: "vendor:listings:read",
  LISTINGS_WRITE: "vendor:listings:write",
  ORDERS_READ: "vendor:orders:read",
  ORDERS_FULFILL: "vendor:orders:fulfill",
  FINANCE_READ: "vendor:finance:read",
} as const;

export type VendorPermissionKey = (typeof VENDOR_PERMISSIONS)[keyof typeof VENDOR_PERMISSIONS];

export const DEFAULT_VENDOR_ROLE_PERMISSIONS: Record<VendorUserRole, VendorPermissionKey[]> = {
  owner: Object.values(VENDOR_PERMISSIONS) as VendorPermissionKey[],
  manager: [
    VENDOR_PERMISSIONS.PROFILE_READ,
    VENDOR_PERMISSIONS.PROFILE_WRITE,
    VENDOR_PERMISSIONS.ADDRESSES_MANAGE,
    VENDOR_PERMISSIONS.PRODUCTS_READ,
    VENDOR_PERMISSIONS.PRODUCTS_WRITE,
    VENDOR_PERMISSIONS.PO_READ,
    VENDOR_PERMISSIONS.PO_ACKNOWLEDGE,
    VENDOR_PERMISSIONS.LISTINGS_READ,
    VENDOR_PERMISSIONS.LISTINGS_WRITE,
    VENDOR_PERMISSIONS.ORDERS_READ,
    VENDOR_PERMISSIONS.ORDERS_FULFILL,
    VENDOR_PERMISSIONS.FINANCE_READ,
  ],
  staff: [
    VENDOR_PERMISSIONS.PROFILE_READ,
    VENDOR_PERMISSIONS.PRODUCTS_READ,
    VENDOR_PERMISSIONS.PO_READ,
    VENDOR_PERMISSIONS.LISTINGS_READ,
    VENDOR_PERMISSIONS.ORDERS_READ,
    VENDOR_PERMISSIONS.ORDERS_FULFILL,
  ],
};

export function getPermissionsForVendorRole(role: VendorUserRole): VendorPermissionKey[] {
  return DEFAULT_VENDOR_ROLE_PERMISSIONS[role] ?? [];
}

export function hasVendorPermission(
  role: VendorUserRole,
  requiredPermission: VendorPermissionKey
): boolean {
  const perms = getPermissionsForVendorRole(role);
  return perms.includes(requiredPermission);
}

export function isVendorAccountActive(status: VendorStatus | string): boolean {
  return status === "active";
}

export function isVendorMembershipActive(status: VendorUserStatus | string): boolean {
  return status === "active";
}

export function hasActiveVendorCapability(
  capabilities: Array<{ capability: VendorCapability | string; status: VendorCapabilityStatus | string }>,
  requiredCapability: VendorCapability
): boolean {
  return capabilities.some(
    (c) => c.capability === requiredCapability && c.status === "active"
  );
}
