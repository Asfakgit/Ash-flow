// Daily reminder: settings are stored on the server (Reminders sheet) and the
// server sends the push through Firebase at the chosen time. Devices without
// Firebase push (the desktop app, or a browser when Firebase isn't configured)
// show the reminder themselves while the app is open.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { firebaseConfig, firebaseVapidKey } from "../firebaseConfig";
import {
  sendSheetPost,
  getAuthToken,
  getAuthUser,
  getCachedTransactions,
  getDataRows,
  getRowVal,
  formatDateDisplay,
  getFeatureControls,
} from "./SheetService";

export const PUSH_TOKEN_KEY = "ashflow_push_token";
const PUSH_CAPS_KEY = "ashflow_push_caps";
const SETTINGS_KEY_PREFIX = "ashflow_reminder_";
const LOCAL_FIRED_KEY_PREFIX = "ashflow_reminder_fired_";
const SEND_WINDOW_MINUTES = 90;
// Same as REMINDER_EARLY_OFFSET_SECONDS in .code.gs: a reminder is treated as
// due this long before its chosen time. Only the trigger moment moves; the time
// shown and saved, and the day the summary covers, stay as the user chose.
export const REMINDER_EARLY_OFFSET_MS = 45 * 1000;
export const REMINDER_CHANNEL_ID = "daily_reminders";
export const CHAT_CHANNEL_ID = "chat_messages";

// Shared Firebase settings (environment values, with built-in fallbacks).
const FIREBASE_CONFIG = firebaseConfig;
const VAPID_KEY = firebaseVapidKey;

export const DEFAULT_REMINDER = {
  enabled: false,
  time: "21:00",
  days: [0, 1, 2, 3, 4, 5, 6],
  timezone: "Asia/Kolkata",
  deviceCount: 0,
  pushConfigured: false,
};

// ---------- Platform ----------

export const getReminderPlatform = () => {
  if (Capacitor.isNativePlatform()) return Capacitor.getPlatform(); // "android" | "ios"
  if (typeof navigator !== "undefined" && /electron/i.test(navigator.userAgent)) return "desktop";
  return "web";
};

const firebaseWebConfigured = () =>
  Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId && VAPID_KEY);

// Android only registers once google-services.json is in the build; the same
// env flag guards it so the app never calls Firebase without a config.
const firebaseNativeConfigured = () => Boolean(FIREBASE_CONFIG.projectId);

/** "push" = Firebase delivers it, "local" = the app shows it while open, "none" = unavailable. */
export const getDeliveryMode = () => {
  const platform = getReminderPlatform();
  if (platform === "android" || platform === "ios") return firebaseNativeConfigured() ? "push" : "none";
  if (platform === "desktop") return "local";
  if (
    firebaseWebConfigured() &&
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "Notification" in window
  ) {
    return "push";
  }
  return typeof window !== "undefined" && "Notification" in window ? "local" : "none";
};

/** Why a browser has no notifications, in words the user can act on. */
export const getUnavailableHint = () => {
  if (typeof window === "undefined") return "";
  const platform = getReminderPlatform();
  if (platform !== "web") return "";
  // Browsers only offer notifications on https:// or localhost, not http://<ip>.
  if (!window.isSecureContext) {
    return "Notifications need a secure link. Open Ash Flow with https:// (or on localhost), not http://.";
  }
  const ios = getIOSInfo();
  if (ios) {
    // Apple allows web push only for sites added to the Home Screen (iOS 16.4+);
    // inside a Chrome or Safari tab there is no notification support at all.
    if (ios.version && ios.version < 1604) {
      return "Notifications need iOS 16.4 or later. Update your iPhone in Settings → General → Software Update, then add Ash Flow to the Home Screen.";
    }
    if (!ios.standalone) {
      const how = ios.chrome
        ? "In Chrome, tap the Share button (in the address bar), then Add to Home Screen."
        : "Tap Share, then Add to Home Screen.";
      return `On iPhone, notifications only work from the Home Screen app. ${how} Open Ash Flow from the new Home Screen icon and turn notifications on there.`;
    }
  }
  return "";
};

