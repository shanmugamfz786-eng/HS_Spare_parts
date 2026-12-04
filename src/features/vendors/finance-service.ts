import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { vendors } from "@/lib/db/schema/vendors";
import {
  supplierInvoices,
  supplierPayments,
  commissionRules,
  sellerSettlements,
  vendorFinancialLedger,
} from "@/lib/db/schema/vendor-finance";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess, assertVendorAccess } from "./auth";
import { VENDOR_PERMISSIONS } from "@/lib/auth/vendor-rbac";
import { recordVendorAudit } from "./audit";
import {
  calculateCommissionMinor,
  calculateSellerNetPayableMinor,
  createCommissionRuleSchema,
  createSellerSettlementSchema,
  createSupplierInvoiceSchema,
  generateSettlementNumber,
  recordSupplierPaymentSchema,
  settleSellerStatementSchema,
  type CreateCommissionRuleInput,
  type CreateSellerSettlementInput,
  type CreateSupplierInvoiceInput,
  type RecordSupplierPaymentInput,
  type SettleSellerStatementInput,
} from "./finance-schemas";

async function requireAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

// ==============================================================================
// WORKFLOW 1: SUPPLIER ACCOUNTS PAYABLE
// ==============================================================================

export async function createSupplierInvoice(
  rawInput: CreateSupplierInvoiceInput,
  userOverride?: SafeUser | null
): Promise<string> {
  const admin = await requireAdmin(userOverride);
  const input = createSupplierInvoiceSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  return db.transaction(async (tx) => {
    const [inv] = await tx
      .insert(supplierInvoices)
      .values({
        vendorId: input.vendorId,
        purchaseOrderId: input.purchaseOrderId ?? null,
        invoiceNumber: input.invoiceNumber.trim(),
        totalMinor: input.totalMinor,
        paidMinor: 0,
        status: "pending",
        notes: input.notes?.trim() || null,
        createdBy: admin.id,
      })
      .returning({ id: supplierInvoices.id });

    await tx.insert(vendorFinancialLedger).values({
      workflowType: "supplier_ap",
      vendorId: input.vendorId,
      eventType: "supplier_invoice_created",
      referenceType: "supplier_invoice",
      referenceId: inv!.id,
      amountMinor: input.totalMinor,
      note: `Supplier invoice ${input.invoiceNumber}`,
      actorUserId: admin.id,
    });

    await recordVendorAudit(
      {
        vendorId: input.vendorId,
        actorUserId: admin.id,
        actorType: "admin",
        action: "finance:supplier_invoice:create",
        entityType: "supplier_invoice",
        entityId: inv!.id,
        metadata: { invoiceNumber: input.invoiceNumber, totalMinor: input.totalMinor },
      },
      tx
    );

    return inv!.id;
  });
}

export async function recordSupplierPayment(
  rawInput: RecordSupplierPaymentInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = recordSupplierPaymentSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(supplierInvoices)
      .where(eq(supplierInvoices.id, input.supplierInvoiceId))
      .limit(1);

    if (!inv) throw new Error("NOT_FOUND: Supplier invoice not found.");
    if (inv.status === "cancelled" || inv.status === "paid") {
      throw new Error(`INVALID_STATE: Cannot record payment for '${inv.status}' invoice.`);
    }

    const remaining = inv.totalMinor - inv.paidMinor;
    if (input.amountMinor > remaining) {
      throw new Error(
        `OVERPAYMENT: Payment (${input.amountMinor}) exceeds remaining balance (${remaining}).`
      );
    }

    const [payment] = await tx
      .insert(supplierPayments)
      .values({
        supplierInvoiceId: inv.id,
        vendorId: inv.vendorId,
        amountMinor: input.amountMinor,
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentReference.trim(),
        notes: input.notes?.trim() || null,
        recordedBy: admin.id,
      })
      .returning({ id: supplierPayments.id });

    const newPaid = inv.paidMinor + input.amountMinor;
    const nextStatus = newPaid >= inv.totalMinor ? "paid" : "partially_paid";

    await tx
      .update(supplierInvoices)
      .set({
        paidMinor: sql`${supplierInvoices.paidMinor} + ${input.amountMinor}`,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(supplierInvoices.id, inv.id),
          sql`(${supplierInvoices.totalMinor} - ${supplierInvoices.paidMinor}) >= ${input.amountMinor}`
        )
      );

    await tx.insert(vendorFinancialLedger).values({
      workflowType: "supplier_ap",
      vendorId: inv.vendorId,
      eventType: "supplier_payment_recorded",
      referenceType: "supplier_payment",
      referenceId: payment!.id,
      amountMinor: input.amountMinor,
      note: `Manual ref: ${input.paymentReference}`,
      actorUserId: admin.id,
    });
  });
}

