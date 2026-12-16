"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/features/auth/service";
import { hashToken } from "@/lib/security";
import { decrementInMemoryProductStock } from "@/server/catalogue/demo-state";
import { invalidateAdminCache } from "@/features/admin/service";
import {
  defaultDrizzlePaymentStore,
  initiateOrderPayment,
} from "./service";
import {
  CashfreePaymentGatewayAdapter,
  RazorpayPaymentGatewayAdapter,
  getActivePaymentGatewayAdapter,
  getPaymentGatewayMode,
  type PaymentGatewayMode,
} from "./providers";

export interface PaymentGatewayConfigDTO {
  mode: PaymentGatewayMode;
  env: "sandbox" | "production" | "demo";
  label: string;
}

export async function getPaymentGatewayConfigAction(): Promise<PaymentGatewayConfigDTO> {
  const { mode, env } = getActivePaymentGatewayAdapter();
  return {
    mode,
    env,
    label:
      mode === "razorpay"
        ? `Razorpay Secure Checkout (${env === "production" ? "Live" : "Test"})`
        : mode === "cashfree"
          ? `Cashfree Secure Checkout (${env === "production" ? "Live" : "Sandbox"})`
          : "Demo Payment Gateway (Test Mode)",
  };
}

export interface InitiateCheckoutPaymentResult {
  success: boolean;
  error?: string;
  data?: {
    mode: PaymentGatewayMode;
    env: "sandbox" | "production" | "demo";
    providerPaymentId: string;
    paymentSessionId?: string;
    checkoutUrl?: string;
  };
}

export async function initiateCheckoutPaymentAction(input: {
  orderId: string;
  idempotencyKey: string;
}): Promise<InitiateCheckoutPaymentResult> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Please sign in to initiate payment." };
    }

    const order = await defaultDrizzlePaymentStore.findOrderById(input.orderId);
    if (!order || (order.userId && order.userId !== user.id)) {
      return { success: false, error: "Order not found or access denied." };
    }

    const { mode, adapter, env } = getActivePaymentGatewayAdapter();
    const intent = await initiateOrderPayment(
      {
        orderId: order.id,
        customerEmail: order.guestEmail || user.email,
        customerPhone: order.guestPhone || user.phone || null,
        idempotencyKey: `pay_${input.idempotencyKey}`,
      },
      adapter
    );

    return {
      success: true,
      data: {
        mode,
        env,
        providerPaymentId: intent.providerPaymentId,
        paymentSessionId: intent.clientSecret,
        checkoutUrl: intent.checkoutUrl,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to initiate payment session.",
    };
  }
}

export async function completeDemoPaymentAction(input: {
  orderId: string;
  outcome: "succeeded" | "failed";
  methodLabel?: string;
}): Promise<{ success: boolean; error?: string; paymentStatus?: string }> {
  try {
    if (getPaymentGatewayMode() !== "mock") {
      return {
        success: false,
        error: "Demo payment completion is disabled when Cashfree live/sandbox is active.",
      };
    }

    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Please sign in to complete payment." };
    }

    const order = await defaultDrizzlePaymentStore.findOrderById(input.orderId);
    if (!order || (order.userId && order.userId !== user.id)) {
      return { success: false, error: "Order not found or access denied." };
    }

    if (order.paymentStatus === "succeeded") {
      return { success: true, paymentStatus: "succeeded" };
    }

    const evtId = `demo_evt_${order.orderNumber}_${Date.now()}`;
    const payId = `demo_pay_${order.orderNumber}_${Date.now()}`;
    const digest = hashToken(`${evtId}:${input.outcome}`);

    if (input.outcome === "succeeded") {
      const items = await defaultDrizzlePaymentStore.getOrderItems(order.id);
      const reservations =
        await defaultDrizzlePaymentStore.getActiveStockReservations(order.id);

      await defaultDrizzlePaymentStore.commitPaymentSuccess({
        orderId: order.id,
        provider: "mock",
        providerPaymentId: payId,
        amountMinor: order.totalMinor,
        currency: order.currency,
        idempotencyKey: evtId,
        verifiedAt: new Date(),
        stockAction: reservations.length > 0 ? "commit" : "recommit",
        orderItems: items,
        webhookEvent: {
          providerEventId: evtId,
          eventType: "payment.succeeded",
          payloadDigest: digest,
        },
        note: `Demo Payment Gateway (${input.methodLabel || "UPI / Card"}) simulated success.`,
      });

      for (const item of items) {
        if (item.productId) {
          decrementInMemoryProductStock(item.productId, item.quantity);
        }
      }
      invalidateAdminCache("products");
      revalidatePath("/admin/products");
      revalidatePath("/products");
      revalidatePath("/");
    } else {
      await defaultDrizzlePaymentStore.recordPaymentFailure({
        orderId: order.id,
        provider: "mock",
        providerPaymentId: payId,
        amountMinor: order.totalMinor,
        currency: order.currency,
        idempotencyKey: evtId,
        failureReason: `Demo Payment Gateway (${input.methodLabel || "UPI / Card"}) simulated failure.`,
        webhookEvent: {
          providerEventId: evtId,
          eventType: "payment.failed",
          payloadDigest: digest,
        },
      });
    }

    revalidatePath("/account/orders");
    revalidatePath(`/account/orders/${order.orderNumber}`);
    revalidatePath("/admin/orders");
    revalidatePath("/admin");

    return { success: true, paymentStatus: input.outcome };
  } catch (err: unknown) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to process demo payment.",
    };
  }
}

