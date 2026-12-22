import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  ToggleButtonGroup,
  ToggleButton,
  CircularProgress,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import AnimationIcon from "@mui/icons-material/Animation";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import ManageHistoryIcon from "@mui/icons-material/ManageHistory";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import { adminSetFeatureControls, DEFAULT_FEATURE_CONTROLS } from "../Services/SheetService";

const FEATURE_ROWS = [
  {
    key: "reminder",
    label: "Daily reminder",
    hint: "Off stops the notification and hides the setting.",
    icon: <NotificationsActiveOutlinedIcon sx={{ fontSize: 18 }} />,
    options: [
      { value: "user", label: "Member decides" },
      { value: "off", label: "Off" },
    ],
  },
  {
    key: "balanceSummary",
    label: "Balance summary",
    hint: "The total card above Person Balances.",
    icon: <AccountBalanceWalletOutlinedIcon sx={{ fontSize: 18 }} />,
    options: [
      { value: "user", label: "Member decides" },
      { value: "borrowed", label: "Borrowed" },
      { value: "lent", label: "Lent" },
      { value: "both", label: "Both" },
      { value: "off", label: "Hide" },
    ],
  },
  {
    key: "animations",
    label: "Animations",
    hint: "Motion effects across the app.",
    icon: <AnimationIcon sx={{ fontSize: 18 }} />,
    options: [
      { value: "user", label: "Member decides" },
      { value: "on", label: "On" },
      { value: "off", label: "Off" },
    ],
  },
  {
    key: "loginAnimation",
    label: "Login animation",
    hint: "The animated sign-in page, and the intro after signing in. Admins always have it.",
    icon: <LoginRoundedIcon sx={{ fontSize: 18 }} />,
    defaultValue: "off",
    options: [
      { value: "off", label: "Off" },
      { value: "on", label: "On" },
    ],
  },
  {
    key: "historyAndEdit",
    label: "Audit history & editing",
    hint: "See a transaction's change history and edit it. Hidden until you allow it.",
    icon: <ManageHistoryIcon sx={{ fontSize: 18 }} />,
    defaultValue: "off",
    options: [
      { value: "off", label: "Hidden" },
      { value: "on", label: "Allowed" },
    ],
  },
  {
    key: "chat",
    label: "Chat",
    hint: "Private chat with other members. Off signs them out of chat and hides them from People.",
    icon: <ForumOutlinedIcon sx={{ fontSize: 18 }} />,
    defaultValue: "off",
    options: [
      { value: "off", label: "Off" },
      { value: "on", label: "Allowed" },
    ],
  },
  {
    key: "ashmaal",
    label: "Ash Maal connection",
    hint: "Links the Ash Maal money app. Off stops their key working at once and hides it from Settings.",
    icon: <LinkRoundedIcon sx={{ fontSize: 18 }} />,
    options: [
      { value: "user", label: "Member decides" },
      { value: "off", label: "Off" },
    ],
  },
];