// ==============================================================================
// WORKFLOW 2: MARKETPLACE SELLER SETTLEMENTS & CONFIGURABLE COMMISSION RULES
// ==============================================================================

export async function createCommissionRule(
  rawInput: CreateCommissionRuleInput,
  userOverride?: SafeUser | null
): Promise<string> {
  const admin = await requireAdmin(userOverride);
  const input = createCommissionRuleSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const [rule] = await db
    .insert(commissionRules)
    .values({
      vendorId: input.vendorId ?? null,
      ruleName: input.ruleName.trim(),
      rateBasisPoints: input.rateBasisPoints,
      isActive: true,
      createdBy: admin.id,
    })
    .returning({ id: commissionRules.id });

  await recordVendorAudit({
    vendorId: input.vendorId ?? null,
    actorUserId: admin.id,
    actorType: "admin",
    action: "finance:commission_rule:create",
    entityType: "commission_rule",
    entityId: rule!.id,
    metadata: { ruleName: input.ruleName, rateBasisPoints: input.rateBasisPoints },
  });

  return rule!.id;
}

export async function createSellerSettlement(
  rawInput: CreateSellerSettlementInput,
  userOverride?: SafeUser | null
): Promise<{ id: string; settlementNumber: string }> {
  const admin = await requireAdmin(userOverride);
  const input = createSellerSettlementSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  const [rule] = await db
    .select()
    .from(commissionRules)
    .where(and(eq(commissionRules.id, input.commissionRuleId), eq(commissionRules.isActive, true)))
    .limit(1);

  if (!rule) {
    throw new Error("MISSING_COMMISSION_RULE: Active client-configured commission rule is required.");
  }

  const commissionMinor = calculateCommissionMinor(input.grossSalesMinor, rule.rateBasisPoints);
  const netPayableMinor = calculateSellerNetPayableMinor(
    input.grossSalesMinor,
    commissionMinor,
    input.deductionsMinor
  );
  const settlementNumber = generateSettlementNumber();

  return db.transaction(async (tx) => {
    const [stl] = await tx
      .insert(sellerSettlements)
      .values({
        settlementNumber,
        vendorId: input.vendorId,
        commissionRuleId: rule.id,
        periodStart: new Date(input.periodStart),
        periodEnd: new Date(input.periodEnd),
        grossSalesMinor: input.grossSalesMinor,
        commissionMinor,
        deductionsMinor: input.deductionsMinor,
        netPayableMinor,
        status: "finalized",
        notes: input.notes?.trim() || null,
        createdBy: admin.id,
      })
      .returning({ id: sellerSettlements.id });

    await tx.insert(vendorFinancialLedger).values({
      workflowType: "marketplace_settlement",
      vendorId: input.vendorId,
      eventType: "seller_settlement_finalized",
      referenceType: "seller_settlement",
      referenceId: stl!.id,
      amountMinor: netPayableMinor,
      note: `Settlement ${settlementNumber} (Gross ${input.grossSalesMinor}, Comm ${commissionMinor})`,
      actorUserId: admin.id,
    });

    return { id: stl!.id, settlementNumber };
  });
}

