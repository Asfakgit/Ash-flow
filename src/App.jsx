import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Container,
  Box,
  Typography,
  ThemeProvider,
  CssBaseline,
  CircularProgress,
} from "@mui/material";

import { useTheme } from "@mui/material/styles";

import Navbar from "./Components/Navebar";
import Login from "./Components/Login";
import AddTransactionModal from "./Components/AddTransactionModal";
import Transactions from "./Components/TrasactionTable";
import PersonBalance from "./Components/PersonBalance";
import CustomDialog from "./Components/CustomDialog";
import ReportsModal from "./Components/ReportsModal";
import AdminUserModal from "./Components/AdminUserModal";
import DaySummaryDialog from "./Components/DaySummaryDialog";
import { ChatProvider } from "./features/chat/ChatProvider";
import { MotionStyles, DashboardHero, WelcomeSplash } from "./Components/FinanceAnimations";

import useTransactions from "./Hooks/useTransactions";
import {
  fetchReminder,
  registerThisDevice,
  startLocalReminderLoop,
  listenForForegroundPush,
  listenForSummaryOpen,
} from "./Services/ReminderService";
import {
  getAuthUser,
  logoutUser,
  isUserAuthenticated,
  setAuthToken,
  clearAuthSession,
  getUserSubscription,
  takeAshmaalCode,
  redeemAshmaalCode,
  acceptAshmaalSession,
  showsWelcomeIntro,
} from "./Services/SheetService";

const financialQuotes = [
  "\"Price is what you pay. Value is what you get.\" – Warren Buffett",
  "\"Time is money.\" – Benjamin Franklin",
  "\"Money is a terrible master but an excellent servant.\" – P.T. Barnum",
  "\"The more you learn, the more you earn.\" – Warren Buffett",
  "\"Rich people acquire assets. The poor acquire liabilities.\" – Robert Kiyosaki",
  "\"A penny saved is a penny earned.\" – Benjamin Franklin",
  "\"Every rupee has a job. Give it one.\"",
  "\"Beware of little expenses; a small leak will sink a great ship.\" – Benjamin Franklin",
  "\"It’s not how much you make, but how much you keep.\" – Robert Kiyosaki",
  "\"Charity does not decrease wealth.\" – Prophet Muhammad (ﷺ)",
  "\"Small savings today create big opportunities tomorrow.\"",
  "\"Wealth consists not in having great possessions, but in having few wants.\" – Epictetus",
  "\"Do not save what is left after spending; spend what is left after saving.\" – Warren Buffett",
  "\"Every time you borrow money, you're robbing your future self.\" – Nathan W. Morris",
  "\"A budget is telling your money where to go instead of wondering where it went.\" – John C. Maxwell",
  "\"Risk comes from not knowing what you're doing.\" – Warren Buffett",
  "\"Wealth is largely the result of habit.\" – John Jacob Astor",
  "\"Never depend on a single income. Invest to create a second source.\" – Warren Buffett",
  "\"Frugality includes all the other virtues.\" – Cicero",
  "\"The quickest way to double your money is to fold it and put it in your pocket.\" – Will Rogers",
  "\"Capital as such is not evil; it is its wrong use that is evil.\" – Mahatma Gandhi",
  "\"Don’t tell me your priorities. Show me where you spend your money.\" – James W. Frick",
  "\"He who buys what he does not need, steals from himself.\" – Swedish Proverb",
  "\"You must gain control over your money or it will forever control you.\" – Dave Ramsey",
  "\"Money grows on the tree of persistence.\" – Japanese Proverb",
  "\"The secret to wealth is simple: Find a way to do more for others.\" – Jim Rohn",
  "\"Empty pockets never held anyone back. Only empty heads and empty hearts can do that.\" – Norman Vincent Peale",
  "\"Wealth is not his that has it, but his that enjoys it.\" – Benjamin Franklin",
  "\"To acquire wealth is difficult, to preserve it more difficult, but to spend it wisely most difficult of all.\" – Edward Day",
  "\"Rule No. 1: Never lose money. Rule No. 2: Never forget Rule No. 1.\" – Warren Buffett"
];

