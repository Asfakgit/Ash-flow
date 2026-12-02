/*
 * Signs the current Ash Flow member into Firebase for chat and keeps their
 * chat profile (users/{uid}) in step with their Ash Flow account.
 *
 * Flow: Ash Flow login (username + password, Apps Script) → the app asks the
 * Apps Script for a Firebase custom token ("get_chat_token") → Firebase
 * signInWithCustomToken(). The Firebase session is remembered on the device,
 * so the token is only fetched again after logout or a different user.
 */
import { signInWithCustomToken, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, chatConfigured } from "../../firebase";
import { sendSheetPost, getAuthToken, getAuthUser, getUserAvatar } from "../../Services/SheetService";
import { startPresence, stopPresence } from "./presence";
import { shrinkAvatar } from "./utils";

export class ChatUnavailableError extends Error {}

/** Turns Firebase setup errors into a plain next step for the admin. */
function explainSetupError(err, stage) {
  const code = err?.code || "";
  const text = `${code} ${err?.message || ""}`;
  if (code === "auth/configuration-not-found" || code === "auth/operation-not-allowed") {
    return "Firebase Authentication isn't switched on yet. In the Firebase console open Build → Authentication and click Get started.";
  }
  if (code === "auth/user-disabled") {
    return "Chat is turned off for your account by the admin.";
  }
  if (code === "auth/invalid-custom-token" || code === "auth/custom-token-mismatch") {
    return "The Apps Script's Firebase key is from a different Firebase project than this app. Use the service-account key of the same project.";
  }
  if (code === "unavailable" && stage === "profile") {
    // Firestore reports a missing database the same way as being offline.
    return "Couldn't reach the Firestore database. If your internet is working, the database hasn't been created yet: in the Firebase console open Build → Firestore Database → Create database.";
  }
  if (code === "auth/network-request-failed" || code === "unavailable") {
    return "Couldn't reach Firebase. Check your connection.";
  }
  if (/database .*does not exist|NOT_FOUND|not-found/i.test(text) && stage === "profile") {
    return "The Firestore database hasn't been created yet. In the Firebase console open Build → Firestore Database → Create database.";
  }
  if (code === "permission-denied" && stage === "profile") {
    return "Firestore blocked the request. Deploy the chat rules: firebase deploy --only firestore:rules,firestore:indexes,database";
  }
  return null;
}

async function fetchCustomToken() {
  const token = getAuthToken();
  if (!token) throw new ChatUnavailableError("Please sign in to Ash Flow first.");
  let data;
  try {
    const res = await sendSheetPost({ action: "get_chat_token", token });
    data = res?.data;
  } catch {
    throw new Error("Couldn't reach the Ash Flow server. Check your connection.");
  }
  if (data?.error === "CHAT_MEMBERS_ONLY" || data?.error === "CHAT_OFF") {
    throw new ChatUnavailableError(data.message);
  }
  if (/invalid action|unknown action/i.test(data?.message || "")) {
    // The live Apps Script is older than this app version.
    throw new Error(
      "The Ash Flow server hasn't been updated for chat yet. The admin needs to redeploy the Apps Script as a new version."
    );
  }
  if (!data?.success || !data.customToken) {
    throw new Error(data?.message || "The server did not return a chat sign-in. Redeploy the Apps Script.");
  }
  return data.customToken;
}

/** Creates the profile on first sign-in; afterwards keeps name, photo and lastSeen fresh. */
async function syncProfile(uid, ashUser, username) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  const name = String(ashUser.fullName || ashUser.username || "Ash Flow user").trim().slice(0, 60);
  const avatarUrl = await shrinkAvatar(getUserAvatar(ashUser));

  if (!snap.exists()) {
    const profile = {
      name,
      nameLower: name.toLowerCase(),
      username,
      avatarUrl,
      headline: "",
      skills: [],
      showInDirectory: true,
      createdAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return { id: uid, ...profile };
  }

  const current = snap.data();
  const changes = { lastSeen: serverTimestamp() };
  if (current.name !== name) {
    changes.name = name;
    changes.nameLower = name.toLowerCase();
  }
  if (avatarUrl && current.avatarUrl !== avatarUrl) changes.avatarUrl = avatarUrl;
  await updateDoc(ref, changes);
  return { id: uid, ...current, ...changes };
}

/** Signs in (if needed), syncs the profile and starts presence. Returns { uid, profile }. */
export async function startChatSession() {
  if (!chatConfigured) {
    throw new ChatUnavailableError("Chat isn't set up yet (Firebase settings are missing).");
  }
  const ashUser = getAuthUser();
  if (!ashUser) throw new ChatUnavailableError("Please sign in to Ash Flow first.");
  if (String(ashUser.role).toUpperCase() === "ADMIN") {
    throw new ChatUnavailableError("Chat is only for member accounts.");
  }
  const username = String(ashUser.username || "").toLowerCase();

  await auth.authStateReady();
  let fbUser = auth.currentUser;

  // A remembered Firebase session from a different Ash Flow account, or one the
  // admin has revoked (chat switched off)? Start fresh.
  if (fbUser) {
    let claims = null;
    try {
      ({ claims } = await fbUser.getIdTokenResult());
    } catch {
      claims = null; // revoked or disabled session
    }
    if (!claims || claims.ashflow !== true || claims.username !== username) {
      await signOut(auth).catch(() => {});
      fbUser = null;
    }
  }
  if (!fbUser) {
    const customToken = await fetchCustomToken();
    try {
      fbUser = (await signInWithCustomToken(auth, customToken)).user;
    } catch (err) {
      const hint = explainSetupError(err, "signin");
      throw hint ? new Error(hint) : err;
    }
  }

  let profile;
  try {
    profile = await syncProfile(fbUser.uid, ashUser, username);
  } catch (err) {
    const hint = explainSetupError(err, "profile");
    throw hint ? new Error(hint) : err;
  }
  startPresence(fbUser.uid);
  return { uid: fbUser.uid, profile };
}

/**
 * Asks the Apps Script to send a push notification for a message just sent.
 * The server checks membership and reads the text from Firestore itself.
 * Best effort: chat works the same if this fails.
 */
export async function notifyNewMessage(chatId, messageId) {
  const token = getAuthToken();
  if (!token || !chatId || !messageId) return;
  try {
    await sendSheetPost({ action: "notify_chat", token, chatId, messageId }, 30000);
  } catch {
    // no push this time; the message itself was delivered
  }
}

/** Goes offline and signs out of Firebase (called on Ash Flow logout). */
export async function endChatSession() {
  try {
    await stopPresence();
  } finally {
    await signOut(auth).catch(() => {});
  }
}
