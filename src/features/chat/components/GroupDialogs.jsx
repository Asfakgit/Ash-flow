import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  InputBase,
  ListItemIcon,
  Menu,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import RemoveModeratorOutlinedIcon from "@mui/icons-material/RemoveModeratorOutlined";
import PersonRemoveOutlinedIcon from "@mui/icons-material/PersonRemoveOutlined";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { useChat } from "../hooks";
import ChatAvatar, { GroupAvatar } from "./ChatAvatar";
import { MAX_GROUP_MEMBERS } from "../utils";

const paperSx = (theme) => ({
  borderRadius: 3.5,
  m: 2,
  width: "calc(100% - 32px)",
  maxWidth: 440,
  maxHeight: "calc(100% - 32px)",
  background: theme.palette.mode === "dark" ? "linear-gradient(175deg, #18191d 0%, #101114 100%)" : "#ffffff",
  border: `1px solid ${theme.palette.divider}`,
});
const actionSx = { borderRadius: 2, fontWeight: 700, textTransform: "none" };
const labelSx = {
  fontSize: "0.7rem",
  fontWeight: 800,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "text.secondary",
};

/**
 * Pick people from my connections (only they can be added — the rules check it).
 * candidates: uids; selected: Set; onToggle(uid).
 */
function MemberPicker({ candidates, selected, onToggle, maxSelectable }) {
  const theme = useTheme();
  const chat = useChat();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const people = candidates
    .map((id) => chat.profiles[id] || { id, name: "…" })
    .filter((p) => !term || (p.name || "").toLowerCase().includes(term))
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

  if (!candidates.length) {
    return (
      <Typography variant="body2" sx={{ color: "text.secondary", py: 1 }}>
        Only people you're connected with can be added. Connect with someone from People first.
      </Typography>
    );
  }

  return (
    <Box>
      <InputBase
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search your connections"
        inputProps={{ "aria-label": "Search your connections" }}
        startAdornment={
          <InputAdornment position="start">
            <SearchRoundedIcon sx={{ fontSize: 19, color: "text.secondary" }} />
          </InputAdornment>
        }
        sx={{
          width: "100%",
          px: 1.2,
          py: 0.4,
          mb: 1,
          borderRadius: 2,
          fontSize: "0.86rem",
          bgcolor: theme.palette.mode === "dark" ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
        }}
      />
      <Box sx={{ maxHeight: 240, overflowY: "auto", mx: -1 }} role="group" aria-label="Choose members">
        {people.map((p) => {
          const checked = selected.has(p.id);
          const full = !checked && selected.size >= maxSelectable;
          return (
            <Box
              key={p.id}
              component="label"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                px: 1,
                py: 0.4,
                borderRadius: 2,
                cursor: full ? "not-allowed" : "pointer",
                opacity: full ? 0.5 : 1,
                "&:hover": { bgcolor: full ? "transparent" : theme.palette.action.hover },
              }}
            >
              <Checkbox
                size="small"
                checked={checked}
                disabled={full}
                onChange={() => onToggle(p.id)}
                inputProps={{ "aria-label": p.name }}
              />
              <ChatAvatar profile={p} size={32} showPresence={false} />
              <Typography noWrap sx={{ fontWeight: 600, fontSize: "0.9rem", flex: 1 }}>
                {p.name}
              </Typography>
            </Box>
          );
        })}
        {!people.length && (
          <Typography variant="body2" sx={{ color: "text.secondary", px: 1, py: 1 }}>
            No connections match that name
          </Typography>
        )}
      </Box>
    </Box>
  );
}

const useSelection = () => {
  const [selected, setSelected] = useState(() => new Set());
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return [selected, toggle];
};

// ---------------------------------------------------------------- create

/** New group: name, optional description, members from my connections. */
export function CreateGroupDialog({ open, onClose }) {
  const theme = useTheme();
  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="create-group-title">
      {open && <CreateGroupForm onClose={onClose} />}
    </Dialog>
  );
}

function CreateGroupForm({ onClose }) {
  const chat = useChat();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, toggle] = useSelection();
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const groupId = await chat.actions.createGroup({ name, description, memberIds: [...selected] });
    setBusy(false);
    if (groupId) {
      onClose();
      chat.openChat(groupId);
    }
  };

  return (
    <>
      <DialogTitle id="create-group-title" sx={{ fontWeight: 800, pb: 1 }}>
        New group
      </DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 1.8 }}>
        <TextField
          label="Group name"
          autoFocus
          fullWidth
          required
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 60))}
          sx={{ mt: 0.5 }}
        />
        <TextField
          label="Description (optional)"
          fullWidth
          multiline
          minRows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value.slice(0, 200))}
          helperText={`${description.length}/200`}
          FormHelperTextProps={{ sx: { textAlign: "right", mr: 0 } }}
        />
        <Box>
          <Typography sx={{ ...labelSx, mb: 1 }}>
            Members · {selected.size + 1}/{MAX_GROUP_MEMBERS}
          </Typography>
          <MemberPicker
            candidates={chat.connections}
            selected={selected}
            onToggle={toggle}
            maxSelectable={MAX_GROUP_MEMBERS - 1}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={actionSx}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          onClick={create}
          disabled={busy || !name.trim() || !selected.size}
          sx={actionSx}
        >
          {busy ? "Creating…" : "Create group"}
        </Button>
      </DialogActions>
    </>
  );
}

