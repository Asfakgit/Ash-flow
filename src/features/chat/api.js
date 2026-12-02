/*
 * Every Firestore read and write the chat feature makes. The security rules in
 * firestore.rules enforce the same rules on the server; the checks here only
 * give friendlier errors.
 *
 * Data layout (see README → Chat):
 *   users/{uid}                    profile
 *   users/{uid}/blocked/{otherUid} { blocker, blocked, createdAt }
 *   requests/{from_to}             connection requests
 *   chats/{uidA_uidB}              chat summary + unread counts
 *   chats/{chatId}/messages/{id}   messages
 *   groups/{groupId}               group chat: name, members, admins, unread, readAt
 *   groups/{groupId}/messages/{id} group messages
 *   reports/{id}                   user reports (write-only, read in the console)
 */
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  collectionGroup,
  doc,
  endAt,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  startAt,
  updateDoc,
  deleteDoc,
  deleteField,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase";
import {
  chatIdFor,
  requestIdFor,
  otherMember,
  MESSAGE_PAGE_SIZE,
  DIRECTORY_PAGE_SIZE,
  MAX_NOTE_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_GROUP_MEMBERS,
  isGroupId,
} from "./utils";

const withId = (snap) => ({ id: snap.id, ...snap.data({ serverTimestamps: "estimate" }) });

// ---------------------------------------------------------------- profiles

const profileCache = new Map();

/** Loads profiles once per session (cached). Missing users come back as null. */
export async function getProfiles(uids) {
  const missing = [...new Set(uids)].filter((u) => u && !profileCache.has(u));
  await Promise.all(
    missing.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, "users", uid));
        profileCache.set(uid, snap.exists() ? withId(snap) : null);
      } catch {
        profileCache.set(uid, null);
      }
    })
  );
  return Object.fromEntries(uids.map((u) => [u, profileCache.get(u) || null]));
}

export const rememberProfile = (profile) => profile?.id && profileCache.set(profile.id, profile);

/** Updates my own headline / skills / directory visibility. */
export async function updateMyProfile(uid, { headline, skills, showInDirectory }) {
  const changes = {
    headline: String(headline || "").trim().slice(0, 80),
    skills: (skills || []).map((s) => String(s).trim().slice(0, 24)).filter(Boolean).slice(0, 10),
    showInDirectory: Boolean(showInDirectory),
  };
  await updateDoc(doc(db, "users", uid), changes);
  const cached = profileCache.get(uid);
  if (cached) profileCache.set(uid, { ...cached, ...changes });
  return changes;
}

/**
 * One page of the people directory (20 at a time), ordered by name.
 * search = name prefix (case-insensitive). cursor = last snapshot of the previous page.
 */
export async function fetchDirectoryPage({ search = "", cursor = null } = {}) {
  const term = search.trim().toLowerCase();
  const parts = [
    collection(db, "users"),
    where("showInDirectory", "==", true),
    orderBy("nameLower"),
  ];
  if (term && cursor) parts.push(startAfter(cursor), endAt(`${term}`));
  else if (term) parts.push(startAt(term), endAt(`${term}`));
  else if (cursor) parts.push(startAfter(cursor));
  parts.push(limit(DIRECTORY_PAGE_SIZE));

  const snap = await getDocs(query(...parts));
  const users = snap.docs.map(withId);
  users.forEach(rememberProfile);
  return {
    users,
    cursor: snap.docs[snap.docs.length - 1] || null,
    hasMore: snap.docs.length === DIRECTORY_PAGE_SIZE,
  };
}

// ---------------------------------------------------------------- live lists

/** My chats, newest first. cb(chats[]) */
export function listenMyChats(uid, cb, onError) {
  const q = query(
    collection(db, "chats"),
    where("members", "array-contains", uid),
    orderBy("lastMessageAt", "desc"),
    limit(50)
  );
  return onSnapshot(q, (snap) => cb(snap.docs.map(withId)), onError);
}

