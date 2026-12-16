import "server-only";
import crypto from "node:crypto";
import { hashToken } from "@/lib/security";
import type {
  PaymentDetailsResult,
  PaymentGatewayAdapter,
  PaymentIntentParams,
  PaymentIntentResult,
  PaymentStatus,
  PaymentWebhookEventDTO,
  WebhookEventType,
  WebhookVerificationParams,
} from "./types";

export type PaymentGatewayMode = "razorpay" | "cashfree" | "mock";

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  env: "sandbox" | "production";
  baseUrl: string;
}

export function getRazorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  if (!keyId || !keySecret) {
    return null;
  }

  const env = keyId.startsWith("rzp_live_") ? "production" : "sandbox";

  return {
    keyId,
    keySecret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || keySecret,
    env,
    baseUrl: "https://api.razorpay.com/v1",
  };
}

export interface CashfreeConfig {
  appId: string;
  secretKey: string;
  webhookSecret: string;
  env: "sandbox" | "production";
  apiVersion: string;
  baseUrl: string;
}

export function getCashfreeConfig(): CashfreeConfig | null {
  const appId = process.env.CASHFREE_APP_ID?.trim() || "";
  const secretKey = process.env.CASHFREE_SECRET_KEY?.trim() || "";
  if (!appId || !secretKey) {
    return null;
  }

  const env =
    process.env.CASHFREE_ENV?.trim().toLowerCase() === "production"
      ? "production"
      : "sandbox";

  return {
    appId,
    secretKey,
    webhookSecret: process.env.CASHFREE_WEBHOOK_SECRET?.trim() || secretKey,
    env,
    apiVersion: process.env.CASHFREE_API_VERSION?.trim() || "2023-08-01",
    baseUrl:
      env === "production"
        ? "https://api.cashfree.com/pg"
        : "https://sandbox.cashfree.com/pg",
  };
}

export function getPaymentGatewayMode(): PaymentGatewayMode {
  const configured = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (configured === "razorpay") {
    if (getRazorpayConfig() !== null) {
      return "razorpay";
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "PAYMENT_GATEWAY_MISCONFIGURED: PAYMENT_PROVIDER is 'razorpay' but RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are missing."
      );
    }
  }
  if (configured === "cashfree") {
    if (getCashfreeConfig() !== null) {
      return "cashfree";
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "PAYMENT_GATEWAY_MISCONFIGURED: PAYMENT_PROVIDER is 'cashfree' but CASHFREE_APP_ID / CASHFREE_SECRET_KEY are missing."
      );
    }
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "PAYMENT_GATEWAY_MISCONFIGURED: Mock payments are strictly prohibited in production. Configure Razorpay or Cashfree credentials."
    );
  }
  return "mock";
}

