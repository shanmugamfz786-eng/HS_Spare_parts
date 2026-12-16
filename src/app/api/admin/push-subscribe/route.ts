import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdminUser } from "@/features/auth/service";
import { ROLES, hasRole } from "@/lib/auth/rbac";
import {
  getAdminPushSubscriptions,
  getPublicVapidKey,
  isAdminPushConfigured,
  removeAdminPushSubscription,
  saveAdminPushSubscription,
} from "@/lib/notifications/admin-push";

const subscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

async function requireAdminActor() {
  const user = await getCurrentAdminUser();
  if (
    !user ||
    user.roles.includes(ROLES.CUSTOMER) ||
    !hasRole(user.roles, [
      ROLES.ADMINISTRATOR,
      ROLES.SUPER_ADMINISTRATOR,
      ROLES.ORDER_MANAGER,
      ROLES.CATALOGUE_MANAGER,
    ])
  ) {
    return null;
  }
  return user;
}

export async function GET() {
  const admin = await requireAdminActor();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const subs = await getAdminPushSubscriptions();
  return NextResponse.json({
    configured: isAdminPushConfigured(),
    publicKey: getPublicVapidKey(),
    subscribedCount: subs.length,
  });
}

export async function POST(request: Request) {
  const admin = await requireAdminActor();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = subscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid push subscription payload" },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent") || undefined;
    const count = await saveAdminPushSubscription(parsed.data.subscription, {
      userId: admin.id,
      userAgent,
    });

    return NextResponse.json({ success: true, subscribedCount: count });
  } catch {
    return NextResponse.json(
      { error: "Failed to save push subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const admin = await requireAdminActor();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { endpoint?: string };
    if (!body?.endpoint) {
      return NextResponse.json({ error: "Missing endpoint" }, { status: 400 });
    }
    const count = await removeAdminPushSubscription(body.endpoint);
    return NextResponse.json({ success: true, subscribedCount: count });
  } catch {
    return NextResponse.json(
      { error: "Failed to remove push subscription" },
      { status: 500 }
    );
  }
}