/** Requests I sent and requests sent to me. cb({ sent[], received[] }) */
export function listenMyRequests(uid, cb, onError) {
  let sent = null;
  let received = null;
  const emit = () => sent && received && cb({ sent, received });
  const stopSent = onSnapshot(
    query(collection(db, "requests"), where("from", "==", uid)),
    (snap) => {
      sent = snap.docs.map(withId);
      emit();
    },
    onError
  );
  const stopReceived = onSnapshot(
    query(collection(db, "requests"), where("to", "==", uid)),
    (snap) => {
      received = snap.docs.map(withId);
      emit();
    },
    onError
  );
  return () => {
    stopSent();
    stopReceived();
  };
}

/** Who I blocked and who blocked me. cb({ byMe: Set, me: Set }) */
export function listenBlocks(uid, cb, onError) {
  let byMe = null;
  let me = null;
  const emit = () => byMe && me && cb({ byMe, me });
  const stopMine = onSnapshot(
    collection(db, "users", uid, "blocked"),
    (snap) => {
      byMe = new Set(snap.docs.map((d) => d.id));
      emit();
    },
    onError
  );
  const stopTheirs = onSnapshot(
    query(collectionGroup(db, "blocked"), where("blocked", "==", uid)),
    (snap) => {
      me = new Set(snap.docs.map((d) => d.data().blocker));
      emit();
    },
    onError
  );
  return () => {
    stopMine();
    stopTheirs();
  };
}

// ---------------------------------------------------------------- requests

