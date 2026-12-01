import React, {
  useState,
  useEffect,
  useRef,
  useContext,
  forwardRef,
} from "react";
import {
  Dialog,
  DialogContent,
  Typography,
  Box,
  Slide,
  IconButton,
  Button,
  CircularProgress,
  Avatar,
  Chip,
  ToggleButtonGroup,
  ToggleButton,
  Switch,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import CameraAltIcon from "@mui/icons-material/CameraAlt";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import NightsStayOutlinedIcon from "@mui/icons-material/NightsStayOutlined";
import LogoutIcon from "@mui/icons-material/Logout";
import FavoriteIcon from "@mui/icons-material/Favorite";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import AnimationIcon from "@mui/icons-material/Animation";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import { ThemeContext } from "../ThemeContext";
import { SyncCloud } from "./FinanceAnimations";
import AdminContact from "./AdminContact";
import ReminderSettings from "./ReminderSettings";
import MemberFeatures from "./MemberFeatures";
import {
  getAuthUser,
  syncOfflineQueue,
  getCachedTransactions,
  getUserAvatar,
  updateUserProfileAvatar,
  isUserPremium,
} from "../Services/SheetService";

const Transition = forwardRef(function Transition(props, ref) {
  return (
    <Slide
      direction="up"
      ref={ref}
      {...props}
      timeout={{ enter: 340, exit: 220 }}
      style={{
        transitionTimingFunction: props.in
          ? "cubic-bezier(0.16, 1, 0.3, 1)"
          : "cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    />
  );
});

const compressImage = (file, maxSize = 256, quality = 0.82) => {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Please upload a valid image file."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.onload = (readerEvent) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to load image."));
      img.onload = () => {
        try {
          const width = img.width;
          const height = img.height;
          const minDim = Math.min(width, height);
          const startX = (width - minDim) / 2;
          const startY = (height - minDim) / 2;
          const targetSize = Math.min(maxSize, minDim);

          const canvas = document.createElement("canvas");
          canvas.width = targetSize;
          canvas.height = targetSize;

          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(readerEvent.target.result);
            return;
          }

          ctx.drawImage(
            img,
            startX,
            startY,
            minDim,
            minDim,
            0,
            0,
            targetSize,
            targetSize,
          );
          const compressedDataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(compressedDataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.src = readerEvent.target.result;
    };
    reader.readAsDataURL(file);
  });
};

