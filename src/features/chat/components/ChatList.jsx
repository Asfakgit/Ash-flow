import { useEffect, useState } from "react";
import { Box, Button, ButtonBase, IconButton, Typography } from "@mui/material";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import CloseIcon from "@mui/icons-material/Close";
import {
  getDeliveryMode,
  getNotificationPermission,
  registerThisDevice,
  getIOSInfo,
  getUnavailableHint,
  areNotificationsOff,
} from "../../../Services/ReminderService";
import { useTheme, alpha } from "@mui/material/styles";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import { useChat } from "../hooks";
import ChatAvatar, { GroupAvatar } from "./ChatAvatar";
import { ChatListSkeleton } from "./Skeletons";
import { RequestCard } from "./RequestCards";
import { conversationName, formatListTime, otherMember } from "../utils";

/** One conversation in the list: avatar, name, preview, time, unread badge. */
function ChatRow({ chatDoc, active, onSelect }) {
  const theme = useTheme();
  const chat = useChat();
  const isGroup = chatDoc.kind === "group";
  const otherId = isGroup ? null : otherMember(chatDoc.members, chat.uid);
  const profile = isGroup ? null : chat.profiles[otherId] || { id: otherId, name: "…" };
  const name = isGroup ? chatDoc.name : profile.name;
  const unread = Number(chatDoc.unread?.[chat.uid]) || 0;
  const mine = chatDoc.lastSenderId === chat.uid;
  const senderFirstName = (chat.profiles[chatDoc.lastSenderId]?.name || "").split(" ")[0];
  let preview;
  if (!chatDoc.lastMessage) {
    preview = isGroup ? `Group · ${chatDoc.members?.length || 1} members` : "You're now connected — say hi!";
  } else if (mine) {
    preview = `You: ${chatDoc.lastMessage}`;
  } else if (isGroup && senderFirstName) {
    preview = `${senderFirstName}: ${chatDoc.lastMessage}`;
  } else {
    preview = chatDoc.lastMessage;
  }

  return (
    <ButtonBase
      onClick={() => onSelect(chatDoc.id)}
      aria-current={active ? "true" : undefined}
      aria-label={`${isGroup ? "Group " : ""}${name}${unread ? `, ${unread} unread` : ""}`}
      sx={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 1.2,
        px: 1.5,
        py: 1.1,
        textAlign: "left",
        borderRadius: 2.5,
        bgcolor: active ? alpha(theme.palette.primary.main, 0.14) : "transparent",
        "&:hover": { bgcolor: active ? alpha(theme.palette.primary.main, 0.18) : theme.palette.action.hover },
        "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
      }}
    >
      {isGroup ? <GroupAvatar group={chatDoc} size={44} /> : <ChatAvatar profile={profile} size={44} />}
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
          <Typography
            noWrap
            sx={{ flex: 1, minWidth: 0, fontWeight: unread ? 800 : 700, fontSize: "0.92rem", display: "flex", alignItems: "center", gap: 0.5 }}
          >
            {isGroup && <GroupsRoundedIcon sx={{ fontSize: 16, color: "text.secondary", flexShrink: 0 }} aria-hidden="true" />}
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {name}
            </Box>
          </Typography>
          <Typography
            component="span"
            sx={{ fontSize: "0.7rem", flexShrink: 0, color: unread ? "primary.main" : "text.secondary", fontWeight: unread ? 700 : 500 }}
          >
            {formatListTime(chatDoc.lastMessageAt)}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography
            noWrap
            sx={{
              flex: 1,
              fontSize: "0.8rem",
              color: unread ? "text.primary" : "text.secondary",
              fontWeight: unread ? 600 : 400,
            }}
          >
            {preview}
          </Typography>
          {unread > 0 && (
            <Box
              component="span"
              sx={{
                minWidth: 20,
                height: 20,
                px: 0.6,
                borderRadius: 10,
                display: "grid",
                placeItems: "center",
                fontSize: "0.68rem",
                fontWeight: 800,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                flexShrink: 0,
              }}
            >
              {unread > 99 ? "99+" : unread}
            </Box>
          )}
        </Box>
      </Box>
    </ButtonBase>
  );
}

const NOTIFY_DISMISSED_KEY = "ashflow_chat_notify_dismissed";

