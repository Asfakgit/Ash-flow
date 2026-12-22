import { useEffect, useState, useMemo, forwardRef, useContext } from "react";
import { useTheme, alpha, keyframes } from "@mui/material/styles";
import {
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Paper,
  Box,
  Typography,
  Chip,
  Avatar,
  Tooltip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  IconButton,
  Slide,
} from "@mui/material";
import PeopleAltIcon from "@mui/icons-material/PeopleAlt";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import HistoryIcon from "@mui/icons-material/History";
import PaymentsIcon from "@mui/icons-material/Payments";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import { ThemeContext } from "../ThemeContext";
import { computeCloseInfo } from "../Services/closeInfo";
import soundEffects from "../Services/soundEffects";
import TransactionAuditModal from "./TransactionAuditModal";
import EditTransactionModal from "./EditTransactionModal";
import { CountUp, EmptyState } from "./FinanceAnimations";
import {
  getRowVal,
  getDataRows,
  addTransaction,
  capitalizeName,
  formatDateDisplay,
  getTodayDisplay,
  cleanNotesDisplay,
} from "../Services/SheetService";

const Transition = forwardRef(function Transition(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

const OWE_RED = "#EF4444";

// Status chips in Person Balances: one fixed width, label left and amount right.
const statusChipSx = {
  fontWeight: 700,
  borderRadius: "6px",
  height: 22,
  width: { xs: 136, sm: 156 },
  fontSize: { xs: "0.7rem", sm: "0.75rem" },
  fontVariantNumeric: "tabular-nums",
  "& .MuiChip-label": {
    width: "100%",
    px: 1,
    display: "flex",
    justifyContent: "space-between",
    gap: 0.75,
  },
};
const GET_GREEN = "#10B981";
const owePulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45); }
  70% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
  100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
`;
const oweShake = keyframes`
  0%, 70%, 100% { transform: rotate(0deg); }
  74% { transform: rotate(-14deg); }
  78% { transform: rotate(12deg); }
  82% { transform: rotate(-10deg); }
  86% { transform: rotate(8deg); }
  90% { transform: rotate(0deg); }