export default function SettingsModal({
  open,
  onClose,
  currentUser,
  onLogout,
}) {
  const theme = useTheme();
  const {
    activeTheme,
    setTheme,
    animationsOn,
    setAnimationsOn,
    balanceBanner,
    setBalanceBanner,
    featureControls,
  } = useContext(ThemeContext);
  const fileInputRef = useRef(null);

  const userObj = currentUser || getAuthUser();
  const isAdmin = userObj?.role === "ADMIN";

  const [avatarImage, setAvatarImage] = useState(() => getUserAvatar(userObj));

  const [uploadLoading, setUploadLoading] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState("");

  useEffect(() => {
    if (open) {
      const u = getAuthUser() || currentUser;
      setAvatarImage(getUserAvatar(u));
      setSyncStatus("");
    }
  }, [open, currentUser]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadLoading(true);
    try {
      const compressedDataUrl = await compressImage(file, 256, 0.82);
      setAvatarImage(compressedDataUrl);
      await updateUserProfileAvatar(compressedDataUrl);
    } catch (err) {
      console.error("Avatar upload failed:", err);
    } finally {
      setUploadLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = async (e) => {
    e.stopPropagation();
    try {
      setAvatarImage(null);
      await updateUserProfileAvatar(null);
    } catch (err) {
      console.error("Failed to remove avatar:", err);
    }
  };

  const handleForceSync = async () => {
    setSyncLoading(true);
    setSyncStatus("");
    try {
      await syncOfflineQueue();
      setSyncStatus("Synced!");
    } catch {
      setSyncStatus("Failed");
    } finally {
      setSyncLoading(false);
      setTimeout(() => setSyncStatus(""), 3000);
    }
  };

  const cachedCount = (() => {
    try {
      return getCachedTransactions().length;
    } catch {
      return 0;
    }
  })();

  return (
    <Dialog
      open={Boolean(open)}
      TransitionComponent={Transition}
      keepMounted
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          // centred card on every screen size (no bottom sheet on mobile)
          borderRadius: 3.5,
          m: 2,
          width: { xs: "calc(100% - 32px)", sm: "auto" },
          maxHeight: { xs: "85vh", sm: "88vh" },
          background:
            theme.palette.mode === "dark"
              ? "linear-gradient(175deg, #18191d 0%, #101114 100%)"
              : "#ffffff",
          // No frosted-glass blur: the background above is opaque, so the blur showed nothing,
          // but it put the card on its own GPU layer. Centred, that layer can sit on a
          // half pixel, which renders the text blurry on phones.
          backdropFilter: "none",
          WebkitBackdropFilter: "none",
          border: `1px solid ${theme.palette.divider}`,
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.7)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      <Box
        sx={{
          px: 2.5,
          py: 1.8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Typography
          variant="h6"
          fontWeight="800"
          sx={{
            fontSize: "1.15rem",
            letterSpacing: "-0.02em",
            color: theme.palette.text.primary,
          }}
        >
          Settings
        </Typography>

        {/* Desktop only: on mobile, tap outside the card to close it */}
        <Button
          onClick={onClose}
          size="small"
          sx={{
            display: { xs: "none", sm: "inline-flex" },
            fontWeight: 800,
            fontSize: "0.92rem",
            textTransform: "none",
            color: theme.palette.primary.main,
            px: 1.5,
            py: 0.4,
            minWidth: 0,
            borderRadius: "20px",
            bgcolor: `${theme.palette.primary.main}14`,
            "&:hover": {
              bgcolor: `${theme.palette.primary.main}24`,
            },
          }}
        >
          Done
        </Button>
      </Box>

      <DialogContent
        sx={{
          p: { xs: 2.2, sm: 2.8 },
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 2.4,
          // sections keep their size and the content scrolls, instead of squashing to fit
          "& > *": { flexShrink: 0 },
          "&::-webkit-scrollbar": { width: "4px" },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(148, 163, 184, 0.2)",
            borderRadius: "4px",
          },
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={handleImageUpload}
        />

        <Box
          sx={{
            position: "relative",
            overflow: "hidden",
            p: 2,
            borderRadius: 3,
            bgcolor:
              theme.palette.mode === "dark"
                ? "rgba(255, 255, 255, 0.03)"
                : "rgba(0, 0, 0, 0.02)",
            border: isUserPremium(userObj)
              ? "1px solid rgba(229, 193, 88, 0.4)"
              : `1px solid ${theme.palette.divider}`,
            display: "flex",
            alignItems: "center",
            gap: 2,
          }}
        >
          {/* One-off premium sheen across the profile card each time Settings opens */}
          {open && (
            <Box
              aria-hidden="true"
              className="af-sheen"
              sx={{
                "--af-sheen": isUserPremium(userObj)
                  ? "rgba(229, 193, 88, 0.2)"
                  : `${theme.palette.primary.main}24`,
              }}
            />
          )}

          <Box sx={{ position: "relative" }}>
            <Box
              aria-hidden="true"
              className="af-ring"
              sx={{
                background: `conic-gradient(from 0deg, ${
                  isUserPremium(userObj) ? "#E5C158" : theme.palette.primary.main
                }, transparent 30%, ${
                  isUserPremium(userObj) ? "#E5C158" : theme.palette.primary.main
                } 50%, transparent 80%, ${
                  isUserPremium(userObj) ? "#E5C158" : theme.palette.primary.main
                })`,
                animationPlayState: open ? "running" : "paused",
              }}
            />
            <Box
              onClick={() => fileInputRef.current?.click()}
              sx={{
                width: 62,
                height: 62,
                borderRadius: "50%",
                cursor: "pointer",
                overflow: "hidden",
                border: isUserPremium(userObj)
                  ? "2px solid #E5C158"
                  : `2px solid ${theme.palette.primary.main}`,
                boxShadow: isUserPremium(userObj)
                  ? "0 4px 16px rgba(229, 193, 88, 0.35)"
                  : `0 4px 16px ${theme.palette.primary.main}38`,
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.2s ease",
                "&:hover": {
                  transform: "scale(1.04)",
                  "& .overlay": { opacity: 1 },
                },
              }}
            >
              {avatarImage ? (
                <Box
                  component="img"
                  src={avatarImage}
                  alt="Profile"
                  sx={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <Avatar
                  sx={{
                    width: "100%",
                    height: "100%",
                    bgcolor: isUserPremium(userObj)
                      ? "rgba(229, 193, 88, 0.18)"
                      : `${theme.palette.primary.main}22`,
                    color: isUserPremium(userObj) ? "#F5D77F" : theme.palette.primary.main,
                    fontWeight: 900,
                    fontSize: "1.3rem",
                  }}
                >
                  {(userObj?.fullName || userObj?.username || "A")
                    .charAt(0)
                    .toUpperCase()}
                </Avatar>
              )}

              <Box
                className="overlay"
                sx={{
                  position: "absolute",
                  inset: 0,
                  bgcolor: "rgba(0,0,0,0.45)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: 0,
                  transition: "opacity 0.2s ease",
                }}
              >
                <CameraAltIcon sx={{ color: "#ffffff", fontSize: 20 }} />
              </Box>

              {uploadLoading && (
                <Box
                  sx={{
                    position: "absolute",
                    inset: 0,
                    bgcolor: "rgba(0,0,0,0.6)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CircularProgress
                    size={20}
                    color="inherit"
                    sx={{ color: "#ffffff" }}
                  />
                </Box>
              )}
            </Box>
          </Box>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box
              display="flex"
              alignItems="center"
              gap={1}
              mb={0.2}
              flexWrap="wrap"
            >
              <Typography
                variant="subtitle1"
                fontWeight="800"
                sx={{
                  color: theme.palette.text.primary,
                  fontSize: "1.05rem",
                  lineHeight: 1.2,
                }}
              >
                {userObj?.fullName || "User"}
              </Typography>

              {isAdmin && (
                <Chip
                  size="small"
                  label="ADMIN"
                  sx={{
                    height: 19,
                    fontSize: "0.62rem",
                    fontWeight: 800,
                    bgcolor: `${theme.palette.primary.main}22`,
                    color: theme.palette.primary.main,
                    border: `1px solid ${theme.palette.primary.main}44`,
                  }}
                />
              )}

              {isUserPremium(userObj) ? (
                <Chip
                  size="small"
                  label="PREMIUM"
                  icon={
                    <WorkspacePremiumIcon
                      sx={{ fontSize: "13px !important", color: "#F5D77F !important" }}
                    />
                  }
                  sx={{
                    height: 19,
                    fontSize: "0.62rem",
                    fontWeight: 800,
                    backgroundColor: "rgba(229, 193, 88, 0.2)",
                    color: "#F5D77F",
                    border: "1px solid rgba(229, 193, 88, 0.45)",
                  }}
                />
              ) : (
                <Chip
                  size="small"
                  label="MEMBER"
                  sx={{
                    height: 19,
                    fontSize: "0.62rem",
                    fontWeight: 800,
                    bgcolor: "rgba(99, 102, 241, 0.15)",
                    color: "#818cf8",
                  }}
                />
              )}
            </Box>

            <Box display="flex" alignItems="center" gap={1.2} flexWrap="wrap">
              <Typography
                variant="caption"
                sx={{
                  color: theme.palette.text.secondary,
                  fontWeight: 500,
                }}
              >
                @{userObj?.username || "ashflow"}
              </Typography>

              {isUserPremium(userObj) && (userObj?.subscription?.expiresAt || userObj?.premiumExpiresAt) && (
                <Box display="flex" alignItems="center" gap={0.5}>
                  <AccessTimeIcon sx={{ fontSize: 13, color: "#E5C158" }} />
                  <Typography
                    variant="caption"
                    sx={{ color: "#F5D77F", fontWeight: 700, fontSize: "0.72rem" }}
                  >
                    Valid until: {new Date(userObj.subscription?.expiresAt || userObj?.premiumExpiresAt).toLocaleDateString()}
                  </Typography>
                </Box>
              )}
            </Box>

            <Box display="flex" alignItems="center" gap={1.2} mt={0.8}>
              <Typography
                variant="caption"
                onClick={() => fileInputRef.current?.click()}
                sx={{
                  color: theme.palette.primary.main,
                  fontWeight: 700,
                  fontSize: "0.75rem",
                  cursor: "pointer",
                  "&:hover": { textDecoration: "underline" },
                }}
              >
                {avatarImage ? "Change photo" : "Upload photo"}
              </Typography>

              {avatarImage && (
                <Typography
                  variant="caption"
                  onClick={handleRemoveImage}
                  sx={{
                    color: theme.palette.error.main,
                    fontWeight: 600,
                    fontSize: "0.75rem",
                    cursor: "pointer",
                    "&:hover": { textDecoration: "underline" },
                  }}
                >
                  Remove
                </Typography>
              )}
            </Box>
          </Box>
        </Box>

        {/* Premium is activated by the admin: members ask for it (or a renewal) on WhatsApp */}
        {!isAdmin && !isUserPremium(userObj) && (
          <Box
            sx={{
              p: 2,
              borderRadius: 3,
              border: "1px solid rgba(229, 193, 88, 0.35)",
              bgcolor: "rgba(229, 193, 88, 0.06)",
            }}
          >
            <Box display="flex" alignItems="center" gap={1} mb={0.4}>
              <WorkspacePremiumIcon sx={{ fontSize: 20, color: "#E5C158" }} />
              <Typography
                variant="subtitle2"
                fontWeight="800"
                sx={{ color: theme.palette.mode === "dark" ? "#F5D77F" : "#B7791F" }}
              >
                Get Premium
              </Typography>
            </Box>
            <Typography
              variant="body2"
              sx={{ color: theme.palette.text.secondary, fontSize: "0.82rem", mb: 1.4 }}
            >
              Premium is activated by the admin. Message them on WhatsApp to subscribe or renew.
            </Typography>
            <AdminContact
              title={null}
              message={`Hi, I'd like Ash Flow Premium for my account @${userObj?.username || ""}.`}
            />
          </Box>
        )}

        {/* What the member has, and a WhatsApp link to the admin for anything locked */}
        {!isAdmin && (
          <MemberFeatures featureControls={featureControls} username={userObj?.username} />
        )}

        <Box>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: theme.palette.text.secondary,
              px: 0.5,
              mb: 0.8,
              display: "block",
              fontSize: "0.72rem",
            }}
          >
            Appearance
          </Typography>

          <Box
            sx={{
              p: 0.5,
              borderRadius: 3,
              bgcolor:
                theme.palette.mode === "dark"
                  ? "rgba(255, 255, 255, 0.04)"
                  : "rgba(0, 0, 0, 0.04)",
              border: `1px solid ${theme.palette.divider}`,
            }}
          >
            <ToggleButtonGroup
              value={activeTheme}
              exclusive
              onChange={(e, val) => val && setTheme(val)}
              fullWidth
              sx={{
                "& .MuiToggleButtonGroup-grouped": {
                  border: "none",
                  borderRadius: "10px !important",
                  py: 1,
                  px: 1,
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  textTransform: "none",
                  color: theme.palette.text.secondary,
                  transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                  "&.Mui-selected": {
                    color: "#ffffff",
                    bgcolor:
                      activeTheme === "oledNeon"
                        ? "#1f2024"
                        : activeTheme === "cleanCorporate"
                        ? "#007AFF"
                        : theme.palette.primary.main,
                    boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
                  },
                },
              }}
            >
              <ToggleButton value="oledNeon">
                <Box display="flex" alignItems="center" gap={0.6}>
                  <NightsStayOutlinedIcon sx={{ fontSize: 16 }} />
                  <span>OLED Black</span>
                </Box>
              </ToggleButton>
              <ToggleButton value="midnightEmerald">
                <Box display="flex" alignItems="center" gap={0.6}>
                  <DarkModeOutlinedIcon sx={{ fontSize: 16 }} />
                  <span>Emerald</span>
                </Box>
              </ToggleButton>
              <ToggleButton value="cleanCorporate">
                <Box display="flex" alignItems="center" gap={0.6}>
                  <LightModeOutlinedIcon sx={{ fontSize: 16 }} />
                  <span>Light</span>
                </Box>
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {/* Animations on/off (hidden when the admin sets it for this member) */}
          {featureControls.animations === "user" && (
            <Box
              sx={{
                mt: 1,
                px: 2,
                py: 0.9,
                borderRadius: 3,
                bgcolor:
                  theme.palette.mode === "dark"
                    ? "rgba(255, 255, 255, 0.03)"
                    : "rgba(0, 0, 0, 0.02)",
                border: `1px solid ${theme.palette.divider}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Box display="flex" alignItems="center" gap={1.2}>
                <AnimationIcon sx={{ fontSize: 18, color: theme.palette.primary.main }} />
                <Box>
                  <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.88rem" }}>
                    Animations
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: theme.palette.text.secondary, fontSize: "0.72rem" }}
                  >
                    Motion effects across the app
                  </Typography>
                </Box>
              </Box>
              <Switch
                checked={animationsOn}
                onChange={(e) => setAnimationsOn(e.target.checked)}
                color="primary"
                slotProps={{ input: { "aria-label": "Animations" } }}
              />
            </Box>
          )}

          {/* Which total to show above Person Balances */}
          {featureControls.balanceSummary === "user" && (
            <Box
              sx={{
                mt: 1,
                px: 2,
                py: 1,
                borderRadius: 3,
                bgcolor:
                  theme.palette.mode === "dark"
                    ? "rgba(255, 255, 255, 0.03)"
                    : "rgba(0, 0, 0, 0.02)",
                border: `1px solid ${theme.palette.divider}`,
              }}
            >
              <Box display="flex" alignItems="center" gap={1.2} mb={0.9}>
                <AccountBalanceWalletOutlinedIcon sx={{ fontSize: 18, color: theme.palette.primary.main }} />
                <Box>
                  <Typography variant="body2" fontWeight="600" sx={{ fontSize: "0.88rem" }}>
                    Balance summary
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: theme.palette.text.secondary, fontSize: "0.72rem" }}
                  >
                    Total shown above Person Balances
                  </Typography>
                </Box>
              </Box>
              <ToggleButtonGroup
                value={balanceBanner}
                exclusive
                onChange={(e, val) => val && setBalanceBanner(val)}
                fullWidth
                size="small"
                aria-label="Balance summary"
                sx={{
                  p: 0.4,
                  borderRadius: 2.5,
                  bgcolor:
                    theme.palette.mode === "dark"
                      ? "rgba(255, 255, 255, 0.04)"
                      : "rgba(0, 0, 0, 0.04)",
                  "& .MuiToggleButtonGroup-grouped": {
                    border: "none",
                    borderRadius: "8px !important",
                    py: 0.55,
                    px: 0.5,
                    fontWeight: 700,
                    fontSize: "0.74rem",
                    textTransform: "none",
                    color: theme.palette.text.secondary,
                    "&.Mui-selected, &.Mui-selected:hover": {
                      color: "#ffffff",
                      bgcolor:
                        balanceBanner === "borrowed"
                          ? "#EF4444"
                          : balanceBanner === "lent"
                          ? "#10B981"
                          : balanceBanner === "both"
                          ? theme.palette.primary.main
                          : "#64748b",
                    },
                  },
                }}
              >
                <ToggleButton value="borrowed">Borrowed</ToggleButton>
                <ToggleButton value="lent">Lent</ToggleButton>
                <ToggleButton value="both">Both</ToggleButton>
                <ToggleButton value="off">Hide</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          )}

          {!isAdmin && featureControls.reminder !== "off" && <ReminderSettings />}
        </Box>

        <Box>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: theme.palette.text.secondary,
              px: 0.5,
              mb: 0.8,
              display: "block",
              fontSize: "0.72rem",
            }}
          >
            Data & Privacy
          </Typography>

          <Box
            sx={{
              borderRadius: 3,
              bgcolor:
                theme.palette.mode === "dark"
                  ? "rgba(255, 255, 255, 0.03)"
                  : "rgba(0, 0, 0, 0.02)",
              border: `1px solid ${theme.palette.divider}`,
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                px: 2,
                py: 1.4,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Box display="flex" alignItems="center" gap={1.2}>
                <SyncCloud
                  state={
                    syncLoading
                      ? "syncing"
                      : syncStatus === "Synced!"
                      ? "done"
                      : syncStatus === "Failed"
                      ? "failed"
                      : "idle"
                  }
                />
                <Box>
                  <Typography
                    variant="body2"
                    fontWeight="600"
                    sx={{ fontSize: "0.88rem" }}
                  >
                    Google Sheets Sync
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: theme.palette.text.secondary,
                      fontSize: "0.72rem",
                    }}
                  >
                    Tab: {userObj?.sheetName || "transactions"} • {cachedCount}{" "}
                    cached
                  </Typography>
                </Box>
              </Box>

              <Button
                size="small"
                variant="outlined"
                onClick={handleForceSync}
                disabled={syncLoading}
                sx={{
                  fontWeight: 700,
                  fontSize: "0.75rem",
                  borderRadius: "16px",
                  textTransform: "none",
                  px: 1.4,
                  py: 0.3,
                  borderColor: theme.palette.divider,
                  color:
                    syncStatus === "Synced!"
                      ? theme.palette.primary.main
                      : theme.palette.text.primary,
                }}
              >
                {syncLoading ? (
                  <CircularProgress size={14} color="inherit" />
                ) : syncStatus ? (
                  syncStatus
                ) : (
                  "Sync Now"
                )}
              </Button>
            </Box>
          </Box>
        </Box>

        <Box
          sx={{
            p: 1.6,
            borderRadius: 3,
            bgcolor:
              theme.palette.mode === "dark"
                ? "rgba(255, 255, 255, 0.02)"
                : "rgba(0, 0, 0, 0.015)",
            border: `1px solid ${theme.palette.divider}`,
            textAlign: "center",
          }}
        >
          <Typography
            variant="caption"
            fontWeight="700"
            sx={{ color: theme.palette.text.primary, display: "block" }}
          >
            Ash Flow Finance Portal • v2.0
          </Typography>
          <Typography
            variant="caption"
            sx={{
              color: theme.palette.text.secondary,
              fontSize: "0.72rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 0.4,
              mt: 0.3,
            }}
          >
            Crafted by Ashfak{" "}
          </Typography>
        </Box>

        {onLogout && (
          <Button
            fullWidth
            onClick={() => {
              onClose();
              onLogout();
            }}
            startIcon={<LogoutIcon sx={{ fontSize: 18 }} />}
            sx={{
              py: 1.2,
              fontWeight: 700,
              fontSize: "0.9rem",
              color: "#FF453A",
              bgcolor: "rgba(255, 69, 58, 0.08)",
              borderRadius: "14px",
              textTransform: "none",
              transition: "all 0.15s ease",
              "& .MuiButton-startIcon": { transition: "transform 0.25s ease" },
              "&:hover": {
                bgcolor: "rgba(255, 69, 58, 0.16)",
              },
              "&:hover .MuiButton-startIcon": { transform: "translateX(3px)" },
            }}
          >
            Sign Out
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
