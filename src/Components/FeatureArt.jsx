import { Box } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import ashflowIcon from "../assets/logo.png";
import ashmaalIcon from "../assets/ashmaal-icon.png";

/*
 * Small drawn previews of each feature, used as the "images" in
 * Settings → Features. Every size is in `em`, so the same picture works as a
 * tiny collage tile (small font-size on the wrapper) or a large card image.
 */

const FEATURE_COLORS = {
  reminder: "#8b5cf6",
  balanceSummary: "#10b981",
  animations: "#f59e0b",
  historyAndEdit: "#0ea5e9",
  chat: "#22c55e",
  ashmaal: "#e5c158",
};

const OWE_RED = "#ef4444";
const GET_GREEN = "#10b981";

function Frame({ color, children }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  return (
    <Box
      sx={{
        position: "relative",
        width: "100%",
        height: "9.5em",
        borderRadius: "0.9em",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: "1em",
        background: `radial-gradient(120% 90% at 0% 0%, ${alpha(color, dark ? 0.38 : 0.22)} 0%, transparent 60%),
          radial-gradient(90% 80% at 100% 100%, ${alpha(color, dark ? 0.26 : 0.16)} 0%, transparent 65%),
          ${dark ? "#121216" : "#f8fafc"}`,
      }}
    >
      {children}
    </Box>
  );
}

function Panel({ children, sx }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: "19em",
        borderRadius: "0.75em",
        bgcolor: dark ? "rgba(32, 32, 38, 0.95)" : "#ffffff",
        border: `1px solid ${dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)"}`,
        boxShadow: dark ? "0 0.5em 1.4em rgba(0,0,0,0.45)" : "0 0.5em 1.4em rgba(15,23,42,0.12)",
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

const Txt = ({ size = 0.7, weight = 600, color, children, sx }) => (
  <Box
    component="span"
    sx={{
      display: "block",
      fontSize: `${size}em`,
      fontWeight: weight,
      lineHeight: 1.3,
      color,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      ...sx,
    }}
  >
    {children}
  </Box>
);

function ReminderArt() {
  const theme = useTheme();
  const c = FEATURE_COLORS.reminder;
  return (
    <Frame color={c}>
      <Panel sx={{ p: "0.7em 0.8em", display: "flex", gap: "0.7em", alignItems: "flex-start" }}>
        <Box
          sx={{
            width: "2.1em",
            height: "2.1em",
            borderRadius: "0.6em",
            flexShrink: 0,
            display: "grid",
            placeItems: "center",
            color: "#fff",
            background: `linear-gradient(135deg, ${c} 0%, ${alpha(c, 0.7)} 100%)`,
          }}
        >
          <NotificationsActiveRoundedIcon sx={{ fontSize: "1.25em" }} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Txt size={0.6} color={theme.palette.text.secondary}>ASH FLOW · 9:00 PM</Txt>
          <Txt size={0.78} weight={800} color={theme.palette.text.primary}>Today's summary · 1 Dec</Txt>
          <Txt size={0.66} color={theme.palette.text.secondary}>2 entries today · Tap to view</Txt>
        </Box>
      </Panel>
    </Frame>
  );
}

function BalanceArt() {
  const theme = useTheme();
  const pill = (color, Icon, label, amount) => (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: "0.6em",
        p: "0.5em 0.7em",
        borderRadius: "0.6em",
        border: `1px solid ${alpha(color, 0.45)}`,
        background: `linear-gradient(100deg, ${alpha(color, 0.18)} 0%, ${alpha(color, 0.04)} 100%)`,
      }}
    >
      <Box
        sx={{
          width: "1.6em",
          height: "1.6em",
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          bgcolor: color,
          color: "#fff",
          flexShrink: 0,
          boxShadow: `0 0 0.6em ${alpha(color, 0.55)}`,
        }}
      >
        <Icon sx={{ fontSize: "1em" }} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Txt size={0.56} weight={800} color={alpha(color, 0.95)} sx={{ letterSpacing: "0.06em" }}>
          {label}
        </Txt>
        <Txt size={0.95} weight={900} color={color}>{amount}</Txt>
      </Box>
    </Box>
  );
  return (
    <Frame color={FEATURE_COLORS.balanceSummary}>
      <Panel sx={{ p: "0.6em", display: "grid", gap: "0.45em", bgcolor: "transparent", border: "none", boxShadow: "none" }}>
        {pill(OWE_RED, WarningAmberRoundedIcon, "YOU OWE · 2 PEOPLE", "₹1,200")}
        {pill(GET_GREEN, ArrowDownwardRoundedIcon, "TO GET BACK · 6 PEOPLE", "₹2,945")}
        <Txt size={0.56} color={theme.palette.text.secondary} sx={{ textAlign: "center" }}>
          Shown above Person Balances
        </Txt>
      </Panel>
    </Frame>
  );
}

function AnimationsArt() {
  const theme = useTheme();
  const c = FEATURE_COLORS.animations;
  return (
    <Frame color={c}>
      <Box sx={{ position: "relative", display: "flex", alignItems: "center", gap: "0.5em" }}>
        {/* motion trails */}
        <Box sx={{ display: "grid", gap: "0.35em", mr: "0.2em" }}>
          {[3.2, 2.2, 2.8].map((w, i) => (
            <Box
              key={i}
              sx={{
                width: `${w}em`,
                height: "0.28em",
                borderRadius: "1em",
                background: `linear-gradient(90deg, transparent 0%, ${alpha(c, 0.75)} 100%)`,
              }}
            />
          ))}
        </Box>
        <Panel sx={{ p: "0.6em 0.9em", maxWidth: "none", width: "auto", transform: "rotate(-4deg)" }}>
          <Txt size={0.56} weight={800} color={theme.palette.text.secondary} sx={{ letterSpacing: "0.06em" }}>
            BALANCE
          </Txt>
          <Txt size={1.25} weight={900} color={theme.palette.text.primary}>₹2,9<Box component="span" sx={{ color: c }}>45</Box></Txt>
        </Panel>
        <AutoAwesomeRoundedIcon sx={{ position: "absolute", top: "-1.1em", right: "-1.2em", fontSize: "1.3em", color: c }} />
        <AutoAwesomeRoundedIcon sx={{ position: "absolute", bottom: "-0.9em", right: "0.6em", fontSize: "0.8em", color: alpha(c, 0.7) }} />
      </Box>
    </Frame>
  );
}

