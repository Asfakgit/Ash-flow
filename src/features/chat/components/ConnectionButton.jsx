import { useState } from "react";
import { Button } from "@mui/material";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import { useChat } from "../hooks";

/**
 * Connect / Requested / Accept / Message for one user (hidden when blocked).
 * onConnect opens the note dialog; the other states act directly.
 */
export default function ConnectionButton({ profile, onConnect, fullWidth = true, size = "small" }) {
  const chat = useChat();
  const [busy, setBusy] = useState(false);
  const conn = chat.connectionFor(profile.id);
  const name = profile.name || "this user";

  const act = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const common = { fullWidth, size, disabled: busy, sx: { borderRadius: 2, fontWeight: 700, textTransform: "none" } };

  switch (conn.state) {
    case "self":
    case "blocked":
      return null;
    case "message":
      return (
        <Button
          {...common}
          variant="contained"
          disableElevation
          startIcon={<ChatBubbleOutlineRoundedIcon />}
          onClick={() => chat.openChat(conn.chatId)}
          aria-label={`Message ${name}`}
        >
          Message
        </Button>
      );
    case "requested":
      return (
        <Button
          {...common}
          variant="outlined"
          startIcon={<HourglassTopRoundedIcon />}
          onClick={() => act(() => chat.actions.cancelRequest(profile.id))}
          aria-label={`Request sent to ${name}. Click to cancel.`}
          title="Click to cancel the request"
        >
          Requested
        </Button>
      );
    case "accept":
      return (
        <Button
          {...common}
          variant="contained"
          color="success"
          disableElevation
          startIcon={<CheckRoundedIcon />}
          onClick={() => act(() => chat.actions.acceptRequest(profile.id))}
          aria-label={`Accept ${name}'s request`}
        >
          Accept
        </Button>
      );
    case "cooldown":
      return (
        <Button {...common} variant="outlined" disabled>
          Try again in {conn.daysLeft} {conn.daysLeft === 1 ? "day" : "days"}
        </Button>
      );
    default:
      return (
        <Button
          {...common}
          variant="outlined"
          startIcon={<PersonAddAltRoundedIcon />}
          onClick={() => onConnect(profile)}
          aria-label={`Connect with ${name}`}
        >
          Connect
        </Button>
      );
  }
}
