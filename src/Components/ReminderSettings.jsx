import { useEffect, useRef, useState } from "react";
import { Box, Typography, Switch, Button, CircularProgress } from "@mui/material";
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
  getIOSInfo,
  areNotificationsOff,
  NOTIFICATIONS_CHANGED_EVENT,
} from "../Services/ReminderService";

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri".
const daysSummary = (days = []) => {
  const sorted = [...days].sort();
  const key = sorted.join(",");
  if (sorted.length === 7) return "Every day";
  if (key === "1,2,3,4,5") return "Weekdays";
  if (key === "0,6") return "Weekends";
  return sorted.map((d) => SHORT_DAYS[d]).join(", ");
};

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
  if (result.reason === "unavailable") {
    return result.message || "Notifications aren't available on this device.";
  }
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
  const [notificationsOff, setNotificationsOff] = useState(areNotificationsOff);
  const saveTimer = useRef(null);

  // Follows the Notifications switch above this section.
  useEffect(() => {
    const sync = () => setNotificationsOff(areNotificationsOff());
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
  }, []);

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
        if (!reg.ok) {
          // Saved for the user's other devices, but this one can't show it.
          await persist({ enabled });
          setStatus({ tone: "error", text: `Saved, but this device can't show notifications. ${reasonText(reg)}` });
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
    if (notificationsOff) {
      setStatus({ tone: "error", text: "Notifications are off on this device. Turn them on above first." });
      return;
    }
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

  // The server's 5-minute check sends scheduled reminders; it records each run.
  const lastRun = reminder.server?.lastRunAt ? new Date(reminder.server.lastRunAt).getTime() : 0;
  const serverStalled =
    mode === "push" &&
    reminder.server &&
    (!reminder.server.triggerOk || (lastRun && Date.now() - lastRun > 30 * 60 * 1000));

  // Only shown when something limits delivery; when push works there is nothing to explain.
  const deliveryNote =
    notificationsOff
      ? "Notifications are off on this device, so the reminder won't show here. Turn on Notifications above."
      : permission === "denied"
      ? "Notifications are blocked on this device. Allow them in your phone settings to get the reminder."
      : serverStalled
      ? "Scheduled reminders are paused on the server, so only the test works right now. Ask the admin to open Apps Script and run installReminderTrigger once."
      : mode === "push"
      ? ""
      : platform === "desktop"
      ? "On this computer it shows only while Ash Flow is open."
      : mode === "local"
      ? "In this browser it shows only while Ash Flow is open."
      : getIOSInfo()
      ? "This browser tab can't get notifications on iPhone. See \"Notifications on iPhone\" below."
      : "Push notifications aren't set up in this app build yet.";

  const timeInputRef = useRef(null);
  const openTimePicker = () => {
    const input = timeInputRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === "function") input.showPicker();
      else input.focus();
    } catch {
      input.focus();
    }
  };

  const rowSx = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 1,
    py: 1,
    borderTop: `1px solid ${theme.palette.divider}`,
  };

  return (
    <Box
      sx={{
        mt: 1,
        px: 2,
        borderRadius: 3,
        bgcolor: dark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
        border: `1px solid ${theme.palette.divider}`,
      }}
    >
      {/* On/off with a one-line summary of the schedule */}
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} sx={{ py: 1 }}>
        <Box display="flex" alignItems="center" gap={1.2} sx={{ minWidth: 0 }}>
          <NotificationsActiveOutlinedIcon sx={{ fontSize: 18, color: green }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.88rem" }}>
              Daily reminder
            </Typography>
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.72rem" }}>
              {reminder.enabled
                ? `${daysSummary(reminder.days)} at ${to12h(reminder.time)}`
                : "A summary of your day, every evening"}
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
        <>
          {/* Time: the whole row opens the phone's time picker */}
          <Box sx={{ ...rowSx, position: "relative", cursor: "pointer" }} onClick={openTimePicker}>
            <Typography variant="body2" sx={{ fontSize: "0.85rem" }}>
              Time
            </Typography>
            <Box
              sx={{
                px: 1.4,
                py: 0.5,
                borderRadius: 2,
                fontWeight: 800,
                fontSize: "0.92rem",
                color: green,
                bgcolor: alpha(green, dark ? 0.16 : 0.1),
                whiteSpace: "nowrap",
              }}
            >
              {to12h(reminder.time)}
            </Box>
            <input
              ref={timeInputRef}
              type="time"
              step={300}
              value={reminder.time}
              onChange={handleTime}
              aria-label="Reminder time"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                opacity: 0,
                border: 0,
                cursor: "pointer",
              }}
            />
          </Box>

          {/* Days */}
          <Box sx={{ ...rowSx, flexDirection: "column", alignItems: "stretch" }}>
            <Typography variant="body2" sx={{ fontSize: "0.85rem", mb: 0.75 }}>
              Days
            </Typography>
            <Box
              role="group"
              aria-label="Reminder days"
              sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.5 }}
            >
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
                      height: 34,
                      p: 0,
                      borderRadius: 2,
                      cursor: "pointer",
                      fontWeight: 800,
                      fontSize: "0.78rem",
                      fontFamily: "inherit",
                      border: `1px solid ${on ? green : theme.palette.divider}`,
                      bgcolor: on ? green : "transparent",
                      color: on ? "#fff" : theme.palette.text.secondary,
                      transition: "all 0.15s ease",
                    }}
                  >
                    {label}
                  </Box>
                );
              })}
            </Box>
          </Box>

          {/* Test + a note only when delivery is limited */}
          <Box sx={{ ...rowSx, flexDirection: "column", alignItems: "stretch", gap: 0.75 }}>
            {deliveryNote && (
              <Typography sx={{ fontSize: "0.72rem", color: theme.palette.warning.main, lineHeight: 1.4 }}>
                {deliveryNote}
              </Typography>
            )}
            <Button
              fullWidth
              variant="outlined"
              onClick={handleTest}
              disabled={testing}
              startIcon={testing ? <CircularProgress size={14} /> : <SendRoundedIcon sx={{ fontSize: 16 }} />}
              sx={{ textTransform: "none", fontWeight: 700, fontSize: "0.82rem", borderRadius: 2, py: 0.6 }}
            >
              Send a test notification
            </Button>
          </Box>
        </>
      )}

      {status && (
        <Typography
          role="status"
          sx={{
            pb: 1,
            mt: reminder.enabled ? 0 : -0.5,
            fontSize: "0.74rem",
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
