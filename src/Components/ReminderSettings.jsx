import { useEffect, useRef, useState } from "react";
import { Box, Typography, Switch, TextField, Button, CircularProgress } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import {
  getCachedReminder,
  fetchReminder,
  saveReminder,
  registerThisDevice,
  getNotificationPermission,
  getDeliveryMode,
  getReminderPlatform,
  sendTestReminder,
} from "../Services/ReminderService";

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const to12h = (time) => {
  const [h, m] = String(time || "21:00").split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
};

const reasonText = (result) => {
  if (result.reason === "denied") {
    return "Notifications are blocked. Allow them for Ash Flow in your phone or browser settings.";
  }
  if (result.reason === "unsupported") return "This browser can't receive push notifications.";
  if (result.reason === "unavailable") return "Notifications aren't available on this device.";
  return result.message || "Couldn't set up notifications on this device.";
};

export default function ReminderSettings() {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const [reminder, setReminder] = useState(getCachedReminder);
  const [permission, setPermission] = useState("default");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState(null);
  const saveTimer = useRef(null);

  const mode = getDeliveryMode();
  const platform = getReminderPlatform();
  const green = theme.palette.primary.main;

  useEffect(() => {
    let alive = true;
    fetchReminder().then((r) => alive && setReminder(r));
    getNotificationPermission().then((p) => alive && setPermission(p));
    return () => {
      alive = false;
      clearTimeout(saveTimer.current);
    };
  }, []);

  const persist = async (changes, okText) => {
    try {
      const saved = await saveReminder(changes);
      setReminder(saved);
      if (okText) setStatus({ tone: "ok", text: okText });
    } catch (err) {
      setStatus({ tone: "error", text: `Not saved: ${err.message}` });
    }
  };

  const handleToggle = async (e) => {
    const enabled = e.target.checked;
    setBusy(true);
    setStatus(null);
    try {
      if (enabled) {
        const reg = await registerThisDevice({ prompt: true });
        setPermission(await getNotificationPermission());
        if (!reg.ok && reg.reason !== "unavailable") {
          setStatus({ tone: "error", text: reasonText(reg) });
          return;
        }
      }
      await persist(
        { enabled },
        enabled ? `Reminder set for ${to12h(reminder.time)}.` : "Reminder turned off."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTime = (e) => {
    const time = e.target.value;
    if (!time) return;
    setReminder((r) => ({ ...r, time }));
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist({ time }, `Reminder set for ${to12h(time)}.`), 700);
  };

  const toggleDay = (day) => {
    const has = reminder.days.includes(day);
    if (has && reminder.days.length === 1) {
      setStatus({ tone: "error", text: "Keep at least one day selected." });
      return;
    }
    const days = has ? reminder.days.filter((d) => d !== day) : [...reminder.days, day].sort();
    setReminder((r) => ({ ...r, days }));
    persist({ days }, days.length === 7 ? "Reminder every day." : `Reminder on ${days.length} days a week.`);
  };

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      if (permission !== "granted" && platform !== "desktop") {
        const reg = await registerThisDevice({ prompt: true });
        setPermission(await getNotificationPermission());
        if (!reg.ok) {
          setStatus({ tone: "error", text: reasonText(reg) });
          return;
        }
      }
      const res = await sendTestReminder();
      setStatus({
        tone: "ok",
        text: res.via === "push" ? "Test sent. It should arrive in a few seconds." : "Test notification shown.",
      });
    } catch (err) {
      setStatus({ tone: "error", text: err.message });
    } finally {
      setTesting(false);
    }
  };

  const deliveryNote =
    permission === "denied"
      ? "Notifications are blocked on this device. Allow them in settings to get the reminder here."
      : mode === "push"
      ? "Arrives on this device even when Ash Flow is closed."
      : platform === "desktop"
      ? "On this computer it shows while Ash Flow is open."
      : mode === "local"
      ? "In this browser it shows while Ash Flow is open."
      : "Push notifications aren't set up in this app build yet.";

  return (
    <Box
      sx={{
        mt: 1,
        px: 2,
        py: 1,
        borderRadius: 3,
        bgcolor: dark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
        border: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1}>
        <Box display="flex" alignItems="center" gap={1.2} sx={{ minWidth: 0 }}>
          <NotificationsActiveOutlinedIcon sx={{ fontSize: 18, color: green }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.88rem" }}>
              Daily reminder
            </Typography>
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.72rem" }}>
              Today's lending, borrowing and totals
            </Typography>
          </Box>
        </Box>
        {busy ? (
          <CircularProgress size={20} sx={{ mr: 1.5 }} />
        ) : (
          <Switch
            checked={Boolean(reminder.enabled)}
            onChange={handleToggle}
            color="primary"
            slotProps={{ input: { "aria-label": "Daily reminder" } }}
          />
        )}
      </Box>

      {reminder.enabled && (
        <Box sx={{ mt: 1.1 }}>
          <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
            <TextField
              type="time"
              size="small"
              value={reminder.time}
              onChange={handleTime}
              slotProps={{ htmlInput: { step: 300, "aria-label": "Reminder time" } }}
              sx={{
                width: 128,
                "& .MuiInputBase-input": { py: 0.7, fontWeight: 700, fontSize: "0.9rem" },
                "& input::-webkit-calendar-picker-indicator": { filter: dark ? "invert(1)" : "none" },
              }}
            />
            <Box display="flex" gap={0.5} role="group" aria-label="Reminder days">
              {DAYS.map((label, day) => {
                const on = reminder.days.includes(day);
                return (
                  <Box
                    key={day}
                    component="button"
                    type="button"
                    onClick={() => toggleDay(day)}
                    aria-pressed={on}
                    aria-label={DAY_NAMES[day]}
                    sx={{
                      width: 28,
                      height: 28,
                      p: 0,
                      borderRadius: "50%",
                      cursor: "pointer",
                      fontWeight: 800,
                      fontSize: "0.72rem",
                      fontFamily: "inherit",
                      border: `1px solid ${on ? alpha(green, 0.6) : theme.palette.divider}`,
                      bgcolor: on ? alpha(green, dark ? 0.22 : 0.14) : "transparent",
                      color: on ? green : theme.palette.text.secondary,
                      transition: "all 0.15s ease",
                    }}
                  >
                    {label}
                  </Box>
                );
              })}
            </Box>
          </Box>

          <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} sx={{ mt: 1 }}>
            <Typography sx={{ fontSize: "0.7rem", color: theme.palette.text.secondary, lineHeight: 1.35 }}>
              {deliveryNote}
            </Typography>
            <Button
              size="small"
              variant="outlined"
              onClick={handleTest}
              disabled={testing}
              startIcon={testing ? <CircularProgress size={12} /> : <SendRoundedIcon sx={{ fontSize: 14 }} />}
              sx={{
                flexShrink: 0,
                textTransform: "none",
                fontWeight: 700,
                fontSize: "0.74rem",
                borderRadius: "8px",
                py: 0.3,
              }}
            >
              Send test
            </Button>
          </Box>
        </Box>
      )}

      {status && (
        <Typography
          role="status"
          sx={{
            mt: 0.8,
            fontSize: "0.72rem",
            fontWeight: 600,
            color: status.tone === "error" ? theme.palette.error.main : green,
          }}
        >
          {status.text}
        </Typography>
      )}
    </Box>
  );
}
