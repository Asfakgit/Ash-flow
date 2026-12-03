import { Box, Typography } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import { getIOSInfo, getUnavailableHint } from "../Services/ReminderService";

/**
 * iPhone/iPad in a browser tab: explains that notifications only work from the
 * Home Screen app (Apple's rule). Shows nothing anywhere else.
 *
 * Android needs no notice: Ash Flow's pushes are sent as high priority, which
 * Android delivers while the app is closed without any battery-saving prompt.
 */
export default function NotificationDeliveryNotice() {
  const theme = useTheme();
  const iosHint = getIOSInfo() ? getUnavailableHint() : "";
  if (!iosHint) return null;

  const tone = theme.palette.info.main;
  return (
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
      <IosShareRoundedIcon sx={{ fontSize: 18, color: tone, mt: 0.2 }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: "0.82rem", fontWeight: 700, mb: 0.3 }}>Notifications on iPhone</Typography>
        <Typography sx={{ fontSize: "0.74rem", color: theme.palette.text.secondary, lineHeight: 1.45 }}>
          {iosHint}
        </Typography>
      </Box>
    </Box>
  );
}
