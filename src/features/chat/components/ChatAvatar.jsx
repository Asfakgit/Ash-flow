import { Avatar, Badge, Box } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { usePresence } from "../hooks";
import { initialsOf } from "../utils";

/** Profile photo (or initials) with an optional green online dot. */
export default function ChatAvatar({ profile, uid, size = 40, showPresence = true }) {
  const theme = useTheme();
  const status = usePresence(showPresence ? uid || profile?.id : null);
  const online = status?.state === "online";
  const name = profile?.name || "";

  const avatar = (
    <Avatar
      src={profile?.avatarUrl || undefined}
      alt=""
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        fontWeight: 800,
        bgcolor: alpha(theme.palette.primary.main, 0.18),
        color: theme.palette.primary.main,
      }}
    >
      {initialsOf(name)}
    </Avatar>
  );

  if (!showPresence) return avatar;

  return (
    <Badge
      overlap="circular"
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      variant="dot"
      invisible={!online}
      aria-label={online ? `${name} is online` : undefined}
      sx={{
        "& .MuiBadge-dot": {
          width: Math.max(10, size * 0.26),
          height: Math.max(10, size * 0.26),
          borderRadius: "50%",
          bgcolor: "#22C55E",
          border: `2px solid ${theme.palette.mode === "dark" ? "#16171b" : "#ffffff"}`,
        },
      }}
    >
      <Box sx={{ display: "inline-flex" }}>{avatar}</Box>
    </Badge>
  );
}
