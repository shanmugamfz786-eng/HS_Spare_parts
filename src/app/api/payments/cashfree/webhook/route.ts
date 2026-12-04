import { NextResponse } from "next/server";
import { processPaymentWebhook } from "@/features/payments/service";
import {
  CashfreePaymentGatewayAdapter,
  getCashfreeConfig,
} from "@/features/payments/providers";

export async function POST(request: Request) {
  try {
    const cfg = getCashfreeConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Cashfree gateway is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await request.text();
    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const adapter = new CashfreePaymentGatewayAdapter(cfg);
    const result = await processPaymentWebhook(rawBody, headers, adapter);

    return NextResponse.json({ ok: true, result }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Cashfree webhook processing failed.";
    console.error("[CashfreeWebhook] error:", err);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