export async function markSellerSettlementPaid(
  rawInput: SettleSellerStatementInput,
  userOverride?: SafeUser | null
): Promise<void> {
  const admin = await requireAdmin(userOverride);
  const input = settleSellerStatementSchema.parse(rawInput);

  const db = getDb();
  if (!db) throw new Error("DATABASE_UNAVAILABLE");

  await db.transaction(async (tx) => {
    const [stl] = await tx
      .select()
      .from(sellerSettlements)
      .where(eq(sellerSettlements.id, input.settlementId))
      .limit(1);

    if (!stl) throw new Error("NOT_FOUND: Settlement not found.");
    if (stl.status !== "finalized" && stl.status !== "draft") {
      throw new Error(`INVALID_STATE: Cannot settle statement in '${stl.status}' status.`);
    }

    await tx
      .update(sellerSettlements)
      .set({
        status: "settled",
        paymentReference: input.paymentReference.trim(),
        settledAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(sellerSettlements.id, stl.id));

    await tx.insert(vendorFinancialLedger).values({
      workflowType: "marketplace_settlement",
      vendorId: stl.vendorId,
      eventType: "seller_settlement_settled",
      referenceType: "seller_settlement",
      referenceId: stl.id,
      amountMinor: stl.netPayableMinor,
      note: `Manual settlement ref: ${input.paymentReference}`,
      actorUserId: admin.id,
    });
  });
}

// ==============================================================================
// READ QUERIES (Admin & Vendor-Scoped)
// ==============================================================================

export async function getAdminFinanceOverview(userOverride?: SafeUser | null) {
  await requireAdmin(userOverride);
  const db = getDb();
  if (!db) {
    return { invoices: [], rules: [], settlements: [], ledger: [] };
  }

  const [invoices, rules, settlements, ledger] = await Promise.all([
    db
      .select({
        id: supplierInvoices.id,
        vendorId: supplierInvoices.vendorId,
        vendorName: vendors.businessName,
        invoiceNumber: supplierInvoices.invoiceNumber,
        totalMinor: supplierInvoices.totalMinor,
        paidMinor: supplierInvoices.paidMinor,
        status: supplierInvoices.status,
        createdAt: supplierInvoices.createdAt,
      })
      .from(supplierInvoices)
      .innerJoin(vendors, eq(supplierInvoices.vendorId, vendors.id))
      .orderBy(desc(supplierInvoices.createdAt))
      .limit(50),

    db.select().from(commissionRules).orderBy(desc(commissionRules.createdAt)).limit(50),

    db
      .select({
        id: sellerSettlements.id,
        settlementNumber: sellerSettlements.settlementNumber,
        vendorId: sellerSettlements.vendorId,
        vendorName: vendors.businessName,
        grossSalesMinor: sellerSettlements.grossSalesMinor,
        commissionMinor: sellerSettlements.commissionMinor,
        deductionsMinor: sellerSettlements.deductionsMinor,
        netPayableMinor: sellerSettlements.netPayableMinor,
        status: sellerSettlements.status,
        paymentReference: sellerSettlements.paymentReference,
      })
      .from(sellerSettlements)
      .innerJoin(vendors, eq(sellerSettlements.vendorId, vendors.id))
      .orderBy(desc(sellerSettlements.createdAt))
      .limit(50),

    db
      .select()
      .from(vendorFinancialLedger)
      .orderBy(desc(vendorFinancialLedger.createdAt))
      .limit(50),
  ]);

  return { invoices, rules, settlements, ledger };
}

export async function getVendorOwnFinanceSummary(vendorId: string, userId?: string | null) {
  const ctx = await assertVendorAccess({
    vendorId,
    userId,
    requiredPermission: VENDOR_PERMISSIONS.FINANCE_READ,
  });

  const db = getDb();
  if (!db) return { invoices: [], settlements: [] };

  const [invoices, settlements] = await Promise.all([
    db
      .select({
        id: supplierInvoices.id,
        invoiceNumber: supplierInvoices.invoiceNumber,
        totalMinor: supplierInvoices.totalMinor,
        paidMinor: supplierInvoices.paidMinor,
        status: supplierInvoices.status,
        invoiceDate: supplierInvoices.invoiceDate,
      })
      .from(supplierInvoices)
      .where(eq(supplierInvoices.vendorId, ctx.vendorId))
      .orderBy(desc(supplierInvoices.createdAt)),

    db
      .select({
        id: sellerSettlements.id,
        settlementNumber: sellerSettlements.settlementNumber,
        grossSalesMinor: sellerSettlements.grossSalesMinor,
        commissionMinor: sellerSettlements.commissionMinor,
        deductionsMinor: sellerSettlements.deductionsMinor,
        netPayableMinor: sellerSettlements.netPayableMinor,
        status: sellerSettlements.status,
        paymentReference: sellerSettlements.paymentReference,
      })
      .from(sellerSettlements)
      .where(eq(sellerSettlements.vendorId, ctx.vendorId))
      .orderBy(desc(sellerSettlements.createdAt)),
  ]);

  return { invoices, settlements };
}
