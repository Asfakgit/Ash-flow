/*
 * Chat state shared by the navbar badge and the chat screen.
 *
 * After a member logs in it loads the Firebase code (code-split), signs in with
 * the Ash Flow account, and keeps three live lists: my chats, my requests and
 * blocks. Screens use useChat() to read them and to run actions (connect,
 * accept, block, …), which show a toast when they finish.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Snackbar, Alert } from "@mui/material";
import {
  chatIdFor,
  conversationName,
  cooldownDaysLeft,
  otherMember,
  toDate,
  DAILY_REQUEST_LIMIT,
} from "./utils";
import { ChatContext } from "./hooks";
import { ThemeContext } from "../../ThemeContext";
import { firebaseConfig } from "../../firebaseConfig";
import { OPEN_CHAT_EVENT, takePendingChatOpen } from "../../Services/ReminderService";
import { syncChatBadge, showUnreadOnLeave } from "../../Services/BadgeService";

const ChatScreen = lazy(() => import("./components/ChatScreen"));

const FIREBASE_READY = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId && firebaseConfig.databaseURL
);

// Sign-in and sign-out run one after another (React StrictMode mounts twice in dev).
let sessionQueue = Promise.resolve();
const queue = (fn) => {
  const next = sessionQueue.then(fn, fn);
  sessionQueue = next.catch(() => {});
  return next;
};

const EMPTY_BLOCKS = { byMe: new Set(), me: new Set() };

export function ChatProvider({ currentUser, children }) {
  // The admin turns chat on per member (Admin → member → Controls). When it's
  // off, chat is hidden and any Firebase session is signed out (cleanup below).
  const { featureControls } = useContext(ThemeContext);
  const chatAllowed = featureControls?.chat === "on";
  const eligible = Boolean(
    FIREBASE_READY && chatAllowed && currentUser?.username && currentUser.role !== "ADMIN"
  );
  const username = eligible ? String(currentUser.username).toLowerCase() : null;

  const [core, setCore] = useState(null);
  const [status, setStatus] = useState({ state: "idle", error: "" });
  const [uid, setUid] = useState(null);
  const [me, setMe] = useState(null);
  const [chats, setChats] = useState(null); // null = still loading
  const [groups, setGroups] = useState(null);
  const [requests, setRequests] = useState(null);
  const [blocks, setBlocks] = useState(EMPTY_BLOCKS);
  const [profiles, setProfiles] = useState({});
  const [screenOpen, setScreenOpen] = useState(false);
  const [screenLoaded, setScreenLoaded] = useState(false);
  const [activeChatId, setActiveChatId] = useState(null);
  const [tab, setTab] = useState("chats");
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, severity = "success") => setToast({ message, severity, key: Date.now() }), []);

  // ---------------------------------------------------------------- session
  useEffect(() => {
    if (!username) return undefined;
    let cancelled = false;
    const stops = [];
    setStatus({ state: "loading", error: "" });

    const onListenError = (err) => {
      console.error("Chat listener error:", err);
      if (!cancelled) setStatus({ state: "error", error: err?.message || "Chat lost its connection." });
    };

    // A Firestore index that is still being built (right after the rules are
    // deployed) shouldn't take chat down: show an empty list for now and retry.
    const indexBuilding = (err) =>
      err?.code === "failed-precondition" && /index/i.test(err?.message || "");
    const listenWithRetry = (start, setData, label) => {
      let stop = () => {};
      let timer = null;
      const subscribe = () => {
        stop = start(setData, (err) => {
          if (cancelled) return;
          if (indexBuilding(err)) {
            console.warn(`Chat: ${label} index is still building, retrying in 30 s.`);
            setData((prev) => prev ?? []);
            timer = setTimeout(subscribe, 30000);
            return;
          }
          onListenError(err);
        });
      };
      subscribe();
      return () => {
        clearTimeout(timer);
        stop();
      };
    };

    queue(async () => {
      const mod = await import("./core");
      if (cancelled) return;
      setCore(mod);
      try {
        const session = await mod.startChatSession();
        if (cancelled) return;
        mod.rememberProfile(session.profile);
        setUid(session.uid);
        setMe(session.profile);
        stops.push(listenWithRetry((cb, onErr) => mod.listenMyChats(session.uid, cb, onErr), setChats, "chats"));
        stops.push(listenWithRetry((cb, onErr) => mod.listenMyGroups(session.uid, cb, onErr), setGroups, "groups"));
        stops.push(mod.listenMyRequests(session.uid, setRequests, onListenError));
        stops.push(mod.listenBlocks(session.uid, setBlocks, onListenError));
        setStatus({ state: "ready", error: "" });
      } catch (err) {
        if (cancelled) return;
        console.warn("Chat unavailable:", err);
        setStatus({
          state: err instanceof mod.ChatUnavailableError ? "unavailable" : "error",
          error: err?.message || "Couldn't start chat.",
        });
      }
    }).catch(() => !cancelled && setStatus({ state: "error", error: "Couldn't load chat." }));

    return () => {
      cancelled = true;
      stops.forEach((stop) => stop());
      setUid(null);
      setMe(null);
      setChats(null);
      setGroups(null);
      setRequests(null);
      setBlocks(EMPTY_BLOCKS);
      setProfiles({});
      setActiveChatId(null);
      setScreenOpen(false);
      // Logged out or switched account: go offline and sign out of Firebase.
      queue(() => import("./core").then((mod) => mod.endChatSession()));
    };
  }, [username]);

  // ---------------------------------------------------------------- profiles of people in my lists
  const neededUids = useMemo(() => {
    if (!uid) return [];
    const set = new Set();
    (chats || []).forEach((c) => set.add(otherMember(c.members, uid)));
    (groups || []).forEach((g) => (g.members || []).forEach((m) => set.add(m)));
    set.delete(uid);
    (requests?.received || []).forEach((r) => set.add(r.from));
    (requests?.sent || []).forEach((r) => set.add(r.to));
    blocks.byMe.forEach((u) => set.add(u));
    set.delete("");
    return [...set].sort();
  }, [uid, chats, groups, requests, blocks]);

  const neededKey = neededUids.join(",");
  useEffect(() => {
    if (!core || !neededUids.length) return;
    let cancelled = false;
    core.getProfiles(neededUids).then((found) => {
      if (!cancelled) setProfiles((prev) => ({ ...prev, ...found }));
    });
    return () => {
      cancelled = true;
    };
    // neededKey stands in for the array's contents
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, neededKey]);

  const addProfiles = useCallback((list) => {
    setProfiles((prev) => {
      const next = { ...prev };
      list.forEach((p) => {
        if (p?.id) next[p.id] = p;
      });
      return next;
    });
  }, []);

  // ---------------------------------------------------------------- derived state
  const isBlocked = useCallback((other) => blocks.byMe.has(other) || blocks.me.has(other), [blocks]);

  const visibleChats = useMemo(
    () => (chats || []).filter((c) => !isBlocked(otherMember(c.members, uid))),
    [chats, uid, isBlocked]
  );

  const receivedPending = useMemo(
    () =>
      (requests?.received || [])
        .filter((r) => r.status === "pending" && !isBlocked(r.from))
        .sort((a, b) => (toDate(b.createdAt) || 0) - (toDate(a.createdAt) || 0)),
    [requests, isBlocked]
  );

  const sentPending = useMemo(
    () =>
      (requests?.sent || [])
        .filter((r) => r.status === "pending" && !isBlocked(r.to))
        .sort((a, b) => (toDate(b.createdAt) || 0) - (toDate(a.createdAt) || 0)),
    [requests, isBlocked]
  );

  const myGroups = useMemo(() => groups || [], [groups]);

  /** Private chats and groups together, newest activity first. */
  const conversations = useMemo(
    () =>
      [
        ...visibleChats.map((c) => ({ ...c, kind: "direct" })),
        ...myGroups.map((g) => ({ ...g, kind: "group" })),
      ].sort((a, b) => (toDate(b.lastMessageAt) || 0) - (toDate(a.lastMessageAt) || 0)),
    [visibleChats, myGroups]
  );

  /** People I'm connected to (open private chat, not blocked) — who I can add to groups. */
  const connections = useMemo(
    () => visibleChats.map((c) => otherMember(c.members, uid)).filter(Boolean),
    [visibleChats, uid]
  );

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (Number(c.unread?.[uid]) || 0), 0),
    [conversations, uid]
  );

  // ---------------------------------------------------------------- app icon badge
  // "chatId:count,…" of chats with unread messages; null until both lists load.
  const unreadKey = useMemo(() => {
    if (!uid || chats === null || groups === null) return null;
    return conversations
      .map((c) => [c.id, Number(c.unread?.[uid]) || 0])
      .filter(([, n]) => n > 0)
      .map(([id, n]) => `${id}:${n}`)
      .join(",");
  }, [conversations, uid, chats, groups]);
  useEffect(() => {
    if (unreadKey === null) return;
    const unreadByChat = Object.fromEntries(
      unreadKey
        .split(",")
        .filter(Boolean)
        .map((pair) => {
          const at = pair.lastIndexOf(":");
          return [pair.slice(0, at), Number(pair.slice(at + 1))];
        })
    );
    // Runs whenever the live unread counts change (also when a chat is read on
    // another device), so it never acts on an old snapshot.
    syncChatBadge(unreadByChat);
  }, [unreadKey]);
  // Android: leaving the app keeps a notification (and so an icon badge) for
  // every chat that still has unread messages, including ones that arrived
  // while the app was open.
  const unreadItemsRef = useRef([]);
  useEffect(() => {
    unreadItemsRef.current = uid
      ? conversations
          .map((c) => {
            const count = Number(c.unread?.[uid]) || 0;
            return {
              chatId: c.id,
              title: conversationName(c, uid, profiles),
              body: c.lastMessage || `${count} new ${count === 1 ? "message" : "messages"}`,
              count,
            };
          })
          .filter((item) => item.count > 0)
      : [];
  }, [conversations, uid, profiles]);
  useEffect(() => {
    if (!username) return undefined;
    const onHide = () => {
      if (document.visibilityState === "hidden") showUnreadOnLeave(unreadItemsRef.current);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [username]);

  // Signed out or chat turned off: no badge and no chat notifications left behind.
  useEffect(() => {
    if (!username) return undefined;
    return () => {
      syncChatBadge({});
    };
  }, [username]);

  /** Requests I've sent today (for the 20-a-day limit). */
  const sentToday = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return (requests?.sent || []).filter((r) => (toDate(r.createdAt) || 0) >= start).length;
  }, [requests]);

  /**
   * The connection button for another user:
   * blocked → hidden · message · requested · accept · cooldown (declined < 7 days ago) · connect
   */
  const connectionFor = useCallback(
    (other) => {
      if (!uid || !other || other === uid) return { state: "self" };
      if (isBlocked(other)) return { state: "blocked" };
      const chatId = chatIdFor(uid, other);
      const sent = (requests?.sent || []).find((r) => r.to === other);
      const received = (requests?.received || []).find((r) => r.from === other);
      if ((chats || []).some((c) => c.id === chatId) || sent?.status === "accepted" || received?.status === "accepted") {
        return { state: "message", chatId };
      }
      if (sent?.status === "pending") return { state: "requested" };
      if (received?.status === "pending") return { state: "accept", request: received };
      if (sent?.status === "declined") {
        const daysLeft = cooldownDaysLeft(sent.updatedAt);
        if (daysLeft > 0) return { state: "cooldown", daysLeft };
      }
      return { state: "connect" };
    },
    [uid, chats, requests, isBlocked]
  );

  // ---------------------------------------------------------------- actions
  const run = useCallback(
    async (fn, success) => {
      try {
        const result = await fn();
        if (success) notify(success);
        return result;
      } catch (err) {
        console.error(err);
        const denied = err?.code === "permission-denied";
        notify(denied ? "That isn't allowed right now." : err?.message || "Something went wrong.", "error");
        return undefined;
      }
    },
    [notify]
  );

  const openScreen = useCallback((nextTab) => {
    setScreenLoaded(true);
    setScreenOpen(true);
    if (nextTab) setTab(nextTab);
  }, []);

  const openChat = useCallback(
    (chatId) => {
      setActiveChatId(chatId);
      setTab("chats");
      openScreen();
    },
    [openScreen]
  );

  // Tapped a chat notification: open that chat once chat has signed in.
  const pushChatRef = useRef(null);
  const [pushTick, setPushTick] = useState(0);
  useEffect(() => {
    const onOpen = (e) => {
      takePendingChatOpen(); // handled here
      pushChatRef.current = e.detail?.chatId || null;
      setPushTick((n) => n + 1);
    };
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    pushChatRef.current = pushChatRef.current || takePendingChatOpen();
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, []);
  useEffect(() => {
    if (status.state !== "ready" || !pushChatRef.current) return;
    const chatId = pushChatRef.current;
    pushChatRef.current = null;
    openChat(chatId);
  }, [status.state, pushTick, openChat]);

  const actions = useMemo(
    () => ({
      sendRequest: async (other, note, { quiet = false } = {}) => {
        if (sentToday >= DAILY_REQUEST_LIMIT) {
          notify(`You can send up to ${DAILY_REQUEST_LIMIT} requests a day. Try again tomorrow.`, "warning");
          return false;
        }
        const state = connectionFor(other).state;
        if (state !== "connect") return false;
        // run() returns undefined on failure; the request write itself returns nothing.
        const done = await run(async () => {
          await core.sendRequest(uid, other, note);
          return true;
        }, quiet ? null : "Request sent");
        return done === true;
      },
      cancelRequest: (other) => run(() => core.cancelRequest(uid, other), "Request cancelled"),
      acceptRequest: async (other) => {
        const chatId = await run(() => core.acceptRequest(uid, other), "Request accepted");
        return chatId;
      },
      declineRequest: (other) => run(() => core.declineRequest(uid, other), "Request declined"),
      blockUser: async (other) => {
        const sent = (requests?.sent || []).find((r) => r.to === other);
        const received = (requests?.received || []).find((r) => r.from === other);
        await run(
          () =>
            core.blockUser(uid, other, {
              sentPending: sent?.status === "pending",
              receivedPending: received?.status === "pending",
            }),
          "User blocked"
        );
        if (activeChatId === chatIdFor(uid, other)) setActiveChatId(null);
      },
      unblockUser: (other) => run(() => core.unblockUser(uid, other), "User unblocked"),
      reportUser: (other, reason) => run(() => core.reportUser(uid, other, reason), "Report sent. Thank you."),
      // ---------------- groups
      createGroup: async ({ name, description, memberIds }) => {
        const result = await run(() => core.createGroup(uid, { name, description, memberIds }));
        if (!result) return null;
        if (result.failed.length) {
          notify(
            `Group created. ${result.failed.length} ${result.failed.length === 1 ? "person" : "people"} couldn't be added.`,
            "warning"
          );
        } else {
          notify("Group created");
        }
        return result.groupId;
      },
      addGroupMembers: async (groupId, memberIds) => {
        let added = 0;
        for (const member of memberIds) {
          try {
            await core.addGroupMember(groupId, member);
            added += 1;
          } catch (err) {
            console.warn("addGroupMember", err);
          }
        }
        const failed = memberIds.length - added;
        notify(
          failed ? `Added ${added}. ${failed} couldn't be added.` : `Added ${added} ${added === 1 ? "member" : "members"}`,
          failed ? "warning" : "success"
        );
        return added;
      },
      removeGroupMember: (groupId, member) => run(() => core.removeGroupMember(groupId, member), "Removed from group"),
      setGroupAdmin: (groupId, member, makeAdmin) =>
        run(() => core.setGroupAdmin(groupId, member, makeAdmin), makeAdmin ? "Now a group admin" : "Admin role removed"),
      updateGroupInfo: (groupId, info) => run(() => core.updateGroupInfo(groupId, info), "Group updated"),
      leaveGroup: async (group) => {
        const left = await run(async () => {
          await core.leaveGroup(group.id, uid, group);
          return true;
        }, "You left the group");
        if (left && activeChatId === group.id) setActiveChatId(null);
      },
      updateMyProfile: async (changes) => {
        const saved = await run(() => core.updateMyProfile(uid, changes), "Profile saved");
        if (saved) setMe((prev) => ({ ...prev, ...saved }));
        return saved;
      },
    }),
    [core, uid, run, notify, sentToday, connectionFor, requests, activeChatId]
  );

  const value = useMemo(
    () => ({
      eligible,
      status,
      core,
      uid,
      me,
      chatsLoading: chats === null,
      requestsLoading: requests === null,
      chats: visibleChats,
      groups: myGroups,
      groupsLoading: groups === null,
      conversations,
      connections,
      receivedPending,
      sentPending,
      blockedByMe: blocks.byMe,
      profiles,
      addProfiles,
      totalUnread,
      sentToday,
      connectionFor,
      isBlocked,
      actions,
      notify,
      screenOpen,
      openScreen,
      closeScreen: () => setScreenOpen(false),
      activeChatId,
      setActiveChatId,
      openChat,
      tab,
      setTab,
    }),
    [
      eligible,
      status,
      core,
      uid,
      me,
      chats,
      groups,
      myGroups,
      conversations,
      connections,
      requests,
      visibleChats,
      receivedPending,
      sentPending,
      blocks,
      profiles,
      addProfiles,
      totalUnread,
      sentToday,
      connectionFor,
      isBlocked,
      actions,
      notify,
      screenOpen,
      openScreen,
      activeChatId,
      openChat,
      tab,
    ]
  );

  return (
    <ChatContext.Provider value={eligible ? value : null}>
      {children}
      {eligible && screenLoaded && (
        <Suspense fallback={null}>
          <ChatScreen />
        </Suspense>
      )}
      <Snackbar
        key={toast?.key}
        open={Boolean(toast)}
        autoHideDuration={3000}
        onClose={(_, reason) => reason !== "clickaway" && setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ zIndex: 1600 }}
      >
        {toast ? (
          <Alert
            severity={toast.severity}
            variant="filled"
            onClose={() => setToast(null)}
            sx={{ fontWeight: 600, borderRadius: 2.5 }}
          >
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </ChatContext.Provider>
  );
}
