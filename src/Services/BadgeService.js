// App icon badge for unread chat messages.
//
// - Android app: the APK draws each chat's notification with its unread count
//   (AshFlowMessagingService / ChatNotifier) and sets the icon number directly
//   on launchers that need it. Reading a chat removes that chat's notification,
//   and leaving the app keeps one for every chat still unread.
// - Web app (installed PWA on a computer, iPhone/iPad home-screen app): the
//   Badging API sets the number directly; the service worker also sets it when
//   a push arrives while Ash Flow is closed.
import { Capacitor } from "@capacitor/core";
import { setAndroidBadgeCount, showUnreadChatNotifications } from "./ReminderService";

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
    ? Promise.all([clearNativeChatNotifications(unreadByChat), setAndroidBadgeCount(total)])
    : (setWebBadge(total), clearWebChatNotifications(unreadByChat));
  return Promise.resolve(work).catch(() => {});
};

/**
 * Leaving the Android app: every chat that still has unread messages gets a
 * quiet notification (if it has none), because Android only badges the icon
 * while a notification is in the tray. Messages that arrived while the app was
 * open would otherwise leave no badge at all.
 * items = [{ chatId, title, body, count }]
 */
export const showUnreadOnLeave = (items = []) => {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  const unread = items.filter((i) => i.count > 0);
  const total = unread.reduce((sum, i) => sum + i.count, 0);
  return Promise.all([showUnreadChatNotifications(unread), setAndroidBadgeCount(total)]).catch(() => {});
};