/** Asks once (with a tap, as browsers require) to allow notifications for new messages. */
const readDismissed = () => {
  try {
    return localStorage.getItem(NOTIFY_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
};

function NotifyBanner() {
  const theme = useTheme();
  const chat = useChat();
  // iPhone/iPad browser tab: push is impossible there; explain the Home Screen step instead.
  const [iosHint] = useState(() =>
    getIOSInfo() && getDeliveryMode() !== "push" && !readDismissed() ? getUnavailableHint() : ""
  );
  const [show, setShow] = useState(Boolean(iosHint));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    // Switched off in Settings: don't nag here.
    if (iosHint || readDismissed() || areNotificationsOff() || getDeliveryMode() !== "push") return undefined;
    getNotificationPermission().then((perm) => alive && setShow(perm === "default"));
    return () => {
      alive = false;
    };
  }, [iosHint]);

  if (!show) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(NOTIFY_DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
    setShow(false);
  };

  const enable = async () => {
    setBusy(true);
    const result = await registerThisDevice({ prompt: true });
    setBusy(false);
    setShow(false);
    if (result.ok) chat.notify("Notifications on for new messages");
    else if (result.reason === "denied") chat.notify("Notifications are blocked. Allow them in your browser or phone settings.", "warning");
    else chat.notify(result.message || "Couldn't turn on notifications on this device.", "warning");
  };

  return (
    <Box
      role="region"
      aria-label="Message notifications"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        p: 1.1,
        mb: 0.8,
        borderRadius: 2.5,
        border: `1px solid ${alpha(theme.palette.primary.main, 0.35)}`,
        bgcolor: alpha(theme.palette.primary.main, 0.07),
      }}
    >
      <NotificationsActiveOutlinedIcon sx={{ color: "primary.main", fontSize: 22, flexShrink: 0 }} />
      <Typography sx={{ flex: 1, fontSize: iosHint ? "0.74rem" : "0.8rem", fontWeight: 600, lineHeight: 1.3 }}>
        {iosHint || "Get notified about new messages"}
      </Typography>
      {!iosHint && (
        <Button size="small" variant="contained" disableElevation disabled={busy} onClick={enable} sx={{ borderRadius: 2, fontWeight: 700, textTransform: "none", flexShrink: 0 }}>
          Turn on
        </Button>
      )}
      <IconButton size="small" aria-label="Not now" onClick={dismiss}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

/** Chats tab: pending requests pinned on top, then conversations. */
export default function ChatList({ search = "", onBrowsePeople, onNewGroup }) {
  const chat = useChat();
  const term = search.trim().toLowerCase();
  const nameOf = (uid) => (chat.profiles[uid]?.name || "").toLowerCase();

  const chats = chat.conversations.filter(
    (c) => !term || conversationName(c, chat.uid, chat.profiles).toLowerCase().includes(term)
  );
  const pinned = chat.receivedPending.filter((r) => !term || nameOf(r.from).includes(term)).slice(0, 3);

  if (chat.chatsLoading || chat.groupsLoading) return <ChatListSkeleton />;

  return (
    <Box sx={{ p: 1, display: "flex", flexDirection: "column", gap: 0.4 }}>
      <NotifyBanner />
      {pinned.length > 0 && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.8, p: 0.5, mb: 0.8 }} aria-label="Pending requests">
          {pinned.map((r) => (
            <RequestCard key={r.id} request={r} kind="received" compact />
          ))}
          {chat.receivedPending.length > pinned.length && (
            <Button size="small" onClick={() => chat.setTab("requests")} sx={{ textTransform: "none", fontWeight: 700 }}>
              See all {chat.receivedPending.length} requests
            </Button>
          )}
        </Box>
      )}

      {chats.map((c) => (
        <ChatRow key={c.id} chatDoc={c} active={c.id === chat.activeChatId} onSelect={chat.setActiveChatId} />
      ))}

      {!chats.length && term && (
        <Typography variant="body2" sx={{ textAlign: "center", color: "text.secondary", py: 4 }}>
          No chats match that name
        </Typography>
      )}

      {!term && chat.connections.length > 0 && onNewGroup && (
        <Button
          onClick={onNewGroup}
          startIcon={<GroupAddOutlinedIcon />}
          sx={{ mt: 0.5, alignSelf: "flex-start", textTransform: "none", fontWeight: 700, borderRadius: 2, px: 1.5 }}
        >
          New group
        </Button>
      )}

      {!chat.conversations.length && !term && (
        <Box sx={{ textAlign: "center", py: 6, px: 2 }}>
          <ForumOutlinedIcon sx={{ fontSize: 44, color: "text.disabled", mb: 1 }} />
          <Typography sx={{ fontWeight: 800 }}>Start a conversation</Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5, mb: 2 }}>
            Find people on Ash Flow and send a request.
          </Typography>
          <Button variant="contained" disableElevation onClick={onBrowsePeople} sx={{ borderRadius: 2, fontWeight: 700, textTransform: "none" }}>
            Browse people
          </Button>
        </Box>
      )}
    </Box>
  );
}
