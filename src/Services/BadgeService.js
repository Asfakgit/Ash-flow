// App icon badge for unread chat messages.
//
// - Android app: the launcher badge comes from the chat notifications in the
//   tray (the server puts each chat's unread count on its notification), so
//   reading a chat removes that chat's notification and the badge follows.
// - Web app (installed PWA on a computer, iPhone/iPad home-screen app): the
//   Badging API sets the number directly; the service worker also sets it when
//   a push arrives while Ash Flow is closed.
import { Capacitor } from "@capacitor/core";

const CHAT_TAG = "chat_";

const setWebBadge = (count) => {
  try {
    if (typeof navigator === "undefined") return;
    if (count > 0 && navigator.setAppBadge) navigator.setAppBadge(count).catch(() => {});
    else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
  } catch {
    // Badging API not available
  }
};

// A chat notification is stale once that chat has nothing unread.
const isStale = (tag, unreadByChat) =>
  typeof tag === "string" && tag.startsWith(CHAT_TAG) && !(unreadByChat[tag.slice(CHAT_TAG.length)] > 0);

const clearNativeChatNotifications = async (unreadByChat) => {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const { notifications = [] } = await PushNotifications.getDeliveredNotifications();
  const stale = notifications.filter((n) => isStale(n.tag, unreadByChat));
  if (stale.length) await PushNotifications.removeDeliveredNotifications({ notifications: stale });
};

const clearWebChatNotifications = async (unreadByChat) => {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations.map(async (reg) => {
      if (!reg.getNotifications) return;
      const list = await reg.getNotifications();
      list.forEach((n) => isStale(n.tag, unreadByChat) && n.close());
    })
  );
};

/**
 * Brings the icon badge and the notification tray in line with the unread
 * counts. unreadByChat = { [chatId]: count }; pass {} to clear everything.
 */
export const syncChatBadge = (unreadByChat = {}) => {
  const total = Object.values(unreadByChat).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const work = Capacitor.isNativePlatform()
    ? clearNativeChatNotifications(unreadByChat)
    : (setWebBadge(total), clearWebChatNotifications(unreadByChat));
  return Promise.resolve(work).catch(() => {});
};
