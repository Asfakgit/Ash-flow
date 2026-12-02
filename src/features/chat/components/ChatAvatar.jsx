import { Avatar, Badge, Box } from "@mui/material";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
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

const GROUP_COLORS = ["#0A84FF", "#AF52DE", "#FF9F0A", "#30B0C7", "#FF375F", "#5E5CE6"];

/** Group avatar: initials on a colour picked from the group id, with a small group badge. */
export function GroupAvatar({ group, size = 40, showBadge = true }) {
  const theme = useTheme();
  const id = String(group?.id || group?.name || "");
  const color = GROUP_COLORS[[...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % GROUP_COLORS.length];
  const avatar = (
    <Avatar
      alt=""
      variant="rounded"
      sx={{
        width: size,
        height: size,
        borderRadius: size * 0.3 + "px",
        fontSize: size * 0.36,
        fontWeight: 800,
        bgcolor: alpha(color, 0.2),
        color,
      }}
    >
      {initialsOf(group?.name || "Group")}
    </Avatar>
  );
  if (!showBadge) return avatar;
  return (
    <Badge
      overlap="rectangular"
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      badgeContent={<GroupsRoundedIcon sx={{ fontSize: Math.max(11, size * 0.28) }} />}
      sx={{
        "& .MuiBadge-badge": {
          p: 0,
          minWidth: 0,
          width: Math.max(16, size * 0.42),
          height: Math.max(16, size * 0.42),
          borderRadius: "50%",
          color: "#fff",
          bgcolor: color,
          border: `2px solid ${theme.palette.mode === "dark" ? "#16171b" : "#ffffff"}`,
          right: 2,
          bottom: 2,
        },
      }}
    >
      {avatar}
    </Badge>
  );
}