// ---------------------------------------------------------------- info

/** Group info: details, members and roles, admin tools, leave. */
export function GroupInfoDialog({ groupId, onClose, onLeave, onViewProfile }) {
  const theme = useTheme();
  const chat = useChat();
  const group = chat.groups.find((g) => g.id === groupId) || null;
  return (
    <Dialog open={Boolean(groupId)} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="group-info-title">
      {group ? (
        <GroupInfoBody group={group} onClose={onClose} onLeave={onLeave} onViewProfile={onViewProfile} />
      ) : (
        groupId && (
          <DialogContent>
            <Typography sx={{ color: "text.secondary", py: 2 }}>You're no longer in this group.</Typography>
          </DialogContent>
        )
      )}
    </Dialog>
  );
}

function GroupInfoBody({ group, onClose, onLeave, onViewProfile }) {
  const chat = useChat();
  const me = chat.uid;
  const amAdmin = group.admins.includes(me);
  const amCreator = group.createdBy === me && group.members.includes(me);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description || "");
  const [adding, setAdding] = useState(false);
  const [selected, toggle] = useSelection();
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(null); // { anchor, uid }

  // Admins first (creator on top), then everyone else by name.
  const members = useMemo(() => {
    const rank = (u) => (u === group.createdBy ? 0 : group.admins.includes(u) ? 1 : 2);
    return [...group.members].sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (chat.profiles[a]?.name || "").localeCompare(chat.profiles[b]?.name || "")
    );
  }, [group, chat.profiles]);

  const candidates = chat.connections.filter((u) => !group.members.includes(u));
  const roomLeft = MAX_GROUP_MEMBERS - group.members.length;

  const saveInfo = async () => {
    setBusy(true);
    await chat.actions.updateGroupInfo(group.id, { name, description });
    setBusy(false);
    setEditing(false);
  };

  const addSelected = async () => {
    setBusy(true);
    await chat.actions.addGroupMembers(group.id, [...selected]);
    setBusy(false);
    setAdding(false);
  };

  // What I may do to another member — the same rules the server enforces.
  const permissionsFor = (u) => {
    const targetIsAdmin = group.admins.includes(u);
    const targetIsCreator = u === group.createdBy;
    return {
      makeAdmin: amAdmin && !targetIsAdmin,
      removeAdmin:
        targetIsAdmin && !targetIsCreator && ((amCreator && amAdmin && u !== me) || (u === me && group.admins.length > 1)),
      remove: amAdmin && u !== me && !targetIsCreator && (!targetIsAdmin || amCreator),
    };
  };

  const menuPerms = menu ? permissionsFor(menu.uid) : null;
  const closeMenu = () => setMenu(null);
  const creatorName = group.createdBy === me ? "you" : chat.profiles[group.createdBy]?.name || "a former member";

  return (
    <>
      <DialogTitle id="group-info-title" sx={{ pb: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <GroupAvatar group={group} size={56} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap sx={{ fontWeight: 800, fontSize: "1.15rem" }}>
              {group.name}
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Group · {group.members.length} {group.members.length === 1 ? "member" : "members"} · created by {creatorName}
            </Typography>
          </Box>
          {amAdmin && !editing && (
            <IconButton aria-label="Edit group name and description" onClick={() => setEditing(true)}>
              <EditOutlinedIcon />
            </IconButton>
          )}
        </Box>
      </DialogTitle>

      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {editing ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, pt: 0.5 }}>
            <TextField label="Group name" fullWidth value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} />
            <TextField
              label="Description"
              fullWidth
              multiline
              minRows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 200))}
            />
            <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
              <Button onClick={() => setEditing(false)} sx={actionSx}>
                Cancel
              </Button>
              <Button variant="contained" disableElevation disabled={busy || !name.trim()} onClick={saveInfo} sx={actionSx}>
                Save
              </Button>
            </Box>
          </Box>
        ) : (
          group.description && (
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {group.description}
            </Typography>
          )
        )}

        {adding ? (
          <Box>
            <Typography sx={{ ...labelSx, mb: 1 }}>Add members · {roomLeft} places left</Typography>
            <MemberPicker candidates={candidates} selected={selected} onToggle={toggle} maxSelectable={roomLeft} />
            <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end", mt: 1 }}>
              <Button onClick={() => setAdding(false)} sx={actionSx}>
                Cancel
              </Button>
              <Button variant="contained" disableElevation disabled={busy || !selected.size} onClick={addSelected} sx={actionSx}>
                {busy ? "Adding…" : `Add ${selected.size || ""}`}
              </Button>
            </Box>
          </Box>
        ) : (
          <Box>
            <Box sx={{ display: "flex", alignItems: "center", mb: 0.5 }}>
              <Typography sx={{ ...labelSx, flex: 1 }}>Members</Typography>
              {amAdmin && roomLeft > 0 && (
                <Button size="small" startIcon={<PersonAddAltRoundedIcon />} onClick={() => setAdding(true)} sx={actionSx}>
                  Add
                </Button>
              )}
            </Box>
            {members.map((u) => {
              const p = chat.profiles[u] || { id: u, name: "…" };
              const perms = permissionsFor(u);
              const hasActions = perms.makeAdmin || perms.removeAdmin || perms.remove;
              return (
                <Box key={u} sx={{ display: "flex", alignItems: "center", gap: 1.1, py: 0.6 }}>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => u !== me && onViewProfile(p)}
                    aria-label={u === me ? "You" : `View ${p.name}'s profile`}
                    sx={{ all: "unset", cursor: u === me ? "default" : "pointer", borderRadius: "50%", "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" } }}
                  >
                    <ChatAvatar profile={p} size={36} />
                  </Box>
                  <Typography noWrap sx={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: "0.9rem" }}>
                    {u === me ? `${p.name} (you)` : p.name}
                  </Typography>
                  {u === group.createdBy ? (
                    <Chip label="Creator" size="small" color="primary" variant="outlined" sx={{ fontWeight: 700, height: 22 }} />
                  ) : (
                    group.admins.includes(u) && <Chip label="Admin" size="small" variant="outlined" sx={{ fontWeight: 700, height: 22 }} />
                  )}
                  {hasActions && (
                    <IconButton
                      size="small"
                      aria-label={`Options for ${p.name}`}
                      aria-haspopup="menu"
                      onClick={(e) => setMenu({ anchor: e.currentTarget, uid: u })}
                    >
                      <MoreVertRoundedIcon fontSize="small" />
                    </IconButton>
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </DialogContent>

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={closeMenu}>
        {menuPerms?.makeAdmin && (
          <MenuItem
            onClick={() => {
              chat.actions.setGroupAdmin(group.id, menu.uid, true);
              closeMenu();
            }}
          >
            <ListItemIcon>
              <AdminPanelSettingsOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Make admin
          </MenuItem>
        )}
        {menuPerms?.removeAdmin && (
          <MenuItem
            onClick={() => {
              chat.actions.setGroupAdmin(group.id, menu.uid, false);
              closeMenu();
            }}
          >
            <ListItemIcon>
              <RemoveModeratorOutlinedIcon fontSize="small" />
            </ListItemIcon>
            {menu.uid === me ? "Step down as admin" : "Remove admin role"}
          </MenuItem>
        )}
        {menuPerms?.remove && (
          <MenuItem
            onClick={() => {
              chat.actions.removeGroupMember(group.id, menu.uid);
              closeMenu();
            }}
            sx={{ color: "error.main" }}
          >
            <ListItemIcon>
              <PersonRemoveOutlinedIcon fontSize="small" color="error" />
            </ListItemIcon>
            Remove from group
          </MenuItem>
        )}
      </Menu>

      <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: "space-between" }}>
        <Button color="error" startIcon={<LogoutRoundedIcon />} onClick={() => onLeave(group)} sx={actionSx}>
          Leave group
        </Button>
        <Button onClick={onClose} variant="outlined" sx={actionSx}>
          Close
        </Button>
      </DialogActions>
    </>
  );
}

// ---------------------------------------------------------------- leave

/** Confirms leaving; explains who becomes admin when I'm the last one. */
export function LeaveGroupDialog({ group, onClose, onLeft }) {
  const theme = useTheme();
  const chat = useChat();
  const [busy, setBusy] = useState(false);
  const me = chat.uid;
  const others = group ? group.members.filter((u) => u !== me) : [];
  const lastAdmin = group && group.admins.length === 1 && group.admins[0] === me && others.length > 0;
  const heir = lastAdmin ? chat.profiles[others[0]]?.name || "another member" : "";

  const leave = async () => {
    setBusy(true);
    await chat.actions.leaveGroup(group);
    setBusy(false);
    onClose();
    onLeft?.();
  };

  return (
    <Dialog open={Boolean(group)} onClose={onClose} PaperProps={{ sx: paperSx(theme) }} aria-labelledby="leave-group-title">
      <DialogTitle id="leave-group-title" sx={{ fontWeight: 800 }}>
        Leave {group?.name}?
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          You'll stop getting messages from this group and won't be able to read it.
          {lastAdmin && ` You're the only admin, so ${heir} will become admin.`} Someone will need to add you back to rejoin.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={actionSx}>
          Cancel
        </Button>
        <Button variant="contained" color="error" disableElevation onClick={leave} disabled={busy} sx={actionSx}>
          Leave
        </Button>
      </DialogActions>
    </Dialog>
  );
}
