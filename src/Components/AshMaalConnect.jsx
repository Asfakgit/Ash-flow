import { useEffect, useState } from "react";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import {
  SHEETS_API_URL,
  createAshmaalKey,
  getAshmaalConnection,
  revokeAshmaalKey,
} from "../Services/SheetService";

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
        <Typography
          sx={{ flex: 1, minWidth: 0, fontFamily: "monospace", fontSize: "0.68rem", wordBreak: "break-all", py: 0.6 }}
        >
          {value}
        </Typography>
        <Button
          size="small"
          onClick={copy}
          startIcon={copied ? <CheckRoundedIcon sx={{ fontSize: 14 }} /> : <ContentCopyRoundedIcon sx={{ fontSize: 14 }} />}
          sx={{ flexShrink: 0, textTransform: "none", fontWeight: 700, fontSize: "0.7rem", minWidth: 0 }}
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
 */
export default function AshMaalConnect() {
  const theme = useTheme();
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
  const subtitle = loading
    ? "Checking…"
    : connected
    ? `Connected · key ending ${status.hint}${status.createdAt ? ` · since ${formatSince(status.createdAt)}` : ""}`
    : "Loans you mark in Ash Maal are added here";

  const buttonSx = {
    fontWeight: 700,
    fontSize: "0.7rem",
    borderRadius: "14px",
    textTransform: "none",
    flexShrink: 0,
    minWidth: 0,
    px: 1.1,
    py: 0.15,
  };

  return (
    <Box
      sx={{
        mt: 1,
        px: 1.5,
        py: 1,
        borderRadius: 3,
        bgcolor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.02)",
        border: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1}>
        <Box display="flex" alignItems="center" gap={1.1} sx={{ minWidth: 0 }}>
          <LinkRoundedIcon
            sx={{ fontSize: 18, color: connected ? theme.palette.primary.main : theme.palette.text.secondary }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.8rem", lineHeight: 1.25 }}>
              Ash Maal
            </Typography>
            <Typography
              variant="caption"
              sx={{ display: "block", color: theme.palette.text.secondary, fontSize: "0.66rem", lineHeight: 1.3 }}
            >
              {subtitle}
            </Typography>
          </Box>
        </Box>

        {loading || busy ? (
          <CircularProgress size={18} sx={{ mr: 1 }} />
        ) : connected ? (
          <Box display="flex" gap={0.5}>
            <Button size="small" variant="outlined" onClick={() => setConfirming("rotate")} sx={buttonSx}>
              New key
            </Button>
            <Button size="small" color="error" onClick={() => setConfirming("revoke")} sx={buttonSx}>
              Disconnect
            </Button>
          </Box>
        ) : (
          <Button size="small" variant="contained" disableElevation onClick={create} disabled={!status} sx={buttonSx}>
            Connect
          </Button>
        )}
      </Box>

      {confirming && (
        <Box sx={{ mt: 1, p: 1, borderRadius: 2, bgcolor: "rgba(255, 159, 10, 0.08)" }}>
          <Typography sx={{ fontSize: "0.74rem", fontWeight: 600 }}>
            {confirming === "rotate"
              ? "The current key stops working. You'll paste the new one into Ash Maal."
              : "Ash Maal will stop adding loans here. Entries it already added stay."}
          </Typography>
          <Box display="flex" justifyContent="flex-end" gap={0.5} sx={{ mt: 0.5 }}>
            <Button size="small" onClick={() => setConfirming(null)} sx={buttonSx}>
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
        </Box>
      )}

      {newKey && (
        <Box sx={{ mt: 1 }}>
          <Typography sx={{ fontSize: "0.74rem", fontWeight: 600 }}>
            In Ash Maal, open Settings → Ash Flow and paste both. This key is shown only once.
          </Typography>
          <CopyField label="Ash Flow address" value={SHEETS_API_URL} />
          <CopyField label="Connection key" value={newKey} />
        </Box>
      )}

      {message && (
        <Typography
          role="status"
          sx={{
            pt: 0.6,
            fontSize: "0.74rem",
            fontWeight: 600,
            color: message.tone === "error" ? theme.palette.error.main : theme.palette.primary.main,
          }}
        >
          {message.text}
        </Typography>
      )}
    </Box>
  );
}
