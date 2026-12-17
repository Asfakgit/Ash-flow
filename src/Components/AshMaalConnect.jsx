import { useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { Box, Button, ButtonBase, CircularProgress, Collapse, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import {
  ASHMAAL_APP_URL,
  SHEETS_API_URL,
  createAshmaalKey,
  getAshmaalConnection,
  revokeAshmaalKey,
} from "../Services/SheetService";

const ICON_WIDTH = 34.5; // <SyncCloud scale={0.75} /> in SettingsModal

const formatSince = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

function CopyField({ label, value }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Box sx={{ mt: 1 }}>
      <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.68rem", fontWeight: 700 }}>
        {label}
      </Typography>
      <Box
        display="flex"
        alignItems="center"
        gap={0.5}
        sx={{
          mt: 0.3,
          pl: 1,
          borderRadius: 2,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: theme.palette.mode === "dark" ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.7)",
        }}
      >
        {/* Cut short to fit one line, but a tap selects all of it, in case Copy is blocked. */}
        <Typography
          noWrap
          sx={{ flex: 1, minWidth: 0, fontFamily: "monospace", fontSize: "0.7rem", py: 0.7, userSelect: "all" }}
        >
          {value}
        </Typography>
        <Button
          size="small"
          onClick={copy}
          startIcon={copied ? <CheckRoundedIcon sx={{ fontSize: 14 }} /> : <ContentCopyRoundedIcon sx={{ fontSize: 14 }} />}
          sx={{ flexShrink: 0, textTransform: "none", fontWeight: 700, fontSize: "0.7rem", minWidth: 78 }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </Box>
    </Box>
  );
}

/**
 * Settings: lets Ash Maal (the income & expense app) send loans into this account.
 * Creates a connection key that is shown once; Ash Maal needs it plus this server's address.
 * Only the title row shows until it's tapped, or until `ref.current.reveal()` scrolls to it and opens it.
 */
export default function AshMaalConnect({ ref, onConnectedChange }) {
  const theme = useTheme();
  const detailsId = useId();
  const rootRef = useRef(null);
  const titleRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(null); // { connected, createdAt, hint }
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [confirming, setConfirming] = useState(null); // "rotate" | "revoke" | null
  const [message, setMessage] = useState(null); // { tone, text }

  useEffect(() => {
    let alive = true;
    getAshmaalConnection()
      .then((s) => alive && setStatus(s))
      .catch((err) => alive && setMessage({ tone: "error", text: err.message }))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (status) onConnectedChange?.(Boolean(status.connected));
  }, [status, onConnectedChange]);

  useImperativeHandle(
    ref,
    () => ({
      reveal: () => {
        setOpen(true);
        titleRef.current?.focus({ preventScroll: true });
        rootRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      },
    }),
    [],
  );

  const create = async () => {
    setBusy(true);
    setMessage(null);
    setConfirming(null);
    try {
      const res = await createAshmaalKey();
      setNewKey(res.key);
      setStatus({ connected: true, createdAt: res.createdAt, hint: res.hint });
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    setMessage(null);
    setConfirming(null);
    try {
      await revokeAshmaalKey();
      setNewKey("");
      setStatus({ connected: false, createdAt: "", hint: "" });
      setMessage({ tone: "ok", text: "Disconnected. Ash Maal can no longer add entries here." });
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const connected = Boolean(status?.connected);
  const failed = !loading && !status;
  const subtitle = loading ? "Checking…" : failed ? "Needs attention" : connected ? "Connected" : "Not connected";

  const buttonSx = {
    fontWeight: 700,
    fontSize: "0.72rem",
    borderRadius: "14px",
    textTransform: "none",
    minWidth: 0,
    px: 1.1,
    py: 0.4,
  };
  const textSx = { fontSize: "0.74rem", lineHeight: 1.4 };

  return (
    <Box
      ref={rootRef}
      sx={{
        mt: 1,
        borderRadius: 3,
        bgcolor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
        border: `1px solid ${theme.palette.divider}`,
        overflow: "hidden",
      }}
    >
      <ButtonBase
        ref={titleRef}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={detailsId}
        sx={{
          width: "100%",
          px: 1.5,
          py: 0.8,
          gap: 0.9,
          display: "flex",
          alignItems: "center",
          textAlign: "left",
          "&.Mui-focusVisible": { bgcolor: theme.palette.action.focus },
        }}
      >
        {/* As wide as the cloud in the Google Sheets row above, so the titles line up. */}
        <Box sx={{ width: ICON_WIDTH, flexShrink: 0, display: "flex", justifyContent: "center" }}>
          <LinkRoundedIcon
            sx={{ fontSize: 18, color: connected ? theme.palette.primary.main : theme.palette.text.secondary }}
          />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.8rem", lineHeight: 1.25 }}>
            Ash Maal
          </Typography>
          <Typography
            variant="caption"
            noWrap
            sx={{
              display: "block",
              color: failed
                ? theme.palette.error.main
                : connected
                ? theme.palette.primary.main
                : theme.palette.text.secondary,
              fontSize: "0.66rem",
              lineHeight: 1.3,
            }}
          >
            {subtitle}
          </Typography>
        </Box>
        <ExpandMoreRoundedIcon
          sx={{
            fontSize: 22,
            flexShrink: 0,
            color: theme.palette.text.secondary,
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 0.2s",
          }}
        />
      </ButtonBase>

      <Collapse in={open} id={detailsId} unmountOnExit>
        <Box sx={{ px: 1.5, pt: 1, pb: 1.25, borderTop: `1px solid ${theme.palette.divider}` }}>
          {newKey ? (
            <>
              <Typography sx={{ ...textSx, fontWeight: 600 }}>
                In Ash Maal, open Settings → Advanced → Ash Flow and paste this key. It's shown only once.
              </Typography>
              <CopyField label="Connection key" value={newKey} />
              <CopyField label="Ash Flow address (only if Ash Maal asks for it)" value={SHEETS_API_URL} />
            </>
          ) : (
            !failed && (
              <Typography sx={{ ...textSx, color: theme.palette.text.secondary }}>
                {connected
                  ? `Key ending ${status.hint}${status.createdAt ? ` · since ${formatSince(status.createdAt)}` : ""}`
                  : "Loans you mark in Ash Maal are added here, and Ash Maal can open Ash Flow signed in as you."}
              </Typography>
            )
          )}

          {confirming && (
            <Typography sx={{ ...textSx, mt: 1, fontWeight: 600 }}>
              {confirming === "rotate"
                ? "The current key stops working. You'll paste the new one into Ash Maal."
                : "Ash Maal will stop adding loans here. Entries it already added stay."}
            </Typography>
          )}

          {loading || busy ? (
            <Box sx={{ mt: 1, height: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <CircularProgress size={18} />
            </Box>
          ) : confirming ? (
            <Box sx={{ mt: 1, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
              <Button size="small" variant="outlined" color="inherit" onClick={() => setConfirming(null)} sx={buttonSx}>
                Cancel
              </Button>
              <Button
                size="small"
                variant="contained"
                disableElevation
                color={confirming === "revoke" ? "error" : "primary"}
                onClick={confirming === "rotate" ? create : revoke}
                sx={buttonSx}
              >
                {confirming === "rotate" ? "Create new key" : "Disconnect"}
              </Button>
            </Box>
          ) : connected ? (
            <Box sx={{ mt: 1, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
              <Button size="small" variant="outlined" onClick={() => setConfirming("rotate")} sx={buttonSx}>
                New key
              </Button>
              <Button size="small" variant="outlined" color="error" onClick={() => setConfirming("revoke")} sx={buttonSx}>
                Disconnect
              </Button>
            </Box>
          ) : (
            status && (
              <Button fullWidth size="small" variant="contained" disableElevation onClick={create} sx={{ ...buttonSx, mt: 1 }}>
                Connect
              </Button>
            )
          )}

          {!newKey && !confirming && (
            <Button
              fullWidth
              size="small"
              component="a"
              href={ASHMAAL_APP_URL}
              target="_blank"
              rel="noopener"
              endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
              sx={{ ...buttonSx, mt: 1 }}
            >
              Open Ash Maal
            </Button>
          )}

          {message && (
            <Typography
              role="status"
              sx={{
                ...textSx,
                mt: failed ? 0 : 1,
                fontWeight: 600,
                color: message.tone === "error" ? theme.palette.error.main : theme.palette.primary.main,
              }}
            >
              {message.text}
            </Typography>
          )}
        </Box>
      </Collapse>
    </Box>
  );
}
