import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdminUser } from "@/features/auth/service";
import {
  getAdminVendorReportData,
  serializeRowsToCsv,
  type VendorReportType,
} from "@/features/vendors/reports-service";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentAdminUser();
    const { searchParams } = new URL(request.url);
    const reportType = (searchParams.get("reportType") || "vendors") as VendorReportType;
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "all";

    const data = await getAdminVendorReportData(
      { reportType, search, status, page: 1, pageSize: 100 },
      user
    );

    const csv = serializeRowsToCsv(data.headers, data.rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="hs-${data.reportType}-report.csv"`,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unauthorized" },
      { status: 403 }
    );
  }
}
