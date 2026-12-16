"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellRing, CheckCircle2, Loader2, X } from "lucide-react";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function AdminPushToggle() {
  const [supported, setSupported] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      return;
    }

    setSupported(true);
    if (Notification.permission === "denied") {
      setPermissionDenied(true);
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/push-subscribe", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          configured?: boolean;
          publicKey?: string | null;
        };
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setPublicKey(data.publicKey || null);

        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        if (reg) {
          const existingSub = await reg.pushManager.getSubscription();
          if (!cancelled && existingSub) {
            setIsSubscribed(true);
          }
        }
      } catch {
        // Ignore silent probe failures
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!supported || !configured || dismissed) {
    return null;
  }

  const handleEnableNotifications = async () => {
    if (!publicKey) return;
    setLoading(true);
    setStatusMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPermissionDenied(permission === "denied");
        setStatusMessage("Notification permission was not granted.");
        setLoading(false);
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const saveRes = await fetch("/api/admin/push-subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });

      if (saveRes.ok) {
        setIsSubscribed(true);
        setStatusMessage("Mobile order notifications enabled!");
      } else {
        setStatusMessage("Could not save notification subscription.");
      }
    } catch {
      setStatusMessage("Failed to enable browser notifications.");
    } finally {
      setLoading(false);
    }
  };

  if (isSubscribed) {
    return (
      <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs text-emerald-900">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">
            {statusMessage || "Mobile Order Push Notifications are Active on this device."}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss notification banner"
          className="text-emerald-700 hover:text-emerald-950 p-0.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-ember/30 bg-orange-50/70 px-4 py-2.5 text-xs text-gray-900">
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-ember/15 text-ember flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4" />
        </div>
        <div>
          <span className="font-bold block">Get Instant New Order Alerts on This Device</span>
          <span className="text-[11px] text-gray-600">
            {permissionDenied
              ? "Notifications are blocked in your browser settings. Allow notifications for this site to receive mobile alerts."
              : statusMessage || "Receive push notifications whenever a customer places an order, even when the browser is closed."}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-auto">
        {!permissionDenied && (
          <button
            type="button"
            onClick={handleEnableNotifications}
            disabled={loading || !publicKey}
            className="btn-primary py-1.5 px-3 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span>Enable Alerts</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="text-gray-400 hover:text-gray-700 p-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
