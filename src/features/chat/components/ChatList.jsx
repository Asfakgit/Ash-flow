import { Box, Button, ButtonBase, Typography } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import { useChat } from "../hooks";
import ChatAvatar from "./ChatAvatar";
import { ChatListSkeleton } from "./Skeletons";
import { RequestCard } from "./RequestCards";
import { formatListTime, otherMember } from "../utils";

/** One chat in the list: avatar + online dot, name, preview, time, unread badge. */
function ChatRow({ chatDoc, active, onSelect }) {
  const theme = useTheme();
  const chat = useChat();
  const otherId = otherMember(chatDoc.members, chat.uid);
  const profile = chat.profiles[otherId] || { id: otherId, name: "…" };
  const unread = Number(chatDoc.unread?.[chat.uid]) || 0;
  const mine = chatDoc.lastSenderId === chat.uid;
  const preview = chatDoc.lastMessage
    ? `${mine ? "You: " : ""}${chatDoc.lastMessage}`
    : "You're now connected — say hi!";

  return (
    <ButtonBase
      onClick={() => onSelect(chatDoc.id)}
      aria-current={active ? "true" : undefined}
      aria-label={`${profile.name}${unread ? `, ${unread} unread` : ""}`}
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
      <ChatAvatar profile={profile} size={44} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
          <Typography noWrap sx={{ flex: 1, fontWeight: unread ? 800 : 700, fontSize: "0.92rem" }}>
            {profile.name}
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

/** Chats tab: pending requests pinned on top, then conversations. */
export default function ChatList({ search = "", onBrowsePeople }) {
  const chat = useChat();
  const term = search.trim().toLowerCase();
  const nameOf = (uid) => (chat.profiles[uid]?.name || "").toLowerCase();

  const chats = chat.chats.filter((c) => !term || nameOf(otherMember(c.members, chat.uid)).includes(term));
  const pinned = chat.receivedPending.filter((r) => !term || nameOf(r.from).includes(term)).slice(0, 3);

  if (chat.chatsLoading) return <ChatListSkeleton />;

  return (
    <Box sx={{ p: 1, display: "flex", flexDirection: "column", gap: 0.4 }}>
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
          No users match that name
        </Typography>
      )}

      {!chat.chats.length && !term && (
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
