import { describe, it, expect } from "vitest";
import { getTableName } from "drizzle-orm";
import {
  supplierInvoices,
  supplierPayments,
  commissionRules,
  sellerSettlements,
  vendorFinancialLedger,
  FINANCIAL_WORKFLOW_TYPES,
} from "@/lib/db/schema/vendor-finance";
import {
  calculateCommissionMinor,
  calculateSellerNetPayableMinor,
  generateSettlementNumber,
  createCommissionRuleSchema,
} from "@/features/vendors/finance-schemas";
import {
  getAdminFinanceOverview,
  createSupplierInvoice,
  createSellerSettlement,
  getVendorOwnFinanceSummary,
} from "@/features/vendors/finance-service";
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

describe("Phase V9: Financial Management", () => {
  it("exports separate supplier AP and seller settlement tables", () => {
    expect(getTableName(supplierInvoices)).toBe("supplier_invoices");
    expect(getTableName(supplierPayments)).toBe("supplier_payments");
    expect(getTableName(commissionRules)).toBe("commission_rules");
    expect(getTableName(sellerSettlements)).toBe("seller_settlements");
    expect(getTableName(vendorFinancialLedger)).toBe("vendor_financial_ledger");
    expect(FINANCIAL_WORKFLOW_TYPES).toEqual(["supplier_ap", "marketplace_settlement"]);
  });

  it("calculates commission and net seller payable accurately in minor units", () => {
    // 5.00% (500 bps) of ₹10,000 (1,000,000 paise) = ₹500 (50,000 paise)
    const comm = calculateCommissionMinor(1_000_000, 500);
    expect(comm).toBe(50_000);

    // Net payable after ₹500 commission and ₹100 (10,000 paise) deductions = ₹9,400 (940,000 paise)
    expect(calculateSellerNetPayableMinor(1_000_000, comm, 10_000)).toBe(940_000);

    // Zero or invalid negative inputs rejected
    expect(() => calculateCommissionMinor(-100, 500)).toThrow();
    expect(() => calculateCommissionMinor(1000, 15000)).toThrow();
    expect(generateSettlementNumber()).toMatch(/^STL-\d{4}-\d{5}$/);

    const rule = createCommissionRuleSchema.parse({
      ruleName: "Standard Marketplace Fee",
      rateBasisPoints: 750,
    });
    expect(rule.rateBasisPoints).toBe(750);
  });

  it("enforces strict permission boundaries on financial screens and actions", async () => {
    await expect(getAdminFinanceOverview(customerUser)).rejects.toThrow();

    await expect(
      createSupplierInvoice(
        {
          vendorId: "11111111-1111-4111-8111-111111111111",
          invoiceNumber: "INV-001",
          totalMinor: 50000,
        },
        customerUser
      )
    ).rejects.toThrow();

    await expect(
      createSellerSettlement(
        {
          vendorId: "11111111-1111-4111-8111-111111111111",
          commissionRuleId: "22222222-2222-4222-8222-222222222222",
          periodStart: "2026-11-01T00:00:00Z",
          periodEnd: "2026-11-30T00:00:00Z",
          grossSalesMinor: 100000,
          deductionsMinor: 0,
        },
        customerUser
      )
    ).rejects.toThrow();

    await expect(
      getVendorOwnFinanceSummary("11111111-1111-4111-8111-111111111111", null)
    ).rejects.toThrow(VendorAuthenticationError);
  });
});
