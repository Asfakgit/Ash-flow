import { useEffect, useState } from "react";
import { Box, Typography, Switch, CircularProgress } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import NotificationsOffRoundedIcon from "@mui/icons-material/NotificationsOffRounded";
import {
  areNotificationsOff,
  turnNotificationsOn,
  turnNotificationsOff,
  getNotificationPermission,
  getDeliveryMode,
  NOTIFICATIONS_CHANGED_EVENT,
} from "../Services/ReminderService";

const failureText = (result) => {
  if (result.reason === "denied") {
    return "Notifications are blocked. Allow them for Ash Flow in your phone or browser settings, then try again.";
  }
  if (result.reason === "unavailable") return result.message || "This device can't show notifications.";
  if (result.reason === "unsupported") return "This browser can't receive push notifications.";
  return result.message || "Couldn't turn on notifications on this device.";
};

/**
 * Settings: one switch for all Ash Flow notifications on this device (daily
 * reminder and chat messages). Shown only to members who have either feature.
 */
export default function NotificationsToggle({ reminderAllowed, chatAllowed }) {
  const theme = useTheme();
  const [off, setOff] = useState(areNotificationsOff);
  const [permission, setPermission] = useState("default");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const unavailable = getDeliveryMode() === "none";

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      setOff(areNotificationsOff());
      getNotificationPermission().then((p) => alive && setPermission(p));
    };
    refresh();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    // Back from system settings (permission may have changed there).
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const on = !off && permission === "granted" && !unavailable;

  const handleChange = async (e) => {
    const wantOn = e.target.checked;
    setBusy(true);
    setStatus(null);
    try {
      if (wantOn) {
        const result = await turnNotificationsOn();
        setPermission(await getNotificationPermission());
        if (result.ok) {
          setOff(false);
          setStatus({ tone: "ok", text: "Notifications are on for this device." });
        } else {
          setStatus({ tone: "error", text: failureText(result) });
        }
      } else {
        await turnNotificationsOff();
        setOff(true);
        setStatus({ tone: "ok", text: "Notifications are off on this device." });
      }
    } finally {
      setBusy(false);
    }
  };

  const what =
    reminderAllowed && chatAllowed
      ? "Daily reminder and chat messages"
      : chatAllowed
      ? "New chat messages"
      : "Your daily reminder";

  return (
    <Box
      sx={{
        mt: 1,
        px: 2,
        py: 1,
        borderRadius: 3,
        bgcolor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
        border: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1}>
        <Box display="flex" alignItems="center" gap={1.2} sx={{ minWidth: 0 }}>
          {on ? (
            <NotificationsRoundedIcon sx={{ fontSize: 18, color: theme.palette.primary.main }} />
          ) : (
            <NotificationsOffRoundedIcon sx={{ fontSize: 18, color: theme.palette.text.secondary }} />
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.88rem" }}>
              Notifications
            </Typography>
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.72rem" }}>
              {on ? `${what} on this device` : unavailable ? "Not available on this device" : "Off on this device"}
            </Typography>
          </Box>
        </Box>
        {busy ? (
          <CircularProgress size={20} sx={{ mr: 1.2 }} />
        ) : (
          <Switch
            checked={on}
            onChange={handleChange}
            disabled={unavailable}
            inputProps={{ "aria-label": "Notifications on this device" }}
          />
        )}
      </Box>
      {status && (
        <Typography
          role="status"
          sx={{
            pt: 0.5,
            fontSize: "0.74rem",
            fontWeight: 600,
            color: status.tone === "error" ? theme.palette.error.main : theme.palette.primary.main,
          }}
        >
          {status.text}
        </Typography>
      )}
    </Box>
  );
}
