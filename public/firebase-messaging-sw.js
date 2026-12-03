// Shows Ash Flow's daily reminder and chat messages when they arrive from
// Firebase Cloud Messaging, even if no Ash Flow tab is open. The payload is the
// FCM web-push JSON.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Safari (iPhone/iPad home-screen app, Mac) cancels a site's push access if a
// push arrives and no notification is shown, so there every push shows one.
const UA = (self.navigator && self.navigator.userAgent) || "";
const APPLE_WEBKIT = /AppleWebKit/.test(UA) && !/Chrome|Chromium|CriOS|Android|Edg/.test(UA);

const setBadge = (value) => {
  const count = Number(value);
  const nav = self.navigator;
  if (!Number.isFinite(count) || !nav || !nav.setAppBadge) return Promise.resolve();
  return (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge()).catch(() => {});
};

const appFocused = () =>
  self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clients) =>
      clients.some(
        (c) => c.focused && c.visibilityState === "visible" && c.url.startsWith(self.registration.scope)
      )
    );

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
  const tag = n.tag || (data.type === "chat_message" ? "chat_" + data.chatId : "ashflow_daily_reminder");
  const show = () =>
    self.registration.showNotification(title, {
      body: n.body || "",
      icon: n.icon || "./icons/icon-192.png",
      badge: "./icons/icon-96.png",
      tag,
      renotify: true,
      data,
    });

  if (data.type === "chat_message") {
    event.waitUntil(
      Promise.all([
        setBadge(data.badge),
        appFocused().then((focused) => {
          // Not looking at Ash Flow (closed, minimised or another app/tab): notify.
          if (!focused) return show();
          // Ash Flow is on screen: the message already appears live there.
          if (!APPLE_WEBKIT) return undefined;
          return show()
            .then(() => self.registration.getNotifications({ tag }))
            .then((list) => list.forEach((item) => item.close()));
        }),
      ])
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
