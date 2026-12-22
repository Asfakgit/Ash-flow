import axios from "axios";

export const DEFAULT_SHEETS_API_URL =
  "https://script.google.com/macros/s/AKfycbwAwuAIP1K_57QKSBI-adLcbdcyW9q4xmIuRtelEfkOujTHRRcjdQmAlCIuGGBN5WJB/exec";

export const SHEETS_API_URL =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SHEETS_API_URL) ||
  (typeof globalThis !== "undefined" && globalThis.process?.env?.VITE_SHEETS_API_URL) ||
  DEFAULT_SHEETS_API_URL;

const normalizeResponseData = (data) => {
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return data;
    }
  }
  return data;
};

export const sendSheetPost = async (payload, timeoutMs = 15000) => {
  const activeUrl = SHEETS_API_URL || DEFAULT_SHEETS_API_URL;
  if (!activeUrl) {
    throw new Error("No Google Sheets API URL configured");
  }

  const jsonString = JSON.stringify(payload);

  if (typeof fetch === "function") {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const response = await fetch(activeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: jsonString,
        redirect: "follow",
        signal: controller ? controller.signal : undefined,
      });

      if (timeoutId) clearTimeout(timeoutId);

      const rawText = await response.text();
      const data = normalizeResponseData(rawText);

      return {
        status: response.status,
        data,
      };
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      throw err;
    }
  }

  return axios.post(activeUrl, jsonString, {
    headers: { "Content-Type": "text/plain" },
    transformResponse: (raw) => normalizeResponseData(raw),
    timeout: timeoutMs,
  });
};

export const sendSheetGet = async (url, timeoutMs = 15000) => {
  const activeUrl = url || SHEETS_API_URL || DEFAULT_SHEETS_API_URL;
  if (!activeUrl) {
    throw new Error("No URL provided");
  }

  if (typeof fetch === "function") {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const response = await fetch(activeUrl, {
        method: "GET",
        redirect: "follow",
        signal: controller ? controller.signal : undefined,
      });

      if (timeoutId) clearTimeout(timeoutId);

      const rawText = await response.text();
      const data = normalizeResponseData(rawText);

      return {
        status: response.status,
        data,
      };
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      throw err;
    }
  }

  return axios.get(activeUrl, {
    transformResponse: (raw) => normalizeResponseData(raw),
    timeout: timeoutMs,
  });
};


// AUTH & SESSION MANAGEMENT
const AUTH_TOKEN_KEY = "money_app_auth_token";
const AUTH_USER_KEY = "money_app_auth_user";

export const getAuthToken = () => {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
};

export const setAuthToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch (err) {
    console.error("Failed to set auth token:", err);
  }
};

export const getAuthUser = () => {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setAuthUser = (user) => {
  try {
    if (user) {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
      rememberLoginAnimation(user);
    } else {
      localStorage.removeItem(AUTH_USER_KEY);
    }
  } catch (err) {
    console.error("Failed to set auth user:", err);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("feature_controls_updated"));
  }
};

// Settings the admin has taken over for this member. "user" = member decides.
// historyAndEdit (audit history + editing transactions), chat and loginAnimation are admin-only switches that stay "off" until granted.
// ashmaal: "off" stops the member's Ash Maal connection key working and hides its Settings panel.
export const DEFAULT_FEATURE_CONTROLS = {
  reminder: "user",
  balanceSummary: "user",
  animations: "user",
  loginAnimation: "off",
  historyAndEdit: "off",
  chat: "off",
  ashmaal: "user",
};
const ON_OFF_CONTROLS = ["loginAnimation", "historyAndEdit", "chat"];

// How many features are switched off for this member.
export const countControlled = (controls) =>
  // Features switched off for the member (shown orange in Controls). A missing value counts
  // as its default, so a feature that is hidden by default is counted until it is allowed.
  Object.keys(DEFAULT_FEATURE_CONTROLS).filter(
    (k) => (controls?.[k] || DEFAULT_FEATURE_CONTROLS[k]) === "off"
  ).length;

export const getFeatureControls = (user = getAuthUser()) => {
  if (user?.role === "ADMIN") {
    // Admins are never restricted.
    return { ...DEFAULT_FEATURE_CONTROLS, loginAnimation: "on", historyAndEdit: "on" };
  }
  const merged = { ...DEFAULT_FEATURE_CONTROLS, ...(user?.featureControls || {}) };
  ON_OFF_CONTROLS.forEach((k) => {
    if (merged[k] !== "on") merged[k] = "off";
  });
  return merged;
};

// The sign-in page shows before anyone has signed in, so it can't ask who's there. This device
// remembers whether its last member has the login animation: only then does the page play it.
// The name keeps clear of the words clearAuthSession() looks for, so it outlasts signing out.
const LOGIN_ANIMATION_KEY = "ashflow_login_animation";

const rememberLoginAnimation = (user) => {
  try {
    if (getFeatureControls(user).loginAnimation === "on") localStorage.setItem(LOGIN_ANIMATION_KEY, "on");
    else localStorage.removeItem(LOGIN_ANIMATION_KEY);
  } catch {
    // storage blocked: the plain sign-in page shows
  }
};

// For the sign-in page.
export const showsLoginAnimation = () => {
  try {
    return localStorage.getItem(LOGIN_ANIMATION_KEY) === "on";
  } catch {
    return false;
  }
};

// For the short intro right after signing in. A member who switched animations off themselves doesn't get it.
export const showsWelcomeIntro = () => {
  const controls = getFeatureControls();
  if (controls.loginAnimation !== "on") return false;
  try {
    return controls.animations !== "user" || localStorage.getItem("app_animations") !== "off";
  } catch {
    return true;
  }
};

export const adminSetFeatureControls = async (targetUsername, controls) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");
  const res = await sendSheetPost({
    action: "admin_set_feature_controls",
    token,
    targetUsername: String(targetUsername || "").trim().toLowerCase(),
    controls,
  });
  if (!res.data || res.data.success === false) {
    throw new Error(res.data?.message || "Could not save the member's controls.");
  }
  // A server from before this switch existed saves the rest and leaves it out.
  if (controls?.loginAnimation === "on" && res.data.featureControls && !res.data.featureControls.loginAnimation) {
    throw new Error("Login animation wasn't saved: Ash Flow's server needs the latest Code.gs, deployed as a new version.");
  }
  if (controls?.ashmaal === "off" && res.data.featureControls && !res.data.featureControls.ashmaal) {
    throw new Error("Ash Maal connection wasn't saved: Ash Flow's server needs the latest Code.gs, deployed as a new version.");
  }
  return res.data.featureControls;
};

export const isUserAuthenticated = () => {
  const token = getAuthToken();
  const user = getAuthUser();
  const isAuth = localStorage.getItem("isAuthenticated") === "true";
  return Boolean(token && user && isAuth);
};

export const clearAuthSession = () => {
  const leaving = getAuthUser();
  if (leaving) rememberLoginAnimation(leaving);
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith("money_app_") ||
          key === "isAuthenticated" ||
          key.includes("token") ||
          key.includes("user") ||
          key.includes("google") ||
          key.includes("auth"))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));

    // Explicitly guarantee primary session keys are deleted
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("app_avatar_img");

    sessionStorage.clear();
  } catch (err) {
    console.error("Failed to clear auth session:", err);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("feature_controls_updated"));
  }
};