// Read once, before React starts: StrictMode runs effects twice, and the code works only once.
const initialAshmaalCode = takeAshmaalCode();

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return isUserAuthenticated();
  });

  const [currentUser, setCurrentUser] = useState(() => {
    if (isUserAuthenticated()) {
      return getAuthUser();
    }
    clearAuthSession();
    return null;
  });

  const [refresh, setRefresh] = useState(false);

  // Short animated welcome intro: after signing in, and once per app session.
  // Only for admins and the members an admin picked (Controls → Login animation).
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return isUserAuthenticated() && showsWelcomeIntro() && !sessionStorage.getItem("ashflow_splash_seen");
    } catch {
      return false;
    }
  });
  const hideSplash = useCallback(() => setShowSplash(false), []);
  const { transactions, setTransactions, loading: transactionsLoading } = useTransactions(refresh);
  const [reportsOpen, setReportsOpen] = useState(false);
  // Day-summary popup from a reminder tap: null = closed, "" = today, else "dd/mm/yyyy".
  const [daySummaryDate, setDaySummaryDate] = useState(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalDefaults, setAddModalDefaults] = useState({ person: "", type: "Lent" });

  const [notification, setNotification] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
    confirmText: "Confirm",
    cancelText: "Cancel",
    onConfirm: null,
    choices: null,
  });

  const showNotification = ({
    type = "success",
    title = "",
    message = "",
    confirmText = "Confirm",
    cancelText = "Cancel",
    onConfirm = null,
    choices = null,
  }) => {
    const closeThen = (fn) => async () => {
      setNotification((prev) => ({ ...prev, open: false }));
      await fn();
    };
    setNotification({
      open: true,
      type,
      title,
      message,
      confirmText,
      cancelText,
      onConfirm: onConfirm ? closeThen(onConfirm) : null,
      choices: choices ? choices.map((c) => ({ ...c, onSelect: closeThen(c.onSelect) })) : null,
    });
  };

  const closeNotification = () => {
    setNotification((prev) => ({ ...prev, open: false }));
  };



  const triggerRefresh = () => {
    setRefresh((prev) => !prev);
  };

  const handleLogin = (user) => {
    localStorage.setItem("isAuthenticated", "true");
    setIsAuthenticated(true);
    setShowSplash(showsWelcomeIntro());
    setCurrentUser(user || getAuthUser());
    triggerRefresh();
  };

  // Opened from Ash Maal: sign in as the same member, without a password.
  const [ashmaalCode, setAshmaalCode] = useState(initialAshmaalCode);
  const redeemed = useRef("");

  useEffect(() => {
    // Already open when the link arrives (the Android app, or the same tab): only the # changes.
    const onHash = () => {
      const code = takeAshmaalCode();
      if (code) setAshmaalCode(code);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!ashmaalCode || redeemed.current === ashmaalCode) return;
    redeemed.current = ashmaalCode;
    const username = (u) => String(u?.username || "").trim().toLowerCase();

    redeemAshmaalCode(ashmaalCode)
      .then((session) => {
        const current = isUserAuthenticated() ? getAuthUser() : null;
        const accept = () => {
          const user = acceptAshmaalSession(session);
          setTransactions([]);
          handleLogin(user);
        };
        if (!current) return accept();
        // Same member: nothing to switch, only make sure the session is the live one.
        if (username(current) === username(session.user)) {
          setAuthToken(session.token);
          return;
        }
        // Never swap accounts without asking: anyone could have sent this link.
        showNotification({
          type: "confirm",
          title: "Switch account?",
          message: `You're signed in as ${current.fullName || current.username}. Ash Maal is connected to ${session.user.fullName || session.user.username}.`,
          confirmText: "Switch",
          cancelText: "Stay",
          onConfirm: accept,
        });
      })
      .catch((err) => {
        // Already signed in: Ash Flow is open, which is what was asked for.
        if (isUserAuthenticated()) return;
        try {
          sessionStorage.setItem("ashflow_logout_notice", err.message);
        } catch {
          // Ignore
        }
      })
      .finally(() => setAshmaalCode(""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ashmaalCode]);

  const performImmediateSignout = useCallback((notice) => {
    logoutUser();
    setIsAuthenticated(false);
    setCurrentUser(null);
    setTransactions([]);
    setReportsOpen(false);
    if (notice) {
      try {
        sessionStorage.setItem("ashflow_logout_notice", notice);
      } catch {
        // Ignore
      }
    }
  }, [setTransactions]);

  const handleLogout = () => {
    showNotification({
      type: "confirm",
      title: "Sign Out",
      message: "Are you sure you want to sign out of your account?",
      confirmText: "Sign Out",
      cancelText: "Cancel",
      onConfirm: () => {
        logoutUser();
        setIsAuthenticated(false);
        setCurrentUser(null);
        setTransactions([]);
        setReportsOpen(false);
      },
    });
  };

  useEffect(() => {
    const handleUserUpdate = () => {
      setCurrentUser(getAuthUser());
    };
    window.addEventListener("auth_user_updated", handleUserUpdate);
    window.addEventListener("storage", handleUserUpdate);
    return () => {
      window.removeEventListener("auth_user_updated", handleUserUpdate);
      window.removeEventListener("storage", handleUserUpdate);
    };
  }, []);

  // Listen for forced logouts (sudden signout upon premium activation/revocation) and run fast session heartbeat
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;

    const myUsername = String(currentUser.username || "").toLowerCase().trim();

    let authChannel;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        authChannel = new BroadcastChannel("ashflow_auth_channel");
        authChannel.onmessage = (event) => {
          if (event.data?.type === "FORCE_LOGOUT") {
            const target = String(event.data.username || "").toLowerCase().trim();
            if (target === myUsername || target === "all") {
              performImmediateSignout(event.data.reason);
            }
          }
        };
      }
    } catch (e) {
      console.warn("BroadcastChannel error:", e);
    }

    const handleStorage = (e) => {
      if (e.key === "ashflow_force_logout" && e.newValue) {
        try {
          const data = JSON.parse(e.newValue);
          const target = String(data.username || "").toLowerCase().trim();
          if (target === myUsername || target === "all") {
            performImmediateSignout(data.reason);
          }
        } catch (err) {
          console.warn("Storage sync parse error:", err);
        }
      }
    };
    window.addEventListener("storage", handleStorage);

    const handleLocalForceLogout = (e) => {
      const target = String(e.detail?.username || "").toLowerCase().trim();
      if (target === myUsername || target === "all") {
        performImmediateSignout(e.detail?.reason);
      }
    };
    window.addEventListener("auth_force_logout", handleLocalForceLogout);

    const checkSessionState = () => {
      if (!isUserAuthenticated()) {
        performImmediateSignout();
        return;
      }
      getUserSubscription()
        .then((res) => {
          if (res && res.error === "UNAUTHORIZED") {
            performImmediateSignout(
              res.message || "Your session has ended due to a membership update. Please sign in again."
            );
          } else if (res && res.subscription) {
            const u = getAuthUser();
            if (u) setCurrentUser(u);
          }
        })
        .catch(() => {});
    };

    const heartbeatTimer = setInterval(checkSessionState, 8000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkSessionState();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkSessionState);

    return () => {
      if (authChannel) authChannel.close();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("auth_force_logout", handleLocalForceLogout);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkSessionState);
      clearInterval(heartbeatTimer);
    };
  }, [isAuthenticated, currentUser, performImmediateSignout]);

  useEffect(() => {
    if (isAuthenticated) {
      getUserSubscription()
        .then((res) => {
          if (res && res.subscription) {
            const u = getAuthUser();
            if (u) setCurrentUser(u);
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated, refresh]);

  // Daily reminder: quietly refresh this device's registration and run the
  // in-app check on devices that can't get Firebase pushes (desktop app).
  const userRole = currentUser?.role;
  // Chat pushes use the same device registration as the daily reminder.
  const chatOn = currentUser?.featureControls?.chat === "on";
  useEffect(() => {
    if (!isAuthenticated || !userRole || userRole === "ADMIN") return undefined;
    fetchReminder().then((reminder) => {
      if ((reminder.enabled && !reminder.adminDisabled) || chatOn) registerThisDevice({ prompt: false });
    });
    const stopLoop = startLocalReminderLoop();
    // A reminder arriving while the app is open goes straight to the summary popup.
    // Chat messages already appear live in the app, so their pushes are ignored here.
    const stopPush = listenForForegroundPush(({ data }) => {
      if (data?.type === "chat_message") return;
      setDaySummaryDate(data?.date || "");
    });
    // Tapping a reminder notification opens the summary popup for that day.
    const stopOpen = listenForSummaryOpen((date) => setDaySummaryDate(date));
    return () => {
      stopLoop();
      stopPush();
      stopOpen();
    };
  }, [isAuthenticated, userRole, chatOn]);

  const theme = useTheme();

  // Track the current date string so the app re-renders when the day changes
  const [todayStr, setTodayStr] = useState(new Date().toDateString());

  // Automatically update the quote if the user leaves the tab open overnight
  useEffect(() => {
    const checkDate = () => setTodayStr(new Date().toDateString());
    
    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkDate();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkDate);
    
    const interval = setInterval(checkDate, 1000 * 60 * 60);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkDate);
      clearInterval(interval);
    };
  }, []);

  // Compute the quote safely using UTC to avoid Daylight Saving Time bugs
  const dailyQuote = useMemo(() => {
    const now = new Date(todayStr);
    const currentUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const startUTC = Date.UTC(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((currentUTC - startUTC) / (1000 * 60 * 60 * 24));
    
    return financialQuotes[dayOfYear % financialQuotes.length];
  }, [todayStr]);

  if (!isAuthenticated && ashmaalCode) {
    return (
      <>
        <CssBaseline />
        <Box
          role="status"
          sx={{
            minHeight: "100dvh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
            background: theme.palette.custom.pageBackground || theme.palette.background.default,
          }}
        >
          <CircularProgress size={28} />
          <Typography sx={{ color: theme.palette.text.secondary, fontSize: "0.9rem" }}>Signing you in from Ash Maal…</Typography>
        </Box>
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <CssBaseline />
        <MotionStyles />
        <Login onLogin={handleLogin} />
      </>
    );
  }

  return (
    <ChatProvider currentUser={currentUser}>
      <CssBaseline />
      <MotionStyles />
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          pb: { xs: 4, md: 8 },
          background: theme.palette.custom.pageBackground || theme.palette.background.default,
          transition: "background 0.3s ease, color 0.3s ease",
          width: "100%",
          maxWidth: "100vw",
          overflowX: "clip",
        }}
      >
        <Navbar
          onOpenReports={() => setReportsOpen(true)}
          currentUser={currentUser}
          onLogout={handleLogout}
        />

        <Container
          maxWidth="lg"
          sx={{ mt: { xs: 1.5, md: 3 }, px: { xs: 1.5, sm: 3 } }}
        >
          {currentUser?.role === "ADMIN" ? (
            <Box className="af-rise">
              <AdminUserModal
                inline={true}
                currentUser={currentUser}
              />
            </Box>
          ) : (
            <>
              <DashboardHero>
                <Typography
                  variant="h3"
                  fontWeight="800"
                  sx={{
                    fontSize: { xs: "1.6rem", sm: "2.25rem", md: "2.75rem" },
                    background: theme.palette.custom.titleGradient,
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    mb: 0.5,
                    letterSpacing: "-0.03em",
                  }}
                >
                  Financial Overview
                </Typography>
                <Typography
                  variant="body1"
                  sx={{
                    color: theme.palette.text.secondary,
                    maxWidth: 580,
                    mx: "auto",
                    fontSize: { xs: "0.85rem", sm: "1rem" },
                    px: 1,
                  }}
                >
                  {dailyQuote}
                </Typography>
              </DashboardHero>

              <Box mb={{ xs: 3, md: 4.5 }} className="af-rise" style={{ animationDelay: "0.12s" }}>
                <PersonBalance
                  transactions={transactions}
                  loading={transactionsLoading}
                  setTransactions={setTransactions}
                  triggerRefresh={triggerRefresh}
                  showNotification={showNotification}
                  onOpenAdd={(defaults) => {
                    const isEvent = Boolean(
                      defaults &&
                        (defaults.nativeEvent ||
                          defaults.target ||
                          typeof defaults.preventDefault === "function" ||
                          defaults.type === "click")
                    );
                    const safeDefaults =
                      isEvent || !defaults || typeof defaults !== "object"
                        ? { person: "", type: "Lent" }
                        : {
                            person: defaults.person || "",
                            type: ["Lent", "Borrowed", "Partial Payment"].includes(defaults.type)
                              ? defaults.type
                              : "Lent",
                          };
                    setAddModalDefaults(safeDefaults);
                    setAddModalOpen(true);
                  }}
                />
              </Box>

              <Box className="af-rise" style={{ animationDelay: "0.24s" }}>
                <Transactions
                  transactions={transactions}
                  loading={transactionsLoading}
                  setTransactions={setTransactions}
                  triggerRefresh={triggerRefresh}
                  showNotification={showNotification}
                />
              </Box>
            </>
          )}
        </Container>

        <CustomDialog
          open={notification.open}
          onClose={closeNotification}
          onConfirm={notification.onConfirm}
          type={notification.type}
          title={notification.title}
          message={notification.message}
          confirmText={notification.confirmText}
          cancelText={notification.cancelText}
          choices={notification.choices}
        />

        <AddTransactionModal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          transactions={transactions}
          setTransactions={setTransactions}
          showNotification={showNotification}
          initialPerson={addModalDefaults.person}
          initialType={addModalDefaults.type}
        />

        {/* Welcome intro (fades by itself; taps pass straight through) */}
        {showSplash && <WelcomeSplash onDone={hideSplash} />}

        <ReportsModal
          open={reportsOpen}
          onClose={() => setReportsOpen(false)}
          transactions={transactions}
          currentUser={currentUser}
        />

        <DaySummaryDialog
          open={daySummaryDate !== null}
          date={daySummaryDate || undefined}
          transactions={transactions}
          loading={transactionsLoading}
          onClose={() => setDaySummaryDate(null)}
        />
      </Box>
    </ChatProvider>
  );
}

export default App;