/** iPhone/iPad details for notification help; null on other devices. */
export const getIOSInfo = () => {
  if (typeof navigator === "undefined" || Capacitor.isNativePlatform()) return null;
  const ua = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!isIOS) return null;
  // "iPhone OS 16_4" / "CPU OS 17_1" (iPad in desktop mode reports macOS: version unknown).
  const m = ua.match(/(?:iPhone|CPU) OS (\d+)_(\d+)/);
  return {
    version: m ? Number(m[1]) * 100 + Number(m[2]) : 0, // 16.4 → 1604
    chrome: /CriOS/.test(ua),
    standalone:
      window.navigator.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches),
  };
};

const safeGet = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const safeSet = (key, value) => {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: ignore
  }
};

const userKey = () => String(getAuthUser()?.username || "default").toLowerCase();
export const getStoredPushToken = () => safeGet(PUSH_TOKEN_KEY) || "";

// ---------- Notifications on/off for this device (Settings switch) ----------

const NOTIFY_OFF_KEY_PREFIX = "ashflow_notifications_off_";
export const NOTIFICATIONS_CHANGED_EVENT = "ashflow_notifications_changed";

/** True when the user switched notifications off on this device. */
export const areNotificationsOff = () => safeGet(NOTIFY_OFF_KEY_PREFIX + userKey()) === "1";

const setNotificationsOffFlag = (off) => {
  safeSet(NOTIFY_OFF_KEY_PREFIX + userKey(), off ? "1" : null);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
};

// ---------- Settings ----------

export const getCachedReminder = () => {
  try {
    const raw = safeGet(SETTINGS_KEY_PREFIX + userKey());
    return raw ? { ...DEFAULT_REMINDER, ...JSON.parse(raw) } : { ...DEFAULT_REMINDER };
  } catch {
    return { ...DEFAULT_REMINDER };
  }
};

const cacheReminder = (reminder) => {
  safeSet(SETTINGS_KEY_PREFIX + userKey(), JSON.stringify(reminder));
  window.dispatchEvent(new Event("ashflow_reminder_updated"));
};

const postAuthed = async (payload) => {
  const token = getAuthToken();
  if (!token) throw new Error("Not signed in.");
  const res = await sendSheetPost({ ...payload, token });
  const data = res?.data;
  if (!data || data.success === false) {
    throw new Error(data?.message || "The server did not accept the request.");
  }
  return data;
};

const localTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  } catch {
    return "Asia/Kolkata";
  }
};

export const fetchReminder = async () => {
  try {
    const data = await postAuthed({ action: "get_reminder" });
    const merged = { ...DEFAULT_REMINDER, ...data.reminder };
    cacheReminder(merged);
    return merged;
  } catch {
    return getCachedReminder();
  }
};

export const saveReminder = async (changes) => {
  const previous = getCachedReminder();
  const next = { ...previous, ...changes, timezone: localTimezone() };
  cacheReminder(next);
  // A new time should be able to fire again today on this device too (saving
  // the same time keeps today's "shown" mark, so it never shows twice).
  if (next.time !== previous.time) safeSet(LOCAL_FIRED_KEY_PREFIX + userKey(), null);
  const data = await postAuthed({
    action: "save_reminder",
    enabled: next.enabled,
    time: next.time,
    days: next.days,
    timezone: next.timezone,
  });
  const merged = { ...next, ...data.reminder };
  cacheReminder(merged);
  return merged;
};

// ---------- Permission & device registration ----------

export const getNotificationPermission = async () => {
  const platform = getReminderPlatform();
  if (platform === "android" || platform === "ios") {
    if (!firebaseNativeConfigured()) return "unavailable";
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const perm = await PushNotifications.checkPermissions();
    return perm.receive === "granted" ? "granted" : perm.receive === "denied" ? "denied" : "default";
  }
  if (typeof window === "undefined" || !("Notification" in window)) return "unavailable";
  return Notification.permission;
};

