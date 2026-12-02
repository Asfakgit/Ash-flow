import { useMemo } from "react";
import { Box, Button, Dialog, IconButton, Typography } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import { buildDaySummary, formatRupees } from "../Services/ReminderService";
import { formatDateDisplay } from "../Services/SheetService";
import { CountUp } from "./FinanceAnimations";

const GET_GREEN = "#10B981";
const OWE_RED = "#EF4444";
const RECEIVED_BLUE = "#0A84FF";
const PAID_AMBER = "#F59E0B";
const MAX_ENTRIES = 6;

const TYPE_COLORS = {
  lent: GET_GREEN,
  borrowed: OWE_RED,
  "partial payment": RECEIVED_BLUE,
  settled: PAID_AMBER,
};

// "02/12/2026" → Date (local), or null.
const parseDayKey = (key) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(key || "");
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
};

function Stat({ label, value, color }) {
  const theme = useTheme();
  const muted = value <= 0;
  return (
    <Box
      sx={{
        minWidth: 0,
        px: 1,
        py: 0.7,
        borderRadius: 2,
        border: `1px solid ${muted ? theme.palette.divider : alpha(color, 0.35)}`,
        bgcolor: muted ? "transparent" : alpha(color, theme.palette.mode === "dark" ? 0.12 : 0.07),
      }}
    >
      <Typography
        sx={{
          fontSize: "0.6rem",
          fontWeight: 800,
          letterSpacing: "0.05em",
          textTransform: "uppercase",
          color: muted ? theme.palette.text.secondary : color,
          lineHeight: 1.2,
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          fontWeight: 800,
          fontSize: "0.92rem",
          color: muted ? theme.palette.text.disabled : theme.palette.text.primary,
          lineHeight: 1.3,
        }}
      >
        {formatRupees(value)}
      </Typography>
    </Box>
  );
}

