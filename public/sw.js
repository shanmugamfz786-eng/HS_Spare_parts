self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {
    title: "New Order — HS Spare Parts",
    body: "A customer just placed a new order.",
    url: "/admin/orders",
    icon: "/icon.png",
    badge: "/icon.png",
  };

  try {
    const parsed = event.data.json();
    payload = { ...payload, ...parsed };
  } catch {
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || "/icon.png",
      badge: payload.badge || "/icon.png",
      vibrate: [200, 100, 200],
      tag: payload.tag || "hs-admin-order",
      renotify: true,
      data: {
        url: payload.url || "/admin/orders",
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/admin/orders";

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes("/admin") && "focus" in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