const withTimeout = (promise, ms, message) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);

const getNativePushToken = async (prompt) => {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  let perm = await PushNotifications.checkPermissions();
  if (perm.receive !== "granted") {
    if (!prompt) return { ok: false, reason: "permission" };
    perm = await PushNotifications.requestPermissions();
  }
  if (perm.receive !== "granted") return { ok: false, reason: "denied" };

  if (Capacitor.getPlatform() === "android") {
    await PushNotifications.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: "Daily reminders",
      description: "Your daily lending and borrowing summary",
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: "#10B981",
    });
    await PushNotifications.createChannel({
      id: CHAT_CHANNEL_ID,
      name: "Chat messages",
      description: "New messages from your Ash Flow chats",
      importance: 5,
      visibility: 0, // lock screen shows it exists, not the text
      vibration: true,
      lights: true,
      lightColor: "#34C759",
    });
  }

  const handles = [];
  try {
    const token = await withTimeout(
      new Promise((resolve, reject) => {
        PushNotifications.addListener("registration", (t) => resolve(t.value)).then((h) => handles.push(h));
        PushNotifications.addListener("registrationError", (e) =>
          reject(new Error(e?.error || "Device registration failed."))
        ).then((h) => handles.push(h));
        PushNotifications.register().catch(reject);
      }),
      20000,
      "Device registration timed out."
    );
    return { ok: true, token };
  } finally {
    handles.forEach((h) => h.remove());
  }
};

let webMessagingPromise = null;
const getWebPushToken = async (prompt) => {
  if (Notification.permission !== "granted") {
    if (!prompt) return { ok: false, reason: "permission" };
    const result = await Notification.requestPermission();
    if (result !== "granted") return { ok: false, reason: "denied" };
  }

  if (!webMessagingPromise) {
    webMessagingPromise = (async () => {
      const [{ initializeApp, getApps }, messagingMod] = await Promise.all([
        import("firebase/app"),
        import("firebase/messaging"),
      ]);
      if (!(await messagingMod.isSupported())) return null;
      const app = getApps()[0] || initializeApp(FIREBASE_CONFIG);
      return { messaging: messagingMod.getMessaging(app), getToken: messagingMod.getToken };
    })();
  }
  const web = await webMessagingPromise;
  if (!web) return { ok: false, reason: "unsupported" };

  const registration = await navigator.serviceWorker.register("./firebase-messaging-sw.js");
  await navigator.serviceWorker.ready;
  const token = await web.getToken(web.messaging, {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: registration,
  });
  return token ? { ok: true, token } : { ok: false, reason: "no-token" };
};

/**
 * Makes sure this device can receive the reminder. With prompt=false it never
 * shows a permission dialog (used silently on app start).
 */
export const registerThisDevice = async ({ prompt = false } = {}) => {
  const result = await registerDevice(prompt);
  // Turning notifications on anywhere (reminder switch, chat banner) undoes "off".
  if (prompt && result.ok && areNotificationsOff()) setNotificationsOffFlag(false);
  return result;
};

