import { useState } from "react";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { useChat, usePresence } from "../hooks";
import ChatAvatar from "./ChatAvatar";
import { MAX_NOTE_LENGTH, DAILY_REQUEST_LIMIT } from "../utils";

const paperSx = (theme) => ({
  borderRadius: 3.5,
  m: 2,
  width: "calc(100% - 32px)",
  maxWidth: 420,
  background: theme.palette.mode === "dark" ? "linear-gradient(175deg, #18191d 0%, #101114 100%)" : "#ffffff",
  border: `1px solid ${theme.palette.divider}`,
});

const actionSx = { borderRadius: 2, fontWeight: 700, textTransform: "none" };

/** "Connect" → optional note → Send request. */
export function ConnectDialog({ profile, onClose }) {
  const theme = useTheme();
  return (
    <Dialog open={Boolean(profile)} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="connect-title">
      {/* The form mounts on open, so the note starts empty every time. */}
      {profile && <ConnectForm profile={profile} onClose={onClose} />}
    </Dialog>
  );
}

function ConnectForm({ profile, onClose }) {
  const chat = useChat();
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const left = DAILY_REQUEST_LIMIT - chat.sentToday;
  const online = usePresence(profile.id)?.state === "online";
  const firstName = profile.name?.split(" ")[0] || "They";

  const send = async () => {
    setSending(true);
    const ok = await chat.actions.sendRequest(profile.id, note, { quiet: true });
    setSending(false);
    if (ok) setSent(true); // show a clear confirmation instead of vanishing
  };

  if (sent) {
    return (
      <>
        <DialogContent sx={{ textAlign: "center", pt: 4 }}>
          <Box
            sx={(theme) => ({
              width: 64,
              height: 64,
              mx: "auto",
              mb: 1.5,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              bgcolor: alpha(theme.palette.primary.main, 0.15),
            })}
          >
            <CheckCircleRoundedIcon sx={{ fontSize: 40, color: "primary.main" }} />
          </Box>
          <Typography id="connect-title" role="status" sx={{ fontWeight: 800, fontSize: "1.15rem" }}>
            Request sent
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.75 }}>
            {online
              ? `${firstName} can accept it now. You can chat as soon as they do.`
              : `${firstName} will see it the next time they open Ash Flow. You can chat once they accept.`}
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 1.5 }}>
            Changed your mind? Tap Requested on their card to cancel.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="contained" disableElevation fullWidth onClick={onClose} autoFocus sx={actionSx}>
            Done
          </Button>
        </DialogActions>
      </>
    );
  }

  return (
    <>
      <DialogTitle id="connect-title" sx={{ fontWeight: 800, pb: 1 }}>
        Connect with {profile.name}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, mb: 2 }}>
          <ChatAvatar profile={profile} size={44} showPresence={false} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700 }}>{profile.name}</Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {profile.headline || `@${profile.username || ""}`}
            </Typography>
          </Box>
        </Box>
        <TextField
          label="Add a note (optional)"
          placeholder="Hi! I'd like to connect."
          multiline
          minRows={3}
          fullWidth
          autoFocus
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE_LENGTH))}
          helperText={`${note.length}/${MAX_NOTE_LENGTH}`}
          FormHelperTextProps={{ sx: { textAlign: "right", mr: 0 } }}
        />
        {!online && (
          <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "0.8rem", mt: 1 }}>
            {profile.name?.split(" ")[0] || "They"} isn't online right now. They'll see your request the next time they open Ash Flow.
          </Typography>
        )}
        <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.5 }}>
          {left > 0 ? `${left} of ${DAILY_REQUEST_LIMIT} requests left today.` : "You've used today's requests."}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={actionSx}>
          Cancel
        </Button>
        <Button variant="contained" disableElevation onClick={send} disabled={sending || left <= 0} sx={actionSx}>
          {sending ? "Sending…" : "Send request"}
        </Button>
      </DialogActions>
    </>
  );
}

/** Asks before blocking. */
export function BlockDialog({ profile, onClose, onBlocked }) {
  const theme = useTheme();
  const chat = useChat();
  const [busy, setBusy] = useState(false);

  const block = async () => {
    setBusy(true);
    await chat.actions.blockUser(profile.id);
    setBusy(false);
    onClose();
    onBlocked?.();
  };

  return (
    <Dialog open={Boolean(profile)} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="block-title">
      <DialogTitle id="block-title" sx={{ fontWeight: 800 }}>
        Block {profile?.name}?
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          You won't see each other in chat or the people list, and neither of you can send requests or messages. You
          can unblock them later from your chat profile.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={actionSx}>
          Cancel
        </Button>
        <Button variant="contained" color="error" disableElevation onClick={block} disabled={busy} sx={actionSx}>
          Block
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Report a user (saved for the admin). */
export function ReportDialog({ profile, onClose }) {
  const theme = useTheme();
  return (
    <Dialog open={Boolean(profile)} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="report-title">
      {profile && <ReportForm profile={profile} onClose={onClose} />}
    </Dialog>
  );
}

function ReportForm({ profile, onClose }) {
  const chat = useChat();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    await chat.actions.reportUser(profile.id, reason);
    setBusy(false);
    onClose();
  };

  return (
    <>
      <DialogTitle id="report-title" sx={{ fontWeight: 800 }}>
        Report {profile.name}
      </DialogTitle>
      <DialogContent>
        <TextField
          label="What happened?"
          multiline
          minRows={3}
          fullWidth
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, 500))}
          helperText={`${reason.length}/500`}
          FormHelperTextProps={{ sx: { textAlign: "right", mr: 0 } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={actionSx}>
          Cancel
        </Button>
        <Button variant="contained" color="warning" disableElevation onClick={send} disabled={busy || !reason.trim()} sx={actionSx}>
          Send report
        </Button>
      </DialogActions>
    </>
  );
}

