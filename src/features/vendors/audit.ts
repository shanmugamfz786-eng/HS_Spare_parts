import "server-only";
import { getDb } from "@/lib/db";
import {
  vendorAuditLogs,
  type VendorAuditActorType,
} from "@/lib/db/schema/vendors";
import { sanitizeAuditMetadata } from "@/lib/audit";

const EXTRA_VENDOR_REDACTED_KEYS = new Set([
  "bankaccount",
  "bank_account",
  "accountnumber",
  "account_number",
  "ifsc",
  "ifsccode",
  "ifsc_code",
  "routingnumber",
  "routing_number",
  "iban",
  "swift",
  "documenturl",
  "document_url",
  "privatekey",
  "private_key",
]);

export function sanitizeVendorAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> {
  const baseSanitized = sanitizeAuditMetadata(metadata);
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(baseSanitized)) {
    if (EXTRA_VENDOR_REDACTED_KEYS.has(key.toLowerCase())) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      result[key] = sanitizeVendorAuditMetadata(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }

  return result;
}

export interface VendorAuditLogParams {
  vendorId?: string | null;
  actorUserId?: string | null;
  actorType: VendorAuditActorType;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  requestId?: string;
}

/**
 * Inserts an immutable audit log record for vendor-ecosystem actions.
 * Never logs secrets, tokens, passwords, banking details, or private document contents.
 */
export async function recordVendorAudit(
  params: VendorAuditLogParams,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dbOverride?: any
): Promise<void> {
  const db = dbOverride ?? getDb();
  if (!db) {
    console.warn("[VendorAudit] Database unavailable. Skipping audit write for action:", params.action);
    return;
  }

  try {
    await db.insert(vendorAuditLogs).values({
      vendorId: params.vendorId ?? null,
      actorUserId: params.actorUserId ?? null,
      actorType: params.actorType,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: sanitizeVendorAuditMetadata(params.metadata),
      requestId: params.requestId || null,
    });
  } catch (err: unknown) {
    console.error("[VendorAudit] Failed to write vendor audit record:", err);
  }
}