function getHeaderCaseInsensitive(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

// ======================================================================
// 1. CASHFREE PAYMENT GATEWAY ADAPTER (SANDBOX & PRODUCTION READY)
// ======================================================================

export class CashfreePaymentGatewayAdapter implements PaymentGatewayAdapter {
  readonly providerName = "cashfree";
  private readonly config: CashfreeConfig;

  constructor(config?: CashfreeConfig) {
    const resolved = config ?? getCashfreeConfig();
    if (!resolved) {
      throw new Error(
        "CASHFREE_NOT_CONFIGURED: CASHFREE_APP_ID and CASHFREE_SECRET_KEY are required."
      );
    }
    this.config = resolved;
  }

  private getAuthHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "x-client-id": this.config.appId,
      "x-client-secret": this.config.secretKey,
      "x-api-version": this.config.apiVersion,
    };
  }

  async createPaymentIntent(
    params: PaymentIntentParams
  ): Promise<PaymentIntentResult> {
    const appBaseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
    const amountRupees = Number((params.amountMinor / 100).toFixed(2));
    const returnUrl = `${appBaseUrl}/checkout?cf_order_id={order_id}&order_ref=${encodeURIComponent(params.orderNumber)}&order_id=${encodeURIComponent(params.orderId)}`;
    const notifyUrl = `${appBaseUrl}/api/payments/cashfree/webhook`;

    const response = await fetch(`${this.config.baseUrl}/orders`, {
      method: "POST",
      headers: {
        ...this.getAuthHeaders(),
        "x-idempotency-key": params.idempotencyKey,
      },
      body: JSON.stringify({
        order_id: params.orderNumber,
        order_amount: amountRupees,
        order_currency: params.currency || "INR",
        customer_details: {
          customer_id: params.orderId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48),
          customer_email: params.customerEmail,
          customer_phone:
            params.customerPhone?.replace(/[^0-9+]/g, "").slice(-10) ||
            "9999999999",
        },
        order_meta: {
          return_url: returnUrl,
          notify_url: notifyUrl,
        },
        order_tags: {
          internal_order_id: params.orderId,
        },
      }),
    });

    const data = (await response.json()) as {
      cf_order_id?: string | number;
      order_id?: string;
      payment_session_id?: string;
      order_status?: string;
      message?: string;
    };

    if (!response.ok || !data.payment_session_id) {
      throw new Error(
        `CASHFREE_CREATE_ORDER_FAILED: ${data.message || response.statusText}`
      );
    }

    const checkoutBase =
      this.config.env === "production"
        ? "https://payments.cashfree.com/forms/checkout"
        : "https://sandbox.cashfree.com/pg/view/sessions/checkout";

    return {
      providerPaymentId: String(data.cf_order_id || data.order_id || params.orderNumber),
      clientSecret: data.payment_session_id,
      checkoutUrl: `${checkoutBase}?payment_session_id=${encodeURIComponent(data.payment_session_id)}`,
      status: "pending",
      metadata: {
        env: this.config.env,
        paymentSessionId: data.payment_session_id,
        cashfreeOrderId: data.order_id || params.orderNumber,
      },
    };
  }

  async verifyWebhookSignature(
    params: WebhookVerificationParams
  ): Promise<boolean> {
    const signature = getHeaderCaseInsensitive(
      params.headers,
      "x-webhook-signature"
    );
    const timestamp = getHeaderCaseInsensitive(
      params.headers,
      "x-webhook-timestamp"
    );

    if (!signature || !timestamp) {
      return false;
    }

    const rawString =
      typeof params.rawBody === "string"
        ? params.rawBody
        : params.rawBody.toString("utf8");

    const secret = params.webhookSecret || this.config.webhookSecret;
    const expectedDigest = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}${rawString}`)
      .digest("base64");

    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expectedDigest, "utf8");

    if (sigBuf.length !== expBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  async parseWebhookEvent(
    rawBody: string | Buffer
  ): Promise<PaymentWebhookEventDTO> {
    const rawString =
      typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
    const parsed = JSON.parse(rawString) as {
      type?: string;
      event_time?: string;
      data?: {
        order?: {
          order_id?: string;
          order_amount?: number;
          order_currency?: string;
          order_tags?: { internal_order_id?: string };
        };
        payment?: {
          cf_payment_id?: string | number;
          payment_status?: string;
          payment_amount?: number;
          payment_currency?: string;
        };
      };
    };

    const rawType = parsed.type || "PAYMENT_PENDING_WEBHOOK";
    const cfPaymentStatus =
      parsed.data?.payment?.payment_status?.toUpperCase() || "";

    let status: PaymentStatus = "pending";
    let eventType: WebhookEventType = "payment.pending";

    if (
      rawType === "PAYMENT_SUCCESS_WEBHOOK" ||
      cfPaymentStatus === "SUCCESS"
    ) {
      status = "succeeded";
      eventType = "payment.succeeded";
    } else if (
      rawType === "PAYMENT_FAILED_WEBHOOK" ||
      cfPaymentStatus === "FAILED"
    ) {
      status = "failed";
      eventType = "payment.failed";
    } else if (
      rawType === "PAYMENT_USER_DROPPED_WEBHOOK" ||
      cfPaymentStatus === "USER_DROPPED" ||
      cfPaymentStatus === "CANCELLED"
    ) {
      status = "cancelled";
      eventType = "payment.cancelled";
    }

    const orderNumber = parsed.data?.order?.order_id;
    const internalOrderId = parsed.data?.order?.order_tags?.internal_order_id;
    const cfPaymentId = String(
      parsed.data?.payment?.cf_payment_id || `cf_${orderNumber || Date.now()}`
    );
    const amountRupees = Number(
      parsed.data?.payment?.payment_amount ??
        parsed.data?.order?.order_amount ??
        0
    );

    return {
      providerEventId: `${rawType}_${cfPaymentId}`,
      eventType,
      orderId: internalOrderId,
      orderNumber,
      providerPaymentId: cfPaymentId,
      amountMinor: Math.round(amountRupees * 100),
      currency:
        parsed.data?.payment?.payment_currency ||
        parsed.data?.order?.order_currency ||
        "INR",
      status,
      rawPayloadDigest: hashToken(rawString),
      timestamp: parsed.event_time ? new Date(parsed.event_time) : new Date(),
      metadata: {
        rawType,
        cfPaymentStatus,
      },
    };
  }

  async fetchPaymentDetails(
    orderNumberOrId: string
  ): Promise<PaymentDetailsResult> {
    const response = await fetch(
      `${this.config.baseUrl}/orders/${encodeURIComponent(orderNumberOrId)}`,
      {
        method: "GET",
        headers: this.getAuthHeaders(),
      }
    );

    const data = (await response.json()) as {
      cf_order_id?: string | number;
      order_id?: string;
      order_amount?: number;
      order_currency?: string;
      order_status?: string;
      message?: string;
    };

    if (!response.ok) {
      throw new Error(
        `CASHFREE_FETCH_ORDER_FAILED: ${data.message || response.statusText}`
      );
    }

    const orderStatus = (data.order_status || "").toUpperCase();
    let status: PaymentStatus = "pending";
    if (orderStatus === "PAID") {
      status = "succeeded";
    } else if (orderStatus === "EXPIRED" || orderStatus === "TERMINATED") {
      status = "failed";
    }

    return {
      providerPaymentId: String(data.cf_order_id || orderNumberOrId),
      amountMinor: Math.round(Number(data.order_amount ?? 0) * 100),
      currency: data.order_currency || "INR",
      status,
      verifiedAt: status === "succeeded" ? new Date() : undefined,
      metadata: { orderStatus },
    };
  }
}

// ======================================================================
// 2. DEMO / MOCK PAYMENT GATEWAY ADAPTER (LOCAL TEST MODE)
// ======================================================================

export class MockPaymentGatewayAdapter implements PaymentGatewayAdapter {
  readonly providerName = "mock";

  async createPaymentIntent(
    params: PaymentIntentParams
  ): Promise<PaymentIntentResult> {
    const demoSessionId = `cf_demo_sess_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    return {
      providerPaymentId: `demo_pay_${params.orderNumber}`,
      clientSecret: demoSessionId,
      status: "pending",
      metadata: {
        demoMode: true,
        paymentSessionId: demoSessionId,
      },
    };
  }

  async verifyWebhookSignature(): Promise<boolean> {
    return true;
  }

  async parseWebhookEvent(
    rawBody: string | Buffer
  ): Promise<PaymentWebhookEventDTO> {
    const rawString =
      typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
    const parsed = JSON.parse(rawString) as Partial<PaymentWebhookEventDTO>;
    return {
      providerEventId: parsed.providerEventId || `demo_evt_${Date.now()}`,
      eventType: parsed.eventType || "payment.succeeded",
      orderId: parsed.orderId,
      orderNumber: parsed.orderNumber,
      providerPaymentId: parsed.providerPaymentId || `demo_pay_${Date.now()}`,
      amountMinor: Number(parsed.amountMinor ?? 0),
      currency: parsed.currency || "INR",
      status: parsed.status || "succeeded",
      rawPayloadDigest: hashToken(rawString),
      timestamp: new Date(),
    };
  }
}

