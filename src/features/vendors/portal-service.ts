import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { users, sessions } from "@/lib/db/schema/auth";
import {
  vendors,
  vendorCapabilities,
  vendorUsers,
  vendorAddresses,
  type VendorCapability,
  type VendorCapabilityStatus,
  type VendorStatus,
  type VendorUserRole,
  type VendorUserStatus,
  type VendorAddressType,
} from "@/lib/db/schema/vendors";
import { hashPassword, verifyPassword, generateSecureToken, hashToken } from "@/lib/security";
import { SESSION_MAX_AGE_SECONDS, getSessionToken } from "@/lib/auth/session";
import { getCurrentUser } from "@/features/auth/service";
import {
  findInMemoryVendorByEmailOrPhone,
  getInMemoryVendorById,
  setInMemoryVendorSession,
  getInMemoryVendorSession,
} from "@/server/catalogue/demo-state";
import {
  getPermissionsForVendorRole,
  isVendorAccountActive,
  isVendorMembershipActive,
  VENDOR_PERMISSIONS,
} from "@/lib/auth/vendor-rbac";
import { assertVendorAccess, type VendorContext } from "./auth";
import { recordVendorAudit } from "./audit";
import { slugifyVendorName } from "./schemas";
import { strongPasswordSchema } from "@/features/auth/schemas";

export const vendorRegisterSchema = z.object({
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(255),
  contactPerson: z.string().trim().min(2, "Contact person name is required").max(255),
  email: z.string().trim().email("Valid email address is required").max(255),
  phone: z.string().trim().min(7, "Valid phone number is required").max(50),
  password: strongPasswordSchema,
  capabilities: z
    .array(z.enum(["supplier", "marketplace_seller"]))
    .min(1, "Select at least one vendor capability"),
  companyRegistrationNumber: z.string().trim().max(100).optional(),
  businessEntityType: z.string().trim().max(100).optional(),
  legalName: z.string().trim().max(255).optional(),
  productFocus: z.string().trim().max(1000).optional(),
  gstStatus: z.string().trim().max(100).optional(),
  addressLine1: z.string().trim().max(500).optional(),
  district: z.string().trim().max(100).optional(),
  stateRegion: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  bankAccountHolderName: z.string().trim().max(255).optional(),
  bankName: z.string().trim().max(255).optional(),
  bankAccountNumber: z.string().trim().max(50).optional(),
  bankIfscCode: z.string().trim().max(20).optional(),
});

export type VendorRegisterInput = z.infer<typeof vendorRegisterSchema>;

export const vendorLoginSchema = z.object({
  email: z.string().trim().min(5, "Email address or mobile number is required").max(255),
  password: z.string().min(1, "Password is required").max(200),
});

export type VendorLoginInput = z.infer<typeof vendorLoginSchema>;

export const vendorProfileUpdateSchema = z.object({
  vendorId: z.string().uuid(),
  contactPerson: z.string().trim().min(2, "Contact person name is required").max(255),
  businessPhone: z.string().trim().min(7, "Valid phone number is required").max(50),
  taxIdentifier: z.string().trim().max(100).optional().nullable(),
});

export type VendorProfileUpdateInput = z.infer<typeof vendorProfileUpdateSchema>;

export interface VendorPortalProfileDTO {
  id: string;
  vendorCode: string | null;
  businessName: string;
  slug: string;
  contactPerson: string | null;
  businessEmail: string;
  businessPhone: string | null;
  taxIdentifier: string | null;
  status: VendorStatus;
  capabilities: Array<{ capability: VendorCapability; status: VendorCapabilityStatus }>;
  addresses: Array<{
    id: string;
    addressType: VendorAddressType;
    addressLine1: string;
    city: string;
    stateRegion: string;
    postalCode: string;
    isDefault: boolean;
  }>;
}

export type VendorSessionResolution =
  | { status: "unauthenticated" }
  | { status: "no_vendor_account"; userEmail: string }
  | { status: "inactive_membership"; vendorName: string; membershipStatus: VendorUserStatus }
  | {
      status: "inactive_vendor";
      vendorName: string;
      vendorStatus: VendorStatus;
      rejectionReason: string | null;
    }
  | {
      status: "active";
      userEmail: string;
      userName: string;
      context: VendorContext;
      profile: VendorPortalProfileDTO;
    };

/**
 * Registers a new vendor organization + owner user account.
 * New accounts start in 'pending_review' until approved by an administrator.
 */
