import { useState } from "react";
import {
  Badge,
  Box,
  Button,
  Dialog,
  IconButton,
  InputAdornment,
  InputBase,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import GroupAddOutlinedIcon from "@mui/icons-material/GroupAddOutlined";
import { useChat } from "../hooks";
import ChatList from "./ChatList";
import Conversation from "./Conversation";
import PeopleDirectory from "./PeopleDirectory";
import { RequestsPanel } from "./RequestCards";
import ChatAvatar from "./ChatAvatar";
import { ChatListSkeleton } from "./Skeletons";
import { BlockDialog, ConnectDialog, MyProfileDialog, ProfileDialog, ReportDialog } from "./Dialogs";
import { CreateGroupDialog, GroupInfoDialog, LeaveGroupDialog } from "./GroupDialogs";

const TAB_LABELS = { chats: "Chats", people: "People", requests: "Requests" };

/**
 * The chat window.
 * Desktop (≥768px): left sidebar (search, tabs, chat list) + right panel
 *   (conversation, or the people / requests view for those tabs).
 * Mobile: one panel at a time; a conversation opens full-screen with a back arrow.
 */
export default function ChatScreen() {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const desktop = useMediaQuery("(min-width:768px)");
  const chat = useChat();
  const { tab, setTab, activeChatId, setActiveChatId } = chat;

  const [search, setSearch] = useState("");
  const [connectTarget, setConnectTarget] = useState(null);
  const [profileTarget, setProfileTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [myProfileOpen, setMyProfileOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [groupInfoId, setGroupInfoId] = useState(null);
  const [leaveTarget, setLeaveTarget] = useState(null);

  const changeTab = (next) => {
    setTab(next);
    setSearch("");
    // On phones the tabs replace the conversation, so leave it.
    if (!desktop) setActiveChatId(null);
  };

  const ready = chat.status.state === "ready";
  const showConversation = Boolean(activeChatId) && (desktop ? tab === "chats" : true);

  const panelBg = dark ? "linear-gradient(175deg, #18191d 0%, #101114 100%)" : "#ffffff";
  const sidebarBg = dark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)";

  // ---------------------------------------------------------------- pieces
  const header = (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, pt: 1.6, pb: 1 }}>
      <ForumOutlinedIcon sx={{ color: "primary.main" }} />
      <Typography component="h2" sx={{ fontWeight: 800, fontSize: "1.15rem", flex: 1 }}>
        Chat
      </Typography>
      {ready && (
        <Tooltip title={chat.connections.length ? "New group" : "Connect with people to start a group"}>
          <span>
            <IconButton
              onClick={() => setCreateGroupOpen(true)}
              aria-label="New group"
              size="small"
              disabled={!chat.connections.length}
            >
              <GroupAddOutlinedIcon />
            </IconButton>
          </span>
        </Tooltip>
      )}
      {chat.me && (
        <Tooltip title="My chat profile">
          <IconButton onClick={() => setMyProfileOpen(true)} aria-label="My chat profile" size="small">
            <ChatAvatar profile={chat.me} size={30} showPresence={false} />
          </IconButton>
        </Tooltip>
      )}
      <Tooltip title="Close chat">
        <IconButton onClick={chat.closeScreen} aria-label="Close chat" size="small">
          <CloseIcon />
        </IconButton>
      </Tooltip>
    </Box>
  );

  const searchBox = (
    <Box sx={{ px: 1.5, pb: 1 }}>
      <InputBase
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={tab === "people" ? "Search people by name" : "Search chats"}
        inputProps={{ "aria-label": tab === "people" ? "Search people by name" : "Search chats" }}
        startAdornment={
          <InputAdornment position="start">
            <SearchRoundedIcon sx={{ fontSize: 20, color: "text.secondary" }} />
          </InputAdornment>
        }
        sx={{
          width: "100%",
          px: 1.4,
          py: 0.6,
          borderRadius: 2.5,
          fontSize: "0.88rem",
          bgcolor: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
          border: `1px solid transparent`,
          "&.Mui-focused": { borderColor: theme.palette.primary.main },
        }}
      />
    </Box>
  );

  const tabs = (
    <Tabs
      value={tab}
      onChange={(_, v) => changeTab(v)}
      variant="fullWidth"
      aria-label="Chat sections"
      sx={{
        minHeight: 40,
        px: 1,
        borderBottom: `1px solid ${theme.palette.divider}`,
        "& .MuiTab-root": { minHeight: 40, textTransform: "none", fontWeight: 700, fontSize: "0.86rem" },
        "& .MuiTab-root.Mui-focusVisible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
      }}
    >
      <Tab value="chats" label="Chats" />
      <Tab value="people" label="People" />
      <Tab
        value="requests"
        label={
          <Badge
            badgeContent={chat.receivedPending.length}
            color="error"
            sx={{ "& .MuiBadge-badge": { right: -12, top: 2, fontSize: "0.62rem", height: 16, minWidth: 16 } }}
          >
            Requests
          </Badge>
        }
        aria-label={`Requests${chat.receivedPending.length ? `, ${chat.receivedPending.length} pending` : ""}`}
      />
    </Tabs>
  );

  const browsePeople = () => changeTab("people");

  const statusView = !ready && (
    <Box sx={{ flex: 1, p: 2 }}>
      {chat.status.state === "loading" || chat.status.state === "idle" ? (
        <ChatListSkeleton />
      ) : (
        <Box sx={{ textAlign: "center", py: 6, px: 2 }}>
          <Typography sx={{ fontWeight: 800, mb: 0.5 }}>Chat isn't available</Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {chat.status.error}
          </Typography>
        </Box>
      )}
    </Box>
  );

  const tabContent = (which) => {
    if (which === "people") {
      return <PeopleDirectory search={search} onConnect={setConnectTarget} onViewProfile={setProfileTarget} />;
    }
    if (which === "requests") return <RequestsPanel search={search} />;
    return <ChatList search={search} onBrowsePeople={browsePeople} onNewGroup={() => setCreateGroupOpen(true)} />;
  };

  const conversation = activeChatId && (
    <Conversation
      key={activeChatId}
      chatId={activeChatId}
      onBack={desktop ? undefined : () => setActiveChatId(null)}
      onViewProfile={setProfileTarget}
      onBlock={setBlockTarget}
      onReport={setReportTarget}
      onGroupInfo={(group) => setGroupInfoId(group.id)}
      onLeaveGroup={setLeaveTarget}
    />
  );

  const emptyRight = (
    <Box sx={{ flex: 1, display: "grid", placeItems: "center", p: 4, textAlign: "center" }}>
      <Box>
        <ForumOutlinedIcon sx={{ fontSize: 56, color: "text.disabled", mb: 1 }} />
        <Typography sx={{ fontWeight: 800 }}>Your messages</Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5, mb: 2 }}>
          Pick a chat on the left, or find someone new to talk to.
        </Typography>
        <Button variant="outlined" onClick={browsePeople} sx={{ borderRadius: 2, fontWeight: 700, textTransform: "none" }}>
          Browse people
        </Button>
      </Box>
    </Box>
  );

  // ---------------------------------------------------------------- layout
  let body;
  if (desktop) {
    body = (
      <Box sx={{ display: "flex", height: "100%", minHeight: 0 }}>
        <Box
          component="nav"
          aria-label="Chats"
          sx={{
            width: 300,
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            borderRight: `1px solid ${theme.palette.divider}`,
            bgcolor: sidebarBg,
            minHeight: 0,
          }}
        >
          {header}
          {searchBox}
          {tabs}
          <Box sx={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
            {ready ? (
              <ChatList
                search={tab === "chats" ? search : ""}
                onBrowsePeople={browsePeople}
                onNewGroup={() => setCreateGroupOpen(true)}
              />
            ) : (
              statusView
            )}
          </Box>
        </Box>
        <Box component="main" sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0 }}>
          {!ready ? (
            emptyRight
          ) : tab === "chats" ? (
            showConversation ? conversation : emptyRight
          ) : (
            <>
              <Box sx={{ px: 2.5, py: 1.6, borderBottom: `1px solid ${theme.palette.divider}`, flexShrink: 0 }}>
                <Typography component="h3" sx={{ fontWeight: 800, fontSize: "1.05rem" }}>
                  {TAB_LABELS[tab]}
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {tab === "people"
                    ? "Send a request to start chatting. You can chat once they accept."
                    : "Accept a request to open a private chat."}
                </Typography>
              </Box>
              <Box sx={{ flex: 1, overflowY: "auto", minHeight: 0 }}>{tabContent(tab)}</Box>
            </>
          )}
        </Box>
      </Box>
    );
  } else if (showConversation && ready) {
    body = <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>{conversation}</Box>;
  } else {
    body = (
      <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
        {header}
        {searchBox}
        {tabs}
        <Box sx={{ flex: 1, overflowY: "auto", minHeight: 0 }}>{ready ? tabContent(tab) : statusView}</Box>
      </Box>
    );
  }

  return (
    <Dialog
      open={chat.screenOpen}
      onClose={chat.closeScreen}
      fullScreen={!desktop}
      maxWidth={false}
      aria-label="Ash Flow chat"
      PaperProps={{
        sx: {
          width: desktop ? "min(1100px, calc(100vw - 48px))" : "100%",
          height: desktop ? "min(760px, calc(100vh - 48px))" : "100%",
          maxHeight: "none",
          m: desktop ? 3 : 0,
          borderRadius: desktop ? 3.5 : 0,
          overflow: "hidden",
          background: panelBg,
          border: desktop ? `1px solid ${theme.palette.divider}` : "none",
          boxShadow: desktop ? "0 24px 60px rgba(0,0,0,0.55)" : "none",
          pt: desktop ? 0 : "env(safe-area-inset-top, 0px)",
          "& *:focus-visible": { outlineColor: alpha(theme.palette.primary.main, 0.9) },
        },
      }}
    >
      {body}

      <ConnectDialog profile={connectTarget} onClose={() => setConnectTarget(null)} />
      <ProfileDialog profile={profileTarget} onClose={() => setProfileTarget(null)} />
      <BlockDialog profile={blockTarget} onClose={() => setBlockTarget(null)} />
      <ReportDialog profile={reportTarget} onClose={() => setReportTarget(null)} />
      <MyProfileDialog open={myProfileOpen} onClose={() => setMyProfileOpen(false)} />
      <CreateGroupDialog open={createGroupOpen} onClose={() => setCreateGroupOpen(false)} />
      <GroupInfoDialog
        groupId={groupInfoId}
        onClose={() => setGroupInfoId(null)}
        onLeave={(group) => setLeaveTarget(group)}
        onViewProfile={setProfileTarget}
      />
      <LeaveGroupDialog group={leaveTarget} onClose={() => setLeaveTarget(null)} onLeft={() => setGroupInfoId(null)} />
    </Dialog>
  );
}