const registerDevice = async (prompt) => {
  const mode = getDeliveryMode();
  const platform = getReminderPlatform();

  if (mode === "none") return { ok: false, mode, reason: "unavailable", message: getUnavailableHint() };
  // Switched off in Settings: only an explicit "turn on" registers again.
  if (!prompt && areNotificationsOff()) return { ok: false, mode, reason: "off" };

  if (mode === "local") {
    if (platform === "desktop") return { ok: true, mode };
    if (Notification.permission === "granted") return { ok: true, mode };
    if (!prompt) return { ok: false, mode, reason: "permission" };
    const result = await Notification.requestPermission();
    return result === "granted" ? { ok: true, mode } : { ok: false, mode, reason: "denied" };
  }

  try {
    const result =
      platform === "android" || platform === "ios"
        ? await getNativePushToken(prompt)
        : await getWebPushToken(prompt);
    if (!result.ok) return { ...result, mode };

    // What this build can do, so the server picks the right push format.
    const capabilities = await getPushCapabilities();
    if (result.token !== getStoredPushToken() || prompt || safeGet(PUSH_CAPS_KEY) !== capabilities) {
      const data = await postAuthed({
        action: "register_push_token",
        pushToken: result.token,
        platform,
        capabilities,
      });
      safeSet(PUSH_TOKEN_KEY, result.token);
      safeSet(PUSH_CAPS_KEY, capabilities);
      cacheReminder({ ...getCachedReminder(), ...data.reminder });
    }
    return { ok: true, mode };
  } catch (err) {
    return { ok: false, mode, reason: "error", message: err.message };
  }
};

/** Settings switch: on = register this device (asks for permission if needed). */
export const turnNotificationsOn = () => registerThisDevice({ prompt: true });

/** Settings switch: off = the server stops sending reminders and chat pushes here. */
export const turnNotificationsOff = async () => {
  setNotificationsOffFlag(true);
  await unregisterThisDevice();
};

export const unregisterThisDevice = async () => {
  const token = getStoredPushToken();
  if (!token) return;
  try {
    await postAuthed({ action: "unregister_push_token", pushToken: token });
  } catch {
    // Server will drop the token on its own once it stops working
  }
  safeSet(PUSH_TOKEN_KEY, null);
};

// ---------- Android: native notification helper ----------

// Native helper in android/app (BackgroundPlugin.java). Older APKs don't have
// it; every call then fails quietly.
const AshFlowBackground = registerPlugin("AshFlowBackground");

/** Android only: what this APK can do ({ chatNotifications }). null elsewhere or on old builds. */
export const getBackgroundDeliveryStatus = async () => {
  if (getReminderPlatform() !== "android") return null;
  try {
    return await AshFlowBackground.status();
  } catch {
    return null;
  }
};

/**
 * "chat_native_v1" when this Android build draws chat notifications itself
 * (with the unread count); "" elsewhere and on older APKs.
 */
const getPushCapabilities = async () => {
  const status = await getBackgroundDeliveryStatus();
  return status?.chatNotifications ? "chat_native_v1" : "";
};

/** Android: posts quiet notifications for unread chats with none in the tray. */
export const showUnreadChatNotifications = async (items) => {
  if (getReminderPlatform() !== "android" || !items.length) return;
  try {
    await AshFlowBackground.showUnreadChats({ items });
  } catch {
    // Older APK without this method
  }
};

/** Android: icon number for launchers that take it directly (Huawei, Honor, Vivo, …). */
export const setAndroidBadgeCount = async (count) => {
  if (getReminderPlatform() !== "android") return;
  try {
    await AshFlowBackground.setBadgeCount({ count });
  } catch {
    // Older APK without this method
  }
};

// ---------- Today's summary (same rules as PersonBalance) ----------

const capitalize = (name) =>
  String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const formatRupees = (n) =>
  `₹${Math.round(Math.abs(Number(n) || 0)).toLocaleString("en-IN")}`;

export const buildTodaySummary = (transactions = getCachedTransactions(), now = new Date()) =>
  buildDaySummary(transactions, formatDateDisplay(now));

const TYPE_LABELS = {
  lent: "Lent",
  borrowed: "Borrowed",
  "partial payment": "Partial payment",
};

/**
 * Activity on one day (dayKey = "dd/mm/yyyy") plus the current totals.
 * `today.entries` lists that day's transactions, newest first.
 */