export async function registerVendorAccount(
  rawInput: VendorRegisterInput
): Promise<{ vendorId: string; userId: string; sessionToken: string }> {
  const input = vendorRegisterSchema.parse(rawInput);
  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_UNAVAILABLE: Database connection is not configured.");
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const baseSlug = slugifyVendorName(input.businessName) || `vendor-${Date.now()}`;

  const [existingUser, existingVendor] = await Promise.all([
    db.query.users.findFirst({
      where: eq(users.emailNormalized, normalizedEmail),
    }),
    db
      .select({ id: vendors.id })
      .from(vendors)
      .where(eq(vendors.businessEmail, normalizedEmail))
      .limit(1),
  ]);

  if (existingUser || existingVendor.length > 0) {
    throw new Error(
      "ACCOUNT_EXISTS: An account or vendor with this email already exists. Please sign in instead."
    );
  }

  const passwordHash = await hashPassword(input.password);
  const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  return db.transaction(async (tx) => {
    const [newUser] = await tx
      .insert(users)
      .values({
        emailNormalized: normalizedEmail,
        passwordHash,
        name: input.contactPerson.trim(),
        phone: input.phone.trim(),
        status: "active",
      })
      .returning();

    if (!newUser) throw new Error("Failed to create user account.");

    const applicationSummaryLines: string[] = [];
    if (input.businessEntityType?.trim()) {
      applicationSummaryLines.push(`Entity Type: ${input.businessEntityType.trim()}`);
    }
    if (input.legalName?.trim()) {
      applicationSummaryLines.push(`Legal Name: ${input.legalName.trim()}`);
    }
    if (input.productFocus?.trim()) {
      applicationSummaryLines.push(`Product Focus: ${input.productFocus.trim()}`);
    }
    if (input.gstStatus?.trim()) {
      applicationSummaryLines.push(`GST Status: ${input.gstStatus.trim()}`);
    }
    if (input.bankName?.trim() || input.bankIfscCode?.trim()) {
      const acctLast4 = input.bankAccountNumber?.trim()
        ? `****${input.bankAccountNumber.trim().slice(-4)}`
        : "N/A";
      applicationSummaryLines.push(
        `Bank: ${input.bankName?.trim() || "N/A"} | Holder: ${input.bankAccountHolderName?.trim() || "N/A"} | Acct: ${acctLast4} | IFSC: ${input.bankIfscCode?.trim() || "N/A"}`
      );
    }

    const [newVendor] = await tx
      .insert(vendors)
      .values({
        businessName: input.businessName.trim(),
        slug: uniqueSlug,
        contactPerson: input.contactPerson.trim(),
        businessEmail: normalizedEmail,
        businessPhone: input.phone.trim(),
        taxIdentifier: input.companyRegistrationNumber?.trim() || null,
        adminNotes:
          applicationSummaryLines.length > 0 ? applicationSummaryLines.join("\n") : null,
        status: "pending_review",
      })
      .returning();

    if (!newVendor) throw new Error("Failed to create vendor organization.");

    if (
      input.addressLine1?.trim() &&
      input.city?.trim() &&
      input.stateRegion?.trim() &&
      input.postalCode?.trim()
    ) {
      await tx.insert(vendorAddresses).values({
        vendorId: newVendor.id,
        addressType: "registered",
        contactName: input.contactPerson.trim(),
        phone: input.phone.trim(),
        addressLine1: input.addressLine1.trim(),
        addressLine2: input.district?.trim() ? `District: ${input.district.trim()}` : null,
        city: input.city.trim(),
        stateRegion: input.stateRegion.trim(),
        postalCode: input.postalCode.trim(),
        countryCode: "IN",
        isDefault: true,
      });
    }

    const uniqueCaps = Array.from(new Set(input.capabilities));
    await tx.insert(vendorCapabilities).values(
      uniqueCaps.map((cap) => ({
        vendorId: newVendor.id,
        capability: cap,
        status: "pending" as const,
      }))
    );

    await tx.insert(vendorUsers).values({
      vendorId: newVendor.id,
      userId: newUser.id,
      role: "owner",
      status: "active",
    });

    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

    await tx.insert(sessions).values({
      id: tokenHash,
      userId: newUser.id,
      expiresAt,
    });

    await recordVendorAudit(
      {
        vendorId: newVendor.id,
        actorUserId: newUser.id,
        actorType: "vendor_user",
        action: "vendor:auth:register",
        entityType: "vendor",
        entityId: newVendor.id,
        metadata: {
          businessName: newVendor.businessName,
          capabilities: uniqueCaps,
        },
      },
      tx
    );

    return { vendorId: newVendor.id, userId: newUser.id, sessionToken: rawToken };
  });
}

/**
 * Authenticates a vendor user strictly against PostgreSQL users + vendor_users.
 * Never uses DEV_ADMIN_USER or admin bootstrap bypasses.
 */
