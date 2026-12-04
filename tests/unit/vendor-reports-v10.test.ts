import { describe, it, expect } from "vitest";
import {
  REPORT_TYPES,
  escapeCsvCell,
  serializeRowsToCsv,
  reportQuerySchema,
  getAdminVendorReportData,
} from "@/features/vendors/reports-service";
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

describe("Phase V10: Reports & Analytics", () => {
  it("supports all factual report types and validates query schemas", () => {
    expect(REPORT_TYPES).toContain("vendors");
    expect(REPORT_TYPES).toContain("purchase_orders");
    expect(REPORT_TYPES).toContain("inventory_movements");
    expect(REPORT_TYPES).toContain("seller_settlements");

    const q = reportQuerySchema.parse({
      reportType: "purchase_orders",
      status: "issued",
      page: 2,
    });
    expect(q.reportType).toBe("purchase_orders");
    expect(q.page).toBe(2);
  });

  it("neutralizes CSV formula injection and escapes commas/quotes", () => {
    expect(escapeCsvCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell("Alpha, Spares")).toBe('"Alpha, Spares"');

    const csv = serializeRowsToCsv(
      ["vendorName", "totalINR"],
      [{ vendorName: 'Auto "Parts", Ltd', totalINR: "1500.00" }]
    );
    expect(csv).toBe('vendorName,totalINR\n"Auto ""Parts"", Ltd",1500.00');
  });

  it("blocks unauthorized users from reading or exporting vendor reports", async () => {
    await expect(
      getAdminVendorReportData({ reportType: "vendors" }, customerUser)
    ).rejects.toThrow();

    await expect(
      getAdminVendorReportData({ reportType: "seller_settlements" }, null)
    ).rejects.toThrow();
  });
});
