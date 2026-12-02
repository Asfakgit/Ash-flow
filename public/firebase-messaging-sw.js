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
  const data = payload.data || {};
  const title = n.title || "Ash Flow";
  const show = () =>
    self.registration.showNotification(title, {
      body: n.body || "",
      icon: n.icon || "./favicon.png",
      badge: "./favicon.png",
      tag: n.tag || "ashflow_daily_reminder",
      renotify: true,
      data,
    });

  if (data.type === "chat_message") {
    // Ash Flow is open and on screen: the message already appears live there.
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        const visible = clients.some((c) => c.visibilityState === "visible" && c.url.startsWith(self.registration.scope));
        return visible ? undefined : show();
      })
    );
    return;
  }
  event.waitUntil(show());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const appUrl = self.registration.scope;
  const data = event.notification.data || {};
  const isChat = data.type === "chat_message" && data.chatId;
  const message = isChat
    ? { type: "open_chat", chatId: data.chatId }
    : { type: "open_day_summary", date: data.date || "" };
  const url = isChat
    ? appUrl + "?openChat=" + encodeURIComponent(data.chatId)
    : appUrl + "?daySummary=" + encodeURIComponent(data.date || "");
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const open = clients.find((c) => c.url.startsWith(appUrl));
      if (open) {
        // The open tab shows the chat / the day's summary popup.
        open.postMessage(message);
        return open.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