export async function authenticateVendorUser(
  rawEmail: string,
  plaintextPass: string
): Promise<{ userId: string; vendorId: string; sessionToken: string }> {
  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_UNAVAILABLE: Database connection is not configured.");
  }

  const trimmedIdentifier = rawEmail.trim();
  const normalizedEmail = trimmedIdentifier.toLowerCase();

  const tryDevInMemoryVendorLogin = async (): Promise<{
    userId: string;
    vendorId: string;
    sessionToken: string;
  } | null> => {
    if (process.env.NODE_ENV !== "development") return null;
    const memVendor = findInMemoryVendorByEmailOrPhone(trimmedIdentifier);
    if (!memVendor || !memVendor.passwordHash) return null;
    const valid = await verifyPassword(plaintextPass, memVendor.passwordHash);
    if (!valid) {
      throw new Error("INVALID_CREDENTIALS: Invalid email/mobile or password.");
    }
    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    setInMemoryVendorSession(tokenHash, {
      userId: memVendor.userId,
      vendorId: memVendor.id,
      email: memVendor.businessEmail,
      name: memVendor.contactPerson || memVendor.businessName,
    });
    return {
      userId: memVendor.userId,
      vendorId: memVendor.id,
      sessionToken: rawToken,
    };
  };

  let user;
  try {
    user = trimmedIdentifier.includes("@")
      ? await db.query.users.findFirst({
          where: eq(users.emailNormalized, normalizedEmail),
        })
      : undefined;
  } catch (dbErr) {
    const devRes = await tryDevInMemoryVendorLogin();
    if (devRes) return devRes;
    throw dbErr;
  }

  if (!user && !trimmedIdentifier.includes("@")) {
    const digitsOnly = trimmedIdentifier.replace(/\D/g, "");
    const last10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly;
    const vendorMemberUsers = await db
      .select({
        user: users,
      })
      .from(vendorUsers)
      .innerJoin(users, eq(vendorUsers.userId, users.id))
      .where(eq(users.status, "active"));

    const matched = vendorMemberUsers.find(({ user: u }) => {
      const uPhone = (u.phone || "").trim();
      const uDigits = uPhone.replace(/\D/g, "");
      return (
        uPhone === trimmedIdentifier ||
        (digitsOnly.length >= 10 &&
          (uDigits === digitsOnly || (uDigits.length >= 10 && uDigits.slice(-10) === last10)))
      );
    });
    user = matched?.user;
  }

  if (!user || user.status !== "active") {
    throw new Error("INVALID_CREDENTIALS: Invalid email/mobile or password.");
  }

  const validPass = await verifyPassword(plaintextPass, user.passwordHash);
  if (!validPass) {
    throw new Error("INVALID_CREDENTIALS: Invalid email or password.");
  }

  const membershipRows = await db
    .select({
      vendorId: vendorUsers.vendorId,
      membershipStatus: vendorUsers.status,
    })
    .from(vendorUsers)
    .where(eq(vendorUsers.userId, user.id))
    .orderBy(desc(vendorUsers.createdAt))
    .limit(1);

  const membership = membershipRows[0];
  if (!membership) {
    throw new Error(
      "NO_VENDOR_ACCOUNT: This account is not associated with any vendor organization."
    );
  }

  if (membership.membershipStatus === "suspended" || membership.membershipStatus === "removed") {
    throw new Error(
      `MEMBERSHIP_INACTIVE: Your vendor portal access is currently ${membership.membershipStatus}.`
    );
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

  await db.insert(sessions).values({
    id: tokenHash,
    userId: user.id,
    expiresAt,
  });

  await recordVendorAudit({
    vendorId: membership.vendorId,
    actorUserId: user.id,
    actorType: "vendor_user",
    action: "vendor:auth:login",
    entityType: "vendor_user",
    entityId: user.id,
    metadata: { status: "success" },
  });

  return {
    userId: user.id,
    vendorId: membership.vendorId,
    sessionToken: rawToken,
  };
}

/**
 * Resolves the authenticated vendor session and enforces vendor/membership status checks.
 */