function HistoryArt() {
  const theme = useTheme();
  const c = FEATURE_COLORS.historyAndEdit;
  const rows = [
    { dot: GET_GREEN, title: "Created", sub: "Lent ₹500 · Nazim" },
    { dot: c, title: "Edited amount", sub: "₹500 → ₹700" },
  ];
  return (
    <Frame color={c}>
      <Panel sx={{ p: "0.65em 0.8em" }}>
        {rows.map((r, i) => (
          <Box key={r.title} sx={{ display: "flex", gap: "0.6em" }}>
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", pt: "0.25em" }}>
              <Box sx={{ width: "0.6em", height: "0.6em", borderRadius: "50%", bgcolor: r.dot, flexShrink: 0 }} />
              {i < rows.length - 1 && (
                <Box sx={{ width: "1px", flex: 1, minHeight: "1.4em", bgcolor: theme.palette.divider, my: "0.2em" }} />
              )}
            </Box>
            <Box sx={{ minWidth: 0, pb: i < rows.length - 1 ? "0.35em" : 0 }}>
              <Txt size={0.72} weight={800} color={theme.palette.text.primary}>{r.title}</Txt>
              <Txt size={0.62} color={theme.palette.text.secondary}>{r.sub}</Txt>
            </Box>
          </Box>
        ))}
        <Box
          sx={{
            mt: "0.45em",
            display: "inline-flex",
            alignItems: "center",
            gap: "0.3em",
            px: "0.6em",
            py: "0.25em",
            borderRadius: "0.45em",
            color: "#fff",
            background: `linear-gradient(135deg, ${GET_GREEN} 0%, #059669 100%)`,
          }}
        >
          <EditNoteRoundedIcon sx={{ fontSize: "0.95em" }} />
          <Txt size={0.6} weight={800}>Edit Transaction</Txt>
        </Box>
      </Panel>
    </Frame>
  );
}

function ChatArt() {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const c = FEATURE_COLORS.chat;
  const bubble = (mine, text) => (
    <Box
      sx={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "85%",
        px: "0.65em",
        py: "0.35em",
        borderRadius: mine ? "0.8em 0.8em 0.25em 0.8em" : "0.8em 0.8em 0.8em 0.25em",
        color: mine ? "#fff" : theme.palette.text.primary,
        background: mine ? `linear-gradient(135deg, ${c} 0%, #16a34a 100%)` : dark ? "#2a2b31" : "#eef0f3",
      }}
    >
      <Txt size={0.62} weight={600}>{text}</Txt>
    </Box>
  );
  return (
    <Frame color={c}>
      <Panel sx={{ p: "0.6em 0.7em", display: "flex", flexDirection: "column", gap: "0.35em" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: "0.45em" }}>
          <Box sx={{ width: "1.5em", height: "1.5em", borderRadius: "50%", bgcolor: alpha(c, 0.25), position: "relative", flexShrink: 0 }}>
            <Box sx={{ position: "absolute", right: 0, bottom: 0, width: "0.5em", height: "0.5em", borderRadius: "50%", bgcolor: c }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Txt size={0.66} weight={800} color={theme.palette.text.primary}>Burooj</Txt>
            <Txt size={0.52} weight={700} color={c}>typing…</Txt>
          </Box>
        </Box>
        {bubble(false, "I'll pay ₹68 today")}
        {bubble(true, "Thanks!")}
        <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "0.2em", color: theme.palette.text.secondary }}>
          <DoneAllRoundedIcon sx={{ fontSize: "0.7em", color: c }} />
          <Txt size={0.5}>Seen</Txt>
        </Box>
      </Panel>
    </Frame>
  );
}

function AshMaalArt() {
  const theme = useTheme();
  const c = FEATURE_COLORS.ashmaal;
  const appIcon = (src) => (
    <Box component="img" src={src} alt="" sx={{ width: "3em", height: "3em", borderRadius: "0.75em", display: "block" }} />
  );
  return (
    <Frame color={c}>
      <Box sx={{ width: "100%", maxWidth: "19em", display: "grid", gap: "0.6em" }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5em" }}>
          {appIcon(ashmaalIcon)}
          <LinkRoundedIcon sx={{ fontSize: "1.5em", color: c }} />
          {appIcon(ashflowIcon)}
        </Box>
        <Panel sx={{ p: "0.45em 0.7em" }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", gap: "0.5em" }}>
            <Txt size={0.7} weight={800} color={theme.palette.text.primary}>Nazim</Txt>
            <Txt size={0.7} weight={800} color={GET_GREEN}>Lent ₹500</Txt>
          </Box>
          <Txt size={0.56} color={theme.palette.text.secondary}>In Ash Flow and Ash Maal</Txt>
        </Panel>
      </Box>
    </Frame>
  );
}

const ART = {
  reminder: ReminderArt,
  balanceSummary: BalanceArt,
  animations: AnimationsArt,
  historyAndEdit: HistoryArt,
  chat: ChatArt,
  ashmaal: AshMaalArt,
};

export default function FeatureArt({ featureKey }) {
  const Art = ART[featureKey];
  return Art ? <Art /> : null;
}