export const broadcastForceLogout = (username, reason = "MEMBERSHIP_UPDATE") => {
  if (!username) return;
  const cleanTarget = String(username).toLowerCase().trim();

  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("ashflow_auth_channel");
      channel.postMessage({
        type: "FORCE_LOGOUT",
        username: cleanTarget,
        reason,
        timestamp: Date.now(),
      });
      channel.close();
    }
  } catch (err) {
    console.warn("BroadcastChannel error:", err);
  }

  try {
    localStorage.setItem(
      "ashflow_force_logout",
      JSON.stringify({
        username: cleanTarget,
        reason,
        timestamp: Date.now(),
      })
    );
  } catch (err) {
    console.warn("Storage sync error:", err);
  }

  try {
    window.dispatchEvent(
      new CustomEvent("auth_force_logout", {
        detail: { username: cleanTarget, reason },
      })
    );
  } catch (err) {
    console.warn("CustomEvent error:", err);
  }

  // 4. If current session in this window matches target username, execute immediate signout
  const curr = getAuthUser();
  if (curr && String(curr.username || "").toLowerCase().trim() === cleanTarget) {
    clearAuthSession();
    try {
      sessionStorage.setItem("ashflow_logout_notice", reason);
    } catch {
      // Ignore
    }
    window.location.reload();
  }
};

export const logoutUser = async () => {
  const token = getAuthToken();
  // This device stops getting the daily reminder once signed out.
  let pushToken = "";
  try {
    pushToken = localStorage.getItem("ashflow_push_token") || "";
  } catch {
    pushToken = "";
  }
  clearAuthSession();

  if (token) {
    try {
      await sendSheetPost({ action: "logout", token, ...(pushToken ? { pushToken } : {}) }, 4000).catch(() => {});
    } catch {
      // Non-blocking: local session is wiped regardless
    }
  }
};

const postRequest = (payload) => {
  const token = getAuthToken();
  const dataToSend = {
    ...payload,
    ...(token ? { token } : {}),
  };

  return sendSheetPost(dataToSend).then((response) => {
      if (response.data?.success === false) {
        throw new Error(response.data.message || "Google Sheets request failed");
      }
      return response;
    });
};

// DATA HELPERS (Array & Object Support)
export const getRowVal = (row, idx, prop, defaultVal = "") => {
  if (!row) return defaultVal;
  let val =
    row[idx] !== undefined
      ? row[idx]
      : row[prop] !== undefined
      ? row[prop]
      : row[prop.toLowerCase()] !== undefined
      ? row[prop.toLowerCase()]
      : row[prop.charAt(0).toUpperCase() + prop.slice(1).toLowerCase()] !== undefined
      ? row[prop.charAt(0).toUpperCase() + prop.slice(1).toLowerCase()]
      : row[prop.toUpperCase()] !== undefined
      ? row[prop.toUpperCase()]
      : defaultVal;

  if (val === null || val === undefined) return defaultVal;

  // Sanitize corrupt values like "click" (from click event leak) in the type column
  if (prop === "type" || idx === 3) {
    const s = String(val).trim();
    if (s.toLowerCase() === "click") {
      return "Lent";
    }
  }

  return val;
};

export const getDataRows = (transactions = []) => {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];
  return transactions.filter((row) => {
    if (!row) return false;
    if (Array.isArray(row)) {
      const col0 = String(row[0] || "").toLowerCase().trim();
      const col1 = String(row[1] || "").toLowerCase().trim();
      const col2 = String(row[2] || "").toLowerCase().trim();
      const col3 = String(row[3] || "").toLowerCase().trim();
      const col4 = String(row[4] || "").toLowerCase().trim();
      const col5 = String(row[5] || "").toLowerCase().trim();
      const col6 = String(row[6] || "").toLowerCase().trim();

      if (
        col0 === "id" ||
        col0 === "person" ||
        col1 === "person" ||
        col2 === "amount" ||
        col3 === "type" ||
        col4 === "date" ||
        col5 === "notes" ||
        col6 === "method" ||
        col3 === "method" ||
        col4 === "method"
      ) {
        return false;
      }

      // Check if essentially empty or dummy row
      if (!col0 && !col1 && !col2) return false;
      if (col1 === "person") return false;
    } else if (typeof row === "object") {
      const idStr = String(row.id || "").toLowerCase().trim();
      const personStr = String(row.person || row.Person || "").toLowerCase().trim();
      const typeStr = String(row.type || row.Type || "").toLowerCase().trim();
      const methodStr = String(row.method || row.Method || row.paymentMethod || "").toLowerCase().trim();
      const notesStr = String(row.notes || row.Notes || "").toLowerCase().trim();
      const dateStr = String(row.date || row.Date || "").toLowerCase().trim();

      if (
        idStr === "id" ||
        personStr === "person" ||
        typeStr === "type" ||
        methodStr === "method" ||
        notesStr === "notes" ||
        dateStr === "date"
      ) {
        return false;
      }
      if (!personStr && !row.amount) return false;
    }
    return true;
  });
};

// USER-SCOPED OFFLINE STORAGE & SYNC ENGINE
const getCacheKey = () => {
  const user = getAuthUser();
  const id = user?.username ? String(user.username).toLowerCase() : "default";
  return `money_app_transactions_cache_${id}`;
};

export const AUDIT_FEATURE_START_DATE = "30 October 2026";

const getQueueKey = () => {
  const user = getAuthUser();
  const id = user?.username ? String(user.username).toLowerCase() : "default";
  return `money_app_offline_queue_${id}`;
};

export const getAuditStorageKey = (username = null) => {
  const user = username ? { username } : getAuthUser();
  const id = user?.username ? String(user.username).toLowerCase() : "default";
  return `money_app_audit_records_${id}`;
};

export const getAuditQueueKey = (username = null) => {
  const user = username ? { username } : getAuthUser();
  const id = user?.username ? String(user.username).toLowerCase() : "default";
  return `money_app_audit_queue_${id}`;
};

export const getLocalAuditRecords = (transactionId = null, username = null) => {
  try {
    const raw = localStorage.getItem(getAuditStorageKey(username));
    const records = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(records)) return [];
    if (
      transactionId !== null &&
      transactionId !== undefined &&
      String(transactionId).trim() !== ""
    ) {
      return records.filter(
        (r) => String(r.transactionId) === String(transactionId)
      );
    }
    return records;
  } catch (err) {
    console.error("Failed to read audit records from localStorage:", err);
    return [];
  }
};

export const saveLocalAuditRecords = (records = [], username = null) => {
  try {
    localStorage.setItem(getAuditStorageKey(username), JSON.stringify(records));
  } catch (err) {
    console.error("Failed to write audit records to localStorage:", err);
  }
};

