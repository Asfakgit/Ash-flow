import { Box, ButtonBase, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { Capacitor } from "@capacitor/core";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import ashmaalIcon from "../assets/ashmaal-icon.png";
import { ASHMAAL_APP_URL } from "../Services/SheetService";

/** Ash Maal on the Play Store. Empty until it's published there. */
const PLAY_URL = (import.meta.env.VITE_ASHMAAL_PLAY_URL || "").trim();

/** The Play Store from the Android app (its page has Open when Ash Maal is installed), else the website. */
const ashmaalUrl = () =>
  Capacitor.getPlatform() === "android" && PLAY_URL.startsWith("https://") ? PLAY_URL : ASHMAAL_APP_URL;

/** Settings: a card for Ash Maal, the daily income & expense app. The whole card is the link. */
export default function AshMaalPromo() {
  const theme = useTheme();

  return (
    <Box>
      <Typography
        variant="caption"
        sx={{
          fontWeight: 800,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          color: theme.palette.text.secondary,
          px: 0.5,
          mb: 0.8,
          display: "block",
          fontSize: "0.72rem",
        }}
      >
        More apps
      </Typography>

      <ButtonBase
        component="a"
        href={ashmaalUrl()}
        target="_blank"
        rel="noopener"
        sx={{
          width: "100%",
          px: 1.5,
          py: 1.25,
          gap: 1.25,
          display: "flex",
          alignItems: "center",
          textAlign: "left",
          borderRadius: 3,
          border: "1px solid rgba(229, 193, 88, 0.35)",
          bgcolor: "rgba(229, 193, 88, 0.06)",
          transition: "background-color 0.15s ease",
          "&:hover": { bgcolor: "rgba(229, 193, 88, 0.12)" },
          "&.Mui-focusVisible": { bgcolor: "rgba(229, 193, 88, 0.18)" },
        }}
      >
        <Box
          component="img"
          src={ashmaalIcon}
          alt=""
          sx={{ width: 46, height: 46, borderRadius: "12px", flexShrink: 0, display: "block" }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight="800" sx={{ fontSize: "0.88rem", lineHeight: 1.25 }}>
            Ash Maal
          </Typography>
          <Typography sx={{ color: theme.palette.text.secondary, fontSize: "0.75rem", lineHeight: 1.35, mt: 0.2 }}>
            Record your daily income and expenses.
          </Typography>
        </Box>
        <Box
          component="span"
          sx={{
            flexShrink: 0,
            display: "inline-flex",
            alignItems: "center",
            gap: 0.5,
            px: 1.4,
            py: 0.6,
            borderRadius: "14px",
            fontSize: "0.75rem",
            fontWeight: 800,
            color: "#1C1403",
            bgcolor: "#E5C158",
          }}
        >
          Open
          <OpenInNewRoundedIcon sx={{ fontSize: 14 }} />
        </Box>
      </ButtonBase>
    </Box>
  );
}
