import { useState } from "react";
import {
  Box,
  Typography,
  Collapse,
  ButtonBase,
  Chip,
  Dialog,
  IconButton,
  useMediaQuery,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CloseIcon from "@mui/icons-material/Close";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import AdminContact from "./AdminContact";
import FeatureArt from "./FeatureArt";

const BALANCE_LABELS = { borrowed: "Borrowed", lent: "Lent", both: "Both" };

// Every feature the admin can control, what it gives the member, and where to find it.
const FEATURES = [
  {
    key: "reminder",
    label: "Daily reminder",
    tagline: "Never forget an entry",
    points: [
      "A notification every evening at the time you pick",
      "Today's lent, borrowed and paid-back amounts",
      "Your total to get back and to pay",
    ],
    whereOn: "Set the time and days under Daily reminder in Settings.",
    status: (v) => (v === "off" ? "locked" : "on"),
  },
  {
    key: "balanceSummary",
    label: "Balance summary",
    tagline: "Your totals at a glance",
    points: [
      "A card above Person Balances",
      "How much you owe and to how many people",
      "How much you'll get back",
    ],
    whereOn: "Choose Borrowed, Lent, Both or Hide under Balance summary in Settings.",
    status: (v) => (v === "off" ? "locked" : v === "user" ? "on" : "admin"),
    adminDetail: (v) => `The admin has set it to show “${BALANCE_LABELS[v] || v}”.`,
  },
  {
    key: "animations",
    label: "Animations",
    tagline: "A smoother, livelier app",
    points: ["Totals that count up", "Cards that slide and fade in", "Gentle effects when you save"],
    whereOn: "Switch it on or off under Animations in Settings.",
    status: (v) => (v === "off" ? "locked" : v === "user" ? "on" : "admin"),
    adminDetail: () => "The admin has turned it on for you.",
  },
  {
    key: "historyAndEdit",
    label: "Audit history & editing",
    tagline: "See and fix every change",
    points: [
      "Every change to a transaction: who, when, old and new values",
      "Edit a saved transaction when something was entered wrong",
    ],
    whereOn: "Tap any transaction to open its history, then tap Edit Transaction.",
    status: (v) => (v === "on" ? "on" : "locked"),
  },
];

const STATUS_STYLE = {
  on: { label: "On", color: "#10b981", Icon: CheckCircleOutlineIcon },
  admin: { label: "Set by admin", color: "#3b82f6", Icon: AdminPanelSettingsOutlinedIcon },
  locked: { label: "Locked", color: "#f59e0b", Icon: LockOutlinedIcon },
};

function StatusChip({ status }) {
  const s = STATUS_STYLE[status];
  return (
    <Chip
      size="small"
      icon={<s.Icon sx={{ fontSize: "14px !important", color: `${s.color} !important` }} />}
      label={s.label}
      sx={{
        height: 22,
        fontSize: "0.68rem",
        fontWeight: 800,
        color: s.color,
        bgcolor: alpha(s.color, 0.12),
        border: `1px solid ${alpha(s.color, 0.35)}`,
        flexShrink: 0,
      }}
    />
  );
}

/*
 * Settings → Features: a collage card that opens a popup describing each
 * feature. Tapping a locked feature shows the admin's WhatsApp to unlock it.
 */
export default function MemberFeatures({ featureControls, username }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [open, setOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);

  const items = FEATURES.map((f) => {
    const value = featureControls?.[f.key];
    return { ...f, value, status: f.status(value) };
  });
  const lockedCount = items.filter((f) => f.status === "locked").length;
  const lockedLabels = items.filter((f) => f.status === "locked").map((f) => f.label);

  const close = () => {
    setOpen(false);
    setSelectedKey(null);
  };

  return (
    <>
      {/* Settings card: 2×2 collage of the feature pictures */}
      <ButtonBase
        onClick={() => setOpen(true)}
        aria-label="See all features"
        sx={{
          width: "100%",
          display: "block",
          textAlign: "left",
          borderRadius: 3,
          p: 1.25,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: dark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
          transition: "border-color 0.2s ease, transform 0.15s ease",
          "&:hover": { borderColor: theme.palette.primary.main },
          "&:active": { transform: "scale(0.99)" },
        }}
      >
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.75, fontSize: "7px" }}>
          {items.map((f) => (
            <Box key={f.key} sx={{ position: "relative", pointerEvents: "none" }}>
              <FeatureArt featureKey={f.key} />
              {f.status === "locked" && (
                <Box
                  sx={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    width: 18,
                    height: 18,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "rgba(0,0,0,0.55)",
                    color: "#fff",
                  }}
                >
                  <LockOutlinedIcon sx={{ fontSize: 11 }} />
                </Box>
              )}
            </Box>
          ))}
        </Box>

        <Box display="flex" alignItems="center" gap={1} mt={1.25} px={0.5}>
          <AutoAwesomeRoundedIcon sx={{ fontSize: 20, color: theme.palette.primary.main }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" fontWeight="800" sx={{ fontSize: "0.92rem", lineHeight: 1.2 }}>
              Features
            </Typography>
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.74rem" }}>
              {lockedCount > 0
                ? `${lockedCount} of ${items.length} locked · tap to see what you can unlock`
                : "Everything is on · tap to see what each one does"}
            </Typography>
          </Box>
          <ChevronRightRoundedIcon sx={{ color: theme.palette.text.secondary }} />
        </Box>
      </ButtonBase>

      {/* Popup: one card per feature with its picture and details */}
      <Dialog
        open={open}
        onClose={close}
        fullScreen={isMobile}
        fullWidth
        maxWidth="sm"
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 3,
            background: theme.palette.custom?.cardGradient || theme.palette.background.paper,
            pt: isMobile ? "env(safe-area-inset-top, 0px)" : 0,
          },
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.2,
            px: 2,
            py: 1.5,
            borderBottom: `1px solid ${theme.palette.divider}`,
          }}
        >
          <AutoAwesomeRoundedIcon sx={{ color: theme.palette.primary.main }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography sx={{ fontWeight: 800, fontSize: "1.05rem", lineHeight: 1.2 }}>Features</Typography>
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary }}>
              Tap a feature to ask the admin about it
            </Typography>
          </Box>
          <IconButton aria-label="Close" onClick={close} sx={{ width: 40, height: 40 }}>
            <CloseIcon />
          </IconButton>
        </Box>

        <Box
          sx={{
            p: 2,
            pb: "max(env(safe-area-inset-bottom, 0px), 16px)",
            overflowY: "auto",
            display: "grid",
            gap: 1.5,
          }}
        >
          {items.map((f) => {
            const selected = selectedKey === f.key;
            return (
              <Box
                key={f.key}
                sx={{
                  borderRadius: 3,
                  overflow: "hidden",
                  border: `1px solid ${selected ? theme.palette.primary.main : theme.palette.divider}`,
                  bgcolor: dark ? "rgba(255, 255, 255, 0.025)" : "#ffffff",
                  transition: "border-color 0.2s ease",
                }}
              >
                <ButtonBase
                  onClick={() => setSelectedKey(selected ? null : f.key)}
                  aria-expanded={selected}
                  sx={{ width: "100%", display: "block", textAlign: "left" }}
                >
                  <Box sx={{ fontSize: { xs: "14px", sm: "16px" }, p: 1, pb: 0, pointerEvents: "none" }}>
                    <FeatureArt featureKey={f.key} />
                  </Box>
                  <Box sx={{ px: 1.75, pt: 1.25, pb: 1.5 }}>
                    <Box display="flex" alignItems="center" gap={1} mb={0.25}>
                      <Typography sx={{ fontWeight: 800, fontSize: "0.98rem", flex: 1, minWidth: 0 }}>
                        {f.label}
                      </Typography>
                      <StatusChip status={f.status} />
                    </Box>
                    <Typography variant="body2" sx={{ color: theme.palette.text.secondary, fontSize: "0.8rem", mb: 0.75 }}>
                      {f.tagline}
                    </Typography>
                    <Box component="ul" sx={{ m: 0, pl: 2.25, display: "grid", gap: 0.25 }}>
                      {f.points.map((p) => (
                        <Typography component="li" key={p} variant="body2" sx={{ fontSize: "0.8rem" }}>
                          {p}
                        </Typography>
                      ))}
                    </Box>
                  </Box>
                </ButtonBase>

                <Collapse in={selected} unmountOnExit>
                  <Box
                    sx={{
                      mx: 1.75,
                      mb: 1.5,
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: alpha(STATUS_STYLE[f.status].color, dark ? 0.1 : 0.07),
                      border: `1px solid ${alpha(STATUS_STYLE[f.status].color, 0.3)}`,
                    }}
                  >
                    {f.status === "on" ? (
                      <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600 }}>
                        This is on for you. {f.whereOn}
                      </Typography>
                    ) : (
                      <>
                        <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600, mb: 1.1 }}>
                          {f.status === "admin" && f.adminDetail
                            ? `${f.adminDetail(f.value)} To change it, contact the admin.`
                            : "Locked for your account. Contact the admin to turn it on."}
                        </Typography>
                        <AdminContact
                          title={null}
                          message={
                            f.status === "admin"
                              ? `Hi, I'd like to choose the ${f.label} setting myself on my account @${username || ""}.`
                              : `Hi, please turn on ${f.label} for my account @${username || ""}.`
                          }
                        />
                      </>
                    )}
                  </Box>
                </Collapse>
              </Box>
            );
          })}

          {lockedCount > 1 && (
            <Box
              sx={{
                p: 1.75,
                borderRadius: 3,
                border: `1px dashed ${theme.palette.divider}`,
                textAlign: "center",
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.86rem", mb: 1 }}>
                Want all {lockedCount} locked features?
              </Typography>
              <AdminContact
                title={null}
                message={`Hi, please turn on ${lockedLabels.join(", ")} for my account @${username || ""}.`}
              />
            </Box>
          )}
        </Box>
      </Dialog>
    </>
  );
}
