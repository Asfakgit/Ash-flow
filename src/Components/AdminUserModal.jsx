import React, { useState, useEffect, useMemo, forwardRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Typography,
  Box,
  IconButton,
  Button,
  Chip,
  Paper,
  Tabs,
  Tab,
  TextField,
  InputAdornment,
  CircularProgress,
  Alert,
  Tooltip,
  Zoom,
  Divider,
  Stack,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Avatar,
  DialogActions,
  Menu,
  ListItemIcon,
  ListItemText,
  Collapse,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import BlockIcon from '@mui/icons-material/Block';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import PersonIcon from '@mui/icons-material/Person';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import TableChartIcon from '@mui/icons-material/TableChart';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LockResetIcon from '@mui/icons-material/LockReset';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import HistoryIcon from '@mui/icons-material/History';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ShieldIcon from '@mui/icons-material/Shield';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import UpdateIcon from '@mui/icons-material/Update';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import PaymentsIcon from '@mui/icons-material/Payments';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import FeatureControlsDialog, { FeatureControlsFields } from "./FeatureControlsDialog";
import CurrencyRupeeIcon from '@mui/icons-material/CurrencyRupee';
import {
  adminGetUsers,
  adminUpdateUserStatus,
  adminDeleteUser,
  adminApprovePasswordReset,
  adminManagePremium,
  adminGetPremiumAudits,
  adminSetupSheets,
  adminSetFeatureControls,
  DEFAULT_FEATURE_CONTROLS,
  countControlled,
} from '../Services/SheetService';
import { EmptyState } from './FinanceAnimations';

const SUBSCRIPTION_PLANS = [
  { id: '1M', label: 'Monthly', period: '1 Month', days: 30 },
  { id: '6M', label: 'Half-Yearly', period: '6 Months', days: 180 },
  { id: '1Y', label: 'Yearly', period: '1 Year', days: 365 },
];

const PAYMENT_METHODS = [
  'UPI (GPay)',
  'Bank Transfer (NEFT / IMPS)',
  'Cash',
  'Credit / Debit Card',
  'Net Banking',
  'Complimentary / Waiver',
  'Other',
];

const toDateInputString = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addCalendarMonths = (dateStr, months = 1) => {
  if (!dateStr) return '';
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length < 3) return '';
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);

  const target = new Date(year, month + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));

  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getPlanMonths = (planId) => {
  if (planId === '1M') return 1;
  if (planId === '6M') return 6;
  if (planId === '1Y') return 12;
  return 1;
};

const INITIAL_SUBSCRIPTION_STATE = {
  open: false,
  user: null,
  selectedUsername: '',
  action: 'ACTIVATE',
  selectedPlanId: '1M',
  planName: 'Monthly',
  amountPaid: '',
  paymentMethod: 'UPI (GPay)',
  paymentReference: '',
  paymentStatus: 'PAID',
  activationDate: '',
  expiryDate: '',
  notes: '',
};