/** Popup shown when the daily-reminder notification is tapped. */
export default function DaySummaryDialog({ open, date: dateProp, transactions, loading, onClose }) {
  const theme = useTheme();
  const date = dateProp || formatDateDisplay(new Date());
  const dark = theme.palette.mode === "dark";

  const summary = useMemo(
    () => (open ? buildDaySummary(transactions, date) : null),
    [open, transactions, date]
  );

  const day = parseDayKey(date);
  const isToday = day && day.toDateString() === new Date().toDateString();
  const dayLabel = day
    ? day.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })
    : date;

  const t = summary?.today;
  const totals = summary?.totals;
  const entries = t?.entries || [];
  const net = totals?.net || 0;

  return (
    <Dialog
      open={Boolean(open)}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 3.5,
          m: 2,
          width: { xs: "calc(100% - 32px)", sm: "100%" },
          maxHeight: "85vh",
          background: dark ? "linear-gradient(175deg, #18191d 0%, #101114 100%)" : "#ffffff",
          border: `1px solid ${theme.palette.divider}`,
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.6)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 2,
          py: 1.5,
          display: "flex",
          alignItems: "center",
          gap: 1.2,
          borderBottom: `1px solid ${theme.palette.divider}`,
          background: `linear-gradient(120deg, ${alpha(theme.palette.primary.main, dark ? 0.18 : 0.1)} 0%, transparent 70%)`,
        }}
      >
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: "10px",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            color: theme.palette.primary.contrastText,
            background: theme.palette.custom?.primaryGradient || theme.palette.primary.main,
          }}
        >
          <NotificationsActiveRoundedIcon sx={{ fontSize: 19 }} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: "1rem", lineHeight: 1.2 }}>
            {isToday ? "Today's summary" : "Day summary"}
          </Typography>
          <Typography variant="caption" sx={{ color: theme.palette.text.secondary }}>
            {dayLabel}
          </Typography>
        </Box>
        <IconButton aria-label="Close" onClick={onClose} size="small">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ p: 2, overflowY: "auto", display: "flex", flexDirection: "column", gap: 1.6 }}>
        {loading && !entries.length ? (
          <Typography variant="body2" sx={{ color: theme.palette.text.secondary, textAlign: "center", py: 2 }}>
            Loading your transactions…
          </Typography>
        ) : (
          <>
            {/* That day's activity */}
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 0.8 }}>
              <Stat label="Lent" value={t?.lent || 0} color={GET_GREEN} />
              <Stat label="Borrowed" value={t?.borrowed || 0} color={OWE_RED} />
              <Stat label="Got back" value={t?.received || 0} color={RECEIVED_BLUE} />
              <Stat label="Paid back" value={t?.paid || 0} color={PAID_AMBER} />
            </Box>

            <Box>
              <Typography
                sx={{
                  fontSize: "0.66rem",
                  fontWeight: 800,
                  letterSpacing: "0.07em",
                  textTransform: "uppercase",
                  color: theme.palette.text.secondary,
                  mb: 0.6,
                }}
              >
                {entries.length
                  ? `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`
                  : "Entries"}
              </Typography>

              {entries.length === 0 ? (
                <Typography variant="body2" sx={{ color: theme.palette.text.secondary, fontSize: "0.82rem" }}>
                  No new entries {isToday ? "today" : "on this day"}.
                </Typography>
              ) : (
                <Box
                  sx={{
                    borderRadius: 2,
                    border: `1px solid ${theme.palette.divider}`,
                    overflow: "hidden",
                  }}
                >
                  {entries.slice(0, MAX_ENTRIES).map((e, i) => {
                    const color = TYPE_COLORS[e.type] || theme.palette.text.secondary;
                    return (
                      <Box
                        key={`${e.id}-${i}`}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          px: 1.2,
                          py: 0.75,
                          borderTop: i ? `1px solid ${theme.palette.divider}` : "none",
                        }}
                      >
                        <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: color, flexShrink: 0 }} />
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography noWrap sx={{ fontWeight: 700, fontSize: "0.84rem", lineHeight: 1.25 }}>
                            {e.person}
                          </Typography>
                          <Typography noWrap sx={{ fontSize: "0.68rem", color: theme.palette.text.secondary }}>
                            {e.label}
                            {e.method ? ` · ${e.method}` : ""}
                          </Typography>
                        </Box>
                        <Typography sx={{ fontWeight: 800, fontSize: "0.86rem", color, flexShrink: 0 }}>
                          {formatRupees(e.amount)}
                        </Typography>
                      </Box>
                    );
                  })}
                  {entries.length > MAX_ENTRIES && (
                    <Typography
                      sx={{
                        px: 1.2,
                        py: 0.6,
                        fontSize: "0.7rem",
                        color: theme.palette.text.secondary,
                        borderTop: `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      +{entries.length - MAX_ENTRIES} more
                    </Typography>
                  )}
                </Box>
              )}
            </Box>

            {/* Current totals */}
            <Box
              sx={{
                borderRadius: 2.5,
                p: 1.3,
                border: `1px solid ${theme.palette.divider}`,
                background: theme.palette.custom?.cardGradient || theme.palette.background.paper,
              }}
            >
              <Typography
                sx={{
                  fontSize: "0.66rem",
                  fontWeight: 800,
                  letterSpacing: "0.07em",
                  textTransform: "uppercase",
                  color: theme.palette.text.secondary,
                  mb: 0.8,
                }}
              >
                Totals now
              </Typography>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1 }}>
                {[
                  { label: "To get back", value: totals?.toGet || 0, color: GET_GREEN },
                  { label: "You owe", value: totals?.toPay || 0, color: OWE_RED },
                  {
                    label: "Net",
                    value: Math.abs(net),
                    color: net > 0 ? GET_GREEN : net < 0 ? OWE_RED : theme.palette.text.secondary,
                    sign: net > 0 ? "+" : net < 0 ? "−" : "",
                  },
                ].map((x) => (
                  <Box key={x.label} sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontSize: "0.64rem", color: theme.palette.text.secondary }}>
                      {x.label}
                    </Typography>
                    <Typography noWrap sx={{ fontWeight: 900, fontSize: "1rem", color: x.color, letterSpacing: "-0.02em" }}>
                      {x.sign}₹<CountUp value={x.value} />
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          </>
        )}

        <Button
          fullWidth
          variant="contained"
          onClick={onClose}
          sx={{
            borderRadius: 2.5,
            py: 0.9,
            fontWeight: 800,
            textTransform: "none",
            background: theme.palette.custom?.primaryGradient,
            boxShadow: "none",
          }}
        >
          Done
        </Button>
      </Box>
    </Dialog>
  );
}