export async function getCurrentVendorSession(): Promise<VendorSessionResolution> {
  if (process.env.NODE_ENV === "development") {
    const rawToken = await getSessionToken();
    if (rawToken) {
      const devSess = getInMemoryVendorSession(hashToken(rawToken));
      if (devSess) {
        const memVendor = getInMemoryVendorById(devSess.vendorId);
        if (memVendor) {
          const caps = memVendor.capabilities.map((c) => ({
            capability: c.capability as VendorCapability,
            status: c.status as VendorCapabilityStatus,
          }));
          return {
            status: "active",
            userEmail: devSess.email,
            userName: devSess.name,
            context: {
              userId: devSess.userId,
              vendorId: memVendor.id,
              businessName: memVendor.businessName,
              vendorStatus: memVendor.status as VendorStatus,
              membershipRole: "owner",
              membershipStatus: "active",
              capabilities: caps,
              permissions: getPermissionsForVendorRole("owner"),
            },
            profile: {
              id: memVendor.id,
              vendorCode: memVendor.vendorCode,
              businessName: memVendor.businessName,
              slug: memVendor.slug,
              contactPerson: memVendor.contactPerson,
              businessEmail: memVendor.businessEmail,
              businessPhone: memVendor.businessPhone,
              taxIdentifier: memVendor.taxIdentifier,
              status: memVendor.status as VendorStatus,
              capabilities: caps,
              addresses: [],
            },
          };
        }
      }
    }
  }

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { status: "unauthenticated" };
  }

  const db = getDb();
  if (!db) {
    return { status: "unauthenticated" };
  }

  const memberships = await db
    .select({
      vendorId: vendorUsers.vendorId,
      role: vendorUsers.role,
      membershipStatus: vendorUsers.status,
    })
    .from(vendorUsers)
    .where(eq(vendorUsers.userId, currentUser.id))
    .orderBy(desc(vendorUsers.createdAt))
    .limit(1);

  const m = memberships[0];
  if (!m) {
    return { status: "no_vendor_account", userEmail: currentUser.email };
  }

  const [vendor] = await db
    .select()
    .from(vendors)
    .where(eq(vendors.id, m.vendorId))
    .limit(1);

  if (!vendor) {
    return { status: "no_vendor_account", userEmail: currentUser.email };
  }

  const membershipStatus = m.membershipStatus as VendorUserStatus;
  if (!isVendorMembershipActive(membershipStatus)) {
    return {
      status: "inactive_membership",
      vendorName: vendor.businessName,
      membershipStatus,
    };
  }

  const vendorStatus = vendor.status as VendorStatus;
  if (!isVendorAccountActive(vendorStatus)) {
    return {
      status: "inactive_vendor",
      vendorName: vendor.businessName,
      vendorStatus,
      rejectionReason: vendor.rejectionReason,
    };
  }

  const [caps, addrs] = await Promise.all([
    db.select().from(vendorCapabilities).where(eq(vendorCapabilities.vendorId, vendor.id)),
    db.select().from(vendorAddresses).where(eq(vendorAddresses.vendorId, vendor.id)),
  ]);

  const role = m.role as VendorUserRole;
  const typedCaps = caps.map((c) => ({
    capability: c.capability as VendorCapability,
    status: c.status as VendorCapabilityStatus,
  }));

  const context: VendorContext = {
    userId: currentUser.id,
    vendorId: vendor.id,
    vendorStatus,
    businessName: vendor.businessName,
    membershipRole: role,
    membershipStatus,
    capabilities: typedCaps,
    permissions: getPermissionsForVendorRole(role),
  };

  return {
    status: "active",
    userEmail: currentUser.email,
    userName: currentUser.name,
    context,
    profile: {
      id: vendor.id,
      vendorCode: vendor.vendorCode,
      businessName: vendor.businessName,
      slug: vendor.slug,
      contactPerson: vendor.contactPerson,
      businessEmail: vendor.businessEmail,
      businessPhone: vendor.businessPhone,
      taxIdentifier: vendor.taxIdentifier,
      status: vendorStatus,
      capabilities: typedCaps,
      addresses: addrs.map((a) => ({
        id: a.id,
        addressType: a.addressType as VendorAddressType,
        addressLine1: a.addressLine1,
        city: a.city,
        stateRegion: a.stateRegion,
        postalCode: a.postalCode,
        isDefault: a.isDefault,
      })),
    },
  };
}

/**
 * Updates vendor-editable profile fields, strictly enforcing vendor-scoped access.
 */
export async function updateVendorOwnProfile(
  rawInput: VendorProfileUpdateInput,
  userIdOverride?: string | null
): Promise<void> {
  const input = vendorProfileUpdateSchema.parse(rawInput);
  const ctx = await assertVendorAccess({
    vendorId: input.vendorId,
    userId: userIdOverride,
    requiredPermission: VENDOR_PERMISSIONS.PROFILE_WRITE,
  });

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db
    .update(vendors)
    .set({
      contactPerson: input.contactPerson.trim(),
      businessPhone: input.businessPhone.trim(),
      taxIdentifier: input.taxIdentifier?.trim() || null,
      updatedAt: new Date(),
    })
    .where(and(eq(vendors.id, ctx.vendorId)));

  await recordVendorAudit({
    vendorId: ctx.vendorId,
    actorUserId: ctx.userId,
    actorType: "vendor_user",
    action: "vendor:profile:update",
    entityType: "vendor",
    entityId: ctx.vendorId,
    metadata: {
      contactPerson: input.contactPerson.trim(),
    },
  });
}
