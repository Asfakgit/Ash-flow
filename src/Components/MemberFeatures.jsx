import { useRef, useState } from "react";
import {
  Box,
  Button,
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
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import AdminContact from "./AdminContact";
import FeatureArt from "./FeatureArt";

const BALANCE_LABELS = { borrowed: "Borrowed", lent: "Lent", both: "Both" };

// Every feature the admin can control, plus the Ash Maal connection, explained for the member.
const FEATURES = [
  {
    key: "reminder",
    label: "Daily reminder",
    description: "An evening notification that sums up your day.",
    howItWorks: [
      "Pick a time and the days you want it.",
      "Get one short line about today; tap it to see the full summary.",
    ],
    example: "“Today's summary · 2 entries today”",
    goodFor: "A quick end-of-day check.",
    whereOn: "Set the time and days under Daily reminder in Settings.",
    status: (v) => (v === "off" ? "locked" : "on"),
  },
  {
    key: "balanceSummary",
    label: "Balance summary",
    description: "Your total owed and to get back, above Person Balances.",
    howItWorks: [
      "Choose Borrowed, Lent or Both.",
      "It updates as soon as you add or settle a transaction.",
    ],
    example: "“You owe ₹1,200 · To get back ₹2,945”",
    goodFor: "Seeing your totals at a glance.",
    whereOn: "Choose Borrowed, Lent, Both or Hide under Balance summary in Settings.",
    status: (v) => (v === "off" ? "locked" : v === "user" ? "on" : "admin"),
    adminDetail: (v) => `The admin has set it to show “${BALANCE_LABELS[v] || v}”.`,
  },
  {
    key: "animations",
    label: "Animations",
    description: "Smooth motion effects across the app.",
    howItWorks: ["Totals count up when they change.", "Cards slide in as they appear."],
    example: "Your balance rolls up from ₹0 to ₹2,945.",
    goodFor: "A smoother, more polished feel.",
    whereOn: "Switch it on or off under Animations in Settings.",
    status: (v) => (v === "off" ? "locked" : v === "user" ? "on" : "admin"),
    adminDetail: () => "The admin has turned it on for you.",
  },
  {
    key: "historyAndEdit",
    label: "Audit history & editing",
    description: "See every change to a transaction and fix mistakes.",
    howItWorks: [
      "Tap a transaction to see who changed what, and when.",
      "Tap Edit Transaction to correct it, with a reason.",
    ],
    example: "“Edited amount: ₹500 → ₹700 · 1 Dec”",
    goodFor: "Correcting entries with a clear record.",
    whereOn: "Tap any transaction to open its history, then tap Edit Transaction.",
    status: (v) => (v === "on" ? "on" : "locked"),
  },
  {
    key: "chat",
    label: "Chat",
    description: "Private one-to-one chat with other Ash Flow members.",
    howItWorks: [
      "Find people and send a connection request.",
      "Chat once they accept. You can block anyone, any time.",
    ],
    example: "“Burooj is typing…” · Seen ✓✓",
    goodFor: "Sorting out payments with the people you deal with.",
    whereOn: "Tap the chat bubble in the top bar.",
    status: (v) => (v === "on" ? "on" : "locked"),
  },
  {
    // The member connects it themselves, unless the admin turned it off. The value is whether
    // they have connected, or "off".
    key: "ashmaal",
    label: "Ash Maal connection",
    description: "Loans sync both ways: add or settle one in either app, and both stay in step.",
    howItWorks: [
      "Tap Connect under Ash Maal in Settings, and copy the key.",
      "In Ash Maal, open Settings → Ash Flow and paste it.",
      "Mark a payment in Ash Maal as a loan or repayment, and it appears here.",
      "Add or settle a loan here, and Ash Maal moves the money: UPI in your bank, cash in your wallet.",
    ],
    example: "“Lent Nazim ₹500 by UPI” here · ₹500 out of your bank in Ash Maal",
    goodFor: "Entering a loan once, in whichever app is open.",
    status: (v) => (v === "off" ? "locked" : v ? "connected" : "available"),
  },
];

const STATUS_STYLE = {
  on: { label: "On", color: "#10b981", Icon: CheckCircleOutlineIcon },
  admin: { label: "Set by admin", color: "#3b82f6", Icon: AdminPanelSettingsOutlinedIcon },
  locked: { label: "Locked", color: "#f59e0b", Icon: LockOutlinedIcon },
  connected: { label: "Connected", color: "#10b981", Icon: CheckCircleOutlineIcon },
  available: { label: "Ready to connect", color: "#0ea5e9", Icon: LinkRoundedIcon },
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

function SectionLabel({ children }) {
  const theme = useTheme();
  return (
    <Typography
      sx={{
        fontSize: "0.66rem",
        fontWeight: 800,
        letterSpacing: "0.07em",
        textTransform: "uppercase",
        color: theme.palette.text.secondary,
        mt: 1.25,
        mb: 0.4,
      }}
    >
      {children}
    </Typography>
  );
}

/*
 * Settings → Features: a small card with a strip of feature pictures. It opens a
 * popup that explains each feature; tapping one shows the admin's WhatsApp, or for
 * Ash Maal the way to its Connect panel (onOpenAshmaal, called once the popup has closed).
 */
export default function MemberFeatures({ featureControls, username, ashmaalConnected, onOpenAshmaal }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [open, setOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);
  const goToAshmaal = useRef(false);

  const items = FEATURES.map((f) => {
    const value =
      f.key === "ashmaal" ? (featureControls?.ashmaal === "off" ? "off" : ashmaalConnected) : featureControls?.[f.key];
    return { ...f, value, status: f.status(value) };
  });
  const locked = items.filter((f) => f.status === "locked");

  const close = () => {
    setOpen(false);
    setSelectedKey(null);
  };

  // Closing gives focus back to the Features card, so Settings scrolls to Ash Maal only after that.
  const onClosed = () => {
    if (!goToAshmaal.current) return;
    goToAshmaal.current = false;
    onOpenAshmaal?.();
  };

  return (
    <>
      {/* Compact Settings card */}
      <ButtonBase
        onClick={() => setOpen(true)}
        aria-label="See all features"
        sx={{
          width: "100%",
          display: "block",
          textAlign: "left",
          borderRadius: 3,
          px: 1.5,
          py: 1.1,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: dark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
          "&:hover": { borderColor: theme.palette.primary.main },
        }}
      >
        <Box display="flex" alignItems="center" gap={1}>
          <AutoAwesomeRoundedIcon sx={{ fontSize: 18, color: theme.palette.primary.main }} />
          <Typography variant="body2" fontWeight="700" sx={{ fontSize: "0.88rem", flex: 1 }}>
            Features
          </Typography>
          <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.72rem" }}>
            {locked.length > 0 ? `${locked.length} locked` : "All unlocked"}
          </Typography>
          <ChevronRightRoundedIcon sx={{ fontSize: 20, color: theme.palette.text.secondary }} />
        </Box>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: `repeat(${FEATURES.length}, minmax(0, 1fr))`,
            gap: 0.6,
            mt: 0.9,
            fontSize: { xs: "3.6px", sm: "4.6px" },
          }}
        >
          {items.map((f) => (
            <Box
              key={f.key}
              sx={{ position: "relative", pointerEvents: "none", minWidth: 0, overflow: "hidden", borderRadius: "0.9em" }}
            >
              <FeatureArt featureKey={f.key} />
              {f.status === "locked" && (
                <Box
                  sx={{
                    position: "absolute",
                    top: 3,
                    right: 3,
                    width: 14,
                    height: 14,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "rgba(0,0,0,0.55)",
                    color: "#fff",
                  }}
                >
                  <LockOutlinedIcon sx={{ fontSize: 9 }} />
                </Box>
              )}
            </Box>
          ))}
        </Box>
      </ButtonBase>

      {/* Popup with a detailed explanation of each feature */}
      <Dialog
        open={open}
        onClose={close}
        fullScreen={isMobile}
        fullWidth
        maxWidth="sm"
        slotProps={{ transition: { onExited: onClosed } }}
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
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography sx={{ fontWeight: 800, fontSize: "1.05rem", lineHeight: 1.2 }}>Features</Typography>
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary }}>
              Tap a feature for details and to contact the admin
            </Typography>
          </Box>
          <IconButton aria-label="Close" onClick={close} sx={{ width: 40, height: 40 }}>
            <CloseIcon />
          </IconButton>
        </Box>

        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            p: 2,
            pb: "max(env(safe-area-inset-bottom, 0px), 16px)",
            display: "flex",
            flexDirection: "column",
            gap: 1.25,
            "& > *": { flexShrink: 0 },
          }}
        >
          {items.map((f) => {
            const selected = selectedKey === f.key;
            const s = STATUS_STYLE[f.status];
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
                  sx={{
                    width: "100%",
                    display: "flex",
                    alignItems: "stretch",
                    gap: 1.25,
                    p: 1,
                    textAlign: "left",
                  }}
                >
                  <Box
                    sx={{
                      width: { xs: 104, sm: 128 },
                      flexShrink: 0,
                      fontSize: { xs: "8.6px", sm: "10px" },
                      pointerEvents: "none",
                      alignSelf: "center",
                    }}
                  >
                    <FeatureArt featureKey={f.key} />
                  </Box>

                  <Box sx={{ minWidth: 0, flex: 1, py: 0.25, display: "flex", flexDirection: "column" }}>
                    <Typography sx={{ fontWeight: 800, fontSize: "0.94rem", lineHeight: 1.25 }}>
                      {f.label}
                    </Typography>
                    <Box sx={{ mt: 0.5, mb: 0.6 }}>
                      <StatusChip status={f.status} />
                    </Box>
                    <Typography
                      variant="body2"
                      sx={{ fontSize: "0.78rem", color: theme.palette.text.secondary, lineHeight: 1.4 }}
                    >
                      {f.description}
                    </Typography>
                    <Box
                      display="flex"
                      alignItems="center"
                      gap={0.25}
                      mt="auto"
                      pt={0.75}
                      sx={{ color: theme.palette.primary.main }}
                    >
                      <Typography variant="body2" sx={{ fontSize: "0.76rem", fontWeight: 700 }}>
                        {selected
                          ? "Hide details"
                          : f.status === "locked" || f.status === "admin"
                          ? "Details & contact admin"
                          : "Details"}
                      </Typography>
                      <ChevronRightRoundedIcon
                        sx={{
                          fontSize: 18,
                          transform: selected ? "rotate(-90deg)" : "rotate(90deg)",
                          transition: "transform 0.2s ease",
                        }}
                      />
                    </Box>
                  </Box>
                </ButtonBase>

                <Collapse in={selected} unmountOnExit>
                  <Box sx={{ px: 1.75, pb: 0.5, borderTop: `1px solid ${theme.palette.divider}` }}>
                    <SectionLabel>How it works</SectionLabel>
                    <Box component="ol" sx={{ m: 0, pl: 2.25, display: "grid", gap: 0.35 }}>
                      {f.howItWorks.map((step) => (
                        <Typography component="li" key={step} variant="body2" sx={{ fontSize: "0.82rem" }}>
                          {step}
                        </Typography>
                      ))}
                    </Box>

                    <SectionLabel>Example</SectionLabel>
                    <Typography
                      variant="body2"
                      sx={{
                        fontSize: "0.8rem",
                        px: 1.1,
                        py: 0.75,
                        borderRadius: 1.5,
                        bgcolor: dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.035)",
                      }}
                    >
                      {f.example}
                    </Typography>

                    <SectionLabel>Good for</SectionLabel>
                    <Typography variant="body2" sx={{ fontSize: "0.82rem", mb: 1.25 }}>
                      {f.goodFor}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      mx: 1.75,
                      mb: 1.5,
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: alpha(s.color, dark ? 0.1 : 0.07),
                      border: `1px solid ${alpha(s.color, 0.3)}`,
                    }}
                  >
                    {f.status === "on" ? (
                      <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600 }}>
                        This is on for you. {f.whereOn}
                      </Typography>
                    ) : f.key === "ashmaal" && f.status !== "locked" ? (
                      <>
                        <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600, mb: 1.1 }}>
                          {f.status === "connected"
                            ? "Your account is connected to Ash Maal."
                            : "You can connect it yourself, without the admin."}
                        </Typography>
                        <Button
                          fullWidth
                          size="small"
                          variant="contained"
                          disableElevation
                          onClick={() => {
                            goToAshmaal.current = true;
                            close();
                          }}
                          sx={{ fontWeight: 700, fontSize: "0.8rem", borderRadius: "14px", textTransform: "none", py: 0.7 }}
                        >
                          {f.status === "connected" ? "Manage connection" : "Set up connection"}
                        </Button>
                      </>
                    ) : (
                      <>
                        <Typography variant="body2" sx={{ fontSize: "0.84rem", fontWeight: 800, mb: 0.4 }}>
                          Contact admin
                        </Typography>
                        <Typography variant="body2" sx={{ fontSize: "0.8rem", mb: 1.1 }}>
                          {f.status === "admin" && f.adminDetail
                            ? `${f.adminDetail(f.value)} To choose it yourself, message the admin on WhatsApp.`
                            : `${f.label} is locked for your account. Message the admin on WhatsApp to turn it on.`}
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

          {locked.length > 1 && (
            <Box sx={{ p: 1.75, borderRadius: 3, border: `1px dashed ${theme.palette.divider}`, textAlign: "center" }}>
              <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.86rem", mb: 1 }}>
                Want all {locked.length} locked features?
              </Typography>
              <AdminContact
                title={null}
                message={`Hi, please turn on ${locked.map((f) => f.label).join(", ")} for my account @${username || ""}.`}
              />
            </Box>
          )}
        </Box>
      </Dialog>
    </>
  );
}
