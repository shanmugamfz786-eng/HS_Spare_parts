import "server-only";
import * as webpush from "web-push";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { siteSettings } from "@/lib/db/schema/admin";

const ADMIN_PUSH_SETTINGS_KEY = "admin_push_subscriptions";

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId?: string;
  userAgent?: string;
  createdAt: string;
}

function getVapidConfig(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  if (!publicKey || !privateKey) {
    return null;
  }
  const email = process.env.ADMIN_ALERT_EMAIL?.trim() || "hsspareparts01@gmail.com";
  const subject = email.startsWith("mailto:") ? email : `mailto:${email}`;
  return { publicKey, privateKey, subject };
}

export function isAdminPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

export function getPublicVapidKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

export async function getAdminPushSubscriptions(): Promise<StoredPushSubscription[]> {
  if (!isDatabaseConfigured()) return [];
  const db = getDb();
  if (!db) return [];

  try {
    const rows = await db
      .select({ value: siteSettings.value })
      .from(siteSettings)
      .where(eq(siteSettings.key, ADMIN_PUSH_SETTINGS_KEY))
      .limit(1);

    const raw = rows[0]?.value;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is StoredPushSubscription =>
        Boolean(item && typeof item === "object" && typeof item.endpoint === "string" && item.keys?.p256dh && item.keys?.auth)
    );
  } catch {
    return [];
  }
}

async function persistAdminPushSubscriptions(
  subs: StoredPushSubscription[]
): Promise<void> {
  if (!isDatabaseConfigured()) return;
  const db = getDb();
  if (!db) return;

  await db
    .insert(siteSettings)
    .values({
      key: ADMIN_PUSH_SETTINGS_KEY,
      value: subs,
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: subs,
        updatedAt: new Date(),
      },
    });
}

export async function saveAdminPushSubscription(
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  meta?: { userId?: string; userAgent?: string }
): Promise<number> {
  const existing = await getAdminPushSubscriptions();
  const filtered = existing.filter((s) => s.endpoint !== sub.endpoint);
  const next: StoredPushSubscription[] = [
    ...filtered,
    {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
      userId: meta?.userId,
      userAgent: meta?.userAgent,
      createdAt: new Date().toISOString(),
    },
  ];
  await persistAdminPushSubscriptions(next);
  return next.length;
}

export async function removeAdminPushSubscription(endpoint: string): Promise<number> {
  const existing = await getAdminPushSubscriptions();
  const next = existing.filter((s) => s.endpoint !== endpoint);
  await persistAdminPushSubscriptions(next);
  return next.length;
}

export async function sendAdminOrderPushNotification(params: {
  orderNumber: string;
  amountMinor: number;
  statusLabel: string;
}): Promise<void> {
  const vapid = getVapidConfig();
  if (!vapid) return;

  const subs = await getAdminPushSubscriptions();
  if (subs.length === 0) return;

  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const amountRupees = (params.amountMinor / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  const payload = JSON.stringify({
    title: `New Order #${params.orderNumber}`,
    body: `Rs. ${amountRupees} • ${params.statusLabel}`,
    url: "/admin/orders",
    icon: "/icon.png",
    badge: "/icon.png",
    tag: `order-${params.orderNumber}`,
  });

  const expiredEndpoints = new Set<string>();

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payload
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    const remaining = subs.filter((s) => !expiredEndpoints.has(s.endpoint));
    await persistAdminPushSubscriptions(remaining).catch(() => {});
  }
}
