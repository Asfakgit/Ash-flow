import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  ButtonBase,
  CircularProgress,
  IconButton,
  InputBase,
  Menu,
  MenuItem,
  ListItemIcon,
  Typography,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import HandshakeOutlinedIcon from "@mui/icons-material/HandshakeOutlined";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import { useChat, usePresence } from "../hooks";
import ChatAvatar, { GroupAvatar } from "./ChatAvatar";
import { MessagesSkeleton } from "./Skeletons";
import {
  formatClock,
  formatDayLabel,
  formatPresence,
  isGroupId,
  otherMember,
  toDate,
  MAX_MESSAGE_LENGTH,
  MESSAGE_PAGE_SIZE,
  TYPING_IDLE_MS,
} from "../utils";

const GROUP_GAP_MS = 5 * 60 * 1000;
const dayKey = (d) => (d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : "today");

/** Re-renders every minute so "Last seen 3 min ago" stays right. */
function useMinuteTick() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

/**
 * Messages for one chat: the newest 30 live, plus older pages loaded on demand.
 * Messages that scroll out of the live window are kept, so nothing disappears.
 */
function useMessages(core, chatId) {
  const [byId, setById] = useState({});
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState("");
  const cursorRef = useRef(null);

  useEffect(() => {
    if (!core || !chatId) return undefined;
    setById({});
    setLoading(true);
    setHasMore(false);
    setError("");
    cursorRef.current = null;
    let first = true;
    const stop = core.listenLatestMessages(
      chatId,
      (messages, oldestSnap) => {
        setById((prev) => {
          const next = { ...prev };
          messages.forEach((m) => {
            next[m.id] = m;
          });
          return next;
        });
        if (first) {
          first = false;
          cursorRef.current = oldestSnap;
          setHasMore(messages.length === MESSAGE_PAGE_SIZE);
          setLoading(false);
        }
      },
      (err) => {
        console.error(err);
        setError("Couldn't load messages.");
        setLoading(false);
      }
    );
    return stop; // detach when leaving the chat
  }, [core, chatId]);

  const loadOlder = useCallback(async () => {
    if (!core || !cursorRef.current || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const page = await core.fetchOlderMessages(chatId, cursorRef.current);
      cursorRef.current = page.cursor;
      setHasMore(page.hasMore);
      setById((prev) => {
        const next = { ...prev };
        page.messages.forEach((m) => {
          if (!next[m.id]) next[m.id] = m;
        });
        return next;
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingOlder(false);
    }
  }, [core, chatId, hasMore, loadingOlder]);

  const messages = useMemo(
    () =>
      Object.values(byId).sort(
        (a, b) => (toDate(a.createdAt)?.getTime() || Infinity) - (toDate(b.createdAt)?.getTime() || Infinity)
      ),
    [byId]
  );

  return { messages, loading, hasMore, loadingOlder, loadOlder, error };
}

/** The open conversation: header, messages and the input box. */
export default function Conversation({ chatId, onBack, onViewProfile, onBlock, onReport, onGroupInfo, onLeaveGroup }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const chat = useChat();
  const { core, uid } = chat;
  // Private chats are "uidA_uidB"; groups have a random id. Groups have no typing
  // indicator (the Realtime Database can't check group membership) and use
  // "Seen by N" receipts instead of per-message ticks.
  const isGroup = isGroupId(chatId);
  const chatDoc = isGroup ? chat.groups.find((g) => g.id === chatId) : chat.chats.find((c) => c.id === chatId);
  const otherId = isGroup ? null : chatDoc ? otherMember(chatDoc.members, uid) : chatId?.split("_").find((u) => u !== uid);
  const profile = isGroup
    ? { id: chatId, name: chatDoc?.name || "Group" }
    : chat.profiles[otherId] || { id: otherId, name: "…" };
  const presence = usePresence(otherId);
  const now = useMinuteTick();
  const pageVisible = usePageVisible();

  const { messages, loading, hasMore, loadingOlder, loadOlder, error } = useMessages(core, chatDoc ? chatId : null);

  // ---------------------------------------------------------------- typing indicator (theirs)
  const [theyAreTyping, setTheyAreTyping] = useState(false);
  useEffect(() => {
    if (!core || !chatDoc || !otherId || isGroup) return undefined;
    return core.watchTyping(chatId, otherId, setTheyAreTyping);
  }, [core, chatId, otherId, chatDoc, isGroup]);

  // ---------------------------------------------------------------- mark as read
  const myUnread = Number(chatDoc?.unread?.[uid]) || 0;
  const unseenIds = useMemo(
    () => (isGroup ? [] : messages.filter((m) => m.senderId !== uid && !m.seen).map((m) => m.id)),
    [messages, uid, isGroup]
  );
  // Groups: newer messages from others than my last read time → update it.
  const myReadAt = toDate(chatDoc?.readAt?.[uid])?.getTime() || 0;
  const latestFromOthers = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.senderId !== uid);
    return toDate(last?.createdAt)?.getTime() || 0;
  }, [messages, uid]);
  const groupNeedsRead = isGroup && (myUnread > 0 || latestFromOthers > myReadAt);
  const unseenKey = unseenIds.join(",");
  const markingRef = useRef(false);
  useEffect(() => {
    if (!core || !chatDoc || !pageVisible || loading) return;
    if (isGroup ? !groupNeedsRead : !myUnread && !unseenIds.length) return;
    if (markingRef.current) return;
    markingRef.current = true;
    (isGroup ? core.markGroupRead(chatId, uid) : core.markChatRead(chatId, uid, myUnread, unseenIds))
      .catch((err) => console.error("markChatRead", err))
      .finally(() => {
        markingRef.current = false;
      });
    // unseenKey stands in for unseenIds
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, chatId, uid, myUnread, unseenKey, pageVisible, loading, chatDoc, isGroup, groupNeedsRead]);

  // ---------------------------------------------------------------- scrolling
  const scrollRef = useRef(null);
  const stickToBottom = useRef(true);
  const prevHeight = useRef(0);
  const prevFirstId = useRef(null);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const firstId = messages[0]?.id;
    if (prevFirstId.current && firstId !== prevFirstId.current && !stickToBottom.current) {
      // Older messages were added above: keep the same message in view.
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (stickToBottom.current || messages[messages.length - 1]?.senderId === uid) {
      el.scrollTop = el.scrollHeight;
    }
    prevHeight.current = el.scrollHeight;
    prevFirstId.current = firstId;
  }, [messages, uid, theyAreTyping]);

  useEffect(() => {
    stickToBottom.current = true;
    prevFirstId.current = null;
  }, [chatId]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    prevHeight.current = el.scrollHeight;
    if (el.scrollTop < 80 && hasMore && !loadingOlder) loadOlder();
  };

  // ---------------------------------------------------------------- composing
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const typingRef = useRef(false);
  const typingTimer = useRef(null);
  const inputRef = useRef(null);

  const stopTyping = useCallback(() => {
    clearTimeout(typingTimer.current);
    if (typingRef.current && core) {
      typingRef.current = false;
      core.setTyping(chatId, uid, false);
    }
  }, [core, chatId, uid]);

  useEffect(() => {
    setText("");
    return stopTyping; // leaving the chat clears my typing flag
  }, [chatId, stopTyping]);

  const onChange = (e) => {
    const value = e.target.value.slice(0, MAX_MESSAGE_LENGTH);
    setText(value);
    if (!core || isGroup) return;
    if (value.trim()) {
      if (!typingRef.current) {
        typingRef.current = true;
        core.setTyping(chatId, uid, true);
      }
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
    } else {
      stopTyping();
    }
  };

  const send = async () => {
    const value = text.trim();
    if (!value || sending || !chatDoc) return;
    setSending(true);
    setText("");
    stopTyping();
    stickToBottom.current = true;
    try {
      const messageId = isGroup
        ? await core.sendGroupMessage(chatId, uid, chatDoc.members, value)
        : await core.sendMessage(chatId, uid, chatDoc.members, value);
      core.notifyNewMessage(chatId, messageId); // push to the others (fire and forget)
    } catch (err) {
      console.error(err);
      setText(value); // give the text back so nothing is lost
      chat.notify(
        err?.code === "permission-denied"
          ? isGroup
            ? "You can't post in this group."
            : "You can't message this person."
          : "Message not sent. Try again.",
        "error"
      );
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  // ---------------------------------------------------------------- menu
  const [menuAnchor, setMenuAnchor] = useState(null);
  const closeMenu = () => setMenuAnchor(null);

  // ---------------------------------------------------------------- render helpers
  const lastMine = [...messages].reverse().find((m) => m.senderId === uid);
  const memberCount = chatDoc?.members?.length || 0;
  const statusLine = isGroup
    ? `${memberCount} ${memberCount === 1 ? "member" : "members"}`
    : theyAreTyping
    ? `${profile.name?.split(" ")[0] || "They"} is typing…`
    : formatPresence(presence, now);

  /** Group read receipt for my latest message: who has read up to it. */
  const groupSeen = useMemo(() => {
    if (!isGroup || !lastMine || !chatDoc) return null;
    const sentAt = toDate(lastMine.createdAt)?.getTime() || Infinity;
    const others = (chatDoc.members || []).filter((m) => m !== uid);
    const readers = others.filter((m) => (toDate(chatDoc.readAt?.[m])?.getTime() || 0) >= sentAt);
    return { readers, total: others.length };
  }, [isGroup, lastMine, chatDoc, uid]);

  const bubbleMine = theme.palette.custom?.primaryGradient || theme.palette.primary.main;
  const bubbleTheirs = dark ? "#2a2b31" : "#eef0f3";

  if (!chatDoc) {
    return (
      <Box sx={{ flex: 1, display: "grid", placeItems: "center", p: 3, textAlign: "center" }}>
        <Box>
          {onBack && (
            <IconButton onClick={onBack} aria-label="Back to chats" sx={{ mb: 1 }}>
              <ArrowBackRoundedIcon />
            </IconButton>
          )}
          <Typography sx={{ color: "text.secondary" }}>
            {(isGroup ? chat.groupsLoading : chat.chatsLoading)
              ? "Loading…"
              : isGroup
              ? "You're no longer in this group."
              : "This conversation isn't available."}
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: { xs: 1, sm: 2 },
          py: 1,
          borderBottom: `1px solid ${theme.palette.divider}`,
          flexShrink: 0,
        }}
      >
        {onBack && (
          <IconButton onClick={onBack} aria-label="Back to chats" edge="start">
            <ArrowBackRoundedIcon />
          </IconButton>
        )}
        <ButtonBase
          onClick={() => (isGroup ? onGroupInfo(chatDoc) : onViewProfile(profile))}
          aria-label={isGroup ? `Group info for ${profile.name}` : `View ${profile.name}'s profile`}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.2,
            minWidth: 0,
            flex: 1,
            justifyContent: "flex-start",
            textAlign: "left",
            borderRadius: 2,
            p: 0.5,
            "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.primary.main}` },
          }}
        >
          {isGroup ? <GroupAvatar group={chatDoc} size={40} /> : <ChatAvatar profile={profile} size={40} />}
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 800, fontSize: "0.98rem", lineHeight: 1.25 }}>
              {profile.name}
            </Typography>
            <Typography
              noWrap
              aria-live="polite"
              sx={{
                fontSize: "0.74rem",
                color: theyAreTyping || presence?.state === "online" ? "primary.main" : "text.secondary",
                fontWeight: theyAreTyping ? 700 : 500,
              }}
            >
              {statusLine}
            </Typography>
          </Box>
        </ButtonBase>
        <IconButton
          aria-label="Conversation options"
          aria-haspopup="menu"
          aria-expanded={Boolean(menuAnchor)}
          onClick={(e) => setMenuAnchor(e.currentTarget)}
        >
          <MoreVertRoundedIcon />
        </IconButton>
        {isGroup ? (
          <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={closeMenu} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
            <MenuItem
              onClick={() => {
                closeMenu();
                onGroupInfo(chatDoc);
              }}
            >
              <ListItemIcon>
                <InfoOutlinedIcon fontSize="small" />
              </ListItemIcon>
              Group info
            </MenuItem>
            <MenuItem
              onClick={() => {
                closeMenu();
                onLeaveGroup(chatDoc);
              }}
              sx={{ color: "error.main" }}
            >
              <ListItemIcon>
                <LogoutRoundedIcon fontSize="small" color="error" />
              </ListItemIcon>
              Leave group
            </MenuItem>
          </Menu>
        ) : (
          <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={closeMenu} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
            <MenuItem
              onClick={() => {
                closeMenu();
                onViewProfile(profile);
              }}
            >
              <ListItemIcon>
                <PersonOutlineRoundedIcon fontSize="small" />
              </ListItemIcon>
              View profile
            </MenuItem>
            <MenuItem
              onClick={() => {
                closeMenu();
                onBlock(profile);
              }}
              sx={{ color: "error.main" }}
            >
              <ListItemIcon>
                <BlockRoundedIcon fontSize="small" color="error" />
              </ListItemIcon>
              Block
            </MenuItem>
            <MenuItem
              onClick={() => {
                closeMenu();
                onReport(profile);
              }}
            >
              <ListItemIcon>
                <FlagOutlinedIcon fontSize="small" />
              </ListItemIcon>
              Report
            </MenuItem>
          </Menu>
        )}
      </Box>

      {/* Messages */}
      <Box
        ref={scrollRef}
        onScroll={onScroll}
        role="log"
        aria-label={`Messages with ${profile.name}`}
        tabIndex={0}
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          px: { xs: 1.2, sm: 2.5 },
          py: 1.5,
          "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
        }}
      >
        {loading ? (
          <MessagesSkeleton />
        ) : (
          <>
            {loadingOlder && (
              <Box sx={{ display: "flex", justifyContent: "center", py: 1 }}>
                <CircularProgress size={18} aria-label="Loading older messages" />
              </Box>
            )}

            {!hasMore && (
              <Box sx={{ display: "flex", justifyContent: "center", my: 2 }}>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.8,
                    px: 1.5,
                    py: 0.6,
                    borderRadius: 5,
                    fontSize: "0.76rem",
                    color: "text.secondary",
                    bgcolor: alpha(theme.palette.primary.main, 0.08),
                    border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
                  }}
                >
                  {isGroup ? (
                    <>
                      <GroupsRoundedIcon sx={{ fontSize: 16, color: "primary.main" }} />
                      {chatDoc.createdBy === uid
                        ? "You created this group"
                        : `${(chat.profiles[chatDoc.createdBy]?.name || "Someone").split(" ")[0]} created this group`}
                    </>
                  ) : (
                    <>
                      <HandshakeOutlinedIcon sx={{ fontSize: 16, color: "primary.main" }} />
                      You're now connected with {profile.name}
                    </>
                  )}
                </Box>
              </Box>
            )}

            {error && (
              <Typography variant="body2" sx={{ textAlign: "center", color: "error.main", my: 2 }}>
                {error}
              </Typography>
            )}

            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const at = toDate(m.createdAt);
              const mine = m.senderId === uid;
              const newDay = !prev || dayKey(toDate(prev.createdAt)) !== dayKey(at);
              const sameAsPrev =
                prev && !newDay && prev.senderId === m.senderId && at && toDate(prev.createdAt) && at - toDate(prev.createdAt) < GROUP_GAP_MS;
              const nextAt = next && toDate(next.createdAt);
              const sameAsNext =
                next && next.senderId === m.senderId && nextAt && at && dayKey(nextAt) === dayKey(at) && nextAt - at < GROUP_GAP_MS;
              const r = 18;
              const small = 5;
              // Groups: name above the first bubble of each run from someone else.
              const sender = chat.profiles[m.senderId];
              const showSender = isGroup && !mine && !sameAsPrev;
              const hiddenBlocked = isGroup && !mine && chat.blockedByMe.has(m.senderId);
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <Box sx={{ display: "flex", justifyContent: "center", my: 1.5 }}>
                      <Typography
                        component="span"
                        sx={{
                          fontSize: "0.7rem",
                          fontWeight: 700,
                          px: 1.2,
                          py: 0.3,
                          borderRadius: 5,
                          color: "text.secondary",
                          bgcolor: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
                        }}
                      >
                        {formatDayLabel(at)}
                      </Typography>
                    </Box>
                  )}
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: mine ? "flex-end" : "flex-start",
                      mt: sameAsPrev ? 0.3 : 1,
                    }}
                  >
                    {showSender && (
                      <Typography
                        component="span"
                        sx={{ fontSize: "0.7rem", fontWeight: 700, color: "primary.main", px: 1, mb: 0.25 }}
                      >
                        {sender?.name || "Former member"}
                      </Typography>
                    )}
                    <Box
                      sx={{
                        maxWidth: { xs: "82%", sm: "70%" },
                        px: 1.5,
                        py: 0.9,
                        fontSize: "0.9rem",
                        lineHeight: 1.45,
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                        color: mine ? "#fff" : "text.primary",
                        background: mine ? bubbleMine : bubbleTheirs,
                        borderRadius: mine
                          ? `${r}px ${sameAsPrev ? small : r}px ${sameAsNext ? small : r}px ${r}px`
                          : `${sameAsPrev ? small : r}px ${r}px ${r}px ${sameAsNext ? small : r}px`,
                        opacity: m.createdAt ? 1 : 0.7,
                        ...(hiddenBlocked && { fontStyle: "italic", color: "text.secondary" }),
                      }}
                    >
                      {hiddenBlocked ? "Message from someone you blocked" : m.text}
                    </Box>
                    {!sameAsNext && (
                      <Typography
                        component="span"
                        sx={{ fontSize: "0.66rem", color: "text.secondary", mt: 0.3, px: 0.5, display: "flex", alignItems: "center", gap: 0.4 }}
                      >
                        {formatClock(at)}
                        {!isGroup && mine && lastMine?.id === m.id && m.seen && (
                          <>
                            <DoneAllRoundedIcon sx={{ fontSize: 14, color: "primary.main" }} aria-hidden="true" />
                            Seen
                          </>
                        )}
                        {isGroup && mine && lastMine?.id === m.id && groupSeen?.readers.length > 0 && (
                          <Box
                            component="span"
                            title={groupSeen.readers.map((u) => chat.profiles[u]?.name || "Member").join(", ")}
                            sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }}
                          >
                            <DoneAllRoundedIcon sx={{ fontSize: 14, color: "primary.main" }} aria-hidden="true" />
                            {groupSeen.readers.length === groupSeen.total
                              ? "Seen by everyone"
                              : `Seen by ${groupSeen.readers.length} of ${groupSeen.total}`}
                          </Box>
                        )}
                      </Typography>
                    )}
                  </Box>
                </Fragment>
              );
            })}

            {theyAreTyping && (
              <Box sx={{ display: "flex", mt: 1 }} aria-hidden="true">
                <Box className="af-chat-typing" sx={{ px: 1.6, py: 1.1, borderRadius: 18, bgcolor: bubbleTheirs, display: "flex", gap: 0.5 }}>
                  {[0, 1, 2].map((d) => (
                    <Box
                      key={d}
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        bgcolor: "text.secondary",
                        animation: "afChatDot 1.2s infinite ease-in-out",
                        animationDelay: `${d * 0.15}s`,
                        "@keyframes afChatDot": {
                          "0%, 80%, 100%": { opacity: 0.3, transform: "translateY(0)" },
                          "40%": { opacity: 1, transform: "translateY(-3px)" },
                        },
                        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                      }}
                    />
                  ))}
                </Box>
              </Box>
            )}
          </>
        )}
      </Box>

      {/* Input */}
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        sx={{
          display: "flex",
          alignItems: "flex-end",
          gap: 1,
          px: { xs: 1, sm: 2 },
          py: 1.2,
          pb: { xs: "max(env(safe-area-inset-bottom, 0px), 10px)", sm: 1.5 },
          borderTop: `1px solid ${theme.palette.divider}`,
          flexShrink: 0,
        }}
      >
        <InputBase
          inputRef={inputRef}
          multiline
          maxRows={6}
          value={text}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onBlur={stopTyping}
          placeholder="Write a message…"
          inputProps={{ "aria-label": `Message ${profile.name}`, maxLength: MAX_MESSAGE_LENGTH }}
          sx={{
            flex: 1,
            px: 1.6,
            py: 1,
            borderRadius: 3,
            fontSize: "0.92rem",
            bgcolor: dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)",
            border: `1px solid ${theme.palette.divider}`,
            "&.Mui-focused": { borderColor: theme.palette.primary.main, boxShadow: `0 0 0 2px ${alpha(theme.palette.primary.main, 0.25)}` },
          }}
        />
        <IconButton
          type="submit"
          aria-label="Send message"
          disabled={!text.trim() || sending}
          sx={{
            width: 44,
            height: 44,
            flexShrink: 0,
            color: "#fff",
            background: bubbleMine,
            "&:hover": { background: bubbleMine, filter: "brightness(1.08)" },
            "&.Mui-disabled": { color: "#fff", opacity: 0.45, background: bubbleMine },
            "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
          }}
        >
          <SendRoundedIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Box>
    </Box>
  );
}