// The feature rows, shared by this dialog and the approve-member dialog.
export function FeatureControlsFields({ controls, onChange, disabled = false }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";

  return FEATURE_ROWS.map((row) => {
    const defaultValue = row.defaultValue || "user";
    const value = controls[row.key] || defaultValue;
    // Same colours for every control: orange when the feature is off/hidden,
    // green when it is on or set to a value, plain when the member decides.
    const tone =
      value === "off" ? theme.palette.warning.main : value === "user" ? null : theme.palette.success.main;
    const selectedBg =
      value === "off"
        ? theme.palette.warning.dark
        : value === "user"
        ? theme.palette.primary.main
        : theme.palette.success.main;
    return (
      <Box
        key={row.key}
        sx={{
          mb: 1.2,
          p: 1.3,
          borderRadius: 2.5,
          border: `1px solid ${tone ? alpha(tone, 0.45) : theme.palette.divider}`,
          bgcolor: tone
            ? alpha(tone, dark ? 0.08 : 0.05)
            : dark
            ? "rgba(255,255,255,0.03)"
            : "rgba(0,0,0,0.02)",
        }}
      >
        <Box display="flex" alignItems="center" gap={1} mb={1}>
          <Box sx={{ color: tone || theme.palette.primary.main, display: "flex" }}>
            {row.icon}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: "0.86rem", lineHeight: 1.2 }}>{row.label}</Typography>
            <Typography sx={{ fontSize: "0.7rem", color: theme.palette.text.secondary }}>{row.hint}</Typography>
          </Box>
        </Box>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={value}
          disabled={disabled}
          onChange={(e, next) => next && onChange({ ...controls, [row.key]: next })}
          aria-label={row.label}
          sx={{
            flexWrap: "wrap",
            gap: 0.5,
            "& .MuiToggleButtonGroup-grouped": {
              flex: "1 1 auto",
              border: `1px solid ${theme.palette.divider} !important`,
              borderRadius: "8px !important",
              m: 0,
              py: 0.45,
              px: 1,
              fontSize: "0.72rem",
              fontWeight: 700,
              textTransform: "none",
              whiteSpace: "nowrap",
              color: theme.palette.text.secondary,
              "&.Mui-selected, &.Mui-selected:hover": {
                color: "#fff",
                bgcolor: selectedBg,
                borderColor: "transparent !important",
              },
            },
          }}
        >
          {row.options.map((opt) => (
            <ToggleButton key={opt.value} value={opt.value}>
              {opt.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
    );
  });
}

export default function FeatureControlsDialog({ user, onClose, onSaved }) {
  const theme = useTheme();
  const [controls, setControls] = useState(() => ({
    ...DEFAULT_FEATURE_CONTROLS,
    ...(user?.featureControls || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await adminSetFeatureControls(user.username, controls);
      onSaved(saved || controls);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: {
            m: { xs: 1.5, sm: 4 },
            width: { xs: "calc(100% - 24px)", sm: "calc(100% - 64px)" },
            maxHeight: { xs: "calc(100% - 24px)", sm: "calc(100% - 64px)" },
            borderRadius: 3,
            border: `1px solid ${theme.palette.divider}`,
            background: theme.palette.custom?.cardGradient || theme.palette.background.paper,
          },
        },
      }}
    >
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1.2, pb: 0.5 }}>
        <TuneRoundedIcon sx={{ color: theme.palette.primary.main }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, fontSize: "1rem", lineHeight: 1.2 }}>Member controls</Typography>
          <Typography sx={{ fontSize: "0.75rem", color: theme.palette.text.secondary }} noWrap>
            {user?.fullName || user?.username} · @{user?.username}
          </Typography>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ pt: "12px !important" }}>
        <Typography sx={{ fontSize: "0.74rem", color: theme.palette.text.secondary, mb: 1.4 }}>
          Changes reach their app within a few seconds. Anything not on “Member decides” is hidden from their
          Settings. Login animation, audit history & editing and chat stay off until you turn them on.
        </Typography>

        <FeatureControlsFields controls={controls} onChange={setControls} disabled={saving} />

        {error && (
          <Typography role="alert" sx={{ fontSize: "0.76rem", color: theme.palette.error.main, mt: 0.5 }}>
            {error}
          </Typography>
        )}
      </DialogContent>

      <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2, gap: 1 }}>
        <Button
          size="small"
          onClick={() => setControls({ ...DEFAULT_FEATURE_CONTROLS })}
          disabled={saving}
          sx={{ textTransform: "none", fontWeight: 700, mr: "auto", color: theme.palette.text.secondary }}
        >
          Reset all
        </Button>
        <Button size="small" onClick={onClose} disabled={saving} sx={{ textTransform: "none", fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          size="small"
          variant="contained"
          onClick={handleSave}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
          sx={{ textTransform: "none", fontWeight: 800, borderRadius: "8px", px: 2 }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
