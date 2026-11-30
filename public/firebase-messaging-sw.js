// Shows Ash Flow's daily reminder when it arrives from Firebase Cloud Messaging,
// even if no Ash Flow tab is open. The payload is the FCM web-push JSON.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { body: event.data ? event.data.text() : "" } };
  }
  const n = payload.notification || {};
  const title = n.title || "Ash Flow";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: n.body || "",
      icon: n.icon || "./favicon.png",
      badge: "./favicon.png",
      tag: n.tag || "ashflow_daily_reminder",
      renotify: true,
      data: payload.data || {},
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const appUrl = self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const open = clients.find((c) => c.url.startsWith(appUrl));
      if (open) return open.focus();
      return self.clients.openWindow(appUrl);
    })
  );
});