export const buildDaySummary = (transactions = getCachedTransactions(), dayKey = formatDateDisplay(new Date())) => {
  const todayKey = dayKey;
  const rows = [...getDataRows(transactions)].sort(
    (a, b) => (Number(getRowVal(a, 0, "id", 0)) || 0) - (Number(getRowVal(b, 0, "id", 0)) || 0)
  );

  const balance = {};
  const closed = {};
  const today = { lent: 0, borrowed: 0, received: 0, paid: 0, lentTo: [], borrowedFrom: [], count: 0, entries: [] };

  rows.forEach((row) => {
    const rawPerson = getRowVal(row, 1, "person", "");
    if (!String(rawPerson).trim()) return;
    const person = capitalize(rawPerson);
    const amount = parseFloat(getRowVal(row, 2, "amount", 0)) || 0;
    const type = String(getRowVal(row, 3, "type", "")).trim().toLowerCase() || "lent";
    const notes = String(getRowVal(row, 5, "notes", "")).toLowerCase();
    const isToday = formatDateDisplay(getRowVal(row, 4, "date", "")) === todayKey;
    const before = balance[person] || 0;
    balance[person] = before;

    if (type.includes("settled")) {
      if (notes.includes("full payment") || notes.includes("close account")) {
        if (isToday && before > 0) today.received += before;
        if (isToday && before < 0) today.paid += -before;
        balance[person] = 0;
        closed[person] = true;
      } else if (before > 0) {
        if (isToday) today.received += Math.min(amount, before);
        balance[person] = Math.max(0, before - amount);
      } else if (before < 0) {
        if (isToday) today.paid += Math.min(amount, -before);
        balance[person] = Math.min(0, before + amount);
      }
    } else if (type === "lent") {
      balance[person] = before + amount;
      closed[person] = false;
      if (isToday) {
        today.lent += amount;
        if (!today.lentTo.includes(person)) today.lentTo.push(person);
      }
    } else if (type === "borrowed") {
      balance[person] = before - amount;
      closed[person] = false;
      if (isToday) {
        today.borrowed += amount;
        if (!today.borrowedFrom.includes(person)) today.borrowedFrom.push(person);
      }
    } else if (type === "partial payment") {
      if (before > 0) {
        balance[person] = before - amount;
        if (isToday) today.received += amount;
      } else if (before < 0) {
        balance[person] = before + amount;
        if (isToday) today.paid += amount;
      }
      closed[person] = false;
    }
    if (isToday) {
      today.count += 1;
      today.entries.unshift({
        id: getRowVal(row, 0, "id", today.count),
        person,
        amount,
        type: type.includes("settled") ? "settled" : type,
        label: type.includes("settled") ? "Settled" : TYPE_LABELS[type] || capitalize(type),
        method: getRowVal(row, 6, "method", getRowVal(row, 6, "paymentMethod", "")) || "",
      });
    }
  });

  let toGet = 0;
  let toPay = 0;
  Object.entries(balance).forEach(([p, b]) => {
    if (closed[p] || Math.abs(b) < 0.01) return;
    if (b > 0) toGet += b;
    else toPay += -b;
  });

  return { date: todayKey, today, totals: { toGet, toPay, net: toGet - toPay } };
};

export const formatReminderMessage = (summary, now = new Date()) => {
  const t = summary.today;
  // Same short line as the server's push (see formatReminderMessage_ in .code.gs).
  const body =
    t.count === 0 ? "No new entries today" : `${t.count} ${t.count === 1 ? "entry" : "entries"} today · Tap to view`;
  const day = now.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return { title: `Today's summary · ${day}`, body, date: summary.date };
};

const showLocalNotification = async (message) => {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    const n = new Notification(message.title, {
      body: message.body,
      icon: "./favicon.png",
      tag: "ashflow_daily_reminder",
    });
    n.onclick = () => {
      window.focus();
      n.close();
      openDaySummary(message.date);
    };
    return true;
  } catch {
    return false;
  }
};

// ---------- Test ----------

export const sendTestReminder = async () => {
  const mode = getDeliveryMode();
  if (mode === "push" && getStoredPushToken()) {
    const data = await postAuthed({ action: "send_test_reminder" });
    return { ok: true, via: "push", message: data.message };
  }
  const shown = await showLocalNotification(formatReminderMessage(buildTodaySummary()));
  if (!shown) throw new Error("Notifications are blocked on this device.");
  return { ok: true, via: "local" };
};

