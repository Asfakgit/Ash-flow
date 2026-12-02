/*
 * Small helpers shared by the chat feature. No Firebase imports here, so this
 * file is safe to load from the main bundle.
 */

export const MESSAGE_PAGE_SIZE = 30;
export const DIRECTORY_PAGE_SIZE = 20;
export const MAX_NOTE_LENGTH = 200;
export const MAX_MESSAGE_LENGTH = 2000;
export const DAILY_REQUEST_LIMIT = 20;
export const DECLINE_COOLDOWN_DAYS = 7;
export const TYPING_IDLE_MS = 3000;
export const MAX_GROUP_MEMBERS = 25; // also enforced in firestore.rules

/** Private chat ids are "uidA_uidB"; group ids never contain "_". */
export const isGroupId = (id) => Boolean(id) && !String(id).includes("_");

const DAY_MS = 24 * 60 * 60 * 1000;

/** Chat id = the two uids sorted alphabetically, joined by "_". */
export const chatIdFor = (a, b) => [a, b].sort().join("_");

/** Request id = sender uid + "_" + receiver uid. */
export const requestIdFor = (from, to) => `${from}_${to}`;

/** The other member of a chat. */
export const otherMember = (members, me) => (members || []).find((m) => m !== me) || "";

/** Display name for a conversation: the group name, or the other person's name. */
export const conversationName = (conv, me, profiles) =>
  conv.kind === "group" || isGroupId(conv.id)
    ? conv.name || "Group"
    : profiles[otherMember(conv.members, me)]?.name || "…";

/** Firestore Timestamp | Date | millis | null → Date | null. */
export const toDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === "function") return value.toDate();
  if (typeof value === "number") return new Date(value);
  return null;
};

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Short time for the chat list: "now", "2m", "1h", "Yesterday", "Mon", "3 Dec". */
export const formatListTime = (value, now = new Date()) => {
  const d = toDate(value);
  if (!d) return "";
  const diff = now - d;
  if (diff < 60 * 1000) return "now";
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)}m`;
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY_MS);
  if (days === 0) return `${Math.floor(diff / 3600000)}h`;
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString("en-IN", { weekday: "short" });
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/** Date separator in a conversation: "Today", "Yesterday", "Mon, 2 Dec". */
export const formatDayLabel = (value, now = new Date()) => {
  const d = toDate(value);
  if (!d) return "Today";
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY_MS);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
};

/** "10:42 am" */
export const formatClock = (value) => {
  const d = toDate(value);
  return d ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "";
};

/** Header status line: "Online", "Last seen 10 min ago", "Last seen yesterday". */
export const formatPresence = (status, now = Date.now()) => {
  if (!status) return "Offline";
  if (status.state === "online") return "Online";
  const at = Number(status.lastChanged) || 0;
  if (!at) return "Offline";
  const diff = now - at;
  if (diff < 60 * 1000) return "Last seen just now";
  if (diff < 60 * 60 * 1000) return `Last seen ${Math.floor(diff / 60000)} min ago`;
  const d = new Date(at);
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(d)) / DAY_MS);
  if (days === 0) return `Last seen ${Math.floor(diff / 3600000)} h ago`;
  if (days === 1) return "Last seen yesterday";
  return `Last seen ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
};

/** Days left before a declined request can be sent again (0 = allowed now). */
export const cooldownDaysLeft = (declinedAt, now = Date.now()) => {
  const d = toDate(declinedAt);
  if (!d) return 0;
  const left = d.getTime() + DECLINE_COOLDOWN_DAYS * DAY_MS - now;
  return left > 0 ? Math.ceil(left / DAY_MS) : 0;
};

/** Initials for an avatar without a photo. */
export const initialsOf = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase() || "?";

/**
 * Shrinks a profile photo (data URL) to a small square JPEG so profile
 * documents stay tiny (the directory loads 20 of them at a time).
 */
export const shrinkAvatar = (dataUrl, size = 96, quality = 0.8) =>
  new Promise((resolve) => {
    if (!dataUrl || !String(dataUrl).startsWith("data:image")) {
      resolve("");
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        const out = canvas.toDataURL("image/jpeg", quality);
        resolve(out.length < 40000 ? out : "");
      } catch {
        resolve("");
      }
    };
    img.onerror = () => resolve("");
    img.src = dataUrl;
  });
