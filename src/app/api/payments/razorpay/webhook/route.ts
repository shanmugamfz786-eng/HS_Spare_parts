import { NextResponse } from "next/server";
import { processPaymentWebhook } from "@/features/payments/service";
import {
  RazorpayPaymentGatewayAdapter,
  getRazorpayConfig,
} from "@/features/payments/providers";

export async function POST(request: Request) {
  try {
    const cfg = getRazorpayConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Razorpay gateway is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await request.text();
    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const adapter = new RazorpayPaymentGatewayAdapter(cfg);
    const result = await processPaymentWebhook(rawBody, headers, adapter);

    return NextResponse.json({ ok: true, result }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Razorpay webhook processing failed.";
    console.error("[RazorpayWebhook] error:", err);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