// ---------- Local scheduler (desktop / browsers without Firebase) ----------

/** The moment the reminder check compares against: now plus the early offset. */
const reminderTargetClock = (now = new Date()) => new Date(now.getTime() + REMINDER_EARLY_OFFSET_MS);

/**
 * The reminder occurrence to act on at the target clock: today's, or
 * yesterday's when the check only ran after midnight (late-evening times).
 * Otherwise the next one (today's or tomorrow's), so the loop can time it.
 * { past, due }: past = ms the target clock is past `due` (negative = not yet).
 * null when there is nothing to show or wait for.
 */
const findReminderOccurrence = (reminder, target) => {
  if (!reminder.enabled || getFeatureControls().reminder === "off") return null;
  const [h, m] = String(reminder.time || "21:00").split(":").map(Number);
  let upcoming = null;
  // Yesterday, today, tomorrow (relative to the target clock's date).
  for (const dayOffset of [-1, 0, 1]) {
    // The Date constructor handles month/year ends and DST days.
    const due = new Date(target.getFullYear(), target.getMonth(), target.getDate() + dayOffset, h, m);
    if (!reminder.days.includes(due.getDay())) continue;
    const past = target.getTime() - due.getTime();
    if (past >= 0 && past <= SEND_WINDOW_MINUTES * 60000) return { past, due };
    if (past < 0 && !upcoming) upcoming = { past, due };
  }
  return upcoming;
};

/** Starts the in-app reminder check. Returns a stop function. */
export const startLocalReminderLoop = () => {
  if (getDeliveryMode() !== "local") return () => {};

  const TICK_MS = 30000;
  let exactTimer = null;

  const tick = () => {
    if (areNotificationsOff()) return;
    const reminder = getCachedReminder();
    // Judge everything on the target clock, so date, weekday and the "shown
    // today" key belong to the intended reminder moment, even just before midnight.
    const occurrence = findReminderOccurrence(reminder, reminderTargetClock());
    if (!occurrence) return;
    if (occurrence.past < 0) {
      // Due before the next regular tick: wake up exactly at the trigger moment.
      if (-occurrence.past <= TICK_MS && !exactTimer) {
        exactTimer = setTimeout(() => {
          exactTimer = null;
          tick();
        }, -occurrence.past + 50);
      }
      return;
    }
    // Keyed by the occurrence's own date, so one just before midnight is
    // remembered as the next day's and never shown twice.
    const firedKey = LOCAL_FIRED_KEY_PREFIX + userKey();
    const dayKey = formatDateDisplay(occurrence.due);
    if (safeGet(firedKey) === dayKey) return;
    // Mark first so a tick and the exact timer can't both show it.
    safeSet(firedKey, dayKey);
    const summary = buildDaySummary(getCachedTransactions(), dayKey);
    showLocalNotification(formatReminderMessage(summary, occurrence.due)).then((shown) => {
      if (!shown) safeSet(firedKey, null);
    });
  };

  tick();
  const timer = setInterval(tick, TICK_MS);
  return () => {
    clearInterval(timer);
    clearTimeout(exactTimer);
  };
};

/** Foreground pushes on Android aren't shown by the system; surface them in-app. */
export const listenForForegroundPush = (onMessage) => {
  const platform = getReminderPlatform();
  if ((platform !== "android" && platform !== "ios") || !firebaseNativeConfigured()) return () => {};
  let handle;
  let stopped = false;
  import("@capacitor/push-notifications").then(({ PushNotifications }) => {
    PushNotifications.addListener("pushNotificationReceived", (n) => {
      onMessage({ title: n.title || "Ash Flow", body: n.body || "", data: n.data || {} });
    }).then((h) => {
      if (stopped) h.remove();
      else handle = h;
    });
  });
  return () => {
    stopped = true;
    if (handle) handle.remove();
  };
};

