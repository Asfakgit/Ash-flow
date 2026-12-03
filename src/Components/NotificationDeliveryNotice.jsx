import { useCallback, useEffect, useState } from "react";
import { Box, Typography, Button } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import BatteryAlertRoundedIcon from "@mui/icons-material/BatteryAlertRounded";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import {
  getBackgroundDeliveryStatus,
  requestBackgroundDelivery,
  openAndroidAppSettings,
  getIOSInfo,
  getUnavailableHint,
} from "../Services/ReminderService";

// Phones whose own "Autostart" / app-launch switch also blocks pushes for closed apps.
const AUTOSTART_BRANDS = /xiaomi|redmi|poco|vivo|iqoo|oppo|realme|oneplus|huawei|honor|meizu|asus|tecno|infinix|itel/i;

/**
 * Explains, only when it applies, why notifications may not arrive while Ash
 * Flow is closed, with a button that fixes it where the phone allows:
 * - Android app with battery optimisation on → "Allow" (system prompt).
 * - iPhone/iPad in a browser tab → how to add Ash Flow to the Home Screen.
 */
export default function NotificationDeliveryNotice() {
  const theme = useTheme();
  const [android, setAndroid] = useState(null);
  const iosHint = getIOSInfo() ? getUnavailableHint() : "";

  const refresh = useCallback(() => {
    getBackgroundDeliveryStatus().then(setAndroid);
  }, []);

  useEffect(() => {
    refresh();
    // Coming back from the system settings screen.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const needsAndroidFix = android && !android.unrestricted;
  const autostart = android && AUTOSTART_BRANDS.test(android.manufacturer || "");
  if (!needsAndroidFix && !autostart && !iosHint) return null;

  const box = (tone, icon, children) => (
    <Box
      role="note"
      sx={{
        mt: 1,
        p: 1.25,
        display: "flex",
        gap: 1,
        alignItems: "flex-start",
        borderRadius: 3,
        border: `1px solid ${alpha(tone, 0.35)}`,
        bgcolor: alpha(tone, 0.07),
      }}
    >
      {icon}
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
    </Box>
  );

  const textSx = { fontSize: "0.74rem", color: theme.palette.text.secondary, lineHeight: 1.45 };
  const btnSx = { textTransform: "none", fontWeight: 700, fontSize: "0.78rem", borderRadius: 2, py: 0.3 };

  if (iosHint) {
    return box(
      theme.palette.info.main,
      <IosShareRoundedIcon sx={{ fontSize: 18, color: theme.palette.info.main, mt: 0.2 }} />,
      <>
        <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, mb: 0.3 }}>Notifications on iPhone</Typography>
        <Typography sx={textSx}>{iosHint}</Typography>
      </>
    );
  }

  return box(
    needsAndroidFix ? theme.palette.warning.main : theme.palette.info.main,
    <BatteryAlertRoundedIcon
      sx={{ fontSize: 18, color: needsAndroidFix ? theme.palette.warning.main : theme.palette.info.main, mt: 0.2 }}
    />,
    <>
      <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, mb: 0.3 }}>
        {needsAndroidFix ? "Notifications may stop when Ash Flow is closed" : "Getting notifications while closed"}
      </Typography>
      <Typography sx={textSx}>
        {needsAndroidFix
          ? "Your phone is saving battery on Ash Flow, so reminders and messages can be held back after you swipe the app away. Allow it to run in the background."
          : "If reminders or messages don't arrive after you swipe Ash Flow away, open App info and turn on Autostart (or set Battery to No restrictions)."}
        {needsAndroidFix && autostart ? " On this phone, also turn on Autostart in App info." : ""}
      </Typography>
      <Box sx={{ display: "flex", gap: 1, mt: 0.8, flexWrap: "wrap" }}>
        {needsAndroidFix && (
          <Button size="small" variant="contained" disableElevation sx={btnSx} onClick={() => requestBackgroundDelivery()}>
            Allow
          </Button>
        )}
        <Button size="small" variant="outlined" sx={btnSx} onClick={() => openAndroidAppSettings()}>
          App info
        </Button>
      </Box>
    </>
  );
}