`;

function PersonBalance({
  transactions = [],
  loading = false,
  setTransactions,
  triggerRefresh,
  showNotification,
  onOpenAdd,
}) {
  const theme = useTheme();
  const { balanceBanner, animationsOn, featureControls } = useContext(ThemeContext);
  // Audit history & editing is hidden until the admin allows it (Admin → Controls).
  const canOpenHistory = featureControls?.historyAndEdit === "on";
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [selectedTxForAudit, setSelectedTxForAudit] = useState(null);
  const [selectedTxForEdit, setSelectedTxForEdit] = useState(null);

  const personHistory = useMemo(() => {
    if (!selectedPerson) return [];
    const rows = getDataRows(transactions);
    return rows
      .filter((row) => {
        const p = String(getRowVal(row, 1, "person", "")).trim().toLowerCase();
        return p === selectedPerson.toLowerCase();
      })
      .sort((a, b) => {
        const idA = Number(getRowVal(a, 0, "id", 0)) || 0;
        const idB = Number(getRowVal(b, 0, "id", 0)) || 0;
        return idB - idA;
      });
  }, [transactions, selectedPerson]);

  const personStats = useMemo(() => {
    if (!personHistory.length) {
      return { lent: 0, borrowed: 0, partial: 0, net: 0, count: 0 };
    }
    let totalLent = 0;
    let totalBorrowed = 0;
    let totalPartial = 0;
    let net = 0;

    const chronological = [...personHistory].sort((a, b) => {
      const idA = Number(getRowVal(a, 0, "id", 0)) || 0;
      const idB = Number(getRowVal(b, 0, "id", 0)) || 0;
      return idA - idB;
    });

    chronological.forEach((r) => {
      const amt = parseFloat(getRowVal(r, 2, "amount", 0)) || 0;
      const type = String(getRowVal(r, 3, "type", "")).toLowerCase();
      const notes = String(getRowVal(r, 5, "notes", "")).toLowerCase();

      if (type === "lent") {
        totalLent += amt;
        net += amt;
      } else if (type === "borrowed") {
        totalBorrowed += amt;
        net -= amt;
      } else if (type === "partial payment") {
        totalPartial += amt;
        if (net > 0) {
          net = Math.max(0, net - amt);
        } else if (net < 0) {
          net = Math.min(0, net + amt);
        }
      } else if (type.includes("settled")) {
        if (notes.includes("full payment") || notes.includes("close account")) {
          net = 0;
        } else {
          if (net > 0) {
            net = Math.max(0, net - amt);
          } else if (net < 0) {
            net = Math.min(0, net + amt);
          }
        }
      }
    });

    return {
      lent: totalLent,
      borrowed: totalBorrowed,
      partial: totalPartial,
      net,
      count: personHistory.length,
    };
  }, [personHistory]);

  const personMainSide =
    personStats.net > 0 || (personStats.net === 0 && personStats.lent >= personStats.borrowed)
      ? "lent"
      : "borrowed";
  const netColor =
    personStats.net > 0 ? "#10B981" : personStats.net < 0 ? "#EF4444" : theme.palette.text.secondary;
  const summaryLabelSx = {
    fontSize: "0.62rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: theme.palette.text.secondary,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    minWidth: 0,
  };

  // Type filter for person transaction history ('all' | 'lent' | 'borrowed' | 'partial')
  const [historyFilter, setHistoryFilter] = useState("all");

  useEffect(() => {
    setHistoryFilter("all");
  }, [selectedPerson]);

  // Which transaction each Settled row closed, and when (see computeCloseInfo).
  const closeInfo = useMemo(() => computeCloseInfo(personHistory), [personHistory]);

  const visibleHistory = useMemo(
    () => personHistory.filter((r) => !closeInfo.hiddenIds.has(String(getRowVal(r, 0, "id", "")).trim())),
    [personHistory, closeInfo]
  );

  const isRowClosed = (r) => {
    const t = String(getRowVal(r, 3, "type", "")).toLowerCase();
    return t.includes("settled") || closeInfo.closedOn.has(String(getRowVal(r, 0, "id", "")).trim());
  };

  const filterCounts = useMemo(() => {
    let lent = 0;
    let borrowed = 0;
    let partial = 0;
    let closed = 0;
    visibleHistory.forEach((r) => {
      const t = String(getRowVal(r, 3, "type", "")).toLowerCase();
      if (t === "lent") lent++;
      else if (t === "borrowed") borrowed++;
      else if (t === "partial payment") partial++;
      if (isRowClosed(r)) closed++;
    });
    return { all: visibleHistory.length, lent, borrowed, partial, settled: closed };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleHistory, closeInfo]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === "all") return visibleHistory;
    return visibleHistory.filter((r) => {
      const t = String(getRowVal(r, 3, "type", "")).toLowerCase();
      if (historyFilter === "lent") return t === "lent";
      if (historyFilter === "borrowed") return t === "borrowed";
      if (historyFilter === "partial") return t === "partial payment";
      if (historyFilter === "settled") return isRowClosed(r);
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleHistory, historyFilter, closeInfo]);

  const handleQuickAddForPerson = (type) => {
    if (onOpenAdd && selectedPerson) {
      const p = selectedPerson;
      setSelectedPerson(null);
      setTimeout(() => {
        onOpenAdd({ person: capitalizeName(p), type: type || "Lent" });
      }, 80);
    }
  };

  // Track transaction IDs that have already been settled/closed by a settlement history entry
  const closedRowIds = useMemo(() => {
    const set = new Set();
    const rows = getDataRows(transactions);
    rows.forEach((r) => {
      const t = String(getRowVal(r, 3, "type", "")).toLowerCase();
      const n = String(getRowVal(r, 5, "notes", ""));
      const relId = r.relatedId || r.refId;
      if (relId) {
        set.add(String(relId).trim());
      }
      if (t.includes("settled")) {
        const match = n.match(/(?:ID|ref):\s*([^\s)•\]]+)/i);
        if (match && match[1]) {
          set.add(String(match[1]).trim());
        }
      }
    });
    return set;
  }, [transactions]);

  const { activeEntries } = useMemo(() => {
    const rows = getDataRows(transactions);
    const balanceMap = {};
    const hasSettledMap = {};
    const lastActivityMap = {}; // person -> id (creation time) of their latest transaction
    const allPeople = new Set();

    // Sort rows from oldest to newest by id so running balance is calculated chronologically
    const sortedRows = [...rows].sort((a, b) => {
      const idA = Number(getRowVal(a, 0, "id", 0)) || 0;
      const idB = Number(getRowVal(b, 0, "id", 0)) || 0;
      return idA - idB;
    });

    sortedRows.forEach((row) => {
      const rawPerson = getRowVal(row, 1, "person", "");
      if (!rawPerson || !String(rawPerson).trim()) return;
      const person = capitalizeName(rawPerson);
      allPeople.add(person);
      // Rows run oldest → newest, so the last one seen is the person's most recent.
      lastActivityMap[person] = Number(getRowVal(row, 0, "id", 0)) || 0;
      const amount = parseFloat(getRowVal(row, 2, "amount", 0)) || 0;
      const type = String(getRowVal(row, 3, "type", "")).toLowerCase();
      const notes = String(getRowVal(row, 5, "notes", "")).toLowerCase();

      if (!balanceMap[person]) {
        balanceMap[person] = 0;
      }

      if (type === "settled" || type.includes("settled")) {
        if (notes.includes("full payment") || notes.includes("close account")) {
          balanceMap[person] = 0;
          hasSettledMap[person] = true;
        } else {
          if (balanceMap[person] > 0) {
            balanceMap[person] = Math.max(0, balanceMap[person] - amount);
          } else if (balanceMap[person] < 0) {
            balanceMap[person] = Math.min(0, balanceMap[person] + amount);
          }
        }
      } else if (type === "lent") {
        balanceMap[person] += amount;
        hasSettledMap[person] = false;
      } else if (type === "borrowed") {
        balanceMap[person] -= amount;
        hasSettledMap[person] = false;
      } else if (type === "partial payment") {
        if (balanceMap[person] > 0) {
          balanceMap[person] -= amount;
        } else if (balanceMap[person] < 0) {
          balanceMap[person] += amount;
        }
        hasSettledMap[person] = false;
      }
    });

    const active = [];
    const settled = [];

    allPeople.forEach((person) => {
      const bal = balanceMap[person] || 0;
      if (Math.abs(bal) >= 0.01 && !hasSettledMap[person]) {
        active.push([person, bal]);
      } else {
        settled.push([person, 0]);
      }
    });

    // Most recent activity first; same time → larger amount first.
    active.sort(
      (a, b) =>
        (lastActivityMap[b[0]] || 0) - (lastActivityMap[a[0]] || 0) ||
        Math.abs(b[1]) - Math.abs(a[1])
    );
    settled.sort((a, b) => a[0].localeCompare(b[0]));

    return { activeEntries: active, settledEntries: settled };
  }, [transactions]);

  const displayedEntries = activeEntries;

  // What you've borrowed and still have to pay back (people with a negative balance).
  const owedSummary = useMemo(() => {
    let total = 0;
    let count = 0;
    let largest = null;
    activeEntries.forEach(([person, bal]) => {
      if (bal >= -0.005) return;
      const owed = -bal;
      total += owed;
      count += 1;
      if (!largest || owed > largest.amount) largest = { person, amount: owed };
    });
    return { total, count, largest };
  }, [activeEntries]);

  // What others still have to pay you back (people with a positive balance).
  const lentSummary = useMemo(() => {
    let total = 0;
    let count = 0;
    let largest = null;
    activeEntries.forEach(([person, bal]) => {
      if (bal <= 0.005) return;
      total += bal;
      count += 1;
      if (!largest || bal > largest.amount) largest = { person, amount: bal };
    });
    return { total, count, largest };
  }, [activeEntries]);

  const handleSettlePerson = (person, balance) => {
    const amountText = `₹${Math.abs(balance || 0).toLocaleString("en-IN")}`;
    const question = (balance || 0) >= 0 ? `How did ${person} pay back the remaining ${amountText}?` : `How did you pay back the remaining ${amountText}?`;
    const confirmMsg = `${question} It's marked fully paid and ${person} moves to Settled. Their full history stays available.`;

    // method: "GPay" (UPI) or "Cash". The note keeps "Full payment to close account", which closes
    // everything open with this person; "paid by UPI / in cash" tells Ash Maal the method was chosen.
    const executeSettle = async (method = "GPay") => {
      try {
        soundEffects.playSettle();
        const settleAmt = Math.abs(balance !== undefined ? balance : 0);
        const settleTx = {
          id: Date.now(),
          person: capitalizeName(person),
          amount: settleAmt,
          type: "Settled",
          notes: `Full payment to close account · ${method === "Cash" ? "paid in cash" : "paid by UPI"}`,
          date: formatDateDisplay(new Date().toISOString().split("T")[0]),
          method,
        };

        if (setTransactions) {
          const newRow = {
            id: settleTx.id,
            person: settleTx.person,
            amount: settleTx.amount,
            type: settleTx.type,
            date: settleTx.date,
            notes: settleTx.notes,
            method: settleTx.method,
          };
          setTransactions((prev) => [newRow, ...prev]);
        }

        addTransaction(settleTx).catch((err) => {
          console.error("Settle failed:", err);
          if (triggerRefresh) triggerRefresh();
        });

        setSelectedPerson(null);

        if (showNotification) {
          showNotification({
            type: "success",
            title: "Account settled",
            message: `${person} is all settled up. Their full history is kept.`,
          });
        }
      } catch (err) {
        console.error("Settle failed:", err);
      }
    };

    if (showNotification) {
      showNotification({
        type: "confirm",
        title: `Settle with ${person}?`,
        message: confirmMsg,
        choices: [
          { label: "UPI", primary: true, onSelect: () => executeSettle("GPay") },
          { label: "Cash", onSelect: () => executeSettle("Cash") },
        ],
      });
    } else {
      if (window.confirm(confirmMsg)) {
        executeSettle();
      }
    }
  };

  const handleCloseSingleTransaction = (row) => {
    const rowId = getRowVal(row, 0, "id", "");
    const person = capitalizeName(getRowVal(row, 1, "person", selectedPerson || ""));
    const amt = parseFloat(getRowVal(row, 2, "amount", 0)) || 0;
    const type = String(getRowVal(row, 3, "type", "Lent"));
    const notesVal = getRowVal(row, 5, "notes", "");
    const methodVal =
      getRowVal(row, 6, "method", getRowVal(row, 6, "paymentMethod", "Cash")) ||
      "Cash";

    const isSettled = String(type).toLowerCase().includes("settled");
    if (
      isSettled ||
      (rowId && closedRowIds.has(String(rowId))) ||
      closeInfo.closedOn.has(String(rowId).trim())
    )
      return;

    try {
      soundEffects.playSettle();

      const newId = Date.now();
      const cleanUserNote = cleanNotesDisplay(notesVal);
      const newSettledTx = {
        id: newId,
        person: person,
        amount: amt,
        type: "Settled",
        date: getTodayDisplay(),
        notes: cleanUserNote ? `Closed ${type} • ${cleanUserNote} [ref:${rowId}]` : `Closed ${type} [ref:${rowId}]`,
        method: methodVal,
        relatedId: rowId,
      };

      if (setTransactions) {
        setTransactions((prev) => [newSettledTx, ...prev]);
      }

      addTransaction(newSettledTx).catch((err) => {
        console.error("Failed to add settled transaction to Sheets:", err);
        if (triggerRefresh) triggerRefresh();
      });

      if (showNotification) {
        showNotification({
          type: "success",
          title: "Payment Closed & History Recorded!",
          message: `Created a new Settled history record of ₹${amt.toLocaleString("en-IN")} for "${person}".`,
        });
      }
    } catch (err) {
      console.error("handleCloseSingleTransaction error:", err);
    }
  };

  return (
    <>
    <Paper
      elevation={0}
      sx={{
        borderRadius: { xs: "8px", sm: "10px" },
        p: { xs: 1.25, sm: 2.2 },
        border: `1px solid ${theme.palette.divider}`,
        background: theme.palette.custom.cardGradient,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {(() => {
        const dark = theme.palette.mode === "dark";
        const cards = [];
        // The chosen card always shows. Borrowed stays red with the animated warning,
        // even at ₹0; Lent shows a calm "all clear" state when nothing is due.
        if (balanceBanner === "borrowed" || balanceBanner === "both") {
          const owes = owedSummary.total > 0.005;
          cards.push({
            key: "owe",
            color: OWE_RED,
            label: owes ? "You owe" : "You owe nothing",
            summary: owedSummary,
            alert: true,
            clear: !owes,
            sub: "Pay first",
          });
        }
        if (balanceBanner === "lent" || balanceBanner === "both") {
          const due = lentSummary.total > 0.005;
          cards.push({
            key: "get",
            color: GET_GREEN,
            label: due ? "To get back" : "Nothing to get back",
            summary: lentSummary,
            alert: false,
            clear: !due,
            sub: null,
          });
        }
        if (!cards.length) return null;

        return (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.8, mb: { xs: 1, sm: 1.3 } }}>
            {cards.map(({ key, color, label, summary, alert, clear, sub }) => (
              <Box
                key={key}
                role="status"
                aria-live="polite"
                sx={{
                  flex: "1 1 220px",
                  minWidth: 0,
                  px: 1.1,
                  py: 0.7,
                  borderRadius: 2,
                  display: "flex",
                  alignItems: "center",
                  gap: 1.1,
                  border: `1px solid ${alpha(color, 0.45)}`,
                  background: `linear-gradient(100deg, ${alpha(color, dark ? 0.2 : 0.1)} 0%, ${alpha(color, 0.04)} 100%)`,
                  ...(alert && animationsOn && {
                    animation: `${owePulse} 1.8s ease-out infinite`,
                    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                  }),
                }}
              >
                <Box
                  sx={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                    color,
                    bgcolor: alpha(color, dark ? 0.18 : 0.12),
                    border: `1.5px solid ${alpha(color, 0.6)}`,
                    boxShadow: `0 0 12px ${alpha(color, 0.35)}`,
                  }}
                >
                  {alert ? (
                    <WarningAmberRoundedIcon
                      sx={{
                        fontSize: 18,
                        mt: "-2px", // the triangle sits low in its box; lift it to the circle's centre
                        transformOrigin: "50% 85%",
                        ...(animationsOn && {
                          animation: `${oweShake} 2.4s ease-in-out infinite`,
                          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                        }),
                      }}
                    />
                  ) : clear ? (
                    <CheckCircleOutlineIcon sx={{ fontSize: 18 }} />
                  ) : (
                    <ArrowDownwardRoundedIcon sx={{ fontSize: 18 }} />
                  )}
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    sx={{
                      fontSize: "0.56rem",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: alpha(color, 0.95),
                      lineHeight: 1.2,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {clear ? label : `${label} · ${summary.count} ${summary.count === 1 ? "person" : "people"}`}
                  </Typography>
                  <Typography
                    sx={{
                      fontWeight: 900,
                      fontSize: { xs: "0.98rem", sm: "1.08rem" },
                      letterSpacing: "-0.02em",
                      lineHeight: 1.15,
                      color,
                      whiteSpace: "nowrap",
                    }}
                  >
                    ₹<CountUp value={summary.total} />
                  </Typography>
                  {sub && summary.largest && summary.count > 1 && (
                    <Typography
                      sx={{
                        fontSize: "0.62rem",
                        color: theme.palette.text.secondary,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {sub}: {summary.largest.person} · ₹{summary.largest.amount.toLocaleString("en-IN")}
                    </Typography>
                  )}
                </Box>
              </Box>
            ))}
          </Box>
        );
      })()}

      <Box
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        mb={{ xs: 1.2, sm: 2 }}
      >
        <Box display="flex" alignItems="center" gap={{ xs: 1, sm: 1.2 }} sx={{ minWidth: 0 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: { xs: 28, sm: 36 },
              height: { xs: 28, sm: 36 },
              borderRadius: "8px",
              background: theme.palette.custom.secondaryBoxBg,
              color: theme.palette.info.main,
              flexShrink: 0,
            }}
          >
            <PeopleAltIcon sx={{ fontSize: { xs: 17, sm: 20 } }} />
          </Box>
          <Box display="flex" alignItems="center" gap={0.8} sx={{ minWidth: 0, flexWrap: "wrap" }}>
            <Typography
              variant="subtitle1"
              fontWeight="800"
              sx={{
                color: theme.palette.text.primary,
                fontSize: { xs: "0.92rem", sm: "1.15rem" },
                whiteSpace: "nowrap",
                letterSpacing: "-0.01em",
              }}
            >
              Person Balances
            </Typography>
          </Box>
        </Box>

        {onOpenAdd && (
          <Button
            variant="contained"
            className="af-shine"
            onClick={() => onOpenAdd({ person: "", type: "Lent" })}
            startIcon={<AddIcon sx={{ fontSize: { xs: "16px !important", sm: "18px !important" } }} />}
            sx={{
              "& .MuiButton-startIcon": {
                transition: "transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)",
              },
              "&:hover .MuiButton-startIcon": { transform: "rotate(90deg)" },
              borderRadius: "16px",
              px: { xs: 1.3, sm: 2 },
              py: { xs: 0.45, sm: 0.65 },
              fontWeight: 800,
              fontSize: { xs: "0.76rem", sm: "0.85rem" },
              textTransform: "none",
              whiteSpace: "nowrap",
              flexShrink: 0,
              color: "#ffffff",
              background: theme.palette.custom.primaryGradient,
              boxShadow: `0 3px 10px ${theme.palette.primary.main}44`,
              transition: "all 0.18s cubic-bezier(0.16, 1, 0.3, 1)",
              "&:hover": {
                background: theme.palette.custom.primaryHoverGradient,
                transform: "translateY(-1px)",
                boxShadow: `0 5px 14px ${theme.palette.primary.main}66`,
              },
              "&:active": {
                transform: "scale(0.97)",
              },
            }}
          >
            Add Transaction
          </Button>
        )}
      </Box>


      <Box
        sx={{
          overflowX: "auto",
          overflowY: "auto",
          maxHeight: { xs: 460, sm: 520 },
          flexGrow: 1,
          pr: 0.5,
          WebkitOverflowScrolling: "touch",
          touchAction: "pan-y",
          overscrollBehaviorY: "auto",
          "&::-webkit-scrollbar": { width: "5px" },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: theme.palette.custom.scrollbarThumb,
            borderRadius: "4px",
          },
        }}
      >
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell
                sx={{
                  pl: { xs: 1, sm: 2 },
                  py: 0.6,
                  lineHeight: 1.2,
                  backgroundColor:
                    theme.palette.custom.tableHeaderBg ||
                    theme.palette.background.paper,
                  fontWeight: 700,
                  fontSize: "0.68rem",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: theme.palette.text.secondary,
                }}
              >
                Person
              </TableCell>
              <TableCell
                align="right"
                sx={{
                  pr: { xs: 1, sm: 2 },
                  py: 0.6,
                  lineHeight: 1.2,
                  backgroundColor:
                    theme.palette.custom.tableHeaderBg ||
                    theme.palette.background.paper,
                  fontWeight: 700,
                  fontSize: "0.68rem",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: theme.palette.text.secondary,
                }}
              >
                Status
              </TableCell>
            </TableRow>
          </TableHead>

          <TableBody>
            {displayedEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={2} align="center" sx={{ py: 4 }}>
                  <EmptyState
                    variant={
                      loading && transactions.length === 0
                        ? "loading"
                        : "balanced"
                    }
                  >
                    <Typography
                      variant="body2"
                      sx={{ color: theme.palette.text.secondary }}
                    >
                      {loading && transactions.length === 0
                        ? "Loading balances…"
                        : "No active balances."}
                    </Typography>
                  </EmptyState>
                </TableCell>
              </TableRow>
            ) : (
              displayedEntries.map(([person, balance], rowIdx) => {
                const initial = person ? person.charAt(0).toUpperCase() : "?";
                const isPositive = balance > 0;
                const isNegative = balance < 0;
                const isSettledRow = Math.abs(balance) < 0.01;

                return (
                  <TableRow
                    key={person}
                    hover
                    className="af-row"
                    style={{ animationDelay: `${Math.min(rowIdx, 10) * 40}ms` }}
                    onClick={() => setSelectedPerson(person)}
                    sx={{
                      "&:last-child td, &:last-child th": { border: 0 },
                      transition: "background-color 0.15s",
                      cursor: "pointer",
                      "&:hover": {
                        backgroundColor:
                          theme.palette.mode === "dark"
                            ? "rgba(255, 255, 255, 0.05)"
                            : "rgba(0, 0, 0, 0.04)",
                      },
                    }}
                  >
                    <TableCell sx={{ py: 0.45, pl: { xs: 0, sm: 2 } }}>
                      <Tooltip title="Click to view complete history">
                        <Box display="flex" alignItems="center" gap={1.2}>
                          <Avatar
                            sx={{
                              width: { xs: 24, sm: 28 },
                              height: { xs: 24, sm: 28 },
                              fontSize: { xs: "0.7rem", sm: "0.78rem" },
                              fontWeight: "700",
                              bgcolor: isPositive
                                ? theme.palette.custom.successBoxBorder
                                : isNegative
                                ? theme.palette.custom.errorBoxBorder
                                : "rgba(148, 163, 184, 0.2)",
                              color: isPositive
                                ? theme.palette.primary.main
                                : isNegative
                                ? theme.palette.error.main
                                : theme.palette.text.secondary,
                            }}
                          >
                            {initial}
                          </Avatar>
                          <Box>
                            <Typography
                              variant="body2"
                              fontWeight="600"
                              sx={{
                                color: theme.palette.text.primary,
                                fontSize: { xs: "0.85rem", sm: "0.875rem" },
                              }}
                            >
                              {person}
                            </Typography>
                          </Box>
                        </Box>
                      </Tooltip>
                    </TableCell>

                    <TableCell
                      align="right"
                      sx={{ py: 0.45, pr: { xs: 0, sm: 2 } }}
                    >
                      {isSettledRow ? (
                        <Chip
                          label="Settled Account ✓"
                          size="small"
                          sx={{
                            ...statusChipSx,
                            "& .MuiChip-label": { px: 1, width: "100%", textAlign: "center" },
                            backgroundColor: "rgba(148, 163, 184, 0.14)",
                            color: "#94a3b8",
                            border: "1px solid rgba(148, 163, 184, 0.25)",
                          }}
                        />
                      ) : (
                        <Chip
                          label={
                            <>
                              <span>{isPositive ? "You Lent" : "You Owe"}</span>
                              <span>₹{Math.abs(balance).toLocaleString("en-IN")}</span>
                            </>
                          }
                          aria-label={
                            isPositive
                              ? `You Lent ₹${balance.toLocaleString("en-IN")}`
                              : `You Owe ₹${Math.abs(balance).toLocaleString("en-IN")}`
                          }
                          size="small"
                          sx={{
                            ...statusChipSx,
                            cursor: "pointer",
                            backgroundColor: isPositive
                              ? "rgba(16, 185, 129, 0.15)"
                              : "rgba(244, 63, 94, 0.15)",
                            color: isPositive
                              ? theme.palette.primary.main
                              : theme.palette.error.main,
                            border: `1px solid ${
                              isPositive
                                ? theme.palette.custom.successBoxBorder
                                : theme.palette.custom.errorBoxBorder
                            }`,
                          }}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Box>
    </Paper>

    <Dialog
      open={Boolean(selectedPerson)}
      onClose={() => setSelectedPerson(null)}
      TransitionComponent={Transition}
      maxWidth="sm"
      fullWidth
      sx={{ zIndex: 1300 }}
      disableEnforceFocus
      disableRestoreFocus
      disableAutoFocus
      PaperProps={{
        sx: {
          borderRadius: { xs: 3, sm: 3.5 },
          background:
            theme.palette.mode === "dark"
              ? "linear-gradient(175deg, #18191d 0%, #101114 100%)"
              : "#ffffff",
          backdropFilter: "blur(30px) saturate(180%)",
          WebkitBackdropFilter: "blur(30px) saturate(180%)",
          border: `1px solid ${theme.palette.divider}`,
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.7)",
          overflow: "hidden",
          m: { xs: 1.5, sm: 2 },
          maxHeight: { xs: "90vh", sm: "85vh" },
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: { xs: 2.2, sm: 3 },
          py: 2,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Box display="flex" alignItems="center" gap={1.5}>
          <Avatar
            sx={{
              width: 44,
              height: 44,
              fontWeight: 800,
              fontSize: "1.15rem",
              background: theme.palette.custom.primaryGradient,
              color: "#ffffff",
              boxShadow: `0 4px 14px ${theme.palette.primary.main}44`,
            }}
          >
            {selectedPerson ? selectedPerson.charAt(0).toUpperCase() : "?"}
          </Avatar>
          <Box>
            <Typography
              variant="h6"
              fontWeight="800"
              sx={{
                color: theme.palette.text.primary,
                fontSize: { xs: "1.1rem", sm: "1.25rem" },
                lineHeight: 1.2,
              }}
            >
              {capitalizeName(selectedPerson || "")}
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: theme.palette.text.secondary, fontWeight: 600 }}
            >
              {personStats.count} {personStats.count === 1 ? "entry" : "entries"} recorded
            </Typography>
          </Box>
        </Box>

        <IconButton
          onClick={() => setSelectedPerson(null)}
          size="small"
          sx={{
            color: theme.palette.text.secondary,
            borderRadius: "50%",
            p: 0.8,
            "&:hover": {
              backgroundColor: theme.palette.divider,
              color: theme.palette.text.primary,
            },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent
        sx={{
          px: { xs: 1.5, sm: 2.5 },
          py: { xs: 1.2, sm: 2 },
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: { xs: 1.2, sm: 1.8 },
          "&::-webkit-scrollbar": { width: "5px" },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: theme.palette.custom.scrollbarThumb,
            borderRadius: "4px",
          },
        }}
      >
        <Box
          sx={{
            flexShrink: 0,
            borderRadius: 2,
            border: `1px solid ${theme.palette.divider}`,
            overflow: "hidden",
          }}
        >
          <Box sx={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr" }}>
            <Box
              sx={{
                px: { xs: 1, sm: 1.3 },
                py: { xs: 0.8, sm: 1 },
                minWidth: 0,
                bgcolor: alpha(netColor, theme.palette.mode === "dark" ? 0.1 : 0.07),
              }}
            >
              <Typography sx={{ ...summaryLabelSx, color: netColor }}>
                Total balance
              </Typography>
              <Typography
                sx={{
                  fontWeight: 900,
                  fontSize: { xs: "1.15rem", sm: "1.35rem" },
                  lineHeight: 1.2,
                  color: netColor,
                  whiteSpace: "nowrap",
                }}
              >
                ₹{Math.abs(personStats.net).toLocaleString("en-IN")}
              </Typography>
              <Typography sx={{ fontSize: "0.65rem", fontWeight: 600, color: netColor, opacity: 0.85, lineHeight: 1.2 }}>
                {personStats.net > 0 ? "to get back" : personStats.net < 0 ? "you owe" : "all settled"}
              </Typography>
            </Box>

            {[
              {
                label: personMainSide === "lent" ? "Total lent" : "Total borrowed",
                value: personMainSide === "lent" ? personStats.lent : personStats.borrowed,
                note:
                  personMainSide === "lent" && personStats.borrowed > 0
                    ? `₹${personStats.borrowed.toLocaleString("en-IN")} borrowed`
                    : personMainSide === "borrowed" && personStats.lent > 0
                    ? `₹${personStats.lent.toLocaleString("en-IN")} lent`
                    : null,
              },
              { label: "Partial paid", value: personStats.partial, note: null },
            ].map((col) => (
              <Box
                key={col.label}
                sx={{
                  px: { xs: 1, sm: 1.3 },
                  py: { xs: 0.8, sm: 1 },
                  minWidth: 0,
                  borderLeft: `1px solid ${theme.palette.divider}`,
                }}
              >
                <Typography sx={{ ...summaryLabelSx, whiteSpace: "normal", lineHeight: 1.2 }}>{col.label}</Typography>
                <Typography
                  sx={{
                    mt: 0.3,
                    fontWeight: 700,
                    fontSize: { xs: "0.88rem", sm: "0.95rem" },
                    lineHeight: 1.2,
                    color: theme.palette.text.primary,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  ₹{col.value.toLocaleString("en-IN")}
                </Typography>
                {col.note && (
                  <Typography sx={{ fontSize: "0.62rem", color: theme.palette.text.secondary, lineHeight: 1.2 }}>
                    {col.note}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>

          {personStats.net !== 0 && (
            <Box
              sx={{
                px: { xs: 1, sm: 1.3 },
                py: 0.25,
                borderTop: `1px solid ${theme.palette.divider}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
              }}
            >
              <Typography sx={{ fontSize: { xs: "0.72rem", sm: "0.78rem" }, color: theme.palette.text.secondary }}>
                {personStats.net > 0 ? "All paid back?" : "Paid it all back?"}
              </Typography>
              <Button
                variant="contained"
                size="small"
                disableElevation
                onClick={() => handleSettlePerson(selectedPerson, personStats.net)}
                startIcon={<CheckCircleOutlineIcon sx={{ fontSize: "1rem !important" }} />}
                sx={{
                  my: 0.5,
                  px: 1.4,
                  py: 0.45,
                  minHeight: 0,
                  borderRadius: "10px",
                  fontWeight: 700,
                  fontSize: { xs: "0.74rem", sm: "0.8rem" },
                  textTransform: "none",
                  whiteSpace: "nowrap",
                  color: "#fff",
                  background: theme.palette.custom.primaryGradient || theme.palette.primary.main,
                  boxShadow: `0 2px 8px ${alpha(theme.palette.primary.main, 0.35)}`,
                  "&:hover": {
                    background: theme.palette.custom.primaryHoverGradient || theme.palette.primary.dark,
                    boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.45)}`,
                  },
                  "&:active": { transform: "scale(0.97)" },
                }}
              >
                Settle account
              </Button>
            </Box>
          )}
        </Box>

        <Box>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: theme.palette.text.secondary,
              fontSize: "0.68rem",
              display: "block",
              mb: 0.5,
            }}
          >
            Record Payment for {capitalizeName(selectedPerson || "")}
          </Typography>

          <Box display="flex" gap={0.8}>
            <Button
              size="small"
              fullWidth
              onClick={() => handleQuickAddForPerson("Lent")}
              sx={{
                py: { xs: 0.65, sm: 0.8 },
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: { xs: "0.76rem", sm: "0.82rem" },
                textTransform: "none",
                bgcolor: "rgba(16, 185, 129, 0.14)",
                color: "#10b981",
                border: "1px solid rgba(16, 185, 129, 0.3)",
                transition: "all 0.15s ease",
                "&:hover": {
                  bgcolor: "rgba(16, 185, 129, 0.24)",
                  transform: "translateY(-1px)",
                },
              }}
            >
              + Lent
            </Button>

            <Button
              size="small"
              fullWidth
              onClick={() => handleQuickAddForPerson("Borrowed")}
              sx={{
                py: { xs: 0.65, sm: 0.8 },
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: { xs: "0.76rem", sm: "0.82rem" },
                textTransform: "none",
                bgcolor: "rgba(239, 68, 68, 0.14)",
                color: "#ef4444",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                transition: "all 0.15s ease",
                "&:hover": {
                  bgcolor: "rgba(239, 68, 68, 0.24)",
                  transform: "translateY(-1px)",
                },
              }}
            >
              + Borrow
            </Button>

            <Button
              size="small"
              fullWidth
              onClick={() => handleQuickAddForPerson("Partial Payment")}
              sx={{
                py: { xs: 0.65, sm: 0.8 },
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: { xs: "0.76rem", sm: "0.82rem" },
                textTransform: "none",
                bgcolor: "rgba(10, 132, 255, 0.14)",
                color: "#0a84ff",
                border: "1px solid rgba(10, 132, 255, 0.3)",
                transition: "all 0.15s ease",
                "&:hover": {
                  bgcolor: "rgba(10, 132, 255, 0.24)",
                  transform: "translateY(-1px)",
                },
              }}
            >
              + Partial
            </Button>
          </Box>
        </Box>

        <Box
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          gap={1}
        >
          <Typography
            variant="subtitle2"
            fontWeight="700"
            sx={{
              color: theme.palette.text.primary,
              letterSpacing: "-0.01em",
              fontSize: "0.85rem",
            }}
          >
            Transaction History
          </Typography>

          <Box display="flex" gap={0.6} flexWrap="wrap">
            <Chip
              label={`All (${filterCounts.all})`}
              size="small"
              onClick={() => setHistoryFilter("all")}
              sx={{
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "0.7rem",
                height: 24,
                bgcolor:
                  historyFilter === "all"
                    ? theme.palette.mode === "dark"
                      ? "#ffffff"
                      : "#1e293b"
                    : "rgba(148, 163, 184, 0.1)",
                color:
                  historyFilter === "all"
                    ? theme.palette.mode === "dark"
                      ? "#000000"
                      : "#ffffff"
                    : theme.palette.text.secondary,
                border: `1px solid ${historyFilter === "all" ? "transparent" : theme.palette.divider}`,
              }}
            />

            <Chip
              label={`Lent (${filterCounts.lent})`}
              size="small"
              onClick={() => setHistoryFilter("lent")}
              sx={{
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "0.7rem",
                height: 24,
                bgcolor:
                  historyFilter === "lent"
                    ? "rgba(16, 185, 129, 0.25)"
                    : "rgba(148, 163, 184, 0.1)",
                color:
                  historyFilter === "lent"
                    ? "#10b981"
                    : theme.palette.text.secondary,
                border: `1px solid ${
                  historyFilter === "lent"
                    ? "rgba(16, 185, 129, 0.4)"
                    : theme.palette.divider
                }`,
              }}
            />

            <Chip
              label={`Borrowed (${filterCounts.borrowed})`}
              size="small"
              onClick={() => setHistoryFilter("borrowed")}
              sx={{
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "0.7rem",
                height: 24,
                bgcolor:
                  historyFilter === "borrowed"
                    ? "rgba(239, 68, 68, 0.25)"
                    : "rgba(148, 163, 184, 0.1)",
                color:
                  historyFilter === "borrowed"
                    ? "#ef4444"
                    : theme.palette.text.secondary,
                border: `1px solid ${
                  historyFilter === "borrowed"
                    ? "rgba(239, 68, 68, 0.4)"
                    : theme.palette.divider
                }`,
              }}
            />

            <Chip
              label={`Partial (${filterCounts.partial})`}
              size="small"
              onClick={() => setHistoryFilter("partial")}
              sx={{
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "0.7rem",
                height: 24,
                bgcolor:
                  historyFilter === "partial"
                    ? "rgba(10, 132, 255, 0.25)"
                    : "rgba(148, 163, 184, 0.1)",
                color:
                  historyFilter === "partial"
                    ? "#0a84ff"
                    : theme.palette.text.secondary,
                border: `1px solid ${
                  historyFilter === "partial"
                    ? "rgba(10, 132, 255, 0.4)"
                    : theme.palette.divider
                }`,
              }}
            />

            {filterCounts.settled > 0 && (
              <Chip
                label={`Closed (${filterCounts.settled})`}
                size="small"
                onClick={() => setHistoryFilter("settled")}
                sx={{
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "0.7rem",
                  height: 24,
                  bgcolor:
                    historyFilter === "settled"
                      ? "rgba(148, 163, 184, 0.25)"
                      : "rgba(148, 163, 184, 0.1)",
                  color:
                    historyFilter === "settled"
                      ? "#94a3b8"
                      : theme.palette.text.secondary,
                  border: `1px solid ${
                    historyFilter === "settled"
                      ? "rgba(148, 163, 184, 0.4)"
                      : theme.palette.divider
                  }`,
                }}
              />
            )}
          </Box>
        </Box>

        {filteredHistory.length === 0 ? (
          <Box py={4} textAlign="center">
            <EmptyState variant="search">
              <Typography
                variant="body2"
                sx={{ color: theme.palette.text.secondary }}
              >
                No {historyFilter !== "all" ? historyFilter : ""} transactions found.
              </Typography>
            </EmptyState>
          </Box>
        ) : (
          <Box display="flex" flexDirection="column" gap={0.7}>
            {filteredHistory.map((row, idx) => {
              const idVal = getRowVal(row, 0, "id", "");
              const amt = parseFloat(getRowVal(row, 2, "amount", 0)) || 0;
              const type = String(getRowVal(row, 3, "type", "Lent"));
              const dateVal = getRowVal(row, 4, "date", "");
              const notesVal = getRowVal(row, 5, "notes", "");
              const methodVal =
                getRowVal(row, 6, "method", getRowVal(row, 6, "paymentMethod", "Cash")) ||
                "Cash";

              const typeLower = type.toLowerCase();
              const isLent = typeLower === "lent";
              const isBorrowed = typeLower === "borrowed";
              const isPartial = typeLower === "partial payment";
              const isSettled = typeLower.includes("settled");
              const closedDate = closeInfo.closedOn.get(String(idVal).trim());
              const isClosed =
                isSettled || closedDate !== undefined || Boolean(idVal && closedRowIds.has(String(idVal)));

              const badgeColor = isLent
                ? "#10b981"
                : isBorrowed
                ? "#ef4444"
                : isPartial
                ? "#0a84ff"
                : "#94a3b8";

              return (
                <Box
                  key={getRowVal(row, 0, "id", idx)}
                  className="af-row"
                  style={{ animationDelay: `${120 + Math.min(idx, 10) * 40}ms` }}
                  onClick={() => canOpenHistory && setSelectedTxForAudit(row)}
                  sx={{
                    py: { xs: 0.85, sm: 1.1 },
                    px: { xs: 1.3, sm: 1.6 },
                    borderRadius: "8px",
                    cursor: canOpenHistory ? "pointer" : "default",
                    backgroundColor:
                      theme.palette.mode === "dark"
                        ? "rgba(255, 255, 255, 0.025)"
                        : "rgba(0, 0, 0, 0.02)",
                    border: `1px solid ${
                      theme.palette.mode === "dark"
                        ? "rgba(255, 255, 255, 0.06)"
                        : "rgba(0, 0, 0, 0.05)"
                    }`,
                    borderLeft: `3px solid ${isClosed ? "rgba(148, 163, 184, 0.4)" : badgeColor}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.2,
                    transition: "all 0.15s ease",
                    "&:hover": {
                      backgroundColor:
                        theme.palette.mode === "dark"
                          ? "rgba(255, 255, 255, 0.045)"
                          : "rgba(0, 0, 0, 0.035)",
                      borderColor: isClosed ? "rgba(148, 163, 184, 0.5)" : badgeColor,
                    },
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box display="flex" alignItems="center" gap={0.7} flexWrap="wrap">
                      <Typography
                        variant="body2"
                        fontWeight="700"
                        sx={{
                          color: theme.palette.text.primary,
                          fontSize: { xs: "0.82rem", sm: "0.88rem" },
                          lineHeight: 1.2,
                        }}
                      >
                        {type}
                      </Typography>
                      <Chip
                        label={methodVal}
                        size="small"
                        sx={{
                          fontWeight: 600,
                          fontSize: "0.64rem",
                          height: 18,
                          px: 0.4,
                          color: theme.palette.text.secondary,
                          bgcolor: "rgba(148, 163, 184, 0.12)",
                          borderRadius: "4px",
                        }}
                      />
                    </Box>

                    {(() => {
                      const cleanNote = cleanNotesDisplay(notesVal);
                      return (
                        <Tooltip
                          title={cleanNote ? `${formatDateDisplay(dateVal)} • ${cleanNote}` : formatDateDisplay(dateVal)}
                          arrow
                          enterTouchDelay={100}
                          placement="top-start"
                        >
                          <Typography
                            variant="caption"
                            sx={{
                              color: theme.palette.text.secondary,
                              fontSize: "0.7rem",
                              display: "block",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              lineHeight: 1.3,
                              mt: 0.2,
                              cursor: cleanNote ? "pointer" : "default",
                            }}
                          >
                            {formatDateDisplay(dateVal)}
                            {cleanNote && ` • ${cleanNote}`}
                          </Typography>
                        </Tooltip>
                      );
                    })()}
                  </Box>

                  <Box
                    display="flex"
                    flexDirection="column"
                    alignItems="flex-end"
                    justifyContent="center"
                    gap={0.4}
                    sx={{ flexShrink: 0 }}
                  >
                    <Typography
                      variant="body2"
                      fontWeight="800"
                      sx={{
                        color: isClosed ? "#94a3b8" : badgeColor,
                        fontSize: { xs: "0.9rem", sm: "0.98rem" },
                        lineHeight: 1.1,
                      }}
                    >
                      {isSettled
                        ? `₹${amt.toLocaleString("en-IN")}`
                        : `${isLent ? "+" : isBorrowed ? "-" : ""}₹${amt.toLocaleString("en-IN")}`}
                    </Typography>

                    <Box display="flex" alignItems="center" gap={0.4}>
                      {isClosed ? (
                        <Chip
                          label={closedDate ? `Closed ${formatDateDisplay(closedDate)}` : "Closed"}
                          size="small"
                          sx={{
                            height: 18,
                            fontSize: "0.62rem",
                            fontWeight: 700,
                            bgcolor: "rgba(148, 163, 184, 0.12)",
                            color: "#94a3b8",
                            border: "1px solid rgba(148, 163, 184, 0.22)",
                            borderRadius: "4px",
                          }}
                        />
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseSingleTransaction(row);
                          }}
                          sx={{
                            height: 20,
                            minWidth: 46,
                            px: 0.8,
                            fontSize: "0.64rem",
                            fontWeight: 700,
                            textTransform: "none",
                            borderRadius: "5px",
                            color: badgeColor,
                            borderColor: isLent
                              ? "rgba(16, 185, 129, 0.35)"
                              : isBorrowed
                              ? "rgba(239, 68, 68, 0.35)"
                              : "rgba(10, 132, 255, 0.35)",
                            bgcolor: isLent
                              ? "rgba(16, 185, 129, 0.08)"
                              : isBorrowed
                              ? "rgba(239, 68, 68, 0.08)"
                              : "rgba(10, 132, 255, 0.08)",
                            transition: "all 0.15s ease",
                            "&:hover": {
                              bgcolor: isLent
                                ? "rgba(16, 185, 129, 0.22)"
                                : isBorrowed
                                ? "rgba(239, 68, 68, 0.22)"
                                : "rgba(10, 132, 255, 0.22)",
                              borderColor: badgeColor,
                            },
                          }}
                        >
                          Close
                        </Button>
                      )}
                    </Box>
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}
      </DialogContent>
    </Dialog>

    <TransactionAuditModal
      open={Boolean(selectedTxForAudit)}
      onClose={() => setSelectedTxForAudit(null)}
      transaction={selectedTxForAudit}
      onEdit={canOpenHistory ? (tx) => setSelectedTxForEdit(tx) : undefined}
    />

    <EditTransactionModal
      open={Boolean(selectedTxForEdit)}
      onClose={() => setSelectedTxForEdit(null)}
      transaction={selectedTxForEdit}
      transactions={transactions}
      setTransactions={setTransactions}
      onSuccess={(msg) => {
        setSelectedTxForEdit(null);
        setSelectedTxForAudit(null);
        setSelectedPerson(null);
        if (showNotification) {
          showNotification({
            type: "success",
            title: "Transaction Updated",
            message: msg || "Transaction and audit record saved successfully.",
          });
        }
        if (triggerRefresh) triggerRefresh();
      }}
      onError={(err) => {
        if (showNotification) {
          showNotification({
            type: "error",
            title: "Update Error",
            message: err,
          });
        }
      }}
    />
    </>
  );
}

export default PersonBalance;