// ======================================================================
// 1b. RAZORPAY PAYMENT GATEWAY ADAPTER (TEST & LIVE READY)
// ======================================================================

export class RazorpayPaymentGatewayAdapter implements PaymentGatewayAdapter {
  readonly providerName = "razorpay";
  private readonly config: RazorpayConfig;

  constructor(config?: RazorpayConfig) {
    const resolved = config ?? getRazorpayConfig();
    if (!resolved) {
      throw new Error(
        "RAZORPAY_NOT_CONFIGURED: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required."
      );
    }
    this.config = resolved;
  }

  private getAuthHeaders(): Record<string, string> {
    const basicToken = Buffer.from(
      `${this.config.keyId}:${this.config.keySecret}`,
      "utf8"
    ).toString("base64");
    return {
      "Content-Type": "application/json",
      Authorization: `Basic ${basicToken}`,
    };
  }

  async createPaymentIntent(
    params: PaymentIntentParams
  ): Promise<PaymentIntentResult> {
    const response = await fetch(`${this.config.baseUrl}/orders`, {
      method: "POST",
      headers: this.getAuthHeaders(),
      body: JSON.stringify({
        amount: params.amountMinor,
        currency: params.currency || "INR",
        receipt: params.orderNumber,
        notes: {
          internal_order_id: params.orderId,
          order_number: params.orderNumber,
          customer_email: params.customerEmail,
        },
      }),
    });

    const data = (await response.json()) as {
      id?: string;
      status?: string;
      error?: { description?: string; code?: string };
    };

    if (!response.ok || !data.id) {
      throw new Error(
        `RAZORPAY_CREATE_ORDER_FAILED: ${data.error?.description || response.statusText}`
      );
    }

    return {
      providerPaymentId: data.id,
      clientSecret: this.config.keyId,
      status: "pending",
      metadata: {
        env: this.config.env,
        razorpayOrderId: data.id,
        razorpayKeyId: this.config.keyId,
      },
    };
  }

