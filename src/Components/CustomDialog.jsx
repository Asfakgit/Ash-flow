import { useTheme } from "@mui/material/styles";
import {
  Dialog,
  DialogContent,
  DialogActions,
  Typography,
  Button,
  Box,
  Slide,
  Zoom,
  CircularProgress,
  IconButton,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { forwardRef, useState, useEffect } from "react";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { SuccessBurst } from "./FinanceAnimations";

const Transition = forwardRef(function Transition(props, ref) {
  return (
    <Zoom
      ref={ref}
      {...props}
      timeout={{ enter: 360, exit: 220 }}
      style={{
        transformOrigin: "center center",
        transitionTimingFunction: props.in
          ? "cubic-bezier(0.34, 1.56, 0.64, 1)"
          : "cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    />
  );
});

function CustomDialog({
  open,
  onClose,
  onConfirm,
  type = "success", // "success" | "confirm" | "error" | "info"
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  // Instead of Cancel / Confirm: one button per answer ({ label, onSelect, primary }), and a
  // close button in the corner for backing out.
  choices = null,
}) {
  const theme = useTheme();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setIsSubmitting(false);
      const origBodyOverflow = document.body.style.overflow;
      const origHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = origBodyOverflow;
        document.documentElement.style.overflow = origHtmlOverflow;
      };
    }
  }, [open]);

  const getIcon = () => {
    switch (type) {
      case "success":
        // Payment / save confirmations: ring + tick draw in, coins burst out
        return (
          <Box sx={{ mb: 1.5 }}>
            <SuccessBurst size={84} color={theme.palette.success.main} />
          </Box>
        );
      case "confirm":
        return (
          <WarningAmberIcon
            className="af"
            sx={{
              fontSize: 72,
              color: theme.palette.warning.main,
              mb: 1.5,
              filter: "drop-shadow(0 0 12px rgba(245,158,11,0.4))",
              transformOrigin: "50% 85%",
              animation: "af-swing 3.2s ease-in-out 0.35s infinite",
            }}
          />
        );
      case "error":
        return (
          <ErrorOutlineIcon
            className="af"
            sx={{
              fontSize: 72,
              color: theme.palette.error.main,
              mb: 1.5,
              filter: "drop-shadow(0 0 12px rgba(244,63,94,0.4))",
              animation: "af-shake 0.55s ease-in-out 0.3s backwards",
            }}
          />
        );
      default:
        return (
          <InfoOutlinedIcon
            className="af"
            sx={{
              fontSize: 72,
              color: theme.palette.info.main,
              mb: 1.5,
              filter: "drop-shadow(0 0 12px rgba(59,130,246,0.4))",
              animation: "af-bob 2.6s ease-in-out infinite",
            }}
          />
        );
    }
  };

  const getDefaultTitle = () => {
    if (title) return title;
    switch (type) {
      case "success":
        return "Success!";
      case "confirm":
        return "Confirmation Required";
      case "error":
        return "Notice";
      default:
        return "Information";
    }
  };

  return (
    <Dialog
      open={Boolean(open)}
      TransitionComponent={Transition}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      sx={{
        zIndex: 99999,
        "& .MuiBackdrop-root": {
          zIndex: 99998,
        },
      }}
      PaperProps={{
        sx: {
          zIndex: 100000,
          p: { xs: 2.5, sm: 3 },
          textAlign: "center",
          borderRadius: { xs: 1.5, sm: 2 },
          background: theme.palette.custom.dialogGradient,
          border: "1px solid rgba(148, 163, 184, 0.15)",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.85)",
          overflow: "hidden",
          position: "relative",
          "&::before": {
            content: '""',
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "4px",
            background:
              type === "success"
                ? `linear-gradient(90deg, ${theme.palette.success.main}, ${theme.palette.success.light})`
                : type === "confirm"
                ? `linear-gradient(90deg, ${theme.palette.warning.main}, ${theme.palette.warning.light})`
                : type === "error"
                ? `linear-gradient(90deg, ${theme.palette.error.main}, ${theme.palette.error.light})`
                : `linear-gradient(90deg, ${theme.palette.info.main}, ${theme.palette.info.light})`,
          },
        },
      }}
    >
      {choices?.length ? (
        <IconButton
          aria-label="Close"
          onClick={onClose}
          disabled={isSubmitting}
          size="small"
          sx={{ position: "absolute", top: 10, right: 10, color: theme.palette.text.secondary }}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      ) : null}
      <DialogContent sx={{ px: 2, pt: 3, pb: 1 }}>
        <Box display="flex" flexDirection="column" alignItems="center">
          {getIcon()}
          <Typography
            variant="h5"
            fontWeight="bold"
            gutterBottom
            sx={{ color: theme.palette.text.primary }}
          >
            {getDefaultTitle()}
          </Typography>
          <Typography
            variant="body1"
            sx={{ color: theme.palette.text.secondary, mt: 1, lineHeight: 1.6 }}
          >
            {message}
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ justifyContent: "center", pt: 3, pb: 2, gap: 1.5 }}>
        {choices?.length ? (
          choices.map((choice) => (
            <Button
              key={choice.label}
              variant={choice.primary ? "contained" : "outlined"}
              disabled={isSubmitting}
              onClick={async () => {
                if (isSubmitting) return;
                setIsSubmitting(true);
                try {
                  await choice.onSelect?.();
                } catch (err) {
                  console.error("CustomDialog choice error:", err);
                } finally {
                  setIsSubmitting(false);
                  if (onClose) onClose();
                }
              }}
              sx={{
                flex: 1,
                py: 1,
                fontWeight: 800,
                ...(choice.primary
                  ? { background: theme.palette.custom.primaryGradient }
                  : {
                      borderColor: "rgba(148, 163, 184, 0.35)",
                      color: theme.palette.text.primary,
                      "&:hover": { borderColor: "rgba(148, 163, 184, 0.6)", backgroundColor: "rgba(148, 163, 184, 0.06)" },
                    }),
              }}
            >
              {choice.label}
            </Button>
          ))
        ) : type === "confirm" ? (
          <>
            <Button
              variant="outlined"
              onClick={onClose}
              sx={{
                flex: 1,
                borderColor: "rgba(148, 163, 184, 0.2)",
                color: theme.palette.text.secondary,
                "&:hover": {
                  borderColor: "rgba(148, 163, 184, 0.4)",
                  backgroundColor: "rgba(148, 163, 184, 0.05)",
                  color: theme.palette.text.primary,
                },
              }}
            >
              {cancelText}
            </Button>
            <Button
              variant="contained"
              color="error"
              onClick={async () => {
                if (isSubmitting) return;
                setIsSubmitting(true);
                try {
                  if (onConfirm) {
                    await onConfirm();
                  }
                } catch (err) {
                  console.error("CustomDialog onConfirm error:", err);
                } finally {
                  setIsSubmitting(false);
                  if (onClose) onClose();
                }
              }}
              disabled={isSubmitting}
              sx={{
                flex: 1,
                background: theme.palette.custom.errorGradient,
                "&:hover": {
                  background: theme.palette.custom.errorHoverGradient,
                },
              }}
            >
              {isSubmitting ? (
                <CircularProgress size={24} color="inherit" />
              ) : (
                confirmText
              )}
            </Button>
          </>
        ) : (
          <Button
            variant="contained"
            onClick={onClose}
            fullWidth
            sx={{
              py: 1.2,
              background:
                type === "error"
                  ? theme.palette.custom.errorGradient
                  : theme.palette.custom.primaryGradient,
            }}
          >
            OK
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default CustomDialog;