const Transition = forwardRef(function Transition(props, ref) {
  return (
    <Zoom
      ref={ref}
      {...props}
      timeout={{ enter: 380, exit: 240 }}
      style={{
        transformOrigin: 'center center',
        transitionTimingFunction: props.in
          ? 'cubic-bezier(0.34, 1.56, 0.64, 1)'
          : 'cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    />
  );
});

export default function AdminUserModal({
  inline = false,
  open = true,
  onClose,
  currentUser,
  onUsersUpdated,
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  // Mobile-only menus: the header "more" menu and the per-member "more" menu.
  const [headerMenuAnchor, setHeaderMenuAnchor] = useState(null);
  const [rowMenu, setRowMenu] = useState({ anchor: null, user: null });
  const [showMoreSubFields, setShowMoreSubFields] = useState(false);

  // Small popups use nearly the full phone width instead of MUI's 32px margins.
  const compactDialogPaperSx = {
    m: { xs: 1.5, sm: 4 },
    width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
    maxHeight: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
  };

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [searchQuery, setSearchQuery] = useState('');
  const [controlsUser, setControlsUser] = useState(null);
  const [tabFilter, setTabFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'APPROVED' | 'PREMIUM' | 'STANDARD' | 'INACTIVE'

  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    action: null,
  });

  const [subscriptionError, setSubscriptionError] = useState('');
  const [subscriptionModal, setSubscriptionModal] = useState(INITIAL_SUBSCRIPTION_STATE);

  const [revokeDialog, setRevokeDialog] = useState({
    open: false,
    user: null,
    notes: '',
  });

  const [auditModal, setAuditModal] = useState({
    open: false,
    user: null,
    audits: [],
    loading: false,
    search: '',
  });

  const loadUsers = async () => {
    setLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminGetUsers();
      if (res.success) {
        setUsers(res.users || []);
        if (onUsersUpdated) {
          onUsersUpdated(res.users || []);
        }
      }
    } catch (err) {
      console.error('Error loading users:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to load user list from Google Sheets.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (inline || open) {
      loadUsers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, inline]);

  // Lock background body scroll when open as a popup Dialog (not when inline)
  useEffect(() => {
    if (!inline && open) {
      const origBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = origBodyOverflow;
      };
    }
  }, [open, inline]);

  // Admin accounts run the app; they are not counted or listed as members.
  const members = useMemo(() => users.filter((u) => u.role !== 'ADMIN'), [users]);

  const counts = useMemo(() => {
    const total = members.length;
    const pending = members.filter((u) => u.status === 'PENDING').length;
    const approved = members.filter((u) => u.status === 'APPROVED').length;
    const inactive = members.filter(
      (u) => u.status === 'DISABLED' || u.status === 'REJECTED'
    ).length;
    return { total, pending, approved, inactive };
  }, [members]);

  const premiumStats = useMemo(() => {
    const total = members.length;
    const now = Date.now();
    let active = 0;
    let standard = 0;
    let expired = 0;
    let revoked = 0;
    let expiringSoon = 0;
    let totalRevenue = 0;

    members.forEach((u) => {
      const status = String(u.membershipStatus || 'STANDARD').toUpperCase();
      const exp = u.premiumExpiresAt ? new Date(u.premiumExpiresAt).getTime() : null;
      const isAct = status === 'PREMIUM' && (!exp || exp > now);

      if (u.premiumAmountPaid) {
        totalRevenue += Number(u.premiumAmountPaid) || 0;
      }

      if (isAct) {
        active++;
        if (exp && exp - now > 0 && exp - now <= 7 * 24 * 60 * 60 * 1000) {
          expiringSoon++;
        }
      } else if (status === 'REVOKED') {
        revoked++;
      } else if (status === 'EXPIRED' || (status === 'PREMIUM' && exp && exp <= now)) {
        expired++;
      } else {
        standard++;
      }
    });

    return { total, active, standard, expired, revoked, expiringSoon, totalRevenue };
  }, [members]);

  const filteredUsers = useMemo(() => {
    const needsAction = (u) => (u.status === 'PENDING' || u.hasResetPending ? 1 : 0);
    const joinedAt = (u) => {
      const t = u.createdAt ? new Date(u.createdAt).getTime() : 0;
      return isNaN(t) ? 0 : t;
    };
    // Members waiting on the admin first, then newest sign-ups first.
    const sorted = [...members].sort(
      (a, b) => needsAction(b) - needsAction(a) || joinedAt(b) - joinedAt(a)
    );
    return sorted.filter((u) => {
      if (tabFilter === 'PENDING' && u.status !== 'PENDING') return false;
      if (tabFilter === 'APPROVED' && u.status !== 'APPROVED') return false;
      if (tabFilter === 'PREMIUM' && !u.isPremiumActive) return false;
      if (tabFilter === 'STANDARD' && (u.isPremiumActive || u.status !== 'APPROVED')) return false;
      if (
        tabFilter === 'INACTIVE' &&
        u.status !== 'DISABLED' &&
        u.status !== 'REJECTED'
      )
        return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const usernameMatch = String(u.username || '').toLowerCase().includes(query);
        const nameMatch = String(u.fullName || '').toLowerCase().includes(query);
        const sheetMatch = String(u.sheetName || u.sheetTab || '').toLowerCase().includes(query);
        const planMatch = String(u.premiumPlan || '').toLowerCase().includes(query);
        const methodMatch = String(u.premiumPaymentMethod || '').toLowerCase().includes(query);
        const refMatch = String(u.premiumPaymentRef || '').toLowerCase().includes(query);
        return usernameMatch || nameMatch || sheetMatch || planMatch || methodMatch || refMatch;
      }
      return true;
    });
  }, [members, tabFilter, searchQuery]);

  const handleStatusChange = async (targetUsername, newStatus, controls = null) => {
    setActionLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminUpdateUserStatus(targetUsername, newStatus);
      if (res.success) {
        let feedbackState = {
          type: 'success',
          message:
            res.message ||
            `User @${targetUsername} marked as ${newStatus} successfully!`,
        };

        // Save the feature controls chosen in the approve dialog, if they changed.
        if (controls) {
          const target = users.find((x) => x.username === targetUsername);
          const before = { ...DEFAULT_FEATURE_CONTROLS, ...(target?.featureControls || {}) };
          const changed = Object.keys(controls).some((k) => controls[k] !== before[k]);
          if (changed) {
            try {
              await adminSetFeatureControls(targetUsername, controls);
              const n = countControlled(controls);
              if (n > 0) {
                feedbackState.message += ` ${n} feature${n === 1 ? '' : 's'} switched off.`;
              }
            } catch (ctrlErr) {
              feedbackState = {
                type: 'warning',
                message: `@${targetUsername} was approved, but the feature controls were not saved (${ctrlErr.message}). Open "Controls" to try again.`,
              };
            }
          }
        }

        setFeedback(feedbackState);
        await loadUsers();
      }
    } catch (err) {
      console.error('Status change error:', err);
      setFeedback({
        type: 'error',
        message: err.message || `Failed to update status for @${targetUsername}`,
      });
    } finally {
      setActionLoading(false);
      setConfirmDialog({ open: false, title: '', message: '', action: null });
    }
  };

  const promptStatusChange = (targetUsername, newStatus) => {
    let title = '';
    let message = '';

    if (newStatus === 'APPROVED') {
      title = `Approve @${targetUsername}?`;
      message = `This will grant the user access to the app and automatically create their personal Google Sheet tab ('User_${targetUsername}') within your spreadsheet.`;
    } else if (newStatus === 'REJECTED') {
      title = `Reject @${targetUsername}?`;
      message = `This will reject the user's registration. They will not be able to log in.`;
    } else if (newStatus === 'DISABLED') {
      title = `Disable @${targetUsername}?`;
      message = `This will immediately revoke access and prevent the user from logging in until re-enabled.`;
    }

    // Approving (or re-enabling) also asks which features the admin controls for this member.
    let controls = null;
    if (newStatus === 'APPROVED') {
      const target = users.find((x) => x.username === targetUsername);
      controls = { ...DEFAULT_FEATURE_CONTROLS, ...(target?.featureControls || {}) };
    }

    setConfirmDialog({
      open: true,
      title,
      message,
      controls,
      confirmLabel: newStatus === 'APPROVED' ? 'Approve' : 'Confirm',
      action: (dlg) => handleStatusChange(targetUsername, newStatus, dlg?.controls || null),
    });
  };

  const handleDeleteUser = async (targetUsername) => {
    setActionLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminDeleteUser(targetUsername);
      if (res.success) {
        setFeedback({
          type: 'success',
          message:
            res.message || `User @${targetUsername} deleted successfully.`,
        });
        await loadUsers();
      }
    } catch (err) {
      console.error('Delete user error:', err);
      setFeedback({
        type: 'error',
        message: err.message || `Failed to delete @${targetUsername}`,
      });
    } finally {
      setActionLoading(false);
      setConfirmDialog({ open: false, title: '', message: '', action: null });
    }
  };

  const promptDeleteUser = (targetUsername) => {
    setConfirmDialog({
      open: true,
      title: `Delete @${targetUsername}?`,
      message: `Are you sure you want to permanently delete user @${targetUsername} and their personal Google Sheet tab? All their records will be removed.`,
      action: () => handleDeleteUser(targetUsername),
    });
  };

  const handleApproveReset = async (targetUsername) => {
    setActionLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminApprovePasswordReset(targetUsername);
      setFeedback({
        type: 'success',
        message: res.message || `Password reset approved for @${targetUsername}.`,
      });
      await loadUsers();
    } catch (err) {
      console.error('Approve reset error:', err);
      setFeedback({
        type: 'error',
        message: err.message || `Failed to approve password reset.`,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const openSubscriptionModal = (user = null, action = 'ACTIVATE') => {
    const today = toDateInputString(new Date());
    const defaultActivation = today;
    let defaultExpiry = '';

    const curExp = user?.premiumExpiresAt ? new Date(user.premiumExpiresAt).getTime() : null;
    const isFuture = curExp && !isNaN(curExp) && curExp > Date.now();

    if (action === 'EXTEND' && isFuture) {
      defaultExpiry = addCalendarMonths(toDateInputString(new Date(curExp)), 1);
    } else {
      defaultExpiry = addCalendarMonths(today, 1);
    }

    setSubscriptionError('');
    setShowMoreSubFields(false);
    setSubscriptionModal({
      open: true,
      user,
      selectedUsername: user ? user.username : '',
      action,
      selectedPlanId: '1M',
      planName: 'Monthly',
      amountPaid: '',
      paymentMethod: 'UPI (GPay)',
      paymentReference: '',
      paymentStatus: 'PAID',
      activationDate: defaultActivation,
      expiryDate: defaultExpiry,
      notes: action === 'EXTEND' ? 'Subscription renewed & payment recorded' : 'Subscription payment recorded',
    });
  };

  const handleSelectPlan = (plan) => {
    const targetUser =
      subscriptionModal.user ||
      users.find(
        (u) =>
          String(u.username || '').toLowerCase() ===
          String(subscriptionModal.selectedUsername || '').toLowerCase()
      );

    const curExp = targetUser?.premiumExpiresAt ? new Date(targetUser.premiumExpiresAt).getTime() : null;
    const isFuture = subscriptionModal.action === 'EXTEND' && curExp && !isNaN(curExp) && curExp > Date.now();

    const baseDate = isFuture
      ? toDateInputString(new Date(curExp))
      : (subscriptionModal.activationDate || toDateInputString(new Date()));

    const months = getPlanMonths(plan.id);
    const targetExpiry = addCalendarMonths(baseDate, months);

    setSubscriptionModal((prev) => ({
      ...prev,
      selectedPlanId: plan.id,
      planName: plan.label,
      expiryDate: targetExpiry,
    }));
  };

  const handleActivationDateChange = (newActivationDate) => {
    const targetUser =
      subscriptionModal.user ||
      users.find(
        (u) =>
          String(u.username || '').toLowerCase() ===
          String(subscriptionModal.selectedUsername || '').toLowerCase()
      );

    const curExp = targetUser?.premiumExpiresAt ? new Date(targetUser.premiumExpiresAt).getTime() : null;
    const isFuture = subscriptionModal.action === 'EXTEND' && curExp && !isNaN(curExp) && curExp > Date.now();

    const baseDate = isFuture ? toDateInputString(new Date(curExp)) : newActivationDate;
    const months = getPlanMonths(subscriptionModal.selectedPlanId || '1M');
    const newExpiry = addCalendarMonths(baseDate, months);

    setSubscriptionModal((prev) => ({
      ...prev,
      activationDate: newActivationDate,
      expiryDate: newExpiry || prev.expiryDate,
    }));
  };

  const handleSubscriberUserChange = (username) => {
    const targetUser = users.find((u) => u.username === username);
    const curExp = targetUser?.premiumExpiresAt ? new Date(targetUser.premiumExpiresAt).getTime() : null;
    const isFuture = curExp && !isNaN(curExp) && curExp > Date.now();
    const action = isFuture ? 'EXTEND' : 'ACTIVATE';
    const today = toDateInputString(new Date());
    const baseDate = isFuture ? toDateInputString(new Date(curExp)) : today;
    const months = getPlanMonths(subscriptionModal.selectedPlanId || '1M');
    const targetExpiry = addCalendarMonths(baseDate, months);

    setSubscriptionError('');
    setSubscriptionModal((prev) => ({
      ...prev,
      selectedUsername: username,
      user: targetUser || null,
      action,
      activationDate: today,
      expiryDate: targetExpiry,
      notes: isFuture ? 'Subscription renewed & payment recorded' : 'Subscription payment recorded',
    }));
  };

  const handleSaveSubscription = async () => {
    const targetUser =
      subscriptionModal.user ||
      users.find(
        (u) =>
          String(u.username || '').toLowerCase() ===
          String(subscriptionModal.selectedUsername || '').toLowerCase()
      );

    if (!targetUser) {
      setSubscriptionError('Please select a member for this subscription.');
      return;
    }

    if (!subscriptionModal.activationDate) {
      setSubscriptionError('Please select an activation date.');
      return;
    }

    if (!subscriptionModal.expiryDate) {
      setSubscriptionError('Please select an expiry date for this subscription.');
      return;
    }

    if (
      new Date(subscriptionModal.expiryDate).getTime() <=
      new Date(subscriptionModal.activationDate).getTime()
    ) {
      setSubscriptionError('Expiry date must be after the activation date.');
      return;
    }

    if (subscriptionModal.amountPaid !== '' && Number(subscriptionModal.amountPaid) < 0) {
      setSubscriptionError('Amount paid cannot be negative.');
      return;
    }

    setActionLoading(true);
    setSubscriptionError('');
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminManagePremium({
        targetUsername: targetUser.username,
        action: subscriptionModal.action,
        activationDate: new Date(subscriptionModal.activationDate + 'T00:00:00').toISOString(),
        expiryDate: new Date(subscriptionModal.expiryDate + 'T23:59:59.999').toISOString(),
        notes: subscriptionModal.notes,
        planName: subscriptionModal.planName,
        amountPaid: Number(subscriptionModal.amountPaid) || 0,
        paymentMethod: subscriptionModal.paymentMethod,
        paymentReference: subscriptionModal.paymentReference,
        paymentStatus: subscriptionModal.paymentStatus,
      });

      if (res && res.success) {
        setFeedback({
          type: 'success',
          message:
            res.message ||
            `Subscription payment of ₹${Number(subscriptionModal.amountPaid || 0).toLocaleString()} recorded for @${targetUser.username}!`,
        });

        const targetU = String(targetUser.username || '').toLowerCase();
        const newAct = res.subscription?.activatedAt || new Date(subscriptionModal.activationDate).toISOString();
        const newExp = res.subscription?.expiresAt || new Date(subscriptionModal.expiryDate + 'T23:59:59.999Z').toISOString();
        const newGrant = res.subscription?.grantedBy || currentUser?.username;

        setUsers((prev) =>
          prev.map((item) => {
            if (String(item.username || '').toLowerCase() === targetU) {
              return {
                ...item,
                membershipStatus: 'PREMIUM',
                isPremiumActive: true,
                premiumActivatedAt: newAct,
                premiumExpiresAt: newExp,
                premiumGrantedBy: newGrant,
                premiumUpdatedAt: new Date().toISOString(),
                premiumPlan: subscriptionModal.planName,
                premiumAmountPaid: Number(subscriptionModal.amountPaid || 0),
                premiumPaymentMethod: subscriptionModal.paymentMethod,
                premiumPaymentRef: subscriptionModal.paymentReference,
              };
            }
            return item;
          })
        );

        setSubscriptionError('');
        setSubscriptionModal(INITIAL_SUBSCRIPTION_STATE);
        await loadUsers();
      } else {
        const errorMsg = res?.message || 'Failed to record subscription payment.';
        setSubscriptionError(errorMsg);
        setFeedback({
          type: 'error',
          message: errorMsg,
        });
      }
    } catch (err) {
      console.error('Subscription error:', err);
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to record premium subscription.';
      setSubscriptionError(errorMsg);
      setFeedback({
        type: 'error',
        message: errorMsg,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const openRevokeDialog = (user) => {
    setRevokeDialog({
      open: true,
      user,
      notes: 'Revoked by Admin',
    });
  };

  const handleConfirmRevoke = async () => {
    if (!revokeDialog.user) return;
    setActionLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminManagePremium({
        targetUsername: revokeDialog.user.username,
        action: 'REVOKE',
        notes: revokeDialog.notes || 'Premium revoked by Admin',
      });

      if (res.success) {
        setFeedback({
          type: 'success',
          message: res.message || `Premium membership revoked for @${revokeDialog.user.username}.`,
        });

        const targetU = String(revokeDialog.user.username || '').toLowerCase();
        setUsers((prev) =>
          prev.map((item) => {
            if (String(item.username || '').toLowerCase() === targetU) {
              return {
                ...item,
                membershipStatus: 'REVOKED',
                isPremiumActive: false,
                premiumUpdatedAt: new Date().toISOString(),
              };
            }
            return item;
          })
        );

        setRevokeDialog({ open: false, user: null, notes: '' });
        await loadUsers();
      }
    } catch (err) {
      console.error('Revoke error:', err);
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to revoke premium subscription.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSetupSheets = async () => {
    setActionLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminSetupSheets();
      if (res && res.success) {
        setFeedback({
          type: 'success',
          message: 'Google Sheets columns & Premium Audits tab verified and expanded successfully!',
        });
        await loadUsers();
      } else {
        setFeedback({
          type: 'warning',
          message: res?.message || 'Verification signal sent to Google Sheets.',
        });
      }
    } catch (err) {
      console.warn('handleSetupSheets error:', err);
      setFeedback({
        type: 'info',
        message: 'Sheet setup signal sent. Please ensure the latest .code.gs is deployed in Apps Script.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const openAuditModal = async (user = null) => {
    setAuditModal({
      open: true,
      user,
      audits: [],
      loading: true,
      search: '',
    });
    try {
      const res = await adminGetPremiumAudits(user ? user.username : null);
      if (res.success) {
        setAuditModal((prev) => ({
          ...prev,
          audits: res.audits || [],
          loading: false,
        }));
      }
    } catch (err) {
      console.error('Audit fetch error:', err);
      setAuditModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const getStatusChip = (status) => {
    switch (status) {
      case 'APPROVED':
        return (
          <Chip
            size="small"
            label="APPROVED"
            icon={<CheckCircleIcon sx={{ fontSize: '14px !important' }} />}
            sx={{
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
              fontWeight: 700,
              fontSize: '0.72rem',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          />
        );
      case 'RESET_PENDING':
        return (
          <Chip
            size="small"
            label="RESET REQUESTED"
            icon={<LockResetIcon sx={{ fontSize: '14px !important' }} />}
            sx={{
              backgroundColor: 'rgba(245, 158, 11, 0.2)',
              color: '#f59e0b',
              fontWeight: 800,
              fontSize: '0.72rem',
              border: '1px solid rgba(245, 158, 11, 0.4)',
            }}
          />
        );
      case 'PENDING':
        return (
          <Chip
            size="small"
            label="PENDING REVIEW"
            icon={<HowToRegIcon sx={{ fontSize: '14px !important' }} />}
            sx={{
              backgroundColor: 'rgba(245, 158, 11, 0.15)',
              color: '#f59e0b',
              fontWeight: 700,
              fontSize: '0.72rem',
              border: '1px solid rgba(245, 158, 11, 0.3)',
            }}
          />
        );
      case 'DISABLED':
        return (
          <Chip
            size="small"
            label="DISABLED"
            icon={<BlockIcon sx={{ fontSize: '14px !important' }} />}
            sx={{
              backgroundColor: 'rgba(107, 114, 128, 0.15)',
              color: '#9ca3af',
              fontWeight: 700,
              fontSize: '0.72rem',
              border: '1px solid rgba(107, 114, 128, 0.3)',
            }}
          />
        );
      case 'REJECTED':
        return (
          <Chip
            size="small"
            label="REJECTED"
            icon={<CancelIcon sx={{ fontSize: '14px !important' }} />}
            sx={{
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              color: '#ef4444',
              fontWeight: 700,
              fontSize: '0.72rem',
              border: '1px solid rgba(239, 68, 68, 0.3)',
            }}
          />
        );
      default:
        return (
          <Chip
            size="small"
            label={status || 'UNKNOWN'}
            sx={{ fontSize: '0.72rem', fontWeight: 700 }}
          />
        );
    }
  };

  const getPremiumChip = (user) => {
    const status = String(user.membershipStatus || 'STANDARD').toUpperCase();
    const exp = user.premiumExpiresAt ? new Date(user.premiumExpiresAt).getTime() : null;
    const isAct = status === 'PREMIUM' && (!exp || exp > Date.now());

    if (isAct) {
      let daysRemainingText = '';
      if (exp) {
        const days = Math.ceil((exp - Date.now()) / (1000 * 60 * 60 * 24));
        daysRemainingText = days > 0 ? ` · ${days}d left` : ' · Expiring';
      }
      return (
        <Chip
          size="small"
          icon={<WorkspacePremiumIcon sx={{ fontSize: '15px !important', color: `${theme.palette.premium.main} !important` }} />}
          label={`PREMIUM${daysRemainingText}`}
          sx={{
            backgroundColor: 'rgba(229, 193, 88, 0.18)',
            color: 'premium.main',
            fontWeight: 800,
            fontSize: '0.72rem',
            border: '1px solid rgba(229, 193, 88, 0.45)',
            boxShadow: '0 0 10px rgba(229, 193, 88, 0.2)',
          }}
        />
      );
    }

    if (status === 'REVOKED') {
      return (
        <Chip
          size="small"
          label="REVOKED"
          sx={{
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            color: '#ef4444',
            fontWeight: 800,
            fontSize: '0.72rem',
            border: '1px solid rgba(239, 68, 68, 0.35)',
          }}
        />
      );
    }

    if (status === 'EXPIRED' || (status === 'PREMIUM' && exp && exp <= Date.now())) {
      return (
        <Chip
          size="small"
          label="EXPIRED"
          sx={{
            backgroundColor: 'rgba(245, 158, 11, 0.15)',
            color: '#f59e0b',
            fontWeight: 800,
            fontSize: '0.72rem',
            border: '1px solid rgba(245, 158, 11, 0.35)',
          }}
        />
      );
    }

    return (
      <Chip
        size="small"
        label="STANDARD"
        sx={{
          backgroundColor: 'rgba(107, 114, 128, 0.12)',
          color: '#9ca3af',
          fontWeight: 700,
          fontSize: '0.72rem',
          border: '1px solid rgba(107, 114, 128, 0.25)',
        }}
      />
    );
  };

  const containerSx = inline
    ? {
        borderRadius: { xs: 2.5, sm: 3.5 },
        background:
          theme.palette.mode === 'dark'
            ? 'rgba(18, 18, 22, 0.94)'
            : 'rgba(255, 255, 255, 0.96)',
        backdropFilter: 'blur(35px) saturate(190%)',
        WebkitBackdropFilter: 'blur(35px) saturate(190%)',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.palette.custom?.dialogShadow || theme.shadows[16],
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        width: '100%',
        mb: { xs: 3, md: 5 },
      }
    : {
        borderRadius: { xs: 2, sm: 3 },
        background:
          theme.palette.mode === 'dark'
            ? 'rgba(18, 18, 22, 0.94)'
            : 'rgba(255, 255, 255, 0.96)',
        backdropFilter: 'blur(35px) saturate(190%)',
        WebkitBackdropFilter: 'blur(35px) saturate(190%)',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: theme.palette.custom?.dialogShadow || theme.shadows[16],
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
      };

  const goldButtonSx = {
    background: 'linear-gradient(135deg, #F5D77F 0%, #E5C158 50%, #C8961D 100%)',
    color: '#1a1500',
    fontWeight: 800,
    textTransform: 'none',
    '&:hover': {
      background: 'linear-gradient(135deg, #FFF0B3 0%, #F5D77F 50%, #D4AF37 100%)',
    },
  };

  const mobileActionSx = {
    fontWeight: 700,
    textTransform: 'none',
    borderRadius: 2,
    minHeight: 42,
    fontSize: '0.88rem',
  };

  const renderMobileMemberCard = (u, userIdx) => {
    const exp = u.premiumExpiresAt ? new Date(u.premiumExpiresAt) : null;
    const showUntil = u.isPremiumActive && exp && !isNaN(exp.getTime());

    return (
      <Paper
        key={u.id || u.username}
        elevation={0}
        className="af-row"
        style={{ animationDelay: `${Math.min(userIdx, 10) * 45}ms` }}
        sx={{
          p: 1.5,
          borderRadius: 2.5,
          background:
            theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.025)' : 'rgba(255, 255, 255, 0.95)',
          border: `1px solid ${
            u.status === 'PENDING' || u.hasResetPending
              ? 'rgba(245, 158, 11, 0.45)'
              : u.isPremiumActive
              ? 'rgba(229, 193, 88, 0.35)'
              : theme.palette.divider
          }`,
        }}
      >
        <Box display="flex" alignItems="center" gap={1.25}>
          <Avatar
            src={u.avatar || u.photoURL || undefined}
            sx={{
              width: 42,
              height: 42,
              bgcolor: u.isPremiumActive ? 'rgba(229, 193, 88, 0.18)' : 'rgba(127, 127, 127, 0.15)',
              color: u.isPremiumActive ? 'premium.main' : 'text.primary',
              fontWeight: 800,
              fontSize: '0.95rem',
              border: u.isPremiumActive
                ? '1.5px solid rgba(229, 193, 88, 0.6)'
                : `1.5px solid ${theme.palette.divider}`,
              flexShrink: 0,
            }}
          >
            {String(u.fullName || u.username || 'U').substring(0, 2).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              noWrap
              sx={{
                fontWeight: 800,
                fontSize: '0.95rem',
                lineHeight: 1.25,
                color: u.isPremiumActive ? 'premium.main' : 'text.primary',
              }}
            >
              {u.fullName || u.username}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              @{u.username}
            </Typography>
          </Box>
          <IconButton
            aria-label={`More actions for ${u.username}`}
            onClick={(e) => setRowMenu({ anchor: e.currentTarget, user: u })}
            disabled={actionLoading}
            sx={{ width: 40, height: 40, flexShrink: 0 }}
          >
            <MoreVertIcon />
          </IconButton>
        </Box>

        <Box display="flex" alignItems="center" gap={0.75} mt={1.25} flexWrap="wrap">
          {u.status === 'APPROVED' ? getPremiumChip(u) : getStatusChip(u.status)}
          {u.hasResetPending && u.status !== 'RESET_PENDING' && getStatusChip('RESET_PENDING')}
          {showUntil && (
            <Typography variant="caption" color="text.secondary">
              until {exp.toLocaleDateString()}
            </Typography>
          )}
        </Box>

        <Box display="flex" flexDirection="column" gap={1} mt={1.5}>
          {u.hasResetPending && (
            <Button
              fullWidth
              variant="contained"
              color="warning"
              disabled={actionLoading}
              onClick={() => handleApproveReset(u.username)}
              startIcon={<LockResetIcon />}
              sx={mobileActionSx}
            >
              Approve password reset
            </Button>
          )}

          {u.status === 'PENDING' && (
            <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1}>
              <Button
                variant="contained"
                color="success"
                disabled={actionLoading}
                onClick={() => promptStatusChange(u.username, 'APPROVED')}
                startIcon={<CheckCircleIcon />}
                sx={mobileActionSx}
              >
                Approve
              </Button>
              <Button
                variant="outlined"
                color="error"
                disabled={actionLoading}
                onClick={() => promptStatusChange(u.username, 'REJECTED')}
                startIcon={<CancelIcon />}
                sx={mobileActionSx}
              >
                Reject
              </Button>
            </Box>
          )}

          {u.status === 'APPROVED' && (
            <Button
              fullWidth
              variant="contained"
              disabled={actionLoading}
              onClick={() => openSubscriptionModal(u, u.isPremiumActive ? 'EXTEND' : 'ACTIVATE')}
              startIcon={<WorkspacePremiumIcon sx={{ color: '#1a1500' }} />}
              sx={{ ...mobileActionSx, ...goldButtonSx }}
            >
              {u.isPremiumActive ? 'Renew premium' : 'Make premium'}
            </Button>
          )}

          {(u.status === 'DISABLED' || u.status === 'REJECTED') && (
            <Button
              fullWidth
              variant="contained"
              disabled={actionLoading}
              onClick={() => promptStatusChange(u.username, 'APPROVED')}
              startIcon={<CheckCircleIcon />}
              sx={mobileActionSx}
            >
              Re-enable access
            </Button>
          )}
        </Box>
      </Paper>
    );
  };

  const mobileHeader = (
    <Box
      sx={{
        px: 1.75,
        py: 1.5,
        borderBottom: `1px solid ${theme.palette.divider}`,
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
      }}
    >
      <Box
        sx={{
          width: 36,
          height: 36,
          borderRadius: '10px',
          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          flexShrink: 0,
        }}
      >
        <AdminPanelSettingsIcon sx={{ fontSize: 21 }} />
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography sx={{ fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.2 }}>
          Members
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
          Approve, upgrade and manage access
        </Typography>
      </Box>
      <IconButton
        aria-label="Refresh members"
        onClick={loadUsers}
        disabled={loading || actionLoading}
        sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2, width: 40, height: 40 }}
      >
        <RefreshIcon
          fontSize="small"
          sx={{ animation: loading ? 'spin 1s linear infinite' : 'none' }}
        />
      </IconButton>
      <IconButton
        aria-label="More admin actions"
        onClick={(e) => setHeaderMenuAnchor(e.currentTarget)}
        sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2, width: 40, height: 40 }}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      {!inline && onClose && (
        <IconButton
          aria-label="Close"
          onClick={onClose}
          sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2, width: 40, height: 40 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );

  const innerContent = (
    <>
      {isMobile ? mobileHeader : (
      <Box
        sx={{
          px: { xs: 2.5, sm: 3.5 },
          py: 2.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
          background:
            theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.02)'
              : 'rgba(0, 0, 0, 0.01)',
        }}
      >
        <Box
          display="flex"
          flexDirection={{ xs: 'column', md: 'row' }}
          alignItems={{ xs: 'flex-start', md: 'center' }}
          justifyContent="space-between"
          gap={2}
        >
          <Box display="flex" alignItems="center" gap={1.8}>
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                position: 'relative',
              }}
            >
              <Box aria-hidden="true" className="af-ping-ring" sx={{ color: '#10b981' }} />
              <AdminPanelSettingsIcon sx={{ fontSize: 26 }} />
            </Box>
            <Box>
              <Box display="flex" alignItems="center" gap={1}>
                <Typography
                  variant="h6"
                  fontWeight="800"
                  sx={{ lineHeight: 1.2, letterSpacing: '-0.02em' }}
                >
                  User Administration & Subscription Center
                </Typography>
                <Chip
                  size="small"
                  label="Admin Console"
                  sx={{
                    height: 20,
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    bgcolor: 'rgba(16, 185, 129, 0.15)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                  }}
                />
              </Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.2 }}
              >
                Manage member access, approval workflows, Google Sheet tabs, and subscription billing
              </Typography>
            </Box>
          </Box>

          <Box display="flex" alignItems="center" gap={1.2} flexWrap="wrap">
            <Button
              size="small"
              variant="contained"
              disabled={actionLoading}
              onClick={() => openSubscriptionModal(null, 'ACTIVATE')}
              startIcon={<PaymentsIcon sx={{ color: '#1a1500' }} />}
              sx={{
                background: 'linear-gradient(135deg, #F5D77F 0%, #E5C158 50%, #C8961D 100%)',
                color: '#1a1500',
                fontWeight: 800,
                fontSize: '0.8rem',
                textTransform: 'none',
                borderRadius: 2,
                px: 2,
                py: 0.7,
                boxShadow: '0 3px 12px rgba(229, 193, 88, 0.28)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #FFF0B3 0%, #F5D77F 50%, #D4AF37 100%)',
                  boxShadow: '0 4px 16px rgba(229, 193, 88, 0.45)',
                },
              }}
            >
              + Enter Subscription Payment
            </Button>

            <Button
              size="small"
              variant="outlined"
              onClick={() => openAuditModal(null)}
              startIcon={<ReceiptLongIcon sx={{ color: 'premium.icon' }} />}
              sx={{
                borderColor: 'rgba(229, 193, 88, 0.45)',
                color: 'premium.main',
                fontWeight: 700,
                fontSize: '0.8rem',
                textTransform: 'none',
                borderRadius: 2,
                px: 1.6,
                py: 0.65,
                background: 'rgba(229, 193, 88, 0.06)',
                '&:hover': {
                  borderColor: 'premium.icon',
                  background: 'rgba(229, 193, 88, 0.15)',
                },
              }}
            >
              Receipts Ledger
            </Button>

            <Tooltip title="Verify and auto-expand Google Sheets columns (19 cols) & Premium_Audits tab">
              <Button
                size="small"
                variant="outlined"
                onClick={handleSetupSheets}
                disabled={loading || actionLoading}
                startIcon={
                  actionLoading ? (
                    <CircularProgress size={13} color="inherit" />
                  ) : (
                    <TableChartIcon sx={{ fontSize: 16 }} />
                  )
                }
                sx={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  textTransform: 'none',
                  borderRadius: 2,
                  borderColor: theme.palette.divider,
                  color: theme.palette.text.secondary,
                  py: 0.65,
                  px: 1.5,
                  '&:hover': {
                    borderColor: theme.palette.primary.main,
                    color: theme.palette.primary.main,
                  },
                }}
              >
                Verify Sheets
              </Button>
            </Tooltip>

            <Tooltip title="Refresh Member Records">
              <IconButton
                size="small"
                onClick={loadUsers}
                disabled={loading || actionLoading}
                sx={{
                  border: `1px solid ${theme.palette.divider}`,
                  borderRadius: 2,
                  p: 0.75,
                }}
              >
                <RefreshIcon
                  fontSize="small"
                  sx={{ animation: loading ? 'spin 1s linear infinite' : 'none' }}
                />
              </IconButton>
            </Tooltip>

            {!inline && onClose && (
              <IconButton
                size="small"
                onClick={onClose}
                sx={{
                  border: `1px solid ${theme.palette.divider}`,
                  borderRadius: 2,
                  p: 0.75,
                }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        </Box>
      </Box>
      )}

      <Box sx={{ p: { xs: 1.5, sm: 3.5 }, overflowY: inline ? 'visible' : 'auto' }}>
        {feedback.message && (
          <Alert
            severity={['error', 'warning', 'info'].includes(feedback.type) ? feedback.type : 'success'}
            onClose={() => setFeedback({ type: '', message: '' })}
            sx={{ mb: { xs: 2, sm: 3 }, borderRadius: 2 }}
          >
            {feedback.message}
          </Alert>
        )}

        <Box
          display="grid"
          gridTemplateColumns={{ xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }}
          gap={{ xs: 1.25, sm: 2 }}
          mb={{ xs: 2, sm: 3 }}
          sx={{
            [theme.breakpoints.down('sm')]: {
              '& > .MuiPaper-root': { p: 1.5, borderRadius: 2, minWidth: 0 },
              '& .MuiTypography-h4': { fontSize: '1.35rem', mb: 0.25, whiteSpace: 'nowrap' },
              '& .MuiTypography-caption': { fontSize: '0.68rem', lineHeight: 1.3 },
              '& .MuiSvgIcon-root': { fontSize: 17 },
            },
          }}
        >
          <Paper
            elevation={0}
            className="af-rise"
            style={{ animationDelay: "0.1s" }}
            sx={{
              p: 2.2,
              borderRadius: 2.5,
              background:
                theme.palette.mode === 'dark'
                  ? 'linear-gradient(145deg, rgba(16, 185, 129, 0.12) 0%, rgba(20, 20, 24, 0.95) 100%)'
                  : 'linear-gradient(145deg, rgba(16, 185, 129, 0.08) 0%, rgba(255, 255, 255, 0.95) 100%)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          >
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" sx={{ color: '#10b981', fontWeight: 800 }}>
                {isMobile ? 'MEMBERS' : 'TOTAL MEMBERS'}
              </Typography>
              <PeopleAltIcon sx={{ fontSize: 20, color: '#10b981' }} />
            </Box>
            <Typography variant="h4" fontWeight="800" sx={{ letterSpacing: '-0.02em', mb: 0.5 }}>
              {counts.total}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {isMobile
                ? `${counts.approved} active · ${counts.inactive} off`
                : `${counts.approved} Approved • ${counts.inactive} Inactive`}
            </Typography>
          </Paper>

          <Paper
            elevation={0}
            className="af-rise"
            style={{ animationDelay: "0.18s" }}
            sx={{
              p: 2.2,
              borderRadius: 2.5,
              background:
                counts.pending > 0
                  ? 'linear-gradient(145deg, rgba(245, 158, 11, 0.14) 0%, rgba(20, 20, 24, 0.95) 100%)'
                  : theme.palette.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.03)'
                  : 'rgba(0, 0, 0, 0.02)',
              border:
                counts.pending > 0
                  ? '1px solid rgba(245, 158, 11, 0.45)'
                  : `1px solid ${theme.palette.divider}`,
            }}
          >
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography
                variant="caption"
                sx={{
                  color: counts.pending > 0 ? '#f59e0b' : 'text.secondary',
                  fontWeight: 800,
                }}
              >
                {isMobile ? 'PENDING' : 'PENDING APPROVAL'}
              </Typography>
              <HowToRegIcon
                sx={{ fontSize: 20, color: counts.pending > 0 ? '#f59e0b' : 'text.secondary' }}
              />
            </Box>
            <Typography
              variant="h4"
              fontWeight="800"
              sx={{
                color: counts.pending > 0 ? '#f59e0b' : 'text.primary',
                letterSpacing: '-0.02em',
                mb: 0.5,
              }}
            >
              {counts.pending}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {counts.pending > 0 ? 'Action required' : isMobile ? 'All clear ✓' : 'All accounts verified ✓'}
            </Typography>
          </Paper>

          <Paper
            elevation={0}
            className="af-rise"
            style={{ animationDelay: "0.26s" }}
            sx={{
              p: 2.2,
              borderRadius: 2.5,
              background:
                theme.palette.mode === 'dark'
                  ? 'linear-gradient(145deg, rgba(229, 193, 88, 0.14) 0%, rgba(20, 20, 24, 0.95) 100%)'
                  : 'linear-gradient(145deg, rgba(229, 193, 88, 0.1) 0%, rgba(255, 255, 255, 0.95) 100%)',
              border: '1px solid rgba(229, 193, 88, 0.45)',
            }}
          >
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" sx={{ color: 'premium.main', fontWeight: 800 }}>
                {isMobile ? 'PREMIUM' : 'ACTIVE PREMIUM'}
              </Typography>
              <WorkspacePremiumIcon sx={{ fontSize: 20, color: 'premium.icon' }} />
            </Box>
            <Typography
              variant="h4"
              fontWeight="800"
              sx={{ color: 'premium.main', letterSpacing: '-0.02em', mb: 0.5 }}
            >
              {premiumStats.active}{' '}
              <span style={{ fontSize: '0.85rem', color: theme.palette.text.secondary }}>
                ({counts.total > 0 ? Math.round((premiumStats.active / counts.total) * 100) : 0}%)
              </span>
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {premiumStats.expiringSoon > 0
                ? `${premiumStats.expiringSoon} expiring soon`
                : isMobile ? 'All active' : 'All in good standing'}
            </Typography>
          </Paper>

          <Paper
            elevation={0}
            className="af-rise"
            style={{ animationDelay: "0.34s" }}
            sx={{
              p: 2.2,
              borderRadius: 2.5,
              background:
                theme.palette.mode === 'dark'
                  ? 'linear-gradient(145deg, rgba(56, 189, 248, 0.12) 0%, rgba(20, 20, 24, 0.95) 100%)'
                  : 'linear-gradient(145deg, rgba(56, 189, 248, 0.08) 0%, rgba(255, 255, 255, 0.95) 100%)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
            }}
          >
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" sx={{ color: '#38bdf8', fontWeight: 800 }}>
                {isMobile ? 'REVENUE' : 'SUBSCRIPTION REVENUE'}
              </Typography>
              <CurrencyRupeeIcon sx={{ fontSize: 20, color: '#38bdf8' }} />
            </Box>
            <Typography variant="h4" fontWeight="800" sx={{ letterSpacing: '-0.02em', mb: 0.5 }}>
              ₹{premiumStats.totalRevenue.toLocaleString()}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Recorded in Ledger
            </Typography>
          </Paper>
        </Box>

        <Box
          display="flex"
          flexDirection={{ xs: 'column', md: 'row' }}
          gap={{ xs: 1.25, sm: 2 }}
          mb={{ xs: 2, sm: 3 }}
          alignItems={{ xs: 'stretch', md: 'center' }}
          justifyContent="space-between"
        >
          <Tabs
            value={tabFilter}
            onChange={(e, val) => setTabFilter(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 38,
              background:
                theme.palette.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.04)'
                  : 'rgba(0, 0, 0, 0.04)',
              borderRadius: 2,
              p: 0.5,
              '& .MuiTab-root': {
                minHeight: { xs: 36, sm: 32 },
                minWidth: 0,
                py: 0.5,
                px: { xs: 1.4, sm: 1.8 },
                fontSize: '0.8rem',
                fontWeight: 700,
                textTransform: 'none',
                borderRadius: 1.5,
                color: theme.palette.text.secondary,
                transition: 'all 0.2s ease',
              },
              '& .Mui-selected': {
                color: '#ffffff !important',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              },
              '& .MuiTabs-indicator': { display: 'none' },
            }}
          >
            <Tab value="ALL" label={isMobile ? `All (${counts.total})` : `All Members (${counts.total})`} />
            <Tab
              value="PENDING"
              label={
                <Box display="flex" alignItems="center" gap={0.8}>
                  <span>Pending</span>
                  {counts.pending > 0 && (
                    <span
                      style={{
                        backgroundColor: '#f59e0b',
                        color: '#000',
                        borderRadius: '10px',
                        padding: '1px 6px',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                      }}
                    >
                      {counts.pending}
                    </span>
                  )}
                </Box>
              }
            />
            <Tab
              value="PREMIUM"
              label={
                <Box display="flex" alignItems="center" gap={0.8}>
                  <span>Premium ({premiumStats.active})</span>
                </Box>
              }
            />
            <Tab value="STANDARD" label={`Standard (${premiumStats.standard})`} />
            <Tab value="INACTIVE" label={`Inactive (${counts.inactive})`} />
          </Tabs>

          <TextField
            size="small"
            placeholder={isMobile ? 'Search by name or username' : 'Search member, tab, plan, ref...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ width: { xs: '100%', md: 260 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                </InputAdornment>
              ),
            }}
          />
        </Box>

        {loading ? (
          <Box textAlign="center" py={7} display="flex" justifyContent="center">
            <EmptyState variant="loading">
            <Typography variant="body2" color="text.secondary">
              Loading member records from Google Sheets...
            </Typography>
            </EmptyState>
          </Box>
        ) : filteredUsers.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 4, sm: 6 },
              textAlign: 'center',
              borderRadius: 3,
              background:
                theme.palette.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.02)'
                  : 'rgba(0, 0, 0, 0.02)',
              border: `1px solid ${theme.palette.divider}`,
            }}
          >
            <PersonIcon sx={{ fontSize: 52, color: 'text.secondary', mb: 1, opacity: 0.4 }} />
            <Typography variant="subtitle1" fontWeight="700">
              No members found
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {searchQuery
                ? 'No member matched your search query.'
                : tabFilter === 'PENDING'
                ? 'Great! There are no pending member approvals.'
                : 'No members in this category.'}
            </Typography>
          </Paper>
        ) : (
          <Box display="flex" flexDirection="column" gap={{ xs: 1.25, sm: 2 }}>
            {filteredUsers.map((u, userIdx) => {
              const isCurrentAdmin =
                u.username === currentUser?.username || u.role === 'ADMIN';

              if (isMobile) return renderMobileMemberCard(u, userIdx);

              return (
                <Paper
                  key={u.id || u.username}
                  elevation={0}
                  className="af-row"
                  style={{ animationDelay: `${Math.min(userIdx, 10) * 45}ms` }}
                  sx={{
                    p: { xs: 2.2, sm: 2.8 },
                    borderRadius: 3,
                    background:
                      theme.palette.mode === 'dark'
                        ? 'rgba(255, 255, 255, 0.025)'
                        : 'rgba(255, 255, 255, 0.95)',
                    border: `1px solid ${
                      u.status === 'PENDING'
                        ? 'rgba(245, 158, 11, 0.45)'
                        : u.isPremiumActive
                        ? 'rgba(229, 193, 88, 0.35)'
                        : theme.palette.divider
                    }`,
                    boxShadow: u.isPremiumActive
                      ? '0 2px 14px rgba(229, 193, 88, 0.06)'
                      : 'none',
                    transition: 'all 0.25s ease',
                    '&:hover': {
                      borderColor: u.isPremiumActive ? 'premium.icon' : theme.palette.primary.main,
                      boxShadow: u.isPremiumActive
                        ? '0 6px 22px rgba(229, 193, 88, 0.16)'
                        : `0 6px 20px ${theme.palette.primary.main}1A`,
                    },
                  }}
                >
                  <Box
                    display="flex"
                    flexDirection={{ xs: 'column', md: 'row' }}
                    alignItems={{ xs: 'flex-start', md: 'center' }}
                    justifyContent="space-between"
                    gap={2.5}
                  >
                    <Box display="flex" alignItems="center" gap={2}>
                      <Avatar
                        src={u.avatar || u.photoURL || undefined}
                        sx={{
                          width: 48,
                          height: 48,
                          bgcolor: u.isPremiumActive
                            ? 'rgba(229, 193, 88, 0.18)'
                            : u.role === 'ADMIN'
                            ? 'rgba(16, 185, 129, 0.18)'
                            : theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                          color: u.isPremiumActive
                            ? 'premium.main'
                            : u.role === 'ADMIN'
                            ? '#10b981'
                            : 'text.primary',
                          fontWeight: 800,
                          fontSize: '1.05rem',
                          border: u.isPremiumActive
                            ? '1.8px solid rgba(229, 193, 88, 0.6)'
                            : u.role === 'ADMIN'
                            ? '1.8px solid rgba(16, 185, 129, 0.5)'
                            : `1.5px solid ${theme.palette.divider}`,
                          flexShrink: 0,
                        }}
                      >
                        {String(u.fullName || u.username || 'U')
                          .substring(0, 2)
                          .toUpperCase()}
                      </Avatar>

                      <Box minWidth={0}>
                        <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                          <Typography
                            variant="subtitle1"
                            fontWeight="800"
                            sx={{
                              color: u.isPremiumActive ? 'premium.main' : 'text.primary',
                              lineHeight: 1.2,
                            }}
                          >
                            {u.fullName || u.username}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              color: 'text.secondary',
                              fontWeight: 600,
                              background:
                                theme.palette.mode === 'dark'
                                  ? 'rgba(255, 255, 255, 0.06)'
                                  : 'rgba(0, 0, 0, 0.06)',
                              px: 0.8,
                              py: 0.2,
                              borderRadius: 1,
                            }}
                          >
                            @{u.username}
                          </Typography>
                          {u.role === 'ADMIN' && (
                            <Chip
                              size="small"
                              label="ADMIN"
                              sx={{
                                height: 20,
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                bgcolor: 'rgba(16, 185, 129, 0.15)',
                                color: '#10b981',
                                border: '1px solid rgba(16, 185, 129, 0.3)',
                              }}
                            />
                          )}
                        </Box>

                        <Box display="flex" alignItems="center" gap={1.2} mt={0.8} flexWrap="wrap">
                          {getStatusChip(u.status)}
                          {getPremiumChip(u)}

                          {u.sheetName || u.sheetTab ? (
                            <Box display="flex" alignItems="center" gap={0.5}>
                              <TableChartIcon sx={{ fontSize: 14, color: '#10b981' }} />
                              <Typography
                                variant="caption"
                                sx={{
                                  fontFamily: 'monospace',
                                  color: '#10b981',
                                  fontWeight: 700,
                                }}
                              >
                                {u.sheetName || u.sheetTab}
                              </Typography>
                            </Box>
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              Tab: <em>Pending</em>
                            </Typography>
                          )}

                          {u.createdAt && (
                            <Typography variant="caption" color="text.secondary">
                              Joined {new Date(u.createdAt).toLocaleDateString()}
                            </Typography>
                          )}
                        </Box>

                        {(u.isPremiumActive || u.premiumPlan || Number(u.premiumAmountPaid) > 0) && (
                          <Box display="flex" alignItems="center" gap={1.5} mt={0.6} flexWrap="wrap">
                            <Typography variant="caption" sx={{ color: 'premium.main', fontWeight: 700 }}>
                              Plan: {u.premiumPlan || 'Active'}
                            </Typography>
                            {u.premiumAmountPaid && (
                              <Typography variant="caption" sx={{ color: '#10b981', fontWeight: 700 }}>
                                Paid: ₹{Number(u.premiumAmountPaid).toLocaleString()} ({u.premiumPaymentMethod || 'UPI'})
                              </Typography>
                            )}
                            {u.premiumPaymentRef && (
                              <Typography variant="caption" color="text.secondary">
                                Ref: {u.premiumPaymentRef}
                              </Typography>
                            )}
                            {u.premiumExpiresAt && (
                              <Typography variant="caption" color="text.secondary">
                                Valid until: {new Date(u.premiumExpiresAt).toLocaleDateString()}
                              </Typography>
                            )}
                          </Box>
                        )}
                      </Box>
                    </Box>

                    <Box
                      display="flex"
                      alignItems="center"
                      gap={1}
                      width={{ xs: '100%', md: 'auto' }}
                      justifyContent={{ xs: 'flex-start', md: 'flex-end' }}
                      flexWrap="wrap"
                    >
                      {u.hasResetPending && (
                        <Button
                          size="small"
                          variant="contained"
                          color="warning"
                          disabled={actionLoading}
                          onClick={() => handleApproveReset(u.username)}
                          startIcon={<LockResetIcon />}
                          sx={{
                            fontWeight: 700,
                            textTransform: 'none',
                            borderRadius: 1.5,
                            fontSize: '0.8rem',
                            px: 1.5,
                          }}
                        >
                          Approve Reset
                        </Button>
                      )}

                      {u.status === 'PENDING' && (
                        <>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            disabled={actionLoading}
                            onClick={() => promptStatusChange(u.username, 'APPROVED')}
                            startIcon={<CheckCircleIcon />}
                            sx={{
                              fontWeight: 700,
                              textTransform: 'none',
                              borderRadius: 1.5,
                              fontSize: '0.8rem',
                              px: 1.8,
                            }}
                          >
                            Approve & Create Tab
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            disabled={actionLoading}
                            onClick={() => promptStatusChange(u.username, 'REJECTED')}
                            startIcon={<CancelIcon />}
                            sx={{
                              fontWeight: 700,
                              textTransform: 'none',
                              borderRadius: 1.5,
                              fontSize: '0.8rem',
                            }}
                          >
                            Reject
                          </Button>
                        </>
                      )}

                      {u.status === 'APPROVED' && (
                        <>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={actionLoading}
                            onClick={() => openSubscriptionModal(u, u.isPremiumActive ? 'EXTEND' : 'ACTIVATE')}
                            startIcon={<WorkspacePremiumIcon sx={{ color: 'premium.icon', fontSize: 16 }} />}
                            sx={{
                              borderColor: 'rgba(229, 193, 88, 0.5)',
                              color: 'premium.main',
                              fontWeight: 700,
                              textTransform: 'none',
                              borderRadius: 1.5,
                              fontSize: '0.78rem',
                              px: 1.4,
                              background: 'rgba(229, 193, 88, 0.08)',
                              '&:hover': {
                                borderColor: 'premium.icon',
                                background: 'rgba(229, 193, 88, 0.18)',
                              },
                            }}
                          >
                            {u.isPremiumActive ? 'Manage Premium' : 'Record Payment'}
                          </Button>

                          <Tooltip title="View Subscription Receipts">
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => openAuditModal(u)}
                              startIcon={<ReceiptLongIcon sx={{ color: 'premium.icon', fontSize: 15 }} />}
                              sx={{
                                borderColor: 'rgba(229, 193, 88, 0.35)',
                                color: 'premium.main',
                                fontWeight: 700,
                                textTransform: 'none',
                                borderRadius: 1.5,
                                fontSize: '0.78rem',
                                px: 1.2,
                                background: 'rgba(229, 193, 88, 0.04)',
                                '&:hover': {
                                  borderColor: 'premium.icon',
                                  background: 'rgba(229, 193, 88, 0.14)',
                                },
                              }}
                            >
                              Receipts
                            </Button>
                          </Tooltip>

                          {(() => {
                            const controlled = countControlled(u.featureControls);
                            return (
                              <Tooltip title="Reminder, balance summary, animations, login animation, audit history & editing and chat for this member">
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={() => setControlsUser(u)}
                                  startIcon={<TuneRoundedIcon sx={{ fontSize: 15 }} />}
                                  sx={{
                                    borderColor: controlled
                                      ? 'rgba(245, 158, 11, 0.55)'
                                      : `${theme.palette.primary.main}55`,
                                    color: controlled ? '#f59e0b' : theme.palette.primary.main,
                                    fontWeight: 700,
                                    textTransform: 'none',
                                    borderRadius: 1.5,
                                    fontSize: '0.78rem',
                                    px: 1.2,
                                    background: controlled
                                      ? 'rgba(245, 158, 11, 0.08)'
                                      : 'transparent',
                                  }}
                                >
                                  {controlled ? `Controls · ${controlled} off` : 'Controls'}
                                </Button>
                              </Tooltip>
                            );
                          })()}

                          {u.isPremiumActive && (
                            <Tooltip title="Revoke Premium Membership">
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                disabled={actionLoading}
                                onClick={() => openRevokeDialog(u)}
                                sx={{
                                  borderColor: 'rgba(239, 68, 68, 0.4)',
                                  color: '#ef4444',
                                  fontWeight: 700,
                                  textTransform: 'none',
                                  borderRadius: 1.5,
                                  fontSize: '0.78rem',
                                  px: 1.2,
                                  background: 'rgba(239, 68, 68, 0.05)',
                                  '&:hover': {
                                    borderColor: '#ef4444',
                                    background: 'rgba(239, 68, 68, 0.15)',
                                  },
                                }}
                              >
                                Revoke
                              </Button>
                            </Tooltip>
                          )}

                          {isCurrentAdmin ? (
                            <Chip
                              size="small"
                              label="Admin Active"
                              sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                            />
                          ) : (
                            <Button
                              size="small"
                              variant="outlined"
                              color="warning"
                              disabled={actionLoading}
                              onClick={() => promptStatusChange(u.username, 'DISABLED')}
                              startIcon={<BlockIcon />}
                              sx={{
                                fontWeight: 700,
                                textTransform: 'none',
                                borderRadius: 1.5,
                                fontSize: '0.8rem',
                              }}
                            >
                              Disable
                            </Button>
                          )}
                        </>
                      )}

                      {(u.status === 'DISABLED' || u.status === 'REJECTED') && (
                        <Button
                          size="small"
                          variant="contained"
                          color="primary"
                          disabled={actionLoading}
                          onClick={() => promptStatusChange(u.username, 'APPROVED')}
                          startIcon={<CheckCircleIcon />}
                          sx={{
                            fontWeight: 700,
                            textTransform: 'none',
                            borderRadius: 1.5,
                            fontSize: '0.8rem',
                            px: 1.8,
                          }}
                        >
                          Re-enable Access
                        </Button>
                      )}

                      {!isCurrentAdmin && (
                        <Tooltip title="Delete user permanently">
                          <IconButton
                            size="small"
                            color="error"
                            disabled={actionLoading}
                            onClick={() => promptDeleteUser(u.username)}
                            sx={{
                              borderRadius: 1.5,
                              border: `1px solid ${theme.palette.error.main}33`,
                              '&:hover': {
                                background: theme.palette.error.main + '22',
                              },
                            }}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </Box>
                </Paper>
              );
            })}
          </Box>
        )}
      </Box>
    </>
  );


  return (
    <>
      {inline ? (
        <Paper elevation={0} sx={containerSx}>
          {innerContent}
        </Paper>
      ) : (
        <Dialog
          open={open}
          TransitionComponent={Transition}
          keepMounted
          onClose={onClose}
          maxWidth="md"
          fullWidth
          PaperProps={{
            elevation: 0,
            sx: containerSx,
          }}
        >
          {innerContent}
        </Dialog>
      )}

      <Menu
        anchorEl={headerMenuAnchor}
        open={Boolean(headerMenuAnchor)}
        onClose={() => setHeaderMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          disabled={actionLoading}
          onClick={() => {
            setHeaderMenuAnchor(null);
            openSubscriptionModal(null, 'ACTIVATE');
          }}
        >
          <ListItemIcon><PaymentsIcon fontSize="small" sx={{ color: 'premium.icon' }} /></ListItemIcon>
          <ListItemText>Record a payment</ListItemText>
        </MenuItem>
        <MenuItem
          onClick={() => {
            setHeaderMenuAnchor(null);
            openAuditModal(null);
          }}
        >
          <ListItemIcon><ReceiptLongIcon fontSize="small" /></ListItemIcon>
          <ListItemText>All payment receipts</ListItemText>
        </MenuItem>
        <MenuItem
          disabled={loading || actionLoading}
          onClick={() => {
            setHeaderMenuAnchor(null);
            handleSetupSheets();
          }}
        >
          <ListItemIcon><TableChartIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Check sheet setup</ListItemText>
        </MenuItem>
      </Menu>

      {(() => {
        const mu = rowMenu.user;
        const closeRowMenu = () => setRowMenu({ anchor: null, user: null });
        const isSelf = mu && (mu.username === currentUser?.username || mu.role === 'ADMIN');
        const controlled = mu ? countControlled(mu.featureControls) : 0;
        return (
          <Menu
            anchorEl={rowMenu.anchor}
            open={Boolean(rowMenu.anchor && mu)}
            onClose={closeRowMenu}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            {mu?.status === 'APPROVED' && [
              <MenuItem
                key="receipts"
                onClick={() => {
                  closeRowMenu();
                  openAuditModal(mu);
                }}
              >
                <ListItemIcon><ReceiptLongIcon fontSize="small" /></ListItemIcon>
                <ListItemText>Payment receipts</ListItemText>
              </MenuItem>,
              <MenuItem
                key="controls"
                onClick={() => {
                  closeRowMenu();
                  setControlsUser(mu);
                }}
              >
                <ListItemIcon><TuneRoundedIcon fontSize="small" /></ListItemIcon>
                <ListItemText>{controlled ? `Member controls (${controlled} off)` : 'Member controls'}</ListItemText>
              </MenuItem>,
              mu.isPremiumActive && (
                <MenuItem
                  key="revoke"
                  onClick={() => {
                    closeRowMenu();
                    openRevokeDialog(mu);
                  }}
                  sx={{ color: 'error.main' }}
                >
                  <ListItemIcon><RemoveCircleOutlineIcon fontSize="small" color="error" /></ListItemIcon>
                  <ListItemText>Remove premium</ListItemText>
                </MenuItem>
              ),
              !isSelf && (
                <MenuItem
                  key="disable"
                  onClick={() => {
                    closeRowMenu();
                    promptStatusChange(mu.username, 'DISABLED');
                  }}
                  sx={{ color: 'warning.main' }}
                >
                  <ListItemIcon><BlockIcon fontSize="small" color="warning" /></ListItemIcon>
                  <ListItemText>Disable account</ListItemText>
                </MenuItem>
              ),
            ]}
            {mu?.status === 'APPROVED' && !isSelf && <Divider />}
            {mu && !isSelf && (
              <MenuItem
                onClick={() => {
                  closeRowMenu();
                  promptDeleteUser(mu.username);
                }}
                sx={{ color: 'error.main' }}
              >
                <ListItemIcon><DeleteOutlineIcon fontSize="small" color="error" /></ListItemIcon>
                <ListItemText>Delete member</ListItemText>
              </MenuItem>
            )}
          </Menu>
        );
      })()}

      <Dialog
        open={subscriptionModal.open}
        onClose={() => {
          if (!actionLoading) {
            setSubscriptionError('');
            setSubscriptionModal(INITIAL_SUBSCRIPTION_STATE);
          }
        }}
        maxWidth="sm"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 3,
            p: isMobile ? 0 : 1,
            pt: isMobile ? 'env(safe-area-inset-top, 0px)' : 1,
            background:
              theme.palette.mode === 'dark'
                ? 'rgba(24, 24, 28, 0.98)'
                : 'rgba(255, 255, 255, 0.98)',
            border: isMobile ? 'none' : '1px solid rgba(229, 193, 88, 0.4)',
            boxShadow: isMobile ? 'none' : '0 20px 50px rgba(0, 0, 0, 0.8)',
          },
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: 800,
            fontSize: { xs: '1.05rem', sm: '1.2rem' },
            pb: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            ...(isMobile && { borderBottom: `1px solid ${theme.palette.divider}`, py: 1.5, px: 2 }),
          }}
        >
          <PaymentsIcon sx={{ color: 'premium.icon' }} />
          <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
            {isMobile
              ? subscriptionModal.action === 'EXTEND'
                ? 'Renew premium'
                : 'Make premium'
              : subscriptionModal.action === 'EXTEND'
              ? 'Renew Subscription & Record Payment'
              : 'Record Subscription Payment & Activate'}
          </Box>
          {isMobile && (
            <IconButton
              aria-label="Close"
              disabled={actionLoading}
              onClick={() => {
                setSubscriptionError('');
                setSubscriptionModal(INITIAL_SUBSCRIPTION_STATE);
              }}
              sx={{ width: 40, height: 40, mr: -1 }}
            >
              <CloseIcon />
            </IconButton>
          )}
        </DialogTitle>

        <DialogContent sx={isMobile ? { px: 2, pt: '16px !important' } : undefined}>
          {subscriptionError && (
            <Alert
              severity="error"
              variant="filled"
              onClose={() => setSubscriptionError('')}
              sx={{
                mb: 2.5,
                borderRadius: 2,
                fontWeight: 600,
                fontSize: '0.85rem',
                backgroundColor: '#ef4444',
                color: '#ffffff',
                boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)',
              }}
            >
              {subscriptionError}
            </Alert>
          )}

          <Box mb={2.5}>
            {subscriptionModal.user ? (
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  background: 'rgba(229, 193, 88, 0.08)',
                  border: '1px solid rgba(229, 193, 88, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" color="text.secondary">
                    {isMobile ? 'Member' : 'Member Receiving Subscription:'}
                  </Typography>
                  <Typography variant="subtitle2" fontWeight="800" sx={{ color: 'premium.main', overflowWrap: 'anywhere' }}>
                    {subscriptionModal.user?.fullName || subscriptionModal.user?.username} (@{subscriptionModal.user?.username})
                  </Typography>
                </Box>
                <Chip
                  size="small"
                  label={subscriptionModal.user.membershipStatus || 'STANDARD'}
                  sx={{
                    fontWeight: 700,
                    height: 22,
                    fontSize: '0.7rem',
                    backgroundColor: 'rgba(229, 193, 88, 0.15)',
                    color: 'premium.main',
                  }}
                />
              </Box>
            ) : (
              <FormControl fullWidth size="small">
                <InputLabel id="select-subscriber-label">Select Subscriber Member</InputLabel>
                <Select
                  labelId="select-subscriber-label"
                  label="Select Subscriber Member"
                  value={subscriptionModal.selectedUsername}
                  onChange={(e) => handleSubscriberUserChange(e.target.value)}
                >
                  {members
                    .filter((u) => u.status === 'APPROVED')
                    .map((usr) => (
                      <MenuItem key={usr.username} value={usr.username}>
                        {usr.fullName || usr.username} (@{usr.username}) — {usr.membershipStatus || 'STANDARD'}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            )}
          </Box>

          <Stack spacing={2.5}>
            <Box>
              <Typography variant="caption" color="text.secondary" fontWeight={800} sx={{ display: 'block', mb: 1 }}>
                {isMobile ? 'HOW LONG?' : 'SELECT SUBSCRIPTION DURATION'}
              </Typography>
              <Box display="grid" gridTemplateColumns={{ xs: 'repeat(3, 1fr)' }} gap={1}>
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const isSel = subscriptionModal.selectedPlanId === plan.id;
                  return (
                    <Paper
                      key={plan.id}
                      elevation={0}
                      onClick={() => handleSelectPlan(plan)}
                      sx={{
                        p: 1.4,
                        borderRadius: 2,
                        cursor: 'pointer',
                        textAlign: 'center',
                        border: isSel
                          ? '2px solid #E5C158'
                          : `1px solid ${theme.palette.divider}`,
                        background: isSel
                          ? 'rgba(229, 193, 88, 0.14)'
                          : theme.palette.mode === 'dark'
                          ? 'rgba(255, 255, 255, 0.03)'
                          : 'rgba(0, 0, 0, 0.02)',
                        transition: 'all 0.2s ease',
                        '&:hover': {
                          borderColor: 'premium.icon',
                          background: 'rgba(229, 193, 88, 0.08)',
                        },
                      }}
                    >
                      <Typography
                        variant="subtitle2"
                        fontWeight={isSel ? 800 : 700}
                        sx={{ color: isSel ? 'premium.main' : 'text.primary', fontSize: '0.85rem' }}
                      >
                        {plan.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        fontWeight={600}
                        sx={{ display: 'block', mt: 0.3, fontSize: '0.72rem' }}
                      >
                        {isMobile ? plan.period : `${plan.period} (${plan.days}d)`}
                      </Typography>
                    </Paper>
                  );
                })}
              </Box>
            </Box>

            <Box display="grid" gridTemplateColumns={{ xs: '1fr', sm: '1fr 1fr' }} gap={2}>
              <TextField
                type="number"
                inputProps={{ inputMode: 'decimal', min: 0 }}
                label="Amount (₹)"
                placeholder="Enter amount decided by admin"
                value={subscriptionModal.amountPaid}
                onChange={(e) => setSubscriptionModal((prev) => ({ ...prev, amountPaid: e.target.value }))}
                fullWidth
                size="small"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <CurrencyRupeeIcon fontSize="small" sx={{ color: '#10b981' }} />
                    </InputAdornment>
                  ),
                }}
                helperText={isMobile ? undefined : 'Subscription amount decided by Admin'}
              />

              <FormControl fullWidth size="small">
                <InputLabel id="payment-method-label">Payment Method</InputLabel>
                <Select
                  labelId="payment-method-label"
                  label="Payment Method"
                  value={subscriptionModal.paymentMethod}
                  onChange={(e) => setSubscriptionModal((prev) => ({ ...prev, paymentMethod: e.target.value }))}
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <MenuItem key={pm} value={pm}>
                      {pm}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <Box>
            {isMobile && (
              <Button
                fullWidth
                onClick={() => setShowMoreSubFields((v) => !v)}
                endIcon={
                  <ExpandMoreIcon
                    sx={{
                      transform: showMoreSubFields ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s ease',
                    }}
                  />
                }
                sx={{
                  justifyContent: 'space-between',
                  textTransform: 'none',
                  textAlign: 'left',
                  borderRadius: 2,
                  px: 1.5,
                  py: 1,
                  color: 'text.primary',
                  border: `1px dashed ${theme.palette.divider}`,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.85rem' }}>
                    {showMoreSubFields ? 'Hide extra details' : 'Dates, reference & notes'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {subscriptionModal.activationDate && subscriptionModal.expiryDate
                      ? `${new Date(subscriptionModal.activationDate + 'T00:00:00').toLocaleDateString()} → ${new Date(
                          subscriptionModal.expiryDate + 'T00:00:00'
                        ).toLocaleDateString()}`
                      : 'Optional'}
                  </Typography>
                </Box>
              </Button>
            )}
            <Collapse in={!isMobile || showMoreSubFields}>
            <Stack spacing={2.5} sx={{ pt: isMobile ? 2 : 0 }}>
            <Box display="grid" gridTemplateColumns={{ xs: '1fr', sm: '1fr 1fr' }} gap={2}>
              <TextField
                label="Payment Reference / UTR / Txn ID"
                placeholder="e.g. UPI Ref 402819830211, Cheque #, Receipt #"
                value={subscriptionModal.paymentReference}
                onChange={(e) => setSubscriptionModal((prev) => ({ ...prev, paymentReference: e.target.value }))}
                fullWidth
                size="small"
                helperText="Transaction verification identifier"
              />

              <FormControl fullWidth size="small">
                <InputLabel id="payment-status-label">Payment Status</InputLabel>
                <Select
                  labelId="payment-status-label"
                  label="Payment Status"
                  value={subscriptionModal.paymentStatus}
                  onChange={(e) => setSubscriptionModal((prev) => ({ ...prev, paymentStatus: e.target.value }))}
                >
                  <MenuItem value="PAID">PAID (Confirmed)</MenuItem>
                  <MenuItem value="PENDING">PENDING (Verification)</MenuItem>
                  <MenuItem value="COMPLIMENTARY">COMPLIMENTARY (Waiver / Promo)</MenuItem>
                </Select>
              </FormControl>
            </Box>

            <Box display="grid" gridTemplateColumns={{ xs: '1fr', sm: '1fr 1fr' }} gap={2}>
              <TextField
                type="date"
                label="Activation Date"
                value={subscriptionModal.activationDate}
                onChange={(e) => handleActivationDateChange(e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
                helperText="Membership start date"
              />

              <TextField
                type="date"
                label="Expiry Date"
                value={subscriptionModal.expiryDate}
                onChange={(e) => setSubscriptionModal((prev) => ({ ...prev, expiryDate: e.target.value }))}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
                helperText={
                  subscriptionModal.action === 'EXTEND' && subscriptionModal.user?.premiumExpiresAt
                    ? 'Extended from current expiry date'
                    : 'Automatic expiration date'
                }
              />
            </Box>

            <TextField
              label="Billing Remarks / Receipt Notes"
              placeholder="e.g. Paid via GPay. Verified with bank statement. Monthly VIP plan."
              value={subscriptionModal.notes}
              onChange={(e) => setSubscriptionModal((prev) => ({ ...prev, notes: e.target.value }))}
              fullWidth
              size="small"
              multiline
              rows={2}
            />
            </Stack>
            </Collapse>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            pt: { xs: 1.5, sm: 1 },
            pb: { xs: 'max(env(safe-area-inset-bottom, 0px), 12px)', sm: 2.5 },
            gap: 1,
            ...(isMobile && { borderTop: `1px solid ${theme.palette.divider}` }),
          }}
        >
            <Button
              variant="outlined"
              disabled={actionLoading}
              onClick={() => {
                setSubscriptionError('');
                setSubscriptionModal(INITIAL_SUBSCRIPTION_STATE);
              }}
              sx={{ borderRadius: 1.5, textTransform: 'none', minHeight: { xs: 44, sm: 'auto' }, flex: { xs: 1, sm: 'none' } }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={actionLoading}
              onClick={handleSaveSubscription}
              startIcon={actionLoading ? <CircularProgress size={16} color="inherit" /> : <PaymentsIcon sx={{ color: '#1a1500' }} />}
              sx={{
                background: 'linear-gradient(135deg, #F5D77F 0%, #E5C158 50%, #C8961D 100%)',
                color: '#1a1500',
                fontWeight: 800,
                borderRadius: 1.5,
                textTransform: 'none',
                px: 2.5,
                minHeight: { xs: 44, sm: 'auto' },
                flex: { xs: 2, sm: 'none' },
                '&:hover': {
                  background: 'linear-gradient(135deg, #FFF0B3 0%, #F5D77F 50%, #D4AF37 100%)',
                },
              }}
            >
              {actionLoading
                ? 'Saving...'
                : isMobile
                ? 'Save'
                : subscriptionModal.action === 'EXTEND'
                ? 'Record Renewal & Extend'
                : 'Confirm & Record Payment'}
            </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={revokeDialog.open}
        onClose={() => !actionLoading && setRevokeDialog({ open: false, user: null, notes: '' })}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            ...compactDialogPaperSx,
            borderRadius: 2.5,
            p: { xs: 0.5, sm: 1.5 },
            background:
              theme.palette.mode === 'dark'
                ? 'rgba(25, 25, 30, 0.98)'
                : 'rgba(255, 255, 255, 0.98)',
            border: `1px solid ${theme.palette.error.main}44`,
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, fontSize: '1.15rem', pb: 1, color: theme.palette.error.main }}>
          {isMobile ? 'Remove premium?' : 'Revoke Premium Membership?'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {isMobile ? (
              <>
                <strong style={{ color: theme.palette.text.primary }}>@{revokeDialog.user?.username}</strong> goes
                back to the standard plan and is signed out of the app.
              </>
            ) : (
              <>
                Are you sure you want to immediately revoke Premium privileges for{' '}
                <strong style={{ color: theme.palette.text.primary }}>@{revokeDialog.user?.username}</strong>?
                The user will lose all fintech analytics, gold highlights, and the Crown header icon immediately.
              </>
            )}
          </Typography>

          <TextField
            label="Revocation Reason / Notes"
            placeholder="Reason for revoking subscription..."
            value={revokeDialog.notes}
            onChange={(e) => setRevokeDialog((prev) => ({ ...prev, notes: e.target.value }))}
            fullWidth
            size="small"
            multiline
            rows={2}
            sx={{ mb: 2.5 }}
          />

          <Box display="flex" justifyContent="flex-end" gap={1.5}>
            <Button
              variant="outlined"
              disabled={actionLoading}
              onClick={() => setRevokeDialog({ open: false, user: null, notes: '' })}
              sx={{ borderRadius: 1.5, textTransform: 'none', flex: { xs: 1, sm: 'none' }, minHeight: { xs: 44, sm: 'auto' } }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              disabled={actionLoading}
              onClick={handleConfirmRevoke}
              sx={{ borderRadius: 1.5, fontWeight: 800, textTransform: 'none', flex: { xs: 1, sm: 'none' }, minHeight: { xs: 44, sm: 'auto' } }}
            >
              {actionLoading ? <CircularProgress size={20} color="inherit" /> : isMobile ? 'Remove' : 'Confirm Revoke'}
            </Button>
          </Box>
        </DialogContent>
      </Dialog>

      <Dialog
        open={auditModal.open}
        onClose={() => setAuditModal({ open: false, user: null, audits: [], loading: false, search: '' })}
        maxWidth="lg"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 3,
            p: isMobile ? 0 : 1,
            pt: isMobile ? 'env(safe-area-inset-top, 0px)' : 1,
            background:
              theme.palette.mode === 'dark'
                ? 'rgba(20, 20, 24, 0.98)'
                : 'rgba(255, 255, 255, 0.98)',
            border: isMobile ? 'none' : '1px solid rgba(229, 193, 88, 0.3)',
            maxHeight: isMobile ? '100%' : '88vh',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${theme.palette.divider}`,
            pb: 1.5,
            gap: 1,
            ...(isMobile && { px: 2, py: 1.5 }),
          }}
        >
          <Box display="flex" alignItems="center" gap={1.2} sx={{ minWidth: 0 }}>
            <ReceiptLongIcon sx={{ color: 'premium.icon', flexShrink: 0 }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="h6"
                fontWeight="800"
                noWrap={isMobile}
                sx={{ fontSize: { xs: '1.05rem', sm: '1.25rem' } }}
              >
                {isMobile
                  ? auditModal.user
                    ? `Receipts · @${auditModal.user.username}`
                    : 'Payment receipts'
                  : auditModal.user
                  ? `Subscription Payment Receipts: @${auditModal.user.username}`
                  : 'Subscription Payments & Audit Ledger'}
              </Typography>
              {!isMobile && (
                <Typography variant="caption" color="text.secondary">
                  Official chronological financial receipts and audit ledger for member subscriptions
                </Typography>
              )}
            </Box>
          </Box>
          <IconButton
            aria-label="Close"
            size={isMobile ? 'medium' : 'small'}
            onClick={() => setAuditModal({ open: false, user: null, audits: [], loading: false, search: '' })}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent
          sx={{
            p: { xs: 1.5, sm: 2.5 },
            pb: { xs: 'max(env(safe-area-inset-bottom, 0px), 16px)', sm: 2.5 },
            overflowY: 'auto',
          }}
        >
          {auditModal.loading ? (
            <Box textAlign="center" py={6}>
              <CircularProgress size={36} sx={{ color: 'premium.icon' }} />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Loading subscription ledger records...
              </Typography>
            </Box>
          ) : auditModal.audits.length === 0 ? (
            <Box textAlign="center" py={6}>
              <ReceiptLongIcon sx={{ fontSize: 48, color: 'text.secondary', opacity: 0.4, mb: 1 }} />
              <Typography variant="subtitle1" fontWeight="700">
                No subscription payment receipts recorded yet
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Receipts will automatically be recorded here whenever a subscription payment is entered or modified.
              </Typography>
            </Box>
          ) : (
            <Box>
              <Box
                display="grid"
                gridTemplateColumns={{ xs: '1fr 1fr', sm: 'repeat(2, max-content)' }}
                gap={{ xs: 1.25, sm: 2 }}
                mb={{ xs: 2, sm: 2.5 }}
                sx={{
                  [theme.breakpoints.down('sm')]: {
                    '& > .MuiPaper-root': { px: 1.25, py: 1, gap: 1, minWidth: 0 },
                    '& .MuiTypography-caption': { fontSize: '0.64rem', lineHeight: 1.2, display: 'block' },
                    '& .MuiTypography-h6': { fontSize: '1.05rem' },
                  },
                }}
              >
                <Paper
                  elevation={0}
                  sx={{
                    px: 2,
                    py: 1.2,
                    borderRadius: 2,
                    background: 'rgba(229, 193, 88, 0.1)',
                    border: '1px solid rgba(229, 193, 88, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <CurrencyRupeeIcon sx={{ color: 'premium.main' }} />
                  <Box>
                    <Typography variant="caption" sx={{ color: 'premium.main', fontWeight: 700 }}>
                      {isMobile ? 'TOTAL RECEIVED' : 'TOTAL REVENUE RECORDED'}
                    </Typography>
                    <Typography variant="h6" fontWeight="900" sx={{ color: 'premium.main' }}>
                      ₹
                      {auditModal.audits
                        .reduce((acc, a) => acc + (Number(a.amountPaid) || 0), 0)
                        .toLocaleString()}
                    </Typography>
                  </Box>
                </Paper>

                <Paper
                  elevation={0}
                  sx={{
                    px: 2,
                    py: 1.2,
                    borderRadius: 2,
                    background: theme.palette.custom?.cardGradient,
                    border: `1px solid ${theme.palette.divider}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <ReceiptLongIcon sx={{ color: theme.palette.primary.main }} />
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      {isMobile ? 'RECEIPTS' : 'TOTAL RECEIPTS LOGGED'}
                    </Typography>
                    <Typography variant="h6" fontWeight="800">
                      {auditModal.audits.length}
                    </Typography>
                  </Box>
                </Paper>
              </Box>

              {isMobile ? (
                <Box display="flex" flexDirection="column" gap={1}>
                  {auditModal.audits.map((a, idx) => {
                    const actColor =
                      a.action === 'ACTIVATE'
                        ? '#10b981'
                        : a.action === 'EXTEND'
                        ? '#3b82f6'
                        : a.action === 'EXPIRE'
                        ? '#f59e0b'
                        : '#ef4444';
                    const amt = Number(a.amountPaid || 0);
                    return (
                      <Paper
                        key={a.auditId || idx}
                        elevation={0}
                        sx={{
                          p: 1.5,
                          borderRadius: 2,
                          border: `1px solid ${theme.palette.divider}`,
                          background:
                            theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.015)',
                        }}
                      >
                        <Box display="flex" alignItems="center" justifyContent="space-between" gap={1}>
                          <Box display="flex" alignItems="center" gap={0.75} sx={{ minWidth: 0 }}>
                            <Chip
                              size="small"
                              label={a.action || 'PAYMENT'}
                              sx={{
                                height: 20,
                                fontSize: '0.64rem',
                                fontWeight: 800,
                                backgroundColor: `${actColor}22`,
                                color: actColor,
                                border: `1px solid ${actColor}44`,
                                flexShrink: 0,
                              }}
                            />
                            <Typography noWrap sx={{ fontWeight: 700, fontSize: '0.85rem' }}>
                              @{a.username}
                            </Typography>
                          </Box>
                          <Typography
                            sx={{
                              fontWeight: 800,
                              fontSize: '0.95rem',
                              color: amt > 0 ? '#10b981' : 'text.secondary',
                              flexShrink: 0,
                            }}
                          >
                            {amt > 0 ? `+₹${amt.toLocaleString()}` : '₹0'}
                          </Typography>
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                          {[
                            a.timestamp ? new Date(a.timestamp).toLocaleDateString() : null,
                            a.planName,
                            a.paymentMethod,
                            a.expiryDate ? `until ${new Date(a.expiryDate).toLocaleDateString()}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Typography>
                        {a.paymentReference && (
                          <Typography
                            variant="caption"
                            sx={{ display: 'block', fontFamily: 'monospace', opacity: 0.8, overflowWrap: 'anywhere' }}
                          >
                            Ref: {a.paymentReference}
                          </Typography>
                        )}
                        {a.notes && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                            {a.notes}
                          </Typography>
                        )}
                      </Paper>
                    );
                  })}
                </Box>
              ) : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>Date & Time</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Action</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Member</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Plan Duration</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Amount Paid</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Payment Mode & Ref</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Validity Window</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Admin</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Billing Notes</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {auditModal.audits.map((a, idx) => {
                      const actColor =
                        a.action === 'ACTIVATE'
                          ? '#10b981'
                          : a.action === 'EXTEND'
                          ? '#3b82f6'
                          : a.action === 'EXPIRE'
                          ? '#f59e0b'
                          : '#ef4444';

                      const amt = Number(a.amountPaid || 0);

                      return (
                        <TableRow key={a.auditId || idx} hover>
                          <TableCell sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            {a.timestamp ? new Date(a.timestamp).toLocaleString() : 'N/A'}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={a.action || 'PAYMENT'}
                              sx={{
                                height: 20,
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                backgroundColor: `${actColor}22`,
                                color: actColor,
                                border: `1px solid ${actColor}44`,
                              }}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                            @{a.username}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            {a.planName ? (
                              <Chip
                                size="small"
                                label={a.planName}
                                sx={{
                                  height: 20,
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  backgroundColor: 'rgba(229, 193, 88, 0.12)',
                                  color: 'premium.main',
                                }}
                              />
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell sx={{ fontWeight: 800, fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                            {amt > 0 ? (
                              <span style={{ color: '#10b981' }}>+₹{amt.toLocaleString()}</span>
                            ) : (
                              <span style={{ color: theme.palette.text.secondary }}>₹0</span>
                            )}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                            {a.paymentMethod || a.paymentReference ? (
                              <Box>
                                <Typography variant="caption" fontWeight={700}>
                                  {a.paymentMethod || 'Manual'}
                                </Typography>
                                {a.paymentReference && (
                                  <Typography
                                    variant="caption"
                                    sx={{ display: 'block', fontFamily: 'monospace', opacity: 0.8 }}
                                  >
                                    {a.paymentReference}
                                  </Typography>
                                )}
                              </Box>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                            {a.expiryDate ? new Date(a.expiryDate).toLocaleDateString() : 'N/A'}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            <span style={{ color: theme.palette.text.secondary }}>
                              @{a.adminUsername || a.adminId || 'admin'}
                            </span>
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.75rem', color: 'text.secondary', minWidth: 140 }}>
                            {a.notes || '—'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Box>
              )}
            </Box>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmDialog.open}
        onClose={() =>
          !actionLoading &&
          setConfirmDialog({ open: false, title: '', message: '', action: null })
        }
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            ...compactDialogPaperSx,
            borderRadius: 2.5,
            p: { xs: 0.5, sm: 1.5 },
            background:
              theme.palette.mode === 'dark'
                ? 'rgba(25, 25, 30, 0.98)'
                : 'rgba(255, 255, 255, 0.98)',
            border: `1px solid ${theme.palette.divider}`,
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, fontSize: '1.15rem', pb: 1 }}>
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: confirmDialog.controls ? 2 : 3 }}>
            {confirmDialog.message}
          </Typography>

          {confirmDialog.controls && (
            <Box sx={{ mb: 2.5 }}>
              <Typography sx={{ fontWeight: 800, fontSize: '0.9rem', mb: 0.25 }}>
                Which features do you control?
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
                Leave “Member decides” to let them choose in their Settings. Audit history &
                editing stays hidden unless you allow it. You can change this later from Controls.
              </Typography>
              <FeatureControlsFields
                controls={confirmDialog.controls}
                disabled={actionLoading}
                onChange={(next) => setConfirmDialog((prev) => ({ ...prev, controls: next }))}
              />
            </Box>
          )}

          <Box display="flex" justifyContent="flex-end" gap={1.5}>
            <Button
              variant="outlined"
              disabled={actionLoading}
              onClick={() =>
                setConfirmDialog({
                  open: false,
                  title: '',
                  message: '',
                  action: null,
                })
              }
              sx={{ borderRadius: 1.5, textTransform: 'none', flex: { xs: 1, sm: 'none' }, minHeight: { xs: 44, sm: 'auto' } }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={actionLoading}
              onClick={() => confirmDialog.action?.(confirmDialog)}
              sx={{ borderRadius: 1.5, fontWeight: 700, textTransform: 'none', flex: { xs: 1, sm: 'none' }, minHeight: { xs: 44, sm: 'auto' } }}
            >
              {actionLoading ? <CircularProgress size={20} color="inherit" /> : confirmDialog.confirmLabel || 'Confirm'}
            </Button>
          </Box>
        </DialogContent>
      </Dialog>

      {controlsUser && (
        <FeatureControlsDialog
          user={controlsUser}
          onClose={() => setControlsUser(null)}
          onSaved={(featureControls) => {
            setUsers((prev) =>
              prev.map((x) =>
                x.username === controlsUser.username ? { ...x, featureControls } : x
              )
            );
            setControlsUser(null);
          }}
        />
      )}
    </>
  );
}