export const getAuditOfflineQueue = (username = null) => {
  try {
    const raw = localStorage.getItem(getAuditQueueKey(username));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const saveAuditOfflineQueue = (queue = [], username = null) => {
  try {
    localStorage.setItem(getAuditQueueKey(username), JSON.stringify(queue));
  } catch (err) {
    console.error("Failed to save audit offline queue:", err);
  }
};

export const addToAuditOfflineQueue = (item, username = null) => {
  const queue = getAuditOfflineQueue(username);
  if (!queue.some((q) => q.auditId === item.auditId)) {
    queue.push(item);
    saveAuditOfflineQueue(queue, username);
  }
};

export const recordAudit = async ({
  transactionId,
  action = "CREATE",
  previousValues = null,
  updatedValues = {},
  reason = "",
  userId = null,
  timestamp = null,
  auditId = null,
}) => {
  const user = getAuthUser();
  const currentUserId = userId || user?.username || "ashflow";
  const finalAuditId =
    auditId ||
    `audit_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const finalTimestamp = timestamp || new Date().toISOString();

  const auditEntry = {
    auditId: finalAuditId,
    transactionId: String(transactionId),
    action: String(action).toUpperCase(), // 'CREATE' | 'UPDATE'
    previousValues: previousValues ? { ...previousValues } : null,
    updatedValues: updatedValues ? { ...updatedValues } : {},
    timestamp: finalTimestamp,
    userId: currentUserId,
    reason: String(
      reason ||
        (action === "CREATE"
          ? "Initial transaction record"
          : "Transaction modified")
    ).trim(),
  };

  const existingAudits = getLocalAuditRecords(null, currentUserId);
  const exists = existingAudits.some((a) => a.auditId === finalAuditId);
  if (!exists) {
    const updated = [...existingAudits, auditEntry];
    saveLocalAuditRecords(updated, currentUserId);
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    addToAuditOfflineQueue(auditEntry, currentUserId);
    return { success: true, offline: true, audit: auditEntry };
  }

  try {
    await postRequest({
      ...auditEntry,
      auditAction: auditEntry.action,
      actionType: auditEntry.action,
      action: "audit_add",
    });
    return { success: true, offline: false, audit: auditEntry };
  } catch (err) {
    console.warn("Audit postRequest failed, saving to audit queue:", err);
    addToAuditOfflineQueue(auditEntry, currentUserId);
    return { success: true, offline: true, audit: auditEntry };
  }
};

export const getAuditHistoryForTransaction = async (transactionId) => {
  if (!transactionId) return [];
  const user = getAuthUser();
  const currentUserId = user?.username
    ? String(user.username).toLowerCase()
    : "default";

  // 1. Read local records first (offline-first instant response)
  const localList = getLocalAuditRecords(transactionId, currentUserId);

  // 2. If online, fetch from Google Sheets and merge without duplicate entries
  if (typeof navigator !== "undefined" && navigator.onLine) {
    try {
      const res = await postRequest({
        action: "audit_get",
        transactionId: String(transactionId),
        userId: currentUserId,
      });

      if (res && res.data && Array.isArray(res.data.audits)) {
        const remoteAudits = res.data.audits;
        const allLocal = getLocalAuditRecords(null, currentUserId);
        const map = new Map();

        allLocal.forEach((a) => map.set(a.auditId, a));
        // Merge remote (preventing duplicates and normalizing actions)
        remoteAudits.forEach((ra) => {
          const cleanRa = {
            ...ra,
            action:
              ra.auditAction ||
              (ra.action && ra.action !== "audit_add" && ra.action !== "add_audit"
                ? ra.action
                : "CREATE"),
          };
          if (!map.has(cleanRa.auditId)) {
            map.set(cleanRa.auditId, cleanRa);
          }
        });

        const mergedAll = Array.from(map.values());
        saveLocalAuditRecords(mergedAll, currentUserId);

        const mergedForTx = mergedAll.filter(
          (a) => String(a.transactionId) === String(transactionId)
        );
        return mergedForTx.sort((a, b) => {
          const timeDiff =
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
          if (timeDiff !== 0) return timeDiff;
          if (a.action === "CREATE" && b.action !== "CREATE") return -1;
          if (b.action === "CREATE" && a.action !== "CREATE") return 1;
          return 0;
        });
      }
    } catch (err) {
      console.warn("Could not fetch remote audits, using local:", err);
    }
  }

  return localList.sort((a, b) => {
    const timeDiff =
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    if (timeDiff !== 0) return timeDiff;
    if (a.action === "CREATE" && b.action !== "CREATE") return -1;
    if (b.action === "CREATE" && a.action !== "CREATE") return 1;
    return 0;
  });
};

export const getCachedTransactions = () => {
  try {
    const raw = localStorage.getItem(getCacheKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return getDataRows(parsed);
  } catch (err) {
    console.error("Failed to read cache:", err);
    return [];
  }
};

export const setCachedTransactions = (data = []) => {
  try {
    localStorage.setItem(getCacheKey(), JSON.stringify(data));
  } catch (err) {
    console.error("Failed to write cache:", err);
  }
};

export const getOfflineQueue = () => {
  try {
    const raw = localStorage.getItem(getQueueKey());
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const saveOfflineQueue = (queue = []) => {
  try {
    localStorage.setItem(getQueueKey(), JSON.stringify(queue));
  } catch (err) {
    console.error("Failed to save offline queue:", err);
  }
};

export const addToOfflineQueue = (item) => {
  const queue = getOfflineQueue();
  queue.push(item);
  saveOfflineQueue(queue);
};

let isSyncing = false;

export const syncOfflineQueue = async () => {
  if (isSyncing || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  const queue = getOfflineQueue();
  const auditQueue = getAuditOfflineQueue();
  if ((!queue || queue.length === 0) && (!auditQueue || auditQueue.length === 0)) return;

  isSyncing = true;
  console.log(`Online detected: Syncing ${queue.length} transactions and ${auditQueue.length} audit logs to Google Sheets...`);

  const remainingQueue = [];
  for (const item of queue) {
    try {
      if (item.action === "add") {
        await postRequest({ action: "add", ...item.payload });
      } else if (item.action === "update") {
        await postRequest({ action: "update", ...item.payload });
      } else if (item.action === "delete") {
        await postRequest({ action: "delete", id: item.id });
      }
    } catch (err) {
      console.error("Sync transaction item failed:", item, err);
      remainingQueue.push(item);
    }
  }
  saveOfflineQueue(remainingQueue);

  const remainingAuditQueue = [];
  for (const auditItem of auditQueue) {
    try {
      await postRequest({
        ...auditItem,
        auditAction: auditItem.action,
        actionType: auditItem.action,
        action: "audit_add",
      });
    } catch (err) {
      console.error("Sync audit item failed:", auditItem, err);
      remainingAuditQueue.push(auditItem);
    }
  }
  saveAuditOfflineQueue(remainingAuditQueue);

  isSyncing = false;
};

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    syncOfflineQueue().catch(() => {});
  });
}

// Keeps a successful sign-in reply ({ token, user }) as this device's session. Returns the saved user.
const storeSession = (result) => {
  const localSubs = getLocalSubscriptions();
  const local = localSubs[String(result.user?.username || "").trim().toLowerCase()];
  let userToSave = result.user;
  if (local && local.membershipStatus) {
    const exp = local.expiresAt ? new Date(local.expiresAt).getTime() : null;
    const isAct = local.membershipStatus === "PREMIUM" && (!exp || exp > Date.now());
    userToSave = {
      ...result.user,
      membershipStatus: local.membershipStatus,
      isPremiumActive: isAct,
      premiumExpiresAt: local.expiresAt || result.user?.premiumExpiresAt,
      subscription: local,
    };
  }
  setAuthToken(result.token);
  setAuthUser(userToSave);
  if (userToSave?.avatar) {
    setUserAvatar(userToSave.avatar, userToSave);
  }
  localStorage.setItem("isAuthenticated", "true");
  window.dispatchEvent(new Event("avatar_updated"));
  return userToSave;
};

// AUTHENTICATION API CALLS
export const loginUser = async (username, password) => {
  const trimmedUser = String(username || "").trim().toLowerCase();
  const rawPassword = String(password || "");

  try {
    const res = await sendSheetPost({
        action: "login",
        username: trimmedUser,
        password: rawPassword,
      });

    const result = res.data;

    if (result && typeof result === "object") {
      if (result.success && result.token) {
        return { success: true, user: storeSession(result), token: result.token };
      }

      // Check if the current backend is legacy and returned "Invalid Action"
      if (result.success === false && result.message === "Invalid Action") {
        return handleLegacyAdminLoginFallback(trimmedUser, rawPassword);
      }

      return {
        success: false,
        status: result.status || "ERROR",
        message: result.message || "Invalid username or password.",
      };
    }

    return { success: false, message: "Unexpected response from server." };
  } catch (err) {
    console.error("Login request error:", err);
    return handleLegacyAdminLoginFallback(trimmedUser, rawPassword, err.message);
  }
};

const handleLegacyAdminLoginFallback = (username, password, errMsg = "") => {
  const validUsername = String(import.meta.env.VITE_APP_USERNAME || "ashflow").trim().toLowerCase();
  const validPassword = String(import.meta.env.VITE_APP_PASSWORD || "Ash@flow#123").trim();

  if (username === validUsername && password === validPassword) {
    const adminUser = {
      id: 1,
      username: validUsername,
      fullName: "Ashfak (Admin)",
      role: "ADMIN",
      status: "APPROVED",
      sheetName: "transactions",
      isLegacyFallback: true,
      membershipStatus: "PREMIUM",
      subscription: {
        membershipStatus: "PREMIUM",
        isPremiumActive: true,
        activatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        grantedBy: "SYSTEM",
        updatedAt: new Date().toISOString(),
      },
    };
    const mockToken = "legacy_admin_token_" + Date.now();
    setAuthToken(mockToken);
    setAuthUser(adminUser);
    localStorage.setItem("isAuthenticated", "true");
    return {
      success: true,
      user: adminUser,
      token: mockToken,
      legacyWarning: true,
      message: "Logged in as Admin. Note: Google Apps Script can be updated with .code.gs to enable user registration and tab isolation.",
    };
  }

  return {
    success: false,
    message: errMsg || "Invalid username or password.",
  };
};

export const registerUser = async ({ username, password, fullName }) => {
  const trimmedUser = String(username || "").trim().toLowerCase();
  const rawPassword = String(password || "");
  const trimmedName = String(fullName || "").trim();

  try {
    const res = await sendSheetPost({
        action: "register",
        username: trimmedUser,
        password: rawPassword,
        fullName: trimmedName,
      });

    const result = res.data;
    if (result && result.success) {
      return {
        success: true,
        message: result.message || "Registration submitted! Your account is pending admin approval.",
      };
    }

    if (result && result.message === "Invalid Action") {
      return {
        success: false,
        message: "Google Apps Script needs to be updated with .code.gs to support user registration.",
      };
    }

    return {
      success: false,
      message: result?.message || "Registration failed. Please try again.",
    };
  } catch (err) {
    console.error("Register request error:", err);
    return {
      success: false,
      message: err.response?.data?.message || err.message || "Network error during registration.",
    };
  }
};

// ADMIN USER MANAGEMENT CALLS
export const adminGetUsers = async () => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  try {
    const res = await sendSheetPost({
        action: "admin_get_users",
        token: token,
      });

    const result = res.data;
    if (result && result.success) {
      const localSubs = getLocalSubscriptions();
      const mergedUsers = (result.users || []).map((u) => {
        const local = localSubs[String(u.username || "").toLowerCase()];
        if (local && local.membershipStatus) {
          const exp = local.expiresAt ? new Date(local.expiresAt).getTime() : null;
          const isAct = local.membershipStatus === "PREMIUM" && (!exp || exp > Date.now());
          return {
            ...u,
            membershipStatus: local.membershipStatus,
            isPremiumActive: isAct,
            premiumActivatedAt: local.activatedAt || u.premiumActivatedAt,
            premiumExpiresAt: local.expiresAt || u.premiumExpiresAt,
            premiumGrantedBy: local.grantedBy || u.premiumGrantedBy,
            premiumUpdatedAt: local.updatedAt || u.premiumUpdatedAt,
            premiumPlan: local.planName || u.premiumPlan || "",
            premiumAmountPaid: local.amountPaid !== undefined ? local.amountPaid : (u.premiumAmountPaid || 0),
            premiumPaymentMethod: local.paymentMethod || u.premiumPaymentMethod || "",
            premiumPaymentRef: local.paymentReference || u.premiumPaymentRef || "",
          };
        }
        return u;
      });
      return { success: true, users: mergedUsers };
    }

    throw new Error(result?.message || "Failed to load users list");
  } catch (err) {
    console.error("adminGetUsers error:", err);
    throw err;
  }
};

export const adminUpdateUserStatus = async (targetUsername, newStatus) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  try {
    const res = await sendSheetPost({
        action: "admin_update_user_status",
        token: token,
        targetUsername: targetUsername,
        newStatus: newStatus,
      });

    const result = res.data;
    if (result && result.success) {
      return {
        success: true,
        message: result.message,
        sheetName: result.sheetName,
      };
    }

    throw new Error(result?.message || "Failed to update user status");
  } catch (err) {
    console.error("adminUpdateUserStatus error:", err);
    throw err;
  }
};

export const adminDeleteUser = async (targetUsername) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  const cleanTarget = String(targetUsername || "").trim().toLowerCase();

  try {
    const res = await sendSheetPost({
        action: "admin_delete_user",
        token: token,
        targetUsername: cleanTarget,
        id: 0,
      });

    const result = res.data;
    if (result && result.success) {
      return {
        success: true,
        message: result.message,
      };
    }

    // Fallback: try admin_update_user_status with DELETED
    const fallbackRes = await sendSheetPost({
        action: "admin_update_user_status",
        token: token,
        targetUsername: cleanTarget,
        newStatus: "DELETED",
        id: 0,
      });

    if (fallbackRes.data && fallbackRes.data.success) {
      return {
        success: true,
        message: fallbackRes.data.message || "User deleted.",
      };
    }

    throw new Error(
      result?.message || fallbackRes.data?.message || "Failed to delete user"
    );
  } catch (err) {
    console.error("adminDeleteUser error:", err);
    throw err;
  }
};

// PASSWORD RESET & SHEET PRIVACY APIS
export const requestPasswordReset = async (username, newPassword) => {
  const cleanUsername = String(username || "").trim().toLowerCase();
  try {
    const res = await sendSheetPost({
        action: "forgot_password",
        username: cleanUsername,
        newPassword: newPassword,
      });

    const result = res.data;
    if (result && result.success) {
      return result;
    }
    throw new Error(result?.message || "Failed to submit password reset request.");
  } catch (err) {
    console.error("requestPasswordReset error:", err);
    throw err;
  }
};

export const adminApprovePasswordReset = async (targetUsername) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  try {
    const res = await sendSheetPost({
        action: "admin_approve_reset",
        token: token,
        targetUsername: String(targetUsername || "").trim().toLowerCase(),
      });

    const result = res.data;
    if (result && result.success) {
      return result;
    }
    throw new Error(result?.message || "Failed to approve password reset.");
  } catch (err) {
    console.error("adminApprovePasswordReset error:", err);
    throw err;
  }
};

export const adminSetUserPassword = async (targetUsername, newPassword) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  try {
    const res = await sendSheetPost({
        action: "admin_set_password",
        token: token,
        targetUsername: String(targetUsername || "").trim().toLowerCase(),
        newPassword: newPassword,
      });

    const result = res.data;
    if (result && result.success) {
      return result;
    }
    throw new Error(result?.message || "Failed to set user password.");
  } catch (err) {
    console.error("adminSetUserPassword error:", err);
    throw err;
  }
};

export const updateAdminViewPermission = async (allowAdminView) => {
  const token = getAuthToken();
  const curr = getAuthUser();
  const allowBool = Boolean(allowAdminView);

  if (curr) {
    curr.allowAdminView = allowBool;
    setAuthUser(curr);
    window.dispatchEvent(new Event("auth_user_updated"));
  }

  try {
    const res = await sendSheetPost({
        action: "update_admin_view_permission",
        token: token || "",
        username: curr?.username || "",
        allowAdminView: allowBool,
      });

    const result = res.data;
    if (result && result.success) {
      if (curr) {
        curr.allowAdminView = Boolean(result.allowAdminView !== undefined ? result.allowAdminView : allowBool);
        setAuthUser(curr);
        window.dispatchEvent(new Event("auth_user_updated"));
      }
      return result;
    }
    return { success: true, allowAdminView: allowBool };
  } catch (err) {
    console.warn("updateAdminViewPermission network sync issue (saved locally):", err);
    return { success: true, allowAdminView: allowBool, offline: true };
  }
};

// USER-ISOLATED AVATAR PROFILE HELPERS
export const getUserAvatarKey = (user) => {
  const target = user || getAuthUser();
  const username = target?.username || (target?.id ? String(target.id) : null);
  return username ? `app_avatar_img_${String(username).trim().toLowerCase()}` : null;
};

export const getUserAvatar = (user) => {
  const target = user || getAuthUser();
  if (!target) return null;
  const key = getUserAvatarKey(target);
  if (key) {
    try {
      const local = localStorage.getItem(key);
      if (local) return local;
    } catch {
      /* ignore storage read error */
    }
  }
  return target.avatar || null;
};

export const setUserAvatar = (avatarDataUrl, user) => {
  const target = user || getAuthUser();
  const key = getUserAvatarKey(target);
  if (key) {
    try {
      if (avatarDataUrl) {
        localStorage.setItem(key, avatarDataUrl);
      } else {
        localStorage.removeItem(key);
      }
    } catch (err) {
      console.warn("Failed to write avatar to localStorage:", err);
    }
  }

  // Remove any legacy global key so no avatar leaks across users
  try {
    localStorage.removeItem("app_avatar_img");
  } catch {
    /* ignore legacy cleanup error */
  }

  const curr = getAuthUser();
  if (curr && target && (curr.username === target.username || curr.id === target.id)) {
    curr.avatar = avatarDataUrl || "";
    setAuthUser(curr);
  }

  window.dispatchEvent(new Event("avatar_updated"));
};

export const updateUserProfileAvatar = async (avatarDataUrl) => {
  const curr = getAuthUser();
  setUserAvatar(avatarDataUrl, curr);

  const token = getAuthToken();
  if (token) {
    try {
      const res = await sendSheetPost({
          action: "update_profile_avatar",
          token: token,
          avatar: avatarDataUrl || "",
        });
      return res.data;
    } catch (err) {
      console.warn("Could not sync avatar to cloud backend (saved locally):", err);
    }
  }
  return { success: true };
};

// ---------- Ash Maal connection key (server side: apps-script/AshMaal.gs in the Ash Maal repo) ----------
const ashmaalKeyRequest = async (action) => {
  const token = getAuthToken();
  if (!token) throw new Error("Please sign in again.");
  const res = await sendSheetPost({ action, token });
  const data = res?.data;
  if (!data || typeof data !== "object") {
    throw new Error("Couldn't reach Ash Flow. Check your connection and try again.");
  }
  if (data.success === false) {
    // "Invalid action.": neither file is deployed. "handleAshmaalAction_ is not defined": Code.gs is, AshMaal.gs isn't.
    if (data.message === "Invalid action." || String(data.message).includes("handleAshmaalAction_")) {
      throw new Error("The Ash Flow server needs updating first: add AshMaal.gs to the Apps Script and deploy a new version.");
    }
    throw new Error(data.message || "Something went wrong. Try again.");
  }
  return data;
};

/** { connected, createdAt, hint } */
export const getAshmaalConnection = () => ashmaalKeyRequest("ashmaal_key_status");
/** { key, createdAt, hint }. The key is returned only this once. Replaces any older key. */
export const createAshmaalKey = () => ashmaalKeyRequest("ashmaal_key_create");
export const revokeAshmaalKey = () => ashmaalKeyRequest("ashmaal_key_revoke");

// ---------- Opened from Ash Maal (…/#ashmaal=<one-time code>) ----------
/** Ash Maal's website. */
export const ASHMAAL_APP_URL = /^https?:\/\//.test(import.meta.env.VITE_ASHMAAL_URL || "")
  ? import.meta.env.VITE_ASHMAAL_URL.trim()
  : "https://ash-maal.vercel.app";

/** Takes the code out of the address bar, so it isn't kept in history or used twice. */
export const takeAshmaalCode = () => {
  const match = /^#ashmaal=([0-9a-f]{64})$/.exec(window.location.hash);
  if (window.location.hash.startsWith("#ashmaal=")) {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
  return match ? match[1] : "";
};

/** Swaps the code for a session, without saving it yet: { token, user }. */
export const redeemAshmaalCode = async (code) => {
  const res = await sendSheetPost({ action: "ashmaal_open_use", code }, 20000);
  const data = res?.data;
  if (!data?.success || !data.token || !data.user) {
    throw new Error(
      data?.error === "CODE_EXPIRED" ? data.message : "Couldn't sign you in from Ash Maal. Sign in here instead."
    );
  }
  return data;
};

/** Saves a session from redeemAshmaalCode. Whoever was signed in on this device is signed out first. */
export const acceptAshmaalSession = (session) => {
  logoutUser(); // clears this device at once; telling the server carries on in the background
  return storeSession(session);
};

export const adminGetUserTransactions = async (targetUsername) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  try {
    const res = await sendSheetPost({
        action: "admin_get_user_transactions",
        token: token,
        targetUsername: String(targetUsername || "").trim().toLowerCase(),
      });

    const result = res.data;
    if (result && result.success) {
      return result;
    }
    throw new Error(result?.message || "Failed to fetch user sheet transactions.");
  } catch (err) {
    console.error("adminGetUserTransactions error:", err);
    throw err;
  }
};

// PREMIUM MEMBERSHIP & AUDIT ENGINE
const PREMIUM_AUDITS_KEY = "money_app_premium_audits";
const SUBSCRIPTIONS_KEY = "ashflow_user_subscriptions";

export const getLocalSubscriptions = () => {
  try {
    const raw = localStorage.getItem(SUBSCRIPTIONS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const saveLocalSubscription = (username, sub) => {
  if (!username) return;
  try {
    const map = getLocalSubscriptions();
    map[String(username).toLowerCase().trim()] = sub;
    localStorage.setItem(SUBSCRIPTIONS_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn("Failed to persist local subscription:", err);
  }
};

export const getLocalPremiumAudits = () => {
  try {
    const raw = localStorage.getItem(PREMIUM_AUDITS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveLocalPremiumAudit = (auditEntry) => {
  try {
    const list = getLocalPremiumAudits();
    list.unshift(auditEntry);
    localStorage.setItem(PREMIUM_AUDITS_KEY, JSON.stringify(list.slice(0, 500)));
  } catch (err) {
    console.warn("Failed to persist local premium audit:", err);
  }
};

export const isUserPremium = (user) => {
  const u = user || getAuthUser();
  if (!u) return false;
  const sub = u.subscription || {};
  let status = String(sub.membershipStatus || u.membershipStatus || "").toUpperCase();
  let exp = sub.expiresAt || u.premiumExpiresAt;

  if (status !== "PREMIUM" && u.username) {
    const localSubs = getLocalSubscriptions();
    const local = localSubs[String(u.username).toLowerCase().trim()];
    if (local && String(local.membershipStatus).toUpperCase() === "PREMIUM") {
      status = "PREMIUM";
      exp = local.expiresAt;
    }
  }

  if (status !== "PREMIUM") return false;
  if (exp) {
    const expTime = new Date(exp).getTime();
    if (!isNaN(expTime) && expTime <= Date.now()) {
      return false;
    }
  }
  return true;
};

export const adminManagePremium = async ({
  targetUsername,
  action,
  activationDate,
  expiryDate,
  notes,
  planName = '',
  amountPaid = 0,
  paymentMethod = '',
  paymentReference = '',
  paymentStatus = 'PAID',
}) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  const cleanUser = String(targetUsername || "").trim().toLowerCase();
  const cleanAction = String(action || "").toUpperCase();

  try {
    const res = await sendSheetPost({
        action: "admin_manage_premium",
        token: token,
        targetUsername: cleanUser,
        actionType: cleanAction,
        subAction: cleanAction,
        action_type: cleanAction,
        membershipAction: cleanAction,
        activationDate: activationDate || new Date().toISOString(),
        expiryDate: expiryDate || "",
        notes: notes || "",
        planName: planName || "",
        amountPaid: Number(amountPaid || 0),
        paymentMethod: paymentMethod || "",
        paymentReference: paymentReference || "",
        paymentStatus: paymentStatus || "PAID",
      });

    const result = res.data;
    if (result && result.success) {
      const currAdmin = getAuthUser();
      const sub = result.subscription || {
        membershipStatus: cleanAction === "REVOKE" || cleanAction === "DEACTIVATE" ? "REVOKED" : "PREMIUM",
        isPremiumActive: cleanAction !== "REVOKE" && cleanAction !== "DEACTIVATE",
        activatedAt: activationDate || new Date().toISOString(),
        expiresAt: expiryDate || "",
        grantedBy: currAdmin?.username || "admin",
        updatedAt: new Date().toISOString(),
        planName: planName || "",
        amountPaid: Number(amountPaid || 0),
        paymentMethod: paymentMethod || "",
        paymentReference: paymentReference || "",
        paymentStatus: paymentStatus || "PAID",
      };
      saveLocalSubscription(cleanUser, sub);

      saveLocalPremiumAudit({
        auditId: "prem_audit_" + Date.now(),
        userId: cleanUser,
        username: cleanUser,
        action: cleanAction,
        previousStatus: "",
        newStatus: sub.membershipStatus,
        activationDate: sub.activatedAt,
        expiryDate: sub.expiresAt,
        adminId: currAdmin?.id || "admin",
        adminUsername: currAdmin?.username || "admin",
        timestamp: new Date().toISOString(),
        notes: notes || "",
        planName: planName || "",
        amountPaid: Number(amountPaid || 0),
        paymentMethod: paymentMethod || "",
        paymentReference: paymentReference || "",
        paymentStatus: paymentStatus || "PAID",
      });

      // Invalidate active session and suddenly sign out target user
      broadcastForceLogout(
        cleanUser,
        `Your membership status was updated to ${sub.membershipStatus} by an Administrator. Please log in again.`
      );

      return result;
    }

    throw new Error(result?.message || `Failed to ${cleanAction.toLowerCase()} premium subscription.`);
  } catch (err) {
    console.error("adminManagePremium error:", err);
    if (!SHEETS_API_URL) {
      const currAdmin = getAuthUser();
      if (currAdmin?.role === "ADMIN") {
        const nowIso = new Date().toISOString();
        const newStatus = cleanAction === "REVOKE" || cleanAction === "DEACTIVATE" ? "REVOKED" : "PREMIUM";
        const isAct = newStatus === "PREMIUM" && (!expiryDate || new Date(expiryDate).getTime() > Date.now());

        const sub = {
          membershipStatus: newStatus,
          isPremiumActive: isAct,
          activatedAt: activationDate || nowIso,
          expiresAt: expiryDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          grantedBy: currAdmin.username,
          updatedAt: nowIso,
          planName: planName || "",
          amountPaid: Number(amountPaid || 0),
          paymentMethod: paymentMethod || "",
          paymentReference: paymentReference || "",
          paymentStatus: paymentStatus || "PAID",
        };

        saveLocalSubscription(cleanUser, sub);

        saveLocalPremiumAudit({
          auditId: "local_audit_" + Date.now(),
          userId: cleanUser,
          username: cleanUser,
          action: cleanAction,
          previousStatus: "STANDARD",
          newStatus: newStatus,
          activationDate: sub.activatedAt,
          expiryDate: sub.expiresAt,
          adminId: currAdmin.id,
          adminUsername: currAdmin.username,
          timestamp: nowIso,
          notes: notes || `Offline ${cleanAction} by admin`,
          planName: planName || "",
          amountPaid: Number(amountPaid || 0),
          paymentMethod: paymentMethod || "",
          paymentReference: paymentReference || "",
          paymentStatus: paymentStatus || "PAID",
        });

        // Invalidate active session and suddenly sign out target user
        broadcastForceLogout(
          cleanUser,
          `Your membership status was updated to ${newStatus} by an Administrator. Please log in again.`
        );

        return {
          success: true,
          message: `Premium subscription ${cleanAction.toLowerCase()}d successfully (offline).`,
          subscription: sub,
        };
      }
    }
    throw err;
  }
};

export const adminGetPremiumAudits = async (targetUsername = null) => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  const cleanTarget = targetUsername ? String(targetUsername).trim().toLowerCase() : null;

  try {
    const res = await sendSheetPost({
        action: "admin_get_premium_audits",
        token: token,
        targetUsername: cleanTarget,
      });

    const result = res.data;
    if (result && result.success && Array.isArray(result.audits)) {
      return { success: true, audits: result.audits };
    }
  } catch (err) {
    console.warn("adminGetPremiumAudits server fetch failed, using local audit cache:", err);
  }

  const localList = getLocalPremiumAudits();
  const filtered = cleanTarget
    ? localList.filter((a) => String(a.username).toLowerCase() === cleanTarget)
    : localList;

  return { success: true, audits: filtered };
};

export const getUserSubscription = async () => {
  const token = getAuthToken();
  const currUser = getAuthUser();
  if (!token || !currUser) {
    return {
      success: false,
      isPremiumActive: false,
      subscription: { membershipStatus: "STANDARD" },
    };
  }

  try {
    const res = await sendSheetPost({
        action: "get_user_subscription",
        token: token,
      });

    const result = res.data;
    if (result && result.success === false) {
      if (
        result.error === "UNAUTHORIZED" ||
        result.error === "FORBIDDEN" ||
        String(result.message || "").toLowerCase().includes("session")
      ) {
        clearAuthSession();
        broadcastForceLogout(
          currUser.username,
          "Your session has ended due to a membership update. Please sign in again."
        );
        return {
          success: false,
          isPremiumActive: false,
          error: "UNAUTHORIZED",
          message: result.message || "Invalid or expired session.",
        };
      }
    }

    if (result && result.success && result.subscription) {
      const localSubs = getLocalSubscriptions();
      const local = localSubs[String(currUser.username || "").toLowerCase()];
      let subToUse = result.subscription;
      if (local && local.membershipStatus === "PREMIUM") {
        const exp = local.expiresAt ? new Date(local.expiresAt).getTime() : null;
        if (!exp || exp > Date.now()) {
          subToUse = local;
        }
      }
      saveLocalSubscription(currUser.username, subToUse);

      const isAct = subToUse.membershipStatus === "PREMIUM" && (!subToUse.expiresAt || new Date(subToUse.expiresAt).getTime() > Date.now());
      const updatedUser = {
        ...currUser,
        ...(result.featureControls ? { featureControls: result.featureControls } : {}),
        subscription: subToUse,
        membershipStatus: subToUse.membershipStatus,
        premiumExpiresAt: subToUse.expiresAt,
        isPremiumActive: isAct,
      };
      setAuthUser(updatedUser);
      window.dispatchEvent(new Event("auth_user_updated"));

      return {
        success: true,
        isPremiumActive: isAct,
        subscription: subToUse,
      };
    }
  } catch (err) {
    console.warn("getUserSubscription online check failed, using local session:", err);
  }

  // Local verification fallback
  const localSubs = getLocalSubscriptions();
  const local = localSubs[String(currUser.username || "").toLowerCase()];
  const sub = local || currUser.subscription || {};
  let status = String(sub.membershipStatus || currUser.membershipStatus || "STANDARD").toUpperCase();
  const expiresAt = sub.expiresAt || currUser.premiumExpiresAt;

  if (status === "PREMIUM" && expiresAt) {
    const expTime = new Date(expiresAt).getTime();
    if (!isNaN(expTime) && expTime <= Date.now()) {
      status = "EXPIRED";
      sub.membershipStatus = "EXPIRED";
      sub.isPremiumActive = false;
      currUser.subscription = sub;
      currUser.membershipStatus = "EXPIRED";
      setAuthUser(currUser);
      window.dispatchEvent(new Event("auth_user_updated"));
    }
  }

  const isAct = status === "PREMIUM" && (!expiresAt || new Date(expiresAt).getTime() > Date.now());

  return {
    success: true,
    isPremiumActive: isAct,
    subscription: {
      membershipStatus: status,
      isPremiumActive: isAct,
      activatedAt: sub.activatedAt || "",
      expiresAt: expiresAt || "",
      grantedBy: sub.grantedBy || "",
      updatedAt: sub.updatedAt || "",
    },
  };
};

export const adminSetupSheets = async () => {
  const token = getAuthToken();
  if (!token) throw new Error("Authentication token required");

  try {
    const res = await sendSheetPost({
        action: "setup_sheets",
        token: token,
      });
    return res.data;
  } catch (err) {
    console.error("adminSetupSheets error:", err);
    throw err;
  }
};

// GET ALL TRANSACTIONS (GOOGLE SHEETS + OFFLINE CACHE)
export const getTransactions = async () => {
  if (typeof navigator !== "undefined" && navigator.onLine) {
    syncOfflineQueue().catch(() => {});
  }

  try {
    const token = getAuthToken();
    const activeUrl = SHEETS_API_URL || DEFAULT_SHEETS_API_URL;
    const url = token
      ? `${activeUrl}?token=${encodeURIComponent(token)}`
      : activeUrl;

    const { data } = await sendSheetGet(url, 10000);

    if (!Array.isArray(data)) {
      if (data && data.success === false) {
        if (data.error === "UNAUTHORIZED" || data.error === "FORBIDDEN") {
          clearAuthSession();
          window.location.reload();
        }
        throw new Error(data.message || data.error || "Failed to fetch transactions");
      }
      throw new Error(data?.message || "Unexpected response from Google Sheets");
    }

    const dataRows = getDataRows(data);
    const list = dataRows.sort(
      (a, b) =>
        (Number(getRowVal(b, 0, "id", 0)) || 0) -
        (Number(getRowVal(a, 0, "id", 0)) || 0)
    );
    setCachedTransactions(list);
    return { data: list };
  } catch (err) {
    console.warn("Offline or network issue: Loading transactions from local cache.", err);
    const cached = getCachedTransactions();
    return { data: cached };
  }
};

// ADD TRANSACTION (GOOGLE SHEETS + OFFLINE QUEUE)
export const addTransaction = async (data) => {
  const rawType = String(data.type || "").trim();
  const normalizedType =
    rawType.toLowerCase() === "borrowed" || rawType.toLowerCase() === "borrow"
      ? "Borrowed"
      : rawType.toLowerCase() === "partial payment" || rawType.toLowerCase() === "partial"
      ? "Partial Payment"
      : rawType.toLowerCase().includes("settled")
      ? "Settled"
      : "Lent"; // Defaults safely to "Lent" (fixes "click" event leak)

  const payload = {
    id: data.id || Date.now(),
    person: data.person,
    amount: data.amount,
    type: normalizedType,
    date: formatDateDisplay(data.date),
    notes: data.notes || "",
    method: data.method || "Cash",
  };

  const currentCache = getDataRows(getCachedTransactions());
  const updatedCache = [
    payload,
    ...currentCache.filter((r) => String(getRowVal(r, 0, "id")) !== String(payload.id)),
  ];
  setCachedTransactions(updatedCache);

  recordAudit({
    transactionId: payload.id,
    action: "CREATE",
    previousValues: null,
    updatedValues: payload,
    reason:
      data.reason ||
      (normalizedType === "Settled"
        ? data.notes || "Settled payment recorded"
        : "Initial transaction creation"),
  }).catch((err) => console.warn("Audit log for addTransaction failed:", err));

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    addToOfflineQueue({ action: "add", payload });
    return { status: "success", offline: true, data: [payload] };
  }

  try {
    return await postRequest({ action: "add", ...payload });
  } catch (err) {
    console.warn("Insert request failed, saved to offline queue:", err);
    addToOfflineQueue({ action: "add", payload });
    return { status: "success", offline: true, data: [payload] };
  }
};

// UPDATE TRANSACTION (GOOGLE SHEETS + OFFLINE QUEUE)
export const updateTransaction = async (data, auditMeta = {}) => {
  const payload = {
    id: data.id,
    person: data.person,
    amount: data.amount,
    type: data.type,
    date: formatDateDisplay(data.date),
    notes: data.notes || "",
    method: data.method || "Cash",
  };

  const currentCache = getDataRows(getCachedTransactions());
  const originalRow = currentCache.find(
    (item) => String(getRowVal(item, 0, "id")) === String(payload.id)
  );
  const prevVals =
    auditMeta.previousValues ||
    (originalRow
      ? {
          id: payload.id,
          person: getRowVal(originalRow, 1, "person", ""),
          amount: parseFloat(getRowVal(originalRow, 2, "amount", 0)) || 0,
          type: getRowVal(originalRow, 3, "type", ""),
          date: formatDateDisplay(getRowVal(originalRow, 4, "date", "")),
          notes: getRowVal(originalRow, 5, "notes", ""),
          method: getRowVal(
            originalRow,
            6,
            "method",
            getRowVal(originalRow, 6, "paymentMethod", "Cash")
          ),
        }
      : null);

  const updatedCache = currentCache.map((item) => {
    if (String(getRowVal(item, 0, "id")) === String(payload.id)) {
      if (Array.isArray(item)) {
        const arr = [
          payload.id,
          payload.person,
          payload.amount,
          payload.type,
          payload.date,
          payload.notes,
          payload.method,
        ];
        arr.id = payload.id;
        arr.person = payload.person;
        arr.amount = payload.amount;
        arr.type = payload.type;
        arr.date = payload.date;
        arr.notes = payload.notes;
        arr.method = payload.method;
        return arr;
      }
      return {
        ...item,
        ...payload,
        0: payload.id,
        1: payload.person,
        2: payload.amount,
        3: payload.type,
        4: payload.date,
        5: payload.notes,
        6: payload.method,
      };
    }
    return item;
  });
  setCachedTransactions(updatedCache);

  recordAudit({
    transactionId: payload.id,
    action: "UPDATE",
    previousValues: prevVals,
    updatedValues: payload,
    reason: auditMeta.reason || data.reason || "Transaction updated",
  }).catch((err) => console.warn("Audit log for updateTransaction failed:", err));

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    addToOfflineQueue({ action: "update", payload });
    return { status: "success", offline: true, data: [payload] };
  }

  try {
    return await postRequest({ action: "update", ...payload });
  } catch (err) {
    console.warn("Update request failed, saved to offline queue:", err);
    addToOfflineQueue({ action: "update", payload });
    return { status: "success", offline: true, data: [payload] };
  }
};

// DELETE TRANSACTION (GOOGLE SHEETS + OFFLINE QUEUE)
export const deleteTransaction = async (id, extra = {}) => {
  const currentCache = getDataRows(getCachedTransactions());
  const updatedCache = currentCache.filter((item) => {
    const itemId = String(getRowVal(item, 0, "id", ""));
    if (id !== undefined && id !== null && String(id).trim() !== "" && itemId === String(id).trim()) {
      return false;
    }
    if (extra && extra.person) {
      const p = String(getRowVal(item, 1, "person", "")).trim().toLowerCase();
      if (p === String(extra.person).trim().toLowerCase()) return false;
    }
    return true;
  });
  setCachedTransactions(updatedCache);

  const payload = {
    action: "delete",
    id: id || 0,
    person: extra?.person || "",
    notes: extra?.notes || "",
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    addToOfflineQueue(payload);
    return { status: "success", offline: true };
  }

  try {
    return await postRequest(payload);
  } catch (err) {
    console.warn("Delete request failed, saved to offline queue:", err);
    addToOfflineQueue(payload);
    return { status: "success", offline: true };
  }
};

// DATE HELPERS (DD/MM/YYYY formatting & Local Timezone Support)
const _formatDMY = (d) => {
  if (!d || isNaN(d.getTime())) return "-";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${day}/${month}/${year}`;
};

export const getTodayForPicker = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
};

export const cleanNotesDisplay = (notes) => {
  if (!notes) return "";
  let s = String(notes);
  s = s.replace(/\s*\(\s*ID\s*:\s*[^)]+\)/gi, "");
  s = s.replace(/\s*\[\s*(?:ref|ID)\s*:\s*[^\]]+\]/gi, "");
  s = s.replace(/\s*\(?\s*ID\s*:\s*[\w\d]+\s*\)?/gi, "");
  s = s.replace(/\s*•\s*$/, "").replace(/^\s*•\s*/, "").trim();
  return s;
};