export async function verifyCashfreeReturnAction(input: {
  orderId: string;
  orderNumber: string;
}): Promise<{ success: boolean; error?: string; paymentStatus?: string }> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Please sign in to verify payment." };
    }

    const order = await defaultDrizzlePaymentStore.findOrderById(input.orderId);
    if (!order || (order.userId && order.userId !== user.id)) {
      return { success: false, error: "Order not found or access denied." };
    }

    if (order.paymentStatus === "succeeded") {
      return { success: true, paymentStatus: "succeeded" };
    }

    const adapter = new CashfreePaymentGatewayAdapter();
    const details = await adapter.fetchPaymentDetails(input.orderNumber);

    if (details.status === "succeeded") {
      const items = await defaultDrizzlePaymentStore.getOrderItems(order.id);
      const reservations =
        await defaultDrizzlePaymentStore.getActiveStockReservations(order.id);
      const evtId = `cf_return_${details.providerPaymentId}`;

      await defaultDrizzlePaymentStore.commitPaymentSuccess({
        orderId: order.id,
        provider: "cashfree",
        providerPaymentId: details.providerPaymentId,
        amountMinor: order.totalMinor,
        currency: order.currency,
        idempotencyKey: evtId,
        verifiedAt: details.verifiedAt || new Date(),
        stockAction: reservations.length > 0 ? "commit" : "recommit",
        orderItems: items,
        webhookEvent: {
          providerEventId: evtId,
          eventType: "payment.succeeded",
          payloadDigest: hashToken(`${evtId}:PAID`),
        },
        note: "Cashfree payment verified on checkout return.",
      });

      revalidatePath("/account/orders");
      revalidatePath(`/account/orders/${order.orderNumber}`);
      revalidatePath("/admin/orders");
    }

    return { success: true, paymentStatus: details.status };
  } catch (err: unknown) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not verify Cashfree payment status.",
    };
  }
}

export async function verifyRazorpayPaymentAction(input: {
  orderId: string;
  razorpayOrderId: string;
}): Promise<{ success: boolean; error?: string; paymentStatus?: string }> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Please sign in to verify payment." };
    }

    const order = await defaultDrizzlePaymentStore.findOrderById(input.orderId);
    if (!order || (order.userId && order.userId !== user.id)) {
      return { success: false, error: "Order not found or access denied." };
    }

    if (order.paymentStatus === "succeeded") {
      return { success: true, paymentStatus: "succeeded" };
    }

    const adapter = new RazorpayPaymentGatewayAdapter();
    const details = await adapter.fetchPaymentDetails(input.razorpayOrderId);

    if (details.status === "succeeded") {
      if (
        details.amountMinor !== order.totalMinor ||
        details.currency.toUpperCase() !== order.currency.toUpperCase()
      ) {
        return {
          success: false,
          error: "Payment amount or currency mismatch detected.",
        };
      }

      const items = await defaultDrizzlePaymentStore.getOrderItems(order.id);
      const reservations =
        await defaultDrizzlePaymentStore.getActiveStockReservations(order.id);
      const evtId = `rzp_return_${details.providerPaymentId}`;

      await defaultDrizzlePaymentStore.commitPaymentSuccess({
        orderId: order.id,
        provider: "razorpay",
        providerPaymentId: details.providerPaymentId,
        amountMinor: details.amountMinor,
        currency: details.currency,
        idempotencyKey: evtId,
        verifiedAt: details.verifiedAt || new Date(),
        stockAction: reservations.length > 0 ? "commit" : "recommit",
        orderItems: items,
        webhookEvent: {
          providerEventId: evtId,
          eventType: "payment.succeeded",
          payloadDigest: hashToken(`${evtId}:PAID`),
        },
        note: "Razorpay payment verified on checkout completion.",
      });

      revalidatePath("/account/orders");
      revalidatePath(`/account/orders/${order.orderNumber}`);
      revalidatePath("/admin/orders");
    }

    return { success: true, paymentStatus: details.status };
  } catch (err: unknown) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not verify Razorpay payment status.",
    };
  }
}
