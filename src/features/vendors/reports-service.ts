import "server-only";
import { and, desc, eq, gte, ilike, lte, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { products } from "@/lib/db/schema/catalogue";
import { vendors } from "@/lib/db/schema/vendors";
import { vendorProducts } from "@/lib/db/schema/vendor-products";
import { purchaseOrders } from "@/lib/db/schema/procurement";
import { goodsReceipts, inventoryMovements } from "@/lib/db/schema/vendor-inventory";
import { sellerListings } from "@/lib/db/schema/marketplace";
import { sellerOrders } from "@/lib/db/schema/marketplace-orders";
import { supplierInvoices, sellerSettlements } from "@/lib/db/schema/vendor-finance";
import { getCurrentAdminUser, type SafeUser } from "@/features/auth/service";
import { assertAdminVendorManagementAccess } from "./auth";

export const REPORT_TYPES = [
  "vendors",
  "vendor_products",
  "purchase_orders",
  "goods_receipts",
  "inventory_movements",
  "seller_listings",
  "seller_orders",
  "supplier_invoices",
  "seller_settlements",
] as const;

export type VendorReportType = (typeof REPORT_TYPES)[number];

export const reportQuerySchema = z.object({
  reportType: z.enum(REPORT_TYPES).default("vendors"),
  search: z.string().max(120).optional().default(""),
  status: z.string().max(64).optional().default("all"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type VendorReportQuery = z.infer<typeof reportQuerySchema>;

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection (=, +, -, @).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeRowsToCsv(
  headers: string[],
  rows: Array<Record<string, unknown>>
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCsvCell(row[h])).join(",")
  );
  return [headerLine, ...dataLines].join("\n");
}

async function requireAdmin(userOverride?: SafeUser | null): Promise<SafeUser> {
  const user = userOverride !== undefined ? userOverride : await getCurrentAdminUser();
  return assertAdminVendorManagementAccess(user);
}

export async function getAdminVendorReportData(
  rawQuery?: Partial<VendorReportQuery>,
  userOverride?: SafeUser | null
): Promise<{
  reportType: VendorReportType;
  headers: string[];
  rows: Array<Record<string, unknown>>;
  totalRows: number;
}> {
  await requireAdmin(userOverride);
  const query = reportQuerySchema.parse(rawQuery ?? {});

  const db = getDb();
  if (!db) {
    return { reportType: query.reportType, headers: [], rows: [], totalRows: 0 };
  }

  const fromDate = query.dateFrom ? new Date(query.dateFrom) : null;
  const toDate = query.dateTo ? new Date(query.dateTo) : null;
  const searchPattern = query.search.trim() ? `%${query.search.trim()}%` : null;

  switch (query.reportType) {
    case "vendors": {
      const conds = [];
      if (query.status !== "all") conds.push(eq(vendors.status, query.status));
      if (searchPattern) {
        conds.push(
          or(ilike(vendors.businessName, searchPattern), ilike(vendors.businessEmail, searchPattern))
        );
      }
      if (fromDate && !isNaN(fromDate.getTime())) conds.push(gte(vendors.createdAt, fromDate));
      if (toDate && !isNaN(toDate.getTime())) conds.push(lte(vendors.createdAt, toDate));

      const data = await db
        .select()
        .from(vendors)
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(vendors.createdAt))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      return {
        reportType: "vendors",
        headers: ["vendorCode", "businessName", "businessEmail", "status", "createdAt"],
        rows: data.map((d) => ({
          vendorCode: d.vendorCode || "PENDING",
          businessName: d.businessName,
          businessEmail: d.businessEmail,
          status: d.status,
          createdAt: d.createdAt.toISOString(),
        })),
        totalRows: data.length,
      };
    }

    case "vendor_products": {
      const conds = [];
      if (query.status !== "all") conds.push(eq(vendorProducts.approvalStatus, query.status));
      const data = await db
        .select({
          vendorName: vendors.businessName,
          productName: products.name,
          sku: products.sku,
          ownershipModel: vendorProducts.ownershipModel,
          condition: vendorProducts.condition,
          vendorStockQuantity: vendorProducts.vendorStockQuantity,
          approvalStatus: vendorProducts.approvalStatus,
        })
        .from(vendorProducts)
        .innerJoin(vendors, eq(vendorProducts.vendorId, vendors.id))
        .innerJoin(products, eq(vendorProducts.productId, products.id))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(vendorProducts.createdAt))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      return {
        reportType: "vendor_products",
        headers: [
          "vendorName",
          "productName",
          "sku",
          "ownershipModel",
          "condition",
          "vendorStockQuantity",
          "approvalStatus",
        ],
        rows: data,
        totalRows: data.length,
      };
    }

    case "purchase_orders": {
      const conds = [];
      if (query.status !== "all") conds.push(eq(purchaseOrders.status, query.status));
      if (fromDate && !isNaN(fromDate.getTime())) conds.push(gte(purchaseOrders.createdAt, fromDate));
      if (toDate && !isNaN(toDate.getTime())) conds.push(lte(purchaseOrders.createdAt, toDate));

      const data = await db
        .select({
          poNumber: purchaseOrders.poNumber,
          vendorName: vendors.businessName,
          status: purchaseOrders.status,
          totalMinor: purchaseOrders.totalMinor,
          supplierInvoiceNumber: purchaseOrders.supplierInvoiceNumber,
          createdAt: purchaseOrders.createdAt,
        })
        .from(purchaseOrders)
        .innerJoin(vendors, eq(purchaseOrders.vendorId, vendors.id))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(purchaseOrders.createdAt))
        .limit(query.pageSize);

      return {
        reportType: "purchase_orders",
        headers: ["poNumber", "vendorName", "status", "totalINR", "supplierInvoiceNumber", "createdAt"],
        rows: data.map((d) => ({
          poNumber: d.poNumber,
          vendorName: d.vendorName,
          status: d.status,
          totalINR: (d.totalMinor / 100).toFixed(2),
          supplierInvoiceNumber: d.supplierInvoiceNumber || "",
          createdAt: d.createdAt.toISOString(),
        })),
        totalRows: data.length,
      };
    }

    case "goods_receipts": {
      const data = await db
        .select({
          grnNumber: goodsReceipts.grnNumber,
          vendorName: vendors.businessName,
          status: goodsReceipts.status,
          acceptedAt: goodsReceipts.acceptedAt,
        })
        .from(goodsReceipts)
        .innerJoin(vendors, eq(goodsReceipts.vendorId, vendors.id))
        .orderBy(desc(goodsReceipts.acceptedAt))
        .limit(query.pageSize);

      return {
        reportType: "goods_receipts",
        headers: ["grnNumber", "vendorName", "status", "acceptedAt"],
        rows: data.map((d) => ({
          grnNumber: d.grnNumber,
          vendorName: d.vendorName,
          status: d.status,
          acceptedAt: d.acceptedAt.toISOString(),
        })),
        totalRows: data.length,
      };
    }

    case "inventory_movements": {
      const data = await db
        .select({
          productName: products.name,
          sku: products.sku,
          ownershipModel: inventoryMovements.ownershipModel,
          reasonCode: inventoryMovements.reasonCode,
          quantityDelta: inventoryMovements.quantityDelta,
          sourceType: inventoryMovements.sourceType,
          createdAt: inventoryMovements.createdAt,
        })
        .from(inventoryMovements)
        .innerJoin(products, eq(inventoryMovements.productId, products.id))
        .orderBy(desc(inventoryMovements.createdAt))
        .limit(query.pageSize);

      return {
        reportType: "inventory_movements",
        headers: ["productName", "sku", "ownershipModel", "reasonCode", "quantityDelta", "sourceType", "createdAt"],
        rows: data.map((d) => ({
          ...d,
          createdAt: d.createdAt.toISOString(),
        })),
        totalRows: data.length,
      };
    }

    case "seller_listings": {
      const data = await db
        .select({
          vendorName: vendors.businessName,
          productName: products.name,
          condition: sellerListings.condition,
          listingPriceMinor: sellerListings.listingPriceMinor,
          availableQuantity: sellerListings.availableQuantity,
          moderationStatus: sellerListings.moderationStatus,
          isActive: sellerListings.isActive,
        })
        .from(sellerListings)
        .innerJoin(vendors, eq(sellerListings.vendorId, vendors.id))
        .innerJoin(products, eq(sellerListings.productId, products.id))
        .orderBy(desc(sellerListings.createdAt))
        .limit(query.pageSize);

      return {
        reportType: "seller_listings",
        headers: ["vendorName", "productName", "condition", "priceINR", "availableQuantity", "moderationStatus", "isActive"],
        rows: data.map((d) => ({
          vendorName: d.vendorName,
          productName: d.productName,
          condition: d.condition,
          priceINR: (d.listingPriceMinor / 100).toFixed(2),
          availableQuantity: d.availableQuantity,
          moderationStatus: d.moderationStatus,
          isActive: d.isActive,
        })),
        totalRows: data.length,
      };
    }

    case "seller_orders": {
      const data = await db
        .select({
          sellerOrderNumber: sellerOrders.sellerOrderNumber,
          vendorName: vendors.businessName,
          fulfillmentStatus: sellerOrders.fulfillmentStatus,
          subtotalMinor: sellerOrders.subtotalMinor,
          trackingNumber: sellerOrders.trackingNumber,
          createdAt: sellerOrders.createdAt,
        })
        .from(sellerOrders)
        .innerJoin(vendors, eq(sellerOrders.vendorId, vendors.id))
        .orderBy(desc(sellerOrders.createdAt))
        .limit(query.pageSize);

      return {
        reportType: "seller_orders",
        headers: ["sellerOrderNumber", "vendorName", "fulfillmentStatus", "subtotalINR", "trackingNumber", "createdAt"],
        rows: data.map((d) => ({
          sellerOrderNumber: d.sellerOrderNumber,
          vendorName: d.vendorName,
          fulfillmentStatus: d.fulfillmentStatus,
          subtotalINR: (d.subtotalMinor / 100).toFixed(2),
          trackingNumber: d.trackingNumber || "",
          createdAt: d.createdAt.toISOString(),
        })),
        totalRows: data.length,
      };
    }

    case "supplier_invoices": {
      const data = await db
        .select({
          invoiceNumber: supplierInvoices.invoiceNumber,
          vendorName: vendors.businessName,
          totalMinor: supplierInvoices.totalMinor,
          paidMinor: supplierInvoices.paidMinor,
          status: supplierInvoices.status,
        })
        .from(supplierInvoices)
        .innerJoin(vendors, eq(supplierInvoices.vendorId, vendors.id))
        .orderBy(desc(supplierInvoices.createdAt))
        .limit(query.pageSize);

      return {
        reportType: "supplier_invoices",
        headers: ["invoiceNumber", "vendorName", "totalINR", "paidINR", "outstandingINR", "status"],
        rows: data.map((d) => ({
          invoiceNumber: d.invoiceNumber,
          vendorName: d.vendorName,
          totalINR: (d.totalMinor / 100).toFixed(2),
          paidINR: (d.paidMinor / 100).toFixed(2),
          outstandingINR: ((d.totalMinor - d.paidMinor) / 100).toFixed(2),
          status: d.status,
        })),
        totalRows: data.length,
      };
    }

    case "seller_settlements": {
      const data = await db
        .select({
          settlementNumber: sellerSettlements.settlementNumber,
          vendorName: vendors.businessName,
          grossSalesMinor: sellerSettlements.grossSalesMinor,
          commissionMinor: sellerSettlements.commissionMinor,
          netPayableMinor: sellerSettlements.netPayableMinor,
          status: sellerSettlements.status,
        })
        .from(sellerSettlements)
        .innerJoin(vendors, eq(sellerSettlements.vendorId, vendors.id))
        .orderBy(desc(sellerSettlements.createdAt))
        .limit(query.pageSize);

      return {
        reportType: "seller_settlements",
        headers: ["settlementNumber", "vendorName", "grossSalesINR", "commissionINR", "netPayableINR", "status"],
        rows: data.map((d) => ({
          settlementNumber: d.settlementNumber,
          vendorName: d.vendorName,
          grossSalesINR: (d.grossSalesMinor / 100).toFixed(2),
          commissionINR: (d.commissionMinor / 100).toFixed(2),
          netPayableINR: (d.netPayableMinor / 100).toFixed(2),
          status: d.status,
        })),
        totalRows: data.length,
      };
    }
  }
}