export const getTodayDisplay = () => _formatDMY(new Date());

export const formatDateDisplay = (dateStr) => {
  if (!dateStr) return "-";
  if (dateStr instanceof Date) return _formatDMY(dateStr);

  const rawStr = String(dateStr).trim();

  // Numeric timestamps or ISO strings
  if (
    typeof dateStr === "number" ||
    /^\d{10,13}$/.test(rawStr) ||
    rawStr.includes("T") ||
    rawStr.includes("Z")
  ) {
    const d = new Date(Number(rawStr) || rawStr);
    if (!isNaN(d.getTime())) return _formatDMY(d);
  }

  const str = rawStr.split("T")[0].split(" ")[0];

  // YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const [, year, month, day] = ymdMatch;
    return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;
  }

  const d = new Date(rawStr);
  if (!isNaN(d.getTime())) return _formatDMY(d);

  return str;
};

export const formatDateForPicker = (dateStr) => {
  if (!dateStr) return getTodayForPicker();
  if (
    dateStr instanceof Date ||
    (typeof dateStr === "string" && (dateStr.includes("T") || dateStr.includes("Z")))
  ) {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }
  const str = String(dateStr).split("T")[0];
  const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const [, year, month, day] = ymdMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return getTodayForPicker();
};

export const isValidDate = (dateStr) => {
  if (!dateStr || !String(dateStr).trim()) return false;
  if (dateStr instanceof Date) return !isNaN(dateStr.getTime());

  const str = String(dateStr).trim().split("T")[0];

  const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    const year = parseInt(y, 10);
    const month = parseInt(m, 10);
    const day = parseInt(d, 10);
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31)
      return false;
    const testDate = new Date(year, month - 1, day);
    return (
      testDate.getFullYear() === year &&
      testDate.getMonth() === month - 1 &&
      testDate.getDate() === day
    );
  }

  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const year = parseInt(y, 10);
    const month = parseInt(m, 10);
    const day = parseInt(d, 10);
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31)
      return false;
    const testDate = new Date(year, month - 1, day);
    return (
      testDate.getFullYear() === year &&
      testDate.getMonth() === month - 1 &&
      testDate.getDate() === day
    );
  }

  return false;
};

// NAME CAPITALIZATION HELPER
export const capitalizeName = (name) => {
  if (!name) return "";
  return String(name)
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

const getRowTime = (row) => {
  const id = Number(getRowVal(row, 0, "id", 0)) || 0;
  if (id > 1e12) return id;
  const date = getRowVal(row, 4, "date", "");
  if (!isValidDate(date)) return 0;
  const [y, m, d] = formatDateForPicker(date).split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

// Most recently used people first. Same-day entries (rows without a timestamp id)
// fall back to sheet order, where later rows are newer.
export const rankPersonNames = (transactions = []) => {
  const stats = new Map();
  getDataRows(transactions).forEach((row, index) => {
    const name = capitalizeName(getRowVal(row, 1, "person", ""));
    if (!name) return;
    const time = getRowTime(row);
    const s = stats.get(name) || { last: 0, seq: -1 };
    s.last = Math.max(s.last, time);
    s.seq = Math.max(s.seq, index);
    stats.set(name, s);
  });
  return Array.from(stats.entries())
    .sort(([a, sa], [b, sb]) => sb.last - sa.last || sb.seq - sa.seq || a.localeCompare(b))
    .map(([name]) => name);
};
