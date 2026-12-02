import { useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { useChat } from "../hooks";
import ChatAvatar from "./ChatAvatar";
import { formatListTime } from "../utils";

const btnSx = { borderRadius: 2, fontWeight: 700, textTransform: "none", minWidth: 0, px: 1.4, py: 0.3 };

/** A received request with Accept / Decline, or a sent one with Cancel. */
export function RequestCard({ request, kind = "received", compact = false }) {
  const theme = useTheme();
  const chat = useChat();
  const [busy, setBusy] = useState(false);
  const otherId = kind === "received" ? request.from : request.to;
  const profile = chat.profiles[otherId] || { id: otherId, name: "Loading…" };

  const act = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const accept = () =>
    act(async () => {
      const chatId = await chat.actions.acceptRequest(otherId);
      if (chatId) chat.openChat(chatId);
    });

  return (
    <Box
      sx={{
        p: compact ? 1 : 1.3,
        borderRadius: 2.5,
        border: `1px solid ${kind === "received" ? alpha(theme.palette.primary.main, 0.35) : theme.palette.divider}`,
        bgcolor: kind === "received" ? alpha(theme.palette.primary.main, 0.06) : "transparent",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.1 }}>
        <ChatAvatar profile={profile} size={compact ? 34 : 40} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography noWrap sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
            {profile.name}
          </Typography>
          <Typography noWrap variant="caption" sx={{ color: "text.secondary", display: "block" }}>
            {kind === "received" ? "Wants to connect" : "Waiting for a reply"} · {formatListTime(request.createdAt)}
          </Typography>
        </Box>
      </Box>
      {request.note && (
        <Typography
          variant="body2"
          sx={{
            mt: 0.8,
            fontSize: "0.8rem",
            color: "text.secondary",
            fontStyle: "italic",
            display: "-webkit-box",
            WebkitLineClamp: compact ? 2 : 4,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            wordBreak: "break-word",
          }}
        >
          “{request.note}”
        </Typography>
      )}
      <Box sx={{ display: "flex", gap: 0.8, mt: 1, justifyContent: "flex-end" }}>
        {kind === "received" ? (
          <>
            <Button
              size="small"
              onClick={() => act(() => chat.actions.declineRequest(otherId))}
              disabled={busy}
              sx={{ ...btnSx, color: "text.secondary" }}
              aria-label={`Decline ${profile.name}'s request`}
            >
              Decline
            </Button>
            <Button
              size="small"
              variant="contained"
              disableElevation
              onClick={accept}
              disabled={busy}
              sx={btnSx}
              aria-label={`Accept ${profile.name}'s request`}
            >
              Accept
            </Button>
          </>
        ) : (
          <Button
            size="small"
            variant="outlined"
            onClick={() => act(() => chat.actions.cancelRequest(otherId))}
            disabled={busy}
            sx={btnSx}
            aria-label={`Cancel request to ${profile.name}`}
          >
            Cancel
          </Button>
        )}
      </Box>
    </Box>
  );
}

const sectionLabel = {
  fontSize: "0.68rem",
  fontWeight: 800,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  color: "text.secondary",
  mb: 1,
};

/** Requests tab: Received (Accept / Decline) and Sent (Cancel). */
export function RequestsPanel({ search = "" }) {
  const chat = useChat();
  const term = search.trim().toLowerCase();
  const matches = (uid) => !term || (chat.profiles[uid]?.name || "").toLowerCase().includes(term);
  const received = chat.receivedPending.filter((r) => matches(r.from));
  const sent = chat.sentPending.filter((r) => matches(r.to));

  if (!received.length && !sent.length) {
    return (
      <Box sx={{ textAlign: "center", py: 6, px: 2 }}>
        <Typography sx={{ fontWeight: 700 }}>No pending requests</Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5 }}>
          New connection requests show up here.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 2.5 }}>
      <Box component="section" aria-label="Received requests">
        <Typography sx={sectionLabel}>Received · {received.length}</Typography>
        {received.length ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {received.map((r) => (
              <RequestCard key={r.id} request={r} kind="received" />
            ))}
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            No pending requests
          </Typography>
        )}
      </Box>
      <Box component="section" aria-label="Sent requests">
        <Typography sx={sectionLabel}>Sent · {sent.length}</Typography>
        {sent.length ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {sent.map((r) => (
              <RequestCard key={r.id} request={r} kind="sent" />
            ))}
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Nothing waiting for a reply.
          </Typography>
        )}
      </Box>
    </Box>
  );
}