/** Sends a connection request (or re-sends one that was declined over 7 days ago). */
export async function sendRequest(me, to, note = "") {
  const ref = doc(db, "requests", requestIdFor(me, to));
  const cleanNote = String(note || "").trim().slice(0, MAX_NOTE_LENGTH);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    // Only a declined request can be sent again (rules check the 7-day wait).
    await updateDoc(ref, {
      status: "pending",
      note: cleanNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  await setDoc(ref, {
    from: me,
    to,
    note: cleanNote,
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** Sender cancels their own pending request. */
export const cancelRequest = (me, to) => deleteDoc(doc(db, "requests", requestIdFor(me, to)));

/** Receiver accepts: marks the request accepted AND creates the chat in one batch. */
export async function acceptRequest(me, from) {
  const chatId = chatIdFor(me, from);
  const chatRef = doc(db, "chats", chatId);
  const batch = writeBatch(db);
  batch.update(doc(db, "requests", requestIdFor(from, me)), {
    status: "accepted",
    updatedAt: serverTimestamp(),
  });
  const chatSnap = await getDoc(chatRef);
  if (!chatSnap.exists()) {
    const members = [me, from].sort();
    batch.set(chatRef, {
      members,
      lastMessage: "",
      lastMessageAt: serverTimestamp(),
      lastSenderId: "",
      unread: { [members[0]]: 0, [members[1]]: 0 },
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return chatId;
}

/** Receiver declines. The sender can ask again after 7 days. */
export const declineRequest = (me, from) =>
  updateDoc(doc(db, "requests", requestIdFor(from, me)), {
    status: "declined",
    updatedAt: serverTimestamp(),
  });

// ---------------------------------------------------------------- messages

/** Messages of a private chat or a group (told apart by the id). */
const messagesOf = (chatId) => collection(db, isGroupId(chatId) ? "groups" : "chats", chatId, "messages");

/** Live view of the newest 30 messages. cb(messages[] newest-first, oldestSnapshot) */
export function listenLatestMessages(chatId, cb, onError) {
  const q = query(
    messagesOf(chatId),
    orderBy("createdAt", "desc"),
    limit(MESSAGE_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map(withId), snap.docs[snap.docs.length - 1] || null),
    onError
  );
}

/** The 30 messages before `cursor` (a message snapshot). One-time read. */
export async function fetchOlderMessages(chatId, cursor) {
  const snap = await getDocs(
    query(
      messagesOf(chatId),
      orderBy("createdAt", "desc"),
      startAfter(cursor),
      limit(MESSAGE_PAGE_SIZE)
    )
  );
  return {
    messages: snap.docs.map(withId),
    cursor: snap.docs[snap.docs.length - 1] || cursor,
    hasMore: snap.docs.length === MESSAGE_PAGE_SIZE,
  };
}

/** Adds the message, updates the chat summary and bumps their unread count — one batch. */
export async function sendMessage(chatId, me, members, text) {
  const clean = String(text || "").trim();
  if (!clean) return;
  if (clean.length > MAX_MESSAGE_LENGTH) throw new Error(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);
  const them = otherMember(members, me);
  const batch = writeBatch(db);
  const messageRef = doc(collection(db, "chats", chatId, "messages"));
  batch.set(messageRef, {
    senderId: me,
    text: clean,
    createdAt: serverTimestamp(),
    seen: false,
  });
  batch.update(doc(db, "chats", chatId), {
    lastMessage: clean.slice(0, 200),
    lastMessageAt: serverTimestamp(),
    lastSenderId: me,
    [`unread.${them}`]: increment(1),
  });
  await batch.commit();
  return messageRef.id;
}

/** Opening a chat: my unread → 0 and their messages → seen. */
export async function markChatRead(chatId, me, myUnread, unseenMessageIds) {
  if (!myUnread && !unseenMessageIds.length) return;
  const batch = writeBatch(db);
  if (myUnread) batch.update(doc(db, "chats", chatId), { [`unread.${me}`]: 0 });
  unseenMessageIds.slice(0, 450).forEach((id) =>
    batch.update(doc(db, "chats", chatId, "messages", id), { seen: true })
  );
  await batch.commit();
}

// ---------------------------------------------------------------- group chats
//
// The security rules allow one membership change per write, so creating a group
// with several people is: create (just me) → add each member in turn.

const groupRef = (groupId) => doc(db, "groups", groupId);
const cleanGroupName = (name) => String(name || "").trim().slice(0, 60);
const cleanGroupDescription = (text) => String(text || "").trim().slice(0, 200);

/** My groups, newest activity first. cb(groups[]) */
export function listenMyGroups(uid, cb, onError) {
  const q = query(
    collection(db, "groups"),
    where("members", "array-contains", uid),
    orderBy("lastMessageAt", "desc"),
    limit(50)
  );
  return onSnapshot(q, (snap) => cb(snap.docs.map(withId)), onError);
}

/** Adds one member (admins only; must be one of my connections). */
export const addGroupMember = (groupId, uid) =>
  updateDoc(groupRef(groupId), {
    members: arrayUnion(uid),
    [`unread.${uid}`]: 0,
    [`readAt.${uid}`]: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

/**
 * Creates a group with me as creator + admin, then adds the chosen members.
 * Returns { groupId, failed: [uid] } — people the rules refused (blocked, chat off, …).
 */
export async function createGroup(me, { name, description = "", memberIds = [] }) {
  const cleanName = cleanGroupName(name);
  if (!cleanName) throw new Error("Give the group a name.");
  const others = [...new Set(memberIds)].filter((u) => u && u !== me);
  if (others.length + 1 > MAX_GROUP_MEMBERS) {
    throw new Error(`A group can have up to ${MAX_GROUP_MEMBERS} members.`);
  }
  const ref = doc(collection(db, "groups"));
  await setDoc(ref, {
    name: cleanName,
    description: cleanGroupDescription(description),
    createdBy: me,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    members: [me],
    admins: [me],
    lastMessage: "",
    lastMessageAt: serverTimestamp(),
    lastSenderId: "",
    unread: { [me]: 0 },
    readAt: { [me]: serverTimestamp() },
  });
  const failed = [];
  for (const uid of others) {
    try {
      await addGroupMember(ref.id, uid);
    } catch (err) {
      console.warn("Couldn't add", uid, err);
      failed.push(uid);
    }
  }
  return { groupId: ref.id, failed };
}

/** Admins rename the group or change its description. */
export const updateGroupInfo = (groupId, { name, description }) => {
  const cleanName = cleanGroupName(name);
  if (!cleanName) return Promise.reject(new Error("Give the group a name."));
  return updateDoc(groupRef(groupId), {
    name: cleanName,
    description: cleanGroupDescription(description),
    updatedAt: serverTimestamp(),
  });
};

/** Admins remove a member (only the creator can remove another admin). */
export const removeGroupMember = (groupId, uid) =>
  updateDoc(groupRef(groupId), {
    members: arrayRemove(uid),
    admins: arrayRemove(uid),
    [`unread.${uid}`]: deleteField(),
    [`readAt.${uid}`]: deleteField(),
    updatedAt: serverTimestamp(),
  });

/** I leave. If I'm the last admin, the longest-standing member becomes admin. */
export function leaveGroup(groupId, me, group) {
  const remaining = (group.members || []).filter((u) => u !== me);
  const admins = (group.admins || []).filter((u) => u !== me);
  return updateDoc(groupRef(groupId), {
    members: arrayRemove(me),
    admins: admins.length || !remaining.length ? arrayRemove(me) : [remaining[0]],
    [`unread.${me}`]: deleteField(),
    [`readAt.${me}`]: deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/** Admins make a member admin; the creator (or the admin themselves) removes it. */
export const setGroupAdmin = (groupId, uid, makeAdmin) =>
  updateDoc(groupRef(groupId), {
    admins: makeAdmin ? arrayUnion(uid) : arrayRemove(uid),
    updatedAt: serverTimestamp(),
  });

/** Adds the message, updates the group summary and bumps everyone else's unread count. */
export async function sendGroupMessage(groupId, me, members, text) {
  const clean = String(text || "").trim();
  if (!clean) return;
  if (clean.length > MAX_MESSAGE_LENGTH) throw new Error(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);
  const bumps = {};
  members.filter((u) => u !== me).forEach((u) => {
    bumps[`unread.${u}`] = increment(1);
  });
  const batch = writeBatch(db);
  const messageRef = doc(messagesOf(groupId));
  batch.set(messageRef, { senderId: me, text: clean, createdAt: serverTimestamp() });
  batch.update(groupRef(groupId), {
    lastMessage: clean.slice(0, 200),
    lastMessageAt: serverTimestamp(),
    lastSenderId: me,
    ...bumps,
  });
  await batch.commit();
  return messageRef.id;
}

/** Opening a group: my unread → 0 and my read time → now (drives "Seen by"). */
export const markGroupRead = (groupId, me) =>
  updateDoc(groupRef(groupId), {
    [`unread.${me}`]: 0,
    [`readAt.${me}`]: serverTimestamp(),
  });

// ---------------------------------------------------------------- blocking & reports

/**
 * Blocks a user: adds them to my blocked list and stops any pending request
 * between us (cancels mine, declines theirs).
 */
export async function blockUser(me, other, { sentPending = false, receivedPending = false } = {}) {
  const batch = writeBatch(db);
  batch.set(doc(db, "users", me, "blocked", other), {
    blocker: me,
    blocked: other,
    createdAt: serverTimestamp(),
  });
  if (sentPending) batch.delete(doc(db, "requests", requestIdFor(me, other)));
  if (receivedPending) {
    batch.update(doc(db, "requests", requestIdFor(other, me)), {
      status: "declined",
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export const unblockUser = (me, other) => deleteDoc(doc(db, "users", me, "blocked", other));

/** Saves a report for the admin to review in the Firebase console. */
export const reportUser = (me, other, reason) =>
  addDoc(collection(db, "reports"), {
    reporter: me,
    reported: other,
    reason: String(reason || "").trim().slice(0, 500),
    createdAt: serverTimestamp(),
  });