// ---------- Opening the day-summary popup from a notification tap ----------

const OPEN_SUMMARY_EVENT = "ashflow_open_day_summary";
const SUMMARY_URL_PARAM = "daySummary";

// ---------- Opening a chat from a chat-message notification ----------

export const OPEN_CHAT_EVENT = "ashflow_open_chat";
const CHAT_URL_PARAM = "openChat";
let pendingChatOpen = null; // tapped before chat was ready (e.g. a cold start)

const requestChatOpen = (chatId) => {
  if (!chatId || !/^[A-Za-z0-9_-]{1,120}$/.test(chatId)) return;
  pendingChatOpen = chatId;
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: { chatId } }));
};

/** The chat a notification asked to open, if chat wasn't ready yet. Clears it. */
export const takePendingChatOpen = () => {
  const id = pendingChatOpen;
  pendingChatOpen = null;
  return id;
};

const normalizeDayKey = (date) => {
  const key = date ? formatDateDisplay(date) : "";
  return /^\d{2}\/\d{2}\/\d{4}$/.test(key) ? key : formatDateDisplay(new Date());
};

/** Opens the day-summary popup (dayKey "dd/mm/yyyy"; defaults to today). */
export const openDaySummary = (date) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_SUMMARY_EVENT, { detail: { date: normalizeDayKey(date) } }));
};

/**
 * Calls onOpen(dayKey) whenever a reminder notification is tapped:
 * Android/iOS push taps, web push clicks (service worker), in-app notifications,
 * and a ?daySummary= link the service worker opens when no tab was open.
 */
export const listenForSummaryOpen = (onOpen) => {
  if (typeof window === "undefined") return () => {};
  const cleanups = [];

  const onEvent = (e) => onOpen(e.detail?.date || normalizeDayKey());
  window.addEventListener(OPEN_SUMMARY_EVENT, onEvent);
  cleanups.push(() => window.removeEventListener(OPEN_SUMMARY_EVENT, onEvent));

  // Opened from a web push click while no tab was open.
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has(CHAT_URL_PARAM)) {
      const chatId = url.searchParams.get(CHAT_URL_PARAM);
      url.searchParams.delete(CHAT_URL_PARAM);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      requestChatOpen(chatId);
    }
    if (url.searchParams.has(SUMMARY_URL_PARAM)) {
      const date = url.searchParams.get(SUMMARY_URL_PARAM);
      url.searchParams.delete(SUMMARY_URL_PARAM);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      onOpen(normalizeDayKey(date));
    }
  } catch {
    // ignore malformed URLs
  }

  // Web push click while a tab is open.
  if ("serviceWorker" in navigator) {
    const onSwMessage = (e) => {
      if (e.data?.type === "open_day_summary") onOpen(normalizeDayKey(e.data.date));
      if (e.data?.type === "open_chat") requestChatOpen(e.data.chatId);
    };
    navigator.serviceWorker.addEventListener("message", onSwMessage);
    cleanups.push(() => navigator.serviceWorker.removeEventListener("message", onSwMessage));
  }

  // Android/iOS: tapping the system notification (also after a cold start).
  const platform = getReminderPlatform();
  if ((platform === "android" || platform === "ios") && firebaseNativeConfigured()) {
    let handle;
    let stopped = false;
    import("@capacitor/push-notifications").then(({ PushNotifications }) => {
      PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
        const data = action?.notification?.data || {};
        // One listener for every push type (Android hands a cold-start tap to
        // the first listener only).
        if (data.type === "chat_message") {
          requestChatOpen(data.chatId);
          return;
        }
        if (data.type && data.type !== "daily_reminder") return;
        onOpen(normalizeDayKey(data.date));
      }).then((h) => {
        if (stopped) h.remove();
        else handle = h;
      });
    });
    cleanups.push(() => {
      stopped = true;
      if (handle) handle.remove();
    });
  }

  return () => cleanups.forEach((fn) => fn());
};