  async verifyWebhookSignature(
    params: WebhookVerificationParams
  ): Promise<boolean> {
    const signature = getHeaderCaseInsensitive(
      params.headers,
      "x-razorpay-signature"
    );

    if (!signature) {
      return false;
    }

    const rawString =
      typeof params.rawBody === "string"
        ? params.rawBody
        : params.rawBody.toString("utf8");

    const secret = params.webhookSecret || this.config.webhookSecret;
    const expectedDigest = crypto
      .createHmac("sha256", secret)
      .update(rawString)
      .digest("hex");

    const sigBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");
    const expBuf = Buffer.from(expectedDigest, "utf8");

    if (sigBuf.length !== expBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  async parseWebhookEvent(
    rawBody: string | Buffer
  ): Promise<PaymentWebhookEventDTO> {
    const rawString =
      typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
    const parsed = JSON.parse(rawString) as {
      event?: string;
      created_at?: number;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            status?: string;
            notes?: {
              internal_order_id?: string;
              order_number?: string;
            };
          };
        };
        order?: {
          entity?: {
            id?: string;
            amount?: number;
            currency?: string;
            receipt?: string;
            status?: string;
            notes?: {
              internal_order_id?: string;
              order_number?: string;
            };
          };
        };
      };
    };

    const eventName = parsed.event || "payment.authorized";
    const paymentEntity = parsed.payload?.payment?.entity;
    const orderEntity = parsed.payload?.order?.entity;

    let status: PaymentStatus = "pending";
    let eventType: WebhookEventType = "payment.pending";

    if (
      eventName === "payment.captured" ||
      eventName === "order.paid" ||
      paymentEntity?.status === "captured"
    ) {
      status = "succeeded";
      eventType = "payment.succeeded";
    } else if (
      eventName === "payment.failed" ||
      paymentEntity?.status === "failed"
    ) {
      status = "failed";
      eventType = "payment.failed";
    }

    const providerPaymentId =
      orderEntity?.id || paymentEntity?.order_id || paymentEntity?.id || "unknown";
    const paymentId = paymentEntity?.id || providerPaymentId;

    return {
      providerEventId: `${eventName}_${paymentId}`,
      eventType,
      orderId:
        paymentEntity?.notes?.internal_order_id ||
        orderEntity?.notes?.internal_order_id,
      orderNumber:
        paymentEntity?.notes?.order_number ||
        orderEntity?.notes?.order_number ||
        orderEntity?.receipt,
      providerPaymentId,
      amountMinor: Number(paymentEntity?.amount ?? orderEntity?.amount ?? 0),
      currency: paymentEntity?.currency || orderEntity?.currency || "INR",
      status,
      rawPayloadDigest: hashToken(rawString),
      timestamp: parsed.created_at
        ? new Date(parsed.created_at * 1000)
        : new Date(),
      metadata: {
        eventName,
        razorpayPaymentId: paymentEntity?.id,
        razorpayOrderId: orderEntity?.id || paymentEntity?.order_id,
      },
    };
  }

  async fetchPaymentDetails(
    orderId: string
  ): Promise<PaymentDetailsResult> {
    const response = await fetch(
      `${this.config.baseUrl}/orders/${encodeURIComponent(orderId)}`,
      {
        method: "GET",
        headers: this.getAuthHeaders(),
      }
    );

    const data = (await response.json()) as {
      id?: string;
      amount?: number;
      amount_paid?: number;
      currency?: string;
      status?: string;
      error?: { description?: string };
    };

    if (!response.ok) {
      throw new Error(
        `RAZORPAY_FETCH_ORDER_FAILED: ${data.error?.description || response.statusText}`
      );
    }

    const rzpStatus = (data.status || "").toLowerCase();
    let status: PaymentStatus = "pending";
    if (rzpStatus === "paid") {
      status = "succeeded";
    }

    return {
      providerPaymentId: data.id || orderId,
      amountMinor: Number(data.amount ?? 0),
      currency: data.currency || "INR",
      status,
      verifiedAt: new Date(),
    };
  }
}

export function getActivePaymentGatewayAdapter(): {
  mode: PaymentGatewayMode;
  adapter: PaymentGatewayAdapter;
  env: "sandbox" | "production" | "demo";
} {
  const mode = getPaymentGatewayMode();
  if (mode === "razorpay") {
    const cfg = getRazorpayConfig()!;
    return {
      mode: "razorpay",
      adapter: new RazorpayPaymentGatewayAdapter(cfg),
      env: cfg.env,
    };
  }
  if (mode === "cashfree") {
    const cfg = getCashfreeConfig()!;
    return {
      mode: "cashfree",
      adapter: new CashfreePaymentGatewayAdapter(cfg),
      env: cfg.env,
    };
  }

  return {
    mode: "mock",
    adapter: new MockPaymentGatewayAdapter(),
    env: "demo",
  };
}
