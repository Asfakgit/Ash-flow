import { Badge, IconButton, Tooltip } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import { useChat } from "./hooks";

/** Navbar "Chat" button with the total unread count. Hidden when chat isn't available. */
export default function ChatNavButton() {
  const theme = useTheme();
  const chat = useChat();
  if (!chat || chat.status.state === "unavailable") return null;

  const unread = chat.totalUnread;
  const requests = chat.receivedPending.length;
  const label = [
    "Chat",
    unread ? `${unread} unread ${unread === 1 ? "message" : "messages"}` : "",
    requests ? `${requests} pending ${requests === 1 ? "request" : "requests"}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Tooltip title="Chat">
      <IconButton
        onClick={() => chat.openScreen()}
        size="small"
        aria-label={label}
        sx={{
          color: theme.palette.text.secondary,
          border: `1px solid ${theme.palette.divider}`,
          borderRadius: "8px",
          width: 36,
          height: 36,
          transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
          "&:hover": {
            color: theme.palette.primary.main,
            borderColor: theme.palette.primary.main,
            background: `${theme.palette.primary.main}14`,
          },
          "&:active": { transform: "scale(0.92)" },
          "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        }}
      >
        <Badge
          badgeContent={unread}
          max={99}
          color="error"
          variant={unread ? "standard" : requests ? "dot" : "standard"}
          invisible={!unread && !requests}
          sx={{ "& .MuiBadge-badge": { fontSize: "0.62rem", height: 16, minWidth: 16, fontWeight: 800 } }}
        >
          <ChatBubbleOutlineRoundedIcon sx={{ fontSize: 19 }} />
        </Badge>
      </IconButton>
    </Tooltip>
  );
}