function SkillChips({ skills }) {
  if (!skills?.length) return null;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.6, justifyContent: "center" }}>
      {skills.map((s) => (
        <Chip key={s} label={s} size="small" sx={{ fontWeight: 600 }} />
      ))}
    </Box>
  );
}

/** Another user's profile (read-only). */
export function ProfileDialog({ profile, onClose }) {
  const theme = useTheme();
  return (
    <Dialog open={Boolean(profile)} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="profile-title">
      {profile && (
        <DialogContent sx={{ textAlign: "center", pt: 3 }}>
          <Box sx={{ display: "flex", justifyContent: "center", mb: 1.5 }}>
            <ChatAvatar profile={profile} size={84} />
          </Box>
          <Typography id="profile-title" sx={{ fontWeight: 800, fontSize: "1.2rem" }}>
            {profile.name}
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mb: 1 }}>
            @{profile.username}
          </Typography>
          {profile.headline && <Typography sx={{ mb: 1.5 }}>{profile.headline}</Typography>}
          <SkillChips skills={profile.skills} />
        </DialogContent>
      )}
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} fullWidth variant="outlined" sx={actionSx}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** My chat profile: headline, skills, directory visibility and blocked users. */
export function MyProfileDialog({ open, onClose }) {
  const theme = useTheme();
  const chat = useChat();
  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="my-profile-title">
      {open && chat.me && <MyProfileForm me={chat.me} onClose={onClose} />}
    </Dialog>
  );
}

function MyProfileForm({ me, onClose }) {
  const chat = useChat();
  const [headline, setHeadline] = useState(me.headline || "");
  const [skillsText, setSkillsText] = useState((me.skills || []).join(", "));
  const [visible, setVisible] = useState(me.showInDirectory !== false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const skills = skillsText.split(",").map((s) => s.trim()).filter(Boolean);
    const saved = await chat.actions.updateMyProfile({ headline, skills, showInDirectory: visible });
    setSaving(false);
    if (saved) onClose();
  };

  const blocked = [...chat.blockedByMe].map((id) => chat.profiles[id] || { id, name: "Unknown user" });

  return (
    <>
      <DialogTitle id="my-profile-title" sx={{ fontWeight: 800, pb: 1 }}>
        My chat profile
      </DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, pt: 0.5 }}>
          <ChatAvatar profile={me} size={48} showPresence={false} />
          <Box>
            <Typography sx={{ fontWeight: 700 }}>{me.name}</Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Name and photo come from your Ash Flow profile.
            </Typography>
          </Box>
        </Box>
        <TextField
          label="Headline"
          placeholder="e.g. Small business owner"
          fullWidth
          value={headline}
          onChange={(e) => setHeadline(e.target.value.slice(0, 80))}
        />
        <TextField
          label="Skills"
          placeholder="Comma separated, e.g. Accounting, Design"
          fullWidth
          value={skillsText}
          onChange={(e) => setSkillsText(e.target.value.slice(0, 260))}
          helperText="Up to 10. The first 3 show on your card."
        />
        <FormControlLabel
          control={<Switch checked={visible} onChange={(e) => setVisible(e.target.checked)} />}
          label="Show me in the people list"
        />

        {blocked.length > 0 && (
          <Box>
            <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary", mb: 1 }}>
              Blocked
            </Typography>
            {blocked.map((p) => (
              <Box key={p.id} sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.6 }}>
                <ChatAvatar profile={p} size={32} showPresence={false} />
                <Typography sx={{ flex: 1, fontWeight: 600, fontSize: "0.9rem" }} noWrap>
                  {p.name}
                </Typography>
                <Button size="small" onClick={() => chat.actions.unblockUser(p.id)} sx={actionSx}>
                  Unblock
                </Button>
              </Box>
            ))}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={actionSx}>
          Cancel
        </Button>
        <Button variant="contained" disableElevation onClick={save} disabled={saving} sx={actionSx}>
          Save
        </Button>
      </DialogActions>
    </>
  );
}
