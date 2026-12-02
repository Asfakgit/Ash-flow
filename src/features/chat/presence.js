/*
 * Online status and typing indicators, kept in the Realtime Database (free and
 * cheap for fast-changing values) instead of Firestore.
 *
 *   status/{uid}            { state: "online" | "offline", lastChanged }
 *   typing/{chatId}/{uid}   true (removed when not typing)
 *
 * onDisconnect() makes the server flip these back when the tab closes or the
 * connection drops, so nothing stays "online" or "typing" by mistake.
 */
import {
  ref,
  onValue,
  onDisconnect,
  set,
  remove,
  serverTimestamp,
} from "firebase/database";
import { rtdb } from "../../firebase";

let presenceUid = null;
let presenceDb = null; // the database presence was started on
let stopConnectedListener = null;
let onVisibility = null;

const statusRef = (db, uid) => ref(db, `status/${uid}`);
const setState = (db, uid, state) =>
  set(statusRef(db, uid), { state, lastChanged: serverTimestamp() }).catch(() => {});

/** Marks this user online while the app is open and visible. */
export function startPresence(uid) {
  if (!rtdb || presenceUid === uid) return;
  stopPresence();
  const db = rtdb;
  presenceUid = uid;
  presenceDb = db;

  stopConnectedListener = onValue(ref(db, ".info/connected"), (snap) => {
    if (snap.val() !== true) return;
    // Register the "offline" write on the server first, then go online.
    onDisconnect(statusRef(db, uid))
      .set({ state: "offline", lastChanged: serverTimestamp() })
      .then(() => {
        if (presenceUid === uid && document.visibilityState !== "hidden") setState(db, uid, "online");
      })
      .catch(() => {});
  });

  // Phones keep the socket open in the background: show offline while hidden.
  onVisibility = () => {
    if (!presenceUid) return;
    setState(db, presenceUid, document.visibilityState === "hidden" ? "offline" : "online");
  };
  document.addEventListener("visibilitychange", onVisibility);
}

/** Marks this user offline and stops tracking (used on logout). */
export function stopPresence() {
  if (stopConnectedListener) stopConnectedListener();
  stopConnectedListener = null;
  if (onVisibility) document.removeEventListener("visibilitychange", onVisibility);
  onVisibility = null;
  const uid = presenceUid;
  const db = presenceDb;
  presenceUid = null;
  presenceDb = null;
  if (uid && db) {
    onDisconnect(statusRef(db, uid)).cancel().catch(() => {});
    return setState(db, uid, "offline");
  }
  return Promise.resolve();
}

/** Calls cb({ state, lastChanged } | null) whenever a user's status changes. Returns unsubscribe. */
export function watchStatus(uid, cb) {
  if (!rtdb || !uid) return () => {};
  return onValue(statusRef(rtdb, uid), (snap) => cb(snap.val()), () => cb(null));
}

/** Sets or clears my typing flag in a chat. */
export function setTyping(chatId, uid, isTyping) {
  if (!rtdb || !chatId || !uid) return Promise.resolve();
  const r = ref(rtdb, `typing/${chatId}/${uid}`);
  if (isTyping) {
    onDisconnect(r).remove().catch(() => {});
    return set(r, true).catch(() => {});
  }
  return remove(r).catch(() => {});
}

/** Calls cb(true/false) when the other person starts or stops typing. */
export function watchTyping(chatId, otherUid, cb) {
  if (!rtdb || !chatId || !otherUid) return () => {};
  return onValue(
    ref(rtdb, `typing/${chatId}/${otherUid}`),
    (snap) => cb(snap.val() === true),
    () => cb(false)
  );
}
