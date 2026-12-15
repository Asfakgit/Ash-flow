// Bump when push/notification behaviour changes; the app and checks read it via "server_version".
const ASHFLOW_SERVER_VERSION = "2026-12-04.reminder-early45s";
const DEFAULT_TAB = "transactions";
const USERS_SHEET_NAME = "Users";
const AUDIT_SHEET_NAME = "Audit_Logs";
const ADMIN_USERNAME = "ashflow";
const HEADERS = ["id", "person", "amount", "type", "date", "notes", "method"];
const AUDIT_HEADERS = [
  "audit_id",
  "transaction_id",
  "action",
  "previous_values",
  "updated_values",
  "timestamp",
  "user_id",
  "reason",
];
const USERS_HEADERS = [
  "id",
  "username",
  "password_hash",
  "salt",
  "full_name",
  "role",
  "status",
  "sheet_name",
  "token",
  "created_at",
  "allow_admin_view",
  "reset_password_hash",
  "reset_salt",
  "avatar",
  "membership_status",
  "premium_activated_at",
  "premium_expires_at",
  "premium_granted_by",
  "premium_updated_at",
  "premium_plan",
  "premium_amount_paid",
  "premium_payment_method",
  "premium_payment_ref",
  "feature_controls",
];

// Per-member settings the admin can take over. "user" = the member decides.
// historyAndEdit (audit history + editing transactions) is an admin-only switch: hidden until the admin turns it on.
const FEATURE_CONTROL_OPTIONS = {
  reminder: ["user", "off"],
  balanceSummary: ["user", "borrowed", "lent", "both", "off"],
  animations: ["user", "on", "off"],
  historyAndEdit: ["off", "on"],
  chat: ["off", "on"],
};
// Value used when a member's stored controls have no (or an invalid) entry for a key.
const FEATURE_CONTROL_DEFAULTS = {
  reminder: "user",
  balanceSummary: "user",
  animations: "user",
  historyAndEdit: "off",
  chat: "off",
};
const FEATURE_CONTROLS_COL = 24;
// New registrations start with every controlled feature switched off;
// the admin turns them on per member from Admin → Controls.
const NEW_MEMBER_FEATURE_CONTROLS = {
  reminder: "off",
  balanceSummary: "off",
  animations: "off",
  historyAndEdit: "off",
  chat: "off",
};

function parseFeatureControls_(raw) {
  let obj = {};
  if (raw && typeof raw === "object") {
    obj = raw;
  } else {
    try {
      obj = JSON.parse(raw || "{}") || {};
    } catch (e) {
      obj = {};
    }
  }
  const clean = {};
  Object.keys(FEATURE_CONTROL_OPTIONS).forEach(function (key) {
    const fallback = FEATURE_CONTROL_DEFAULTS[key] || "user";
    const value = String(obj[key] || fallback);
    clean[key] = FEATURE_CONTROL_OPTIONS[key].indexOf(value) !== -1 ? value : fallback;
  });
  return clean;
}
const PREMIUM_AUDIT_SHEET_NAME = "Premium_Audits";
const PREMIUM_AUDIT_HEADERS = [
  "audit_id",
  "user_id",
  "username",
  "action",
  "previous_status",
  "new_status",
  "activation_date",
  "expiry_date",
  "admin_id",
  "admin_username",
  "timestamp",
  "notes",
  "plan_name",
  "amount_paid",
  "payment_method",
  "payment_reference",
  "payment_status",
];

function doGet(e) {
  try {
    const params = e && e.parameter ? e.parameter : {};
    const token = params.token;

    if (
      params.action === "audit_get" ||
      params.action === "get_audits" ||
      params.type === "audit"
    ) {
      return handleGetAudits_(params);
    }

    if (
      params.action === "setup_sheets" ||
      params.action === "setup" ||
      params.action === "init_sheets"
    ) {
      return json_(setupAshFlowSheets());
    }

    let sheetName = DEFAULT_TAB;

    if (token) {
      const user = findUserByToken_(token);
      if (!user) {
        return json_({
          success: false,
          error: "UNAUTHORIZED",
          message: "Invalid or expired session. Please log in again.",
        });
      }
      if (user.status !== "APPROVED") {
        return json_({
          success: false,
          error: "FORBIDDEN",
          message: "Your account is " + user.status + ".",
        });
      }
      sheetName =
        user.sheetName ||
        (user.role === "ADMIN" ? DEFAULT_TAB : "User_" + sanitizeSheetName_(user.username));
    }

    const sheet = getUserSheet_(sheetName);
    return json_(sheet.getDataRange().getValues());
  } catch (error) {
    return json_({ success: false, message: error.message });
  }
}

function doPost(e) {
  let lock;
  let lockAcquired = false;

  try {
    const data = JSON.parse(e?.postData?.contents || "{}");
    const action = String(data.action || "add").toLowerCase();

    // ==========================================
    // 1. AUTHENTICATION & REGISTRATION ACTIONS
    // ==========================================
    if (action === "register") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleRegister_(data);
    }

    if (action === "login") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleLogin_(data);
    }

    if (action === "logout") {
      if (data.token) {
        lock = LockService.getScriptLock();
        lock.waitLock(10000);
        lockAcquired = true;
        const user = findUserByToken_(data.token);
        if (user) {
          const sheet = getUsersSheet_();
          sheet.getRange(user.rowIndex, 9).setValue("");
          if (data.pushToken) {
            removePushToken_(user.username, String(data.pushToken).trim());
          }
        }
      }
      return json_({ success: true, message: "Logged out successfully." });
    }

    // ==========================================
    // 2. ADMIN USER MANAGEMENT ACTIONS
    // ==========================================
    if (action === "admin_get_users") {
      return handleAdminGetUsers_(data);
    }

    if (action === "admin_update_user_status") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAdminUpdateStatus_(data);
    }

    if (action === "admin_delete_user") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAdminDeleteUser_(data);
    }

    if (action === "forgot_password") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleForgotPassword_(data);
    }

    if (action === "admin_approve_reset") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAdminApproveReset_(data);
    }

    if (action === "admin_set_password") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAdminSetPassword_(data);
    }

    if (action === "update_admin_view_permission") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleUpdateAdminViewPermission_(data);
    }

    if (action === "admin_get_user_transactions") {
      return handleAdminGetUserTransactions_(data);
    }

    if (action === "update_profile_avatar") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleUpdateProfileAvatar_(data);
    }

    // ==========================================
    // 2.2. PREMIUM MEMBERSHIP MANAGEMENT ACTIONS
    // ==========================================
    if (
      action === "admin_manage_premium" ||
      action === "activate_premium" ||
      action === "extend_premium" ||
      action === "revoke_premium" ||
      action === "manage_premium"
    ) {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAdminManagePremium_(data);
    }

    if (action === "admin_get_premium_audits") {
      return handleAdminGetPremiumAudits_(data);
    }

    if (action === "get_user_subscription") {
      return handleGetUserSubscription_(data);
    }

    if (action === "admin_set_feature_controls") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAdminSetFeatureControls_(data);
    }

    // ==========================================
    // 2.3b. CHAT: Firebase sign-in for Ash Flow members
    // ==========================================
    if (action === "get_chat_token") {
      return handleGetChatToken_(data);
    }

    if (action === "notify_chat") {
      return handleNotifyChat_(data);
    }

    // Which code this deployment runs (no data, no login needed).
    if (action === "server_version") {
      return json_({ success: true, version: ASHFLOW_SERVER_VERSION });
    }

    // ==========================================
    // 2.4. DAILY REMINDERS & PUSH NOTIFICATIONS
    // ==========================================
    if (action === "get_reminder") {
      return handleGetReminder_(data);
    }

    if (
      action === "save_reminder" ||
      action === "register_push_token" ||
      action === "unregister_push_token" ||
      action === "send_test_reminder"
    ) {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      if (action === "save_reminder") return handleSaveReminder_(data);
      if (action === "register_push_token") return handleRegisterPushToken_(data);
      if (action === "unregister_push_token") return handleUnregisterPushToken_(data);
      return handleSendTestReminder_(data);
    }

    // ==========================================
    // 2.4b. ASH MAAL INTEGRATION (loans sent from the Ash Maal app)
    // ==========================================
    // Members create a connection key in Settings (token auth). Ash Maal then
    // sends that key with every request; it never sees the member's password or token.
    if (action === "ashmaal_key_status") {
      return handleAshmaalKeyStatus_(data);
    }

    if (action === "ashmaal_key_create" || action === "ashmaal_key_revoke") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      if (action === "ashmaal_key_create") return handleAshmaalKeyCreate_(data);
      return handleAshmaalKeyRevoke_(data);
    }

    if (action === "ashmaal_status") {
      return handleAshmaalStatus_(data);
    }

    if (action === "ashmaal_loan") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAshmaalLoan_(data);
    }

    if (
      action === "setup_sheets" ||
      action === "admin_setup_sheets" ||
      action === "init_sheets"
    ) {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return json_(setupAshFlowSheets());
    }

    // ==========================================
    // 2.5. TRANSACTION AUDIT LOG ACTIONS
    // ==========================================
    if (action === "audit_add" || action === "add_audit") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
      return handleAddAudit_(data);
    }

    if (action === "audit_get" || action === "get_audits" || action === "get_audit") {
      return handleGetAudits_(data);
    }

    // ==========================================
    // 3. TRANSACTION DATA ACTIONS (add, update, delete)
    // ==========================================
    if (action === "add" || action === "update" || action === "delete") {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;

      // Every write needs a signed-in, approved member, and their token picks the sheet.
      // A request with no token used to fall through to the admin's master sheet, so anyone
      // with the web-app URL could add, change or delete rows there.
      const user = findUserByToken_(data.token);
      if (!user || user.status !== "APPROVED") {
        return json_({
          success: false,
          error: "UNAUTHORIZED",
          message: "Unauthorized or inactive account.",
        });
      }
      const sheetName =
        user.sheetName ||
        (user.role === "ADMIN" ? DEFAULT_TAB : "User_" + sanitizeSheetName_(user.username));

      const sheet = getUserSheet_(sheetName);
      const rows = sheet.getDataRange().getValues();

      let rowIndex = -1;
      const targetId = data.id !== undefined && data.id !== null ? String(data.id).trim() : "";

      if (targetId !== "" && targetId !== "0" && targetId.toLowerCase() !== "id") {
        for (let i = 1; i < rows.length; i++) {
          if (String(rows[i][0]).trim() === targetId) {
            rowIndex = i;
            break;
          }
        }
      }

      // Fallback for delete: match by person / notes if id is empty, 0, or not found
      if (rowIndex === -1 && action === "delete") {
        const targetPerson = String(data.person || "").trim().toLowerCase();
        const targetNotes = String(data.notes || "").trim().toLowerCase();
        for (let i = 1; i < rows.length; i++) {
          const rowPerson = String(rows[i][1] || "").trim().toLowerCase();
          const rowNotes = String(rows[i][5] || "").trim().toLowerCase();
          if (targetPerson && rowPerson === targetPerson) {
            rowIndex = i;
            break;
          }
          if (targetNotes && rowNotes === targetNotes) {
            rowIndex = i;
            break;
          }
        }
      }

      if (action === "add") {
        let cleanType = String(data.type || "Lent").trim();
        if (cleanType.toLowerCase() === "click" || !cleanType) {
          cleanType = "Lent";
        }

        const newId = targetId || new Date().getTime().toString();
        sheet.appendRow([
          newId,
          data.person || "",
          data.amount || 0,
          cleanType,
          data.date || "",
          data.notes || "",
          data.method || "Cash",
        ]);

        return json_({ success: true, message: "Transaction added.", id: newId });
      }

      if (action === "update") {
        if (rowIndex === -1) {
          return json_({ success: false, message: "Transaction not found." });
        }

        let cleanType = String(data.type || rows[rowIndex][3] || "Lent").trim();
        if (cleanType.toLowerCase() === "click" || !cleanType) {
          cleanType = "Lent";
        }

        sheet.getRange(rowIndex + 1, 1, 1, HEADERS.length).setValues([[
          targetId || rows[rowIndex][0],
          data.person || "",
          data.amount || 0,
          cleanType,
          data.date || "",
          data.notes || "",
          data.method || "Cash",
        ]]);

        return json_({ success: true, message: "Transaction updated." });
      }

      if (action === "delete") {
        if (rowIndex === -1) {
          return json_({ success: false, message: "Transaction not found or already deleted." });
        }

        sheet.deleteRow(rowIndex + 1);
        return json_({ success: true, message: "Transaction deleted." });
      }
    }

    return json_({ success: false, message: "Invalid action." });
  } catch (error) {
    return json_({ success: false, message: error.message });
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

// ==========================================
// SHEET ACCESS & INITIALIZATION HELPERS
// ==========================================
function getSpreadsheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("No active spreadsheet. Bind this script to your spreadsheet.");
  }
  return spreadsheet;
}

function getUserSheet_(sheetName) {
  const spreadsheet = getSpreadsheet_();
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function getTransactionsSheet_() {
  return getUserSheet_(DEFAULT_TAB);
}

function ensureSheetCapacity_(sheet, minCols) {
  if (!sheet) return;
  const currentMax = sheet.getMaxColumns();
  if (currentMax < minCols) {
    sheet.insertColumnsAfter(currentMax, minCols - currentMax);
  }
}

function getUsersSheet_() {
  const spreadsheet = getSpreadsheet_();
  let sheet = spreadsheet.getSheetByName(USERS_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(USERS_SHEET_NAME);
  }

  // Ensure sheet grid capacity has at least all 19 columns
  ensureSheetCapacity_(sheet, USERS_HEADERS.length);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(USERS_HEADERS);
    sheet.getRange(1, 1, 1, USERS_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);

    // Seed default Admin user
    const salt = generateRandomString_(16);
    const hash = hashPassword_("Ash@flow#123", salt);
    sheet.appendRow([
      1,
      ADMIN_USERNAME,
      hash,
      salt,
      "Ashfak (Admin)",
      "ADMIN",
      "APPROVED",
      DEFAULT_TAB,
      "",
      new Date().toISOString(),
      "YES",
      "",
      "",
      "",
      "PREMIUM",
      new Date().toISOString(),
      new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      "SYSTEM",
      new Date().toISOString(),
    ]);
  } else {
    // Write full modern headers across all 19 columns
    sheet.getRange(1, 1, 1, USERS_HEADERS.length).setValues([USERS_HEADERS]);
    sheet.getRange(1, 1, 1, USERS_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);

    // Backfill any existing user rows where membership_status (column 15) is empty
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const statusRange = sheet.getRange(2, 15, lastRow - 1, 1).getValues();
      let updated = false;
      for (let i = 0; i < statusRange.length; i++) {
        if (!statusRange[i][0]) {
          statusRange[i][0] = "STANDARD";
          updated = true;
        }
      }
      if (updated) {
        sheet.getRange(2, 15, lastRow - 1, 1).setValues(statusRange);
      }
    }
  }

  return sheet;
}

// ==========================================
// SECURITY & CRYPTO HELPERS
// ==========================================
function hashPassword_(password, salt) {
  const rawBytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    password + ":" + salt,
    Utilities.Charset.UTF_8
  );
  let hashStr = "";
  for (let i = 0; i < rawBytes.length; i++) {
    let byteVal = rawBytes[i];
    if (byteVal < 0) byteVal += 256;
    let hex = byteVal.toString(16);
    if (hex.length === 1) hex = "0" + hex;
    hashStr += hex;
  }
  return hashStr;
}

function generateRandomString_(len) {
  len = len || 32;
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < len; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function sanitizeSheetName_(name) {
  if (!name) return "user_" + Date.now();
  let clean = String(name).trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  if (clean.length > 50) clean = clean.substring(0, 50);
  return clean;
}

function findUserByUsername_(username) {
  const sheet = getUsersSheet_();
  const rows = sheet.getDataRange().getValues();
  const raw = String(username || "").trim().toLowerCase();
  const noSpaces = raw.replace(/\s+/g, "");

  for (let i = 1; i < rows.length; i++) {
    const rowUser = String(rows[i][1]).trim().toLowerCase();
    const rowFullName = String(rows[i][4]).trim().toLowerCase();

    if (
      rowUser === raw ||
      rowUser === noSpaces ||
      rowFullName === raw ||
      rowFullName.replace(/\s+/g, "") === noSpaces
    ) {
      return {
        rowIndex: i + 1,
        id: rows[i][0],
        username: rows[i][1],
        passwordHash: rows[i][2],
        salt: rows[i][3],
        fullName: rows[i][4],
        role: rows[i][5],
        status: rows[i][6],
        sheetName: rows[i][7],
        token: rows[i][8],
        createdAt: rows[i][9],
        allowAdminView: String(rows[i][10] || "NO").toUpperCase() === "YES",
        resetPasswordHash: rows[i][11] || "",
        resetSalt: rows[i][12] || "",
        avatar: rows[i][13] || "",
        membershipStatus: String(rows[i][14] || "STANDARD").toUpperCase(),
        premiumActivatedAt: rows[i][15] || "",
        premiumExpiresAt: rows[i][16] || "",
        premiumGrantedBy: rows[i][17] || "",
        premiumUpdatedAt: rows[i][18] || "",
        featureControls: parseFeatureControls_(rows[i][23]),
      };
    }
  }
  return null;
}

function findUserByToken_(token) {
  if (!token) return null;
  const sheet = getUsersSheet_();
  const rows = sheet.getDataRange().getValues();
  const cleanToken = String(token).trim();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][8]).trim() === cleanToken) {
      return {
        rowIndex: i + 1,
        id: rows[i][0],
        username: rows[i][1],
        passwordHash: rows[i][2],
        salt: rows[i][3],
        fullName: rows[i][4],
        role: rows[i][5],
        status: rows[i][6],
        sheetName: rows[i][7],
        token: rows[i][8],
        createdAt: rows[i][9],
        allowAdminView: String(rows[i][10] || "NO").toUpperCase() === "YES",
        resetPasswordHash: rows[i][11] || "",
        resetSalt: rows[i][12] || "",
        avatar: rows[i][13] || "",
        membershipStatus: String(rows[i][14] || "STANDARD").toUpperCase(),
        premiumActivatedAt: rows[i][15] || "",
        premiumExpiresAt: rows[i][16] || "",
        premiumGrantedBy: rows[i][17] || "",
        premiumUpdatedAt: rows[i][18] || "",
        featureControls: parseFeatureControls_(rows[i][23]),
      };
    }
  }
  return null;
}

// ==========================================
// USER AUTHENTICATION & APPROVAL HANDLERS
// ==========================================
function handleRegister_(data) {
  const username = String(data.username || "").trim().toLowerCase();
  const password = String(data.password || "");
  const fullName = String(data.fullName || "").trim();

  if (!username || username.length < 3) {
    return json_({ success: false, message: "Username must be at least 3 characters." });
  }
  if (!/^[a-zA-Z0-9_@.-]+$/.test(username)) {
    return json_({ success: false, message: "Username can only contain letters, numbers, underscores, dots, hyphens, and @." });
  }
  if (!password || password.length < 6) {
    return json_({ success: false, message: "Password must be at least 6 characters." });
  }

  const existing = findUserByUsername_(username);
  if (existing) {
    return json_({ success: false, message: "Username is already registered." });
  }

  const salt = generateRandomString_(16);
  const hash = hashPassword_(password, salt);
  const sheet = getUsersSheet_();
  const newId = Date.now();
  const createdAt = new Date().toISOString();

  sheet.appendRow([
    newId,
    username,
    hash,
    salt,
    fullName || username,
    "USER",
    "PENDING",
    "", // assigned upon admin approval
    "",
    createdAt,
    "NO",
    "",
    "",
    "", // avatar
    "STANDARD", // Col 15: membership_status (Strict default)
    "",         // Col 16: premium_activated_at
    "",         // Col 17: premium_expires_at
    "",         // Col 18: premium_granted_by
    createdAt,  // Col 19: premium_updated_at
    "",         // Col 20: premium_plan
    "",         // Col 21: premium_amount_paid
    "",         // Col 22: premium_payment_method
    "",         // Col 23: premium_payment_ref
    JSON.stringify(NEW_MEMBER_FEATURE_CONTROLS), // Col 24: feature_controls
  ]);

  return json_({
    success: true,
    message: "Registration submitted successfully. Waiting for admin approval.",
  });
}

function handleLogin_(data) {
  const username = String(data.username || "").trim().toLowerCase();
  const password = String(data.password || "");

  let user = findUserByUsername_(username);

  // Auto-seed admin if logging in as admin and user row is not yet present
  if (!user && (username === ADMIN_USERNAME || username === "admin")) {
    const salt = generateRandomString_(16);
    const hash = hashPassword_(password, salt);
    const sheet = getUsersSheet_();
    sheet.appendRow([
      Date.now(),
      username,
      hash,
      salt,
      "Administrator",
      "ADMIN",
      "APPROVED",
      DEFAULT_TAB,
      "",
      new Date().toISOString(),
    ]);
    user = findUserByUsername_(username);
  }

  if (!user) {
    return json_({ success: false, message: "Invalid username or password." });
  }

  // 1. Check approval status FIRST before password verification
  if (user.status === "PENDING") {
    return json_({
      success: false,
      status: "PENDING",
      message: "Your account is pending admin approval. You will be able to log in once the administrator approves your account.",
    });
  }
  if (user.status === "RESET_PENDING") {
    return json_({
      success: false,
      status: "RESET_PENDING",
      message: "Password reset request is pending admin approval. You will be able to log in once approved.",
    });
  }
  if (user.status === "REJECTED") {
    return json_({
      success: false,
      status: "REJECTED",
      message: "Your registration has been rejected by the administrator.",
    });
  }
  if (user.status === "DISABLED") {
    return json_({
      success: false,
      status: "DISABLED",
      message: "Your account has been disabled. Please contact the administrator.",
    });
  }
  if (user.status !== "APPROVED") {
    return json_({
      success: false,
      status: user.status,
      message: "Account status: " + user.status + ". You cannot log in.",
    });
  }

  // 2. Once account is approved, verify password
  const checkHash = hashPassword_(password, user.salt);
  if (checkHash !== user.passwordHash) {
    return json_({ success: false, message: "Invalid username or password." });
  }

  const token = generateRandomString_(48);
  const sheet = getUsersSheet_();
  sheet.getRange(user.rowIndex, 9).setValue(token);

  let sheetName = user.sheetName;
  if (!sheetName) {
    sheetName = user.role === "ADMIN" ? DEFAULT_TAB : "User_" + sanitizeSheetName_(user.username);
    sheet.getRange(user.rowIndex, 8).setValue(sheetName);
  }
  getUserSheet_(sheetName);

  // Validate and auto-expire subscription if past expiry date
  checkAndExpireSubscription_(user, sheet);
  const isPremiumActive = user.membershipStatus === "PREMIUM" &&
    (!user.premiumExpiresAt || new Date(user.premiumExpiresAt).getTime() > Date.now());

  return json_({
    success: true,
    token: token,
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      sheetName: sheetName,
      allowAdminView: user.allowAdminView,
      avatar: user.avatar || "",
      featureControls: user.featureControls,
      subscription: {
        membershipStatus: user.membershipStatus || "STANDARD",
        isPremiumActive: isPremiumActive,
        activatedAt: user.premiumActivatedAt || "",
        expiresAt: user.premiumExpiresAt || "",
        grantedBy: user.premiumGrantedBy || "",
        updatedAt: user.premiumUpdatedAt || "",
      },
    },
  });
}

function handleAdminGetUsers_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const sheet = getUsersSheet_();
  const rows = sheet.getDataRange().getValues();
  const users = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    let memStatus = String(r[14] || "STANDARD").toUpperCase();
    const actAt = r[15] || "";
    const expAt = r[16] || "";
    const grantedBy = r[17] || "";
    const updatedSubAt = r[18] || "";

    // Server-side automatic expiration verification
    if (memStatus === "PREMIUM" && expAt) {
      const expDate = new Date(expAt);
      if (!isNaN(expDate.getTime()) && expDate.getTime() <= Date.now()) {
        memStatus = "EXPIRED";
        sheet.getRange(i + 1, 15).setValue("EXPIRED");
        sheet.getRange(i + 1, 19).setValue(new Date().toISOString());
      }
    }

    const isPremiumActive = memStatus === "PREMIUM" && (!expAt || new Date(expAt).getTime() > Date.now());

    users.push({
      id: r[0],
      username: r[1],
      fullName: r[4],
      role: r[5],
      status: r[6],
      sheetName: r[7],
      createdAt: r[9],
      allowAdminView: String(r[10] || "NO").toUpperCase() === "YES",
      hasResetPending: r[6] === "RESET_PENDING" || Boolean(r[11]),
      membershipStatus: memStatus,
      isPremiumActive: isPremiumActive,
      premiumActivatedAt: actAt,
      premiumExpiresAt: expAt,
      premiumGrantedBy: grantedBy,
      premiumUpdatedAt: updatedSubAt,
      premiumPlan: r[19] || "",
      premiumAmountPaid: Number(r[20]) || 0,
      premiumPaymentMethod: r[21] || "",
      premiumPaymentRef: r[22] || "",
      featureControls: parseFeatureControls_(r[23]),
    });
  }

  return json_({ success: true, users: users });
}

function handleAdminUpdateStatus_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const targetUsername = String(data.targetUsername || "").trim().toLowerCase();
  const newStatus = String(data.newStatus || "").toUpperCase();

  if (!["APPROVED", "REJECTED", "DISABLED", "DELETED"].includes(newStatus)) {
    return json_({ success: false, message: "Invalid status value: " + newStatus });
  }

  const targetUser = findUserByUsername_(targetUsername);
  if (!targetUser) {
    return json_({ success: false, message: "Target user not found." });
  }

  if (targetUser.username === adminUser.username && newStatus !== "APPROVED") {
    return json_({ success: false, message: "You cannot disable, reject, or delete your own admin account." });
  }

  if (newStatus === "DELETED") {
    return handleAdminDeleteUser_(data);
  }

  const sheet = getUsersSheet_();

  if (newStatus === "APPROVED") {
    let sheetName = targetUser.sheetName;
    if (!sheetName) {
      sheetName = targetUser.role === "ADMIN" ? DEFAULT_TAB : "User_" + sanitizeSheetName_(targetUser.username);
    }
    getUserSheet_(sheetName);
    sheet.getRange(targetUser.rowIndex, 8).setValue(sheetName);
    sheet.getRange(targetUser.rowIndex, 7).setValue("APPROVED");
    const chatNote = syncChatAfterStatusChange_(targetUser, true);

    return json_({
      success: true,
      message: "User approved and Google Sheet tab '" + sheetName + "' ready." + chatNote,
      sheetName: sheetName,
    });
  }

  if (newStatus === "REJECTED" || newStatus === "DISABLED") {
    sheet.getRange(targetUser.rowIndex, 9).setValue("");
    sheet.getRange(targetUser.rowIndex, 7).setValue(newStatus);
    // Their Ash Flow session is gone; end their chat session too.
    const chatNote = syncChatAfterStatusChange_(targetUser, false);

    return json_({
      success: true,
      message: "User status updated to " + newStatus + "." + chatNote,
    });
  }
}

function handleAdminDeleteUser_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const targetUsername = String(data.targetUsername || "").trim().toLowerCase();
  const targetUser = findUserByUsername_(targetUsername);

  if (!targetUser) {
    return json_({ success: false, message: "Target user not found." });
  }

  if (targetUser.username === adminUser.username || targetUser.role === "ADMIN") {
    return json_({ success: false, message: "Cannot delete the admin account." });
  }

  // Lock their chat (Firebase account + profile) before the user row disappears.
  syncChatAfterStatusChange_(targetUser, false);

  const ss = getSpreadsheet_();

  // 1. Delete the user's personal Google Sheet tab if it exists
  if (targetUser.sheetName && targetUser.sheetName !== DEFAULT_TAB) {
    const userTab = ss.getSheetByName(targetUser.sheetName);
    if (userTab) {
      ss.deleteSheet(userTab);
    }
  }

  // 2. Delete row from Users sheet
  const usersSheet = getUsersSheet_();
  usersSheet.deleteRow(targetUser.rowIndex);

  return json_({
    success: true,
    message: "User @" + targetUsername + " and their Google Sheet tab were deleted.",
  });
}

function handleForgotPassword_(data) {
  const username = String(data.username || "").trim().toLowerCase();
  const newPassword = String(data.newPassword || "");

  if (!username) {
    return json_({ success: false, message: "Username or email is required." });
  }

  if (!newPassword || newPassword.length < 6) {
    return json_({ success: false, message: "New password must be at least 6 characters long." });
  }

  const user = findUserByUsername_(username);
  if (!user) {
    return json_({ success: false, message: "Account not found for the provided username or email." });
  }

  const resetSalt = generateRandomString_(16);
  const resetHash = hashPassword_(newPassword, resetSalt);

  const sheet = getUsersSheet_();
  // Column 7: status -> RESET_PENDING
  sheet.getRange(user.rowIndex, 7).setValue("RESET_PENDING");
  // Column 12: reset_password_hash
  sheet.getRange(user.rowIndex, 12).setValue(resetHash);
  // Column 13: reset_salt
  sheet.getRange(user.rowIndex, 13).setValue(resetSalt);

  return json_({
    success: true,
    message: "Password reset request submitted successfully. The administrator must approve your reset before you can sign in.",
  });
}

function handleAdminApproveReset_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const targetUsername = String(data.targetUsername || "").trim().toLowerCase();
  const targetUser = findUserByUsername_(targetUsername);
  if (!targetUser) {
    return json_({ success: false, message: "User not found." });
  }

  if (!targetUser.resetPasswordHash) {
    return json_({ success: false, message: "User does not have a pending password reset request." });
  }

  const sheet = getUsersSheet_();
  // Apply reset hash as actual password hash (Col 3) & salt (Col 4)
  sheet.getRange(targetUser.rowIndex, 3).setValue(targetUser.resetPasswordHash);
  sheet.getRange(targetUser.rowIndex, 4).setValue(targetUser.resetSalt);
  // Restore status to APPROVED (Col 7)
  sheet.getRange(targetUser.rowIndex, 7).setValue("APPROVED");
  // Invalidate current token so user must re-login with new password (Col 9)
  sheet.getRange(targetUser.rowIndex, 9).setValue("");
  // Clear reset columns (Col 12, 13)
  sheet.getRange(targetUser.rowIndex, 12).setValue("");
  sheet.getRange(targetUser.rowIndex, 13).setValue("");

  return json_({
    success: true,
    message: "Password reset approved for @" + targetUsername + ". The user can now log in with their new password.",
  });
}

function handleAdminSetPassword_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const targetUsername = String(data.targetUsername || "").trim().toLowerCase();
  const newPassword = String(data.newPassword || "");

  if (!newPassword || newPassword.length < 6) {
    return json_({ success: false, message: "New password must be at least 6 characters." });
  }

  const targetUser = findUserByUsername_(targetUsername);
  if (!targetUser) {
    return json_({ success: false, message: "User not found." });
  }

  const salt = generateRandomString_(16);
  const hash = hashPassword_(newPassword, salt);

  const sheet = getUsersSheet_();
  // Set password hash (Col 3) & salt (Col 4)
  sheet.getRange(targetUser.rowIndex, 3).setValue(hash);
  sheet.getRange(targetUser.rowIndex, 4).setValue(salt);
  // Ensure status is APPROVED (Col 7)
  sheet.getRange(targetUser.rowIndex, 7).setValue("APPROVED");
  // Invalidate old token (Col 9)
  sheet.getRange(targetUser.rowIndex, 9).setValue("");
  // Clear any pending reset (Col 12, 13)
  sheet.getRange(targetUser.rowIndex, 12).setValue("");
  sheet.getRange(targetUser.rowIndex, 13).setValue("");

  return json_({
    success: true,
    message: "Password successfully updated for @" + targetUsername + ".",
  });
}

function handleUpdateAdminViewPermission_(data) {
  let user = findUserByToken_(data.token);
  if (!user && data.username) {
    user = findUserByUsername_(data.username);
  }
  if (!user || user.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized or inactive session." });
  }

  const allow = Boolean(
    data.allowAdminView === true ||
    String(data.allowAdminView).toLowerCase() === "true" ||
    String(data.allowAdminView).toUpperCase() === "YES"
  );
  const sheet = getUsersSheet_();
  sheet.getRange(user.rowIndex, 11).setValue(allow ? "YES" : "NO");

  return json_({
    success: true,
    allowAdminView: allow,
    message: allow
      ? "Permission granted. Admin can now view your sheet records."
      : "Privacy enabled. Admin cannot view your sheet records without your permission.",
  });
}

function handleUpdateProfileAvatar_(data) {
  const user = findUserByToken_(data.token);
  if (!user || user.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized or inactive session." });
  }

  const avatar = String(data.avatar || "").trim();
  const sheet = getUsersSheet_();
  // Column 14 (avatar)
  sheet.getRange(user.rowIndex, 14).setValue(avatar);

  return json_({
    success: true,
    avatar: avatar,
    message: avatar ? "Profile photo updated successfully." : "Profile photo removed.",
  });
}

function handleAdminGetUserTransactions_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const targetUsername = String(data.targetUsername || "").trim().toLowerCase();
  const targetUser = findUserByUsername_(targetUsername);
  if (!targetUser) {
    return json_({ success: false, message: "Target user not found." });
  }

  // Strict User Privacy Enforcement: Admin cannot see sheet unless user has granted permission
  if (!targetUser.allowAdminView) {
    return json_({
      success: false,
      error: "PERMISSION_DENIED",
      message: "Access Restricted: @" + targetUsername + " has kept their sheet private. The admin can only view this sheet with explicit permission from the user.",
    });
  }

  const userTabName = targetUser.sheetName || ("User_" + sanitizeSheetName_(targetUser.username));
  const sheet = getUserSheet_(userTabName);
  const rows = sheet.getDataRange().getValues();

  return json_({
    success: true,
    username: targetUser.username,
    sheetName: userTabName,
    transactions: rows,
  });
}

// ==========================================
// 8. AUDIT HISTORY REPOSITORY & SYNC
// ==========================================
function getAuditSheet_() {
  const spreadsheet = getSpreadsheet_();
  let sheet = spreadsheet.getSheetByName(AUDIT_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(AUDIT_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(AUDIT_HEADERS);
    sheet.getRange(1, 1, 1, AUDIT_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function handleAddAudit_(data) {
  const auditId = String(data.auditId || data.audit_id || "").trim();
  if (!auditId) {
    return json_({ success: false, message: "Missing auditId." });
  }

  const sheet = getAuditSheet_();
  const rows = sheet.getDataRange().getValues();

  // Prevent duplicate audit entries during synchronization
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === auditId) {
      return json_({ success: true, message: "Duplicate audit entry ignored." });
    }
  }

  const prevVals =
    typeof data.previousValues === "object"
      ? JSON.stringify(data.previousValues || {})
      : String(data.previousValues || "");
  const updatedVals =
    typeof data.updatedValues === "object"
      ? JSON.stringify(data.updatedValues || {})
      : String(data.updatedValues || "");

  sheet.appendRow([
    auditId,
    String(data.transactionId || data.transaction_id || ""),
    String(
      data.auditAction ||
      data.actionType ||
      (data.action !== "audit_add" && data.action !== "add_audit" ? data.action : "") ||
      "CREATE"
    ),
    prevVals,
    updatedVals,
    String(data.timestamp || new Date().toISOString()),
    String(data.userId || data.user_id || ""),
    String(data.reason || ""),
  ]);

  return json_({ success: true, message: "Audit logged successfully." });
}

function handleGetAudits_(data) {
  const sheet = getAuditSheet_();
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) {
    return json_({ success: true, audits: [] });
  }

  const targetTxId = data.transactionId || data.transaction_id
    ? String(data.transactionId || data.transaction_id).trim()
    : null;
  const targetUser = data.userId || data.user_id
    ? String(data.userId || data.user_id).trim().toLowerCase()
    : null;

  const audits = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rowAuditId = String(row[0] || "");
    const rowTxId = String(row[1] || "");
    const rowAction = String(row[2] || "");
    let rowPrev = row[3];
    let rowUpdated = row[4];
    const rowTimestamp = String(row[5] || "");
    const rowUserId = String(row[6] || "");
    const rowReason = String(row[7] || "");

    if (targetTxId && rowTxId !== targetTxId) continue;
    if (targetUser && rowUserId.toLowerCase() !== targetUser) continue;

    try {
      if (
        typeof rowPrev === "string" &&
        (rowPrev.startsWith("{") || rowPrev.startsWith("["))
      ) {
        rowPrev = JSON.parse(rowPrev);
      }
    } catch (e) {}

    try {
      if (
        typeof rowUpdated === "string" &&
        (rowUpdated.startsWith("{") || rowUpdated.startsWith("["))
      ) {
        rowUpdated = JSON.parse(rowUpdated);
      }
    } catch (e) {}

    audits.push({
      auditId: rowAuditId,
      transactionId: rowTxId,
      action: rowAction,
      previousValues: rowPrev,
      updatedValues: rowUpdated,
      timestamp: rowTimestamp,
      userId: rowUserId,
      reason: rowReason,
    });
  }

  return json_({ success: true, audits: audits });
}

// ==========================================
// 9. PREMIUM MEMBERSHIP REPOSITORY & AUDIT ENGINE
// ==========================================
function getPremiumAuditSheet_() {
  const spreadsheet = getSpreadsheet_();
  let sheet = spreadsheet.getSheetByName(PREMIUM_AUDIT_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(PREMIUM_AUDIT_SHEET_NAME);
  }

  // Ensure grid capacity has at least all 12 columns
  ensureSheetCapacity_(sheet, PREMIUM_AUDIT_HEADERS.length);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(PREMIUM_AUDIT_HEADERS);
    sheet.getRange(1, 1, 1, PREMIUM_AUDIT_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else {
    sheet.getRange(1, 1, 1, PREMIUM_AUDIT_HEADERS.length).setValues([PREMIUM_AUDIT_HEADERS]);
    sheet.getRange(1, 1, 1, PREMIUM_AUDIT_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function logPremiumAudit_(data) {
  try {
    const sheet = getPremiumAuditSheet_();
    const auditId = "prem_audit_" + Date.now() + "_" + generateRandomString_(6);
    sheet.appendRow([
      auditId,
      String(data.userId || ""),
      String(data.username || ""),
      String(data.action || "UPDATE"),
      String(data.prevStatus || "STANDARD"),
      String(data.newStatus || "PREMIUM"),
      String(data.activationDate || ""),
      String(data.expiryDate || ""),
      String(data.adminId || ""),
      String(data.adminUsername || ""),
      String(data.timestamp || new Date().toISOString()),
      String(data.notes || ""),
      String(data.planName || ""),
      Number(data.amountPaid || 0),
      String(data.paymentMethod || ""),
      String(data.paymentReference || ""),
      String(data.paymentStatus || "PAID"),
    ]);
    return auditId;
  } catch (err) {
    Logger.log("Failed to log premium audit: " + err.message);
    return null;
  }
}

function checkAndExpireSubscription_(user, usersSheet) {
  if (!user) return user;
  let status = String(user.membershipStatus || "STANDARD").toUpperCase();
  if (status === "PREMIUM" && user.premiumExpiresAt) {
    const expDate = new Date(user.premiumExpiresAt);
    if (!isNaN(expDate.getTime()) && expDate.getTime() <= Date.now()) {
      status = "EXPIRED";
      user.membershipStatus = "EXPIRED";
      if (usersSheet && user.rowIndex) {
        usersSheet.getRange(user.rowIndex, 15).setValue("EXPIRED");
        usersSheet.getRange(user.rowIndex, 19).setValue(new Date().toISOString());
      }
      logPremiumAudit_({
        userId: user.id,
        username: user.username,
        action: "EXPIRE",
        prevStatus: "PREMIUM",
        newStatus: "EXPIRED",
        activationDate: user.premiumActivatedAt || "",
        expiryDate: user.premiumExpiresAt || "",
        adminId: "SYSTEM",
        adminUsername: "system",
        notes: "Automatic subscription expiration verified by backend timestamp check",
      });
    }
  }
  user.isPremiumActive = status === "PREMIUM" && (!user.premiumExpiresAt || new Date(user.premiumExpiresAt).getTime() > Date.now());
  return user;
}

function handleAdminManagePremium_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const targetUsername = String(data.targetUsername || "").trim().toLowerCase();
  const targetUser = findUserByUsername_(targetUsername);
  if (!targetUser) {
    return json_({ success: false, message: "Target user not found." });
  }

  // Support sub-action passed via actionType, subAction, action_type, membershipAction, or data.action
  const rawSubAction =
    data.actionType ||
    data.subAction ||
    data.action_type ||
    data.membershipAction ||
    data.type ||
    (String(data.action || "").toLowerCase() !== "admin_manage_premium" ? data.action : "");
  const action = String(rawSubAction || "").trim().toUpperCase(); // ACTIVATE, EXTEND, DEACTIVATE, REVOKE

  const sheet = getUsersSheet_();
  ensureSheetCapacity_(sheet, USERS_HEADERS.length);
  checkAndExpireSubscription_(targetUser, sheet);

  const prevStatus = targetUser.membershipStatus || "STANDARD";
  let newStatus = prevStatus;
  let activationDate = targetUser.premiumActivatedAt || "";
  let expiryDate = targetUser.premiumExpiresAt || "";
  const nowIso = new Date().toISOString();
  const notes = String(data.notes || "").trim();
  const planName = String(data.planName || data.plan || "").trim();
  const amountPaid = Number(data.amountPaid || data.amount || 0);
  const paymentMethod = String(data.paymentMethod || data.method || "").trim();
  const paymentRef = String(data.paymentReference || data.paymentRef || data.ref || "").trim();
  const paymentStatus = String(data.paymentStatus || "PAID").trim().toUpperCase();

  if (action === "ACTIVATE") {
    newStatus = "PREMIUM";
    activationDate = data.activationDate ? new Date(data.activationDate).toISOString() : nowIso;
    if (data.expiryDate) {
      expiryDate = new Date(data.expiryDate).toISOString();
    } else {
      expiryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    }
  } else if (action === "EXTEND") {
    newStatus = "PREMIUM";
    if (data.activationDate) {
      activationDate = new Date(data.activationDate).toISOString();
    } else if (!activationDate) {
      activationDate = nowIso;
    }
    if (!data.expiryDate) {
      return json_({ success: false, message: "Expiry date is required to extend subscription." });
    }
    expiryDate = new Date(data.expiryDate).toISOString();
  } else if (action === "DEACTIVATE" || action === "REVOKE") {
    newStatus = "REVOKED";
  } else {
    return json_({
      success: false,
      message: "Invalid action. Supported: ACTIVATE, EXTEND, DEACTIVATE, REVOKE.",
      received: { action: data.action, actionType: data.actionType, subAction: data.subAction }
    });
  }

  // Column updates in Users sheet:
  // Col 15: membership_status
  // Col 16: premium_activated_at
  // Col 17: premium_expires_at
  // Col 18: premium_granted_by
  // Col 19: premium_updated_at
  sheet.getRange(targetUser.rowIndex, 15).setValue(newStatus);
  sheet.getRange(targetUser.rowIndex, 16).setValue(activationDate);
  sheet.getRange(targetUser.rowIndex, 17).setValue(expiryDate);
  sheet.getRange(targetUser.rowIndex, 18).setValue(adminUser.username);
  sheet.getRange(targetUser.rowIndex, 19).setValue(nowIso);
  sheet.getRange(targetUser.rowIndex, 20).setValue(planName);
  sheet.getRange(targetUser.rowIndex, 21).setValue(amountPaid);
  sheet.getRange(targetUser.rowIndex, 22).setValue(paymentMethod);
  sheet.getRange(targetUser.rowIndex, 23).setValue(paymentRef);

  // Invalidate current session token so target user is immediately signed out
  sheet.getRange(targetUser.rowIndex, 9).setValue("");

  // Log complete audit history
  logPremiumAudit_({
    userId: targetUser.id,
    username: targetUser.username,
    action: action,
    prevStatus: prevStatus,
    newStatus: newStatus,
    activationDate: activationDate,
    expiryDate: expiryDate,
    adminId: adminUser.id,
    adminUsername: adminUser.username,
    notes: notes || (action + " by Admin @" + adminUser.username),
    planName: planName,
    amountPaid: amountPaid,
    paymentMethod: paymentMethod,
    paymentReference: paymentRef,
    paymentStatus: paymentStatus,
  });

  const isPremiumActive = newStatus === "PREMIUM" && (!expiryDate || new Date(expiryDate).getTime() > Date.now());

  return json_({
    success: true,
    message: "Premium subscription " + action.toLowerCase() + "d successfully for @" + targetUsername + ".",
    subscription: {
      membershipStatus: newStatus,
      isPremiumActive: isPremiumActive,
      activatedAt: activationDate,
      expiresAt: expiryDate,
      grantedBy: adminUser.username,
      updatedAt: nowIso,
      planName: planName,
      amountPaid: amountPaid,
      paymentMethod: paymentMethod,
      paymentReference: paymentRef,
      paymentStatus: paymentStatus,
    },
  });
}

function handleAdminGetPremiumAudits_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }

  const sheet = getPremiumAuditSheet_();
  const rows = sheet.getDataRange().getValues();
  const audits = [];

  const targetUsername = data.targetUsername ? String(data.targetUsername).trim().toLowerCase() : null;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const uName = String(row[2] || "").trim().toLowerCase();
    if (targetUsername && uName !== targetUsername) {
      continue;
    }
    audits.push({
      auditId: row[0],
      userId: row[1],
      username: row[2],
      action: row[3],
      previousStatus: row[4],
      newStatus: row[5],
      activationDate: row[6],
      expiryDate: row[7],
      adminId: row[8],
      adminUsername: row[9],
      timestamp: row[10],
      notes: row[11],
      planName: row[12] || "",
      amountPaid: Number(row[13]) || 0,
      paymentMethod: row[14] || "",
      paymentReference: row[15] || "",
      paymentStatus: row[16] || "PAID",
    });
  }

  audits.reverse();

  return json_({
    success: true,
    audits: audits,
  });
}

function handleGetUserSubscription_(data) {
  const user = findUserByToken_(data.token);
  if (!user || user.status !== "APPROVED") {
    return json_({
      success: false,
      error: "UNAUTHORIZED",
      message: "Invalid or expired session.",
    });
  }

  const sheet = getUsersSheet_();
  checkAndExpireSubscription_(user, sheet);

  const isPremiumActive = user.membershipStatus === "PREMIUM" &&
    (!user.premiumExpiresAt || new Date(user.premiumExpiresAt).getTime() > Date.now());

  return json_({
    success: true,
    isPremiumActive: isPremiumActive,
    featureControls: user.featureControls,
    subscription: {
      membershipStatus: user.membershipStatus || "STANDARD",
      isPremiumActive: isPremiumActive,
      activatedAt: user.premiumActivatedAt || "",
      expiresAt: user.premiumExpiresAt || "",
      grantedBy: user.premiumGrantedBy || "",
      updatedAt: user.premiumUpdatedAt || "",
    },
  });
}

function json_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run this function from Google Apps Script Editor dropdown (setupAshFlowSheets -> Run)
 * or via API (action: "setup_sheets").
 * Automatically creates & expands:
 * - 'transactions' (DEFAULT_TAB)
 * - 'Users' (19 columns with all headers and defaults)
 * - 'Premium_Audits' (12 columns with audit headers)
 */
function setupAshFlowSheets() {
  try {
    // 1. Transactions Sheet
    const txSheet = getTransactionsSheet_();

    // 2. Users Sheet (with 19 columns)
    const usersSheet = getUsersSheet_();

    // 3. Premium Audits Sheet (with 12 columns)
    const auditSheet = getPremiumAuditSheet_();

    // 4. Daily reminder settings and device tokens
    getRemindersSheet_();

    Logger.log("✅ AshFlow sheets successfully verified and expanded.");
    return {
      success: true,
      message: "AshFlow sheets & columns verified and expanded successfully.",
      usersSheet: usersSheet.getName(),
      usersColumns: usersSheet.getMaxColumns(),
      usersRows: usersSheet.getLastRow(),
      auditSheet: auditSheet.getName(),
      auditColumns: auditSheet.getMaxColumns(),
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    Logger.log("❌ setupAshFlowSheets error: " + err.message);
    return {
      success: false,
      message: "Setup failed: " + err.message,
    };
  }
}



// ==========================================
// DAILY REMINDERS & FIREBASE PUSH (FCM HTTP v1)
// ==========================================
// One-time setup in the Apps Script editor:
//   1. Project Settings → Script Properties → add FIREBASE_SERVICE_ACCOUNT
//      with the full JSON of a Firebase service-account key.
//   2. Run installReminderTrigger() once (it checks for due reminders every minute).
const REMINDERS_SHEET_NAME = "Reminders";
const REMINDERS_HEADERS = [
  "username",
  "enabled",
  "time",
  "days",
  "timezone",
  "push_tokens",
  "last_sent_date",
  "updated_at",
];
const REMINDER_SEND_WINDOW_MINUTES = 90;
// Push delivery runs about a minute behind, so the check treats a reminder as
// due this many seconds before its chosen time. Only the send moment moves: the
// stored time, the time the app shows and the summary's date stay as chosen.
const REMINDER_EARLY_OFFSET_SECONDS = 45;

/** The moment a reminder check compares against: now plus the early offset. */
function reminderTargetClock_(now) {
  return new Date(now.getTime() + REMINDER_EARLY_OFFSET_SECONDS * 1000);
}

function getRemindersSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(REMINDERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(REMINDERS_SHEET_NAME);
  }
  const header = sheet.getLastRow() > 0
    ? sheet.getRange(1, 1, 1, REMINDERS_HEADERS.length).getValues()[0]
    : [];
  if (header.join("|") !== REMINDERS_HEADERS.join("|")) {
    ensureSheetCapacity_(sheet, REMINDERS_HEADERS.length);
    sheet.getRange(1, 1, 1, REMINDERS_HEADERS.length).setValues([REMINDERS_HEADERS]);
    sheet.getRange(1, 1, 1, REMINDERS_HEADERS.length).setFontWeight("bold");
    // Keep time/date columns as plain text so Sheets never turns "21:00" into a date.
    sheet.getRange("C:C").setNumberFormat("@");
    sheet.getRange("G:G").setNumberFormat("@");
  }
  return sheet;
}

function parseReminderRow_(row, rowIndex) {
  let tokens = [];
  try {
    tokens = JSON.parse(row[5] || "[]");
    if (!Array.isArray(tokens)) tokens = [];
  } catch (e) {
    tokens = [];
  }
  return {
    rowIndex: rowIndex,
    username: String(row[0] || ""),
    enabled: String(row[1]).toUpperCase() === "TRUE" || row[1] === true,
    time: normalizeReminderTime_(row[2]),
    days: String(row[3] || "0,1,2,3,4,5,6"),
    timezone: String(row[4] || "Asia/Kolkata"),
    tokens: tokens,
    // Sheets can turn "03/12/2026" into a date if the column lost its text format.
    lastSentDate: row[6] instanceof Date
      ? Utilities.formatDate(row[6], getSpreadsheet_().getSpreadsheetTimeZone(), "dd/MM/yyyy")
      : String(row[6] || ""),
    updatedAt: String(row[7] || ""),
  };
}

function normalizeReminderTime_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, getSpreadsheet_().getSpreadsheetTimeZone(), "HH:mm");
  }
  const m = String(value || "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "21:00";
  return ("0" + Math.min(23, Number(m[1]))).slice(-2) + ":" + m[2];
}

function findReminder_(username) {
  const sheet = getRemindersSheet_();
  const rows = sheet.getDataRange().getValues();
  const key = String(username || "").toLowerCase();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === key) {
      return { sheet: sheet, reminder: parseReminderRow_(rows[i], i + 1) };
    }
  }
  return { sheet: sheet, reminder: null };
}

function writeReminder_(sheet, reminder) {
  const values = [[
    reminder.username,
    reminder.enabled ? "TRUE" : "FALSE",
    reminder.time,
    reminder.days,
    reminder.timezone,
    JSON.stringify(reminder.tokens || []),
    reminder.lastSentDate || "",
    new Date().toISOString(),
  ]];
  if (reminder.rowIndex) {
    sheet.getRange(reminder.rowIndex, 1, 1, REMINDERS_HEADERS.length).setValues(values);
  } else {
    sheet.appendRow(values[0]);
    reminder.rowIndex = sheet.getLastRow();
  }
}

function defaultReminder_(username) {
  return {
    rowIndex: null,
    username: username,
    enabled: false,
    time: "21:00",
    days: "0,1,2,3,4,5,6",
    timezone: "Asia/Kolkata",
    tokens: [],
    lastSentDate: "",
  };
}

function publicReminder_(reminder, user) {
  return {
    adminDisabled: Boolean(user && user.featureControls && user.featureControls.reminder === "off"),
    enabled: reminder.enabled,
    time: reminder.time,
    days: reminder.days.split(",").filter(function (d) { return d !== ""; }).map(Number),
    timezone: reminder.timezone,
    deviceCount: (reminder.tokens || []).length,
    pushConfigured: Boolean(PropertiesService.getScriptProperties().getProperty("FIREBASE_SERVICE_ACCOUNT")),
  };
}

function requireApprovedUser_(token) {
  const user = findUserByToken_(token);
  if (!user || user.status !== "APPROVED") return null;
  return user;
}

function handleGetReminder_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  const found = findReminder_(user.username);
  const reminder = publicReminder_(found.reminder || defaultReminder_(user.username), user);
  reminder.server = reminderServerStatus_();
  return json_({ success: true, reminder: reminder });
}

const REMINDER_LAST_RUN_KEY = "REMINDER_LAST_RUN";
// How often the reminder check runs. Apps Script's shortest timer is 1 minute.
const REMINDER_TRIGGER_MINUTES = 1;
// Remembers which interval the installed trigger uses (triggers don't report it).
const REMINDER_TRIGGER_INTERVAL_KEY = "REMINDER_TRIGGER_MINUTES";
const REMINDER_TRIGGER_CACHE_KEY = "reminder_trigger_ok_" + REMINDER_TRIGGER_MINUTES;

/** Replaces any sendDueReminders trigger with one at REMINDER_TRIGGER_MINUTES. */
function createReminderTrigger_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "sendDueReminders") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("sendDueReminders").timeBased().everyMinutes(REMINDER_TRIGGER_MINUTES).create();
  PropertiesService.getScriptProperties().setProperty(REMINDER_TRIGGER_INTERVAL_KEY, String(REMINDER_TRIGGER_MINUTES));
  CacheService.getScriptCache().put(REMINDER_TRIGGER_CACHE_KEY, "1", 21600);
}

/**
 * Makes sure the sendDueReminders trigger exists and runs every
 * REMINDER_TRIGGER_MINUTES, (re)creating it if it was never installed, got
 * deleted, or still uses an older interval. Scheduled reminders (the ones that
 * arrive while the app is closed) depend on it. Checked at most every 6 hours.
 */
function ensureReminderTrigger_() {
  const cache = CacheService.getScriptCache();
  if (cache.get(REMINDER_TRIGGER_CACHE_KEY)) return true;
  try {
    const has = ScriptApp.getProjectTriggers().some(function (t) {
      return t.getHandlerFunction() === "sendDueReminders";
    });
    const interval = PropertiesService.getScriptProperties().getProperty(REMINDER_TRIGGER_INTERVAL_KEY);
    if (!has || interval !== String(REMINDER_TRIGGER_MINUTES)) {
      createReminderTrigger_();
    } else {
      cache.put(REMINDER_TRIGGER_CACHE_KEY, "1", 21600);
    }
    return true;
  } catch (err) {
    Logger.log("Could not check/install the reminder trigger: " + err.message);
    return false;
  }
}

/** For the app: is the server's reminder check running? */
function reminderServerStatus_() {
  const triggerOk = ensureReminderTrigger_();
  const lastRun = Number(PropertiesService.getScriptProperties().getProperty(REMINDER_LAST_RUN_KEY)) || 0;
  return {
    triggerOk: triggerOk,
    lastRunAt: lastRun ? new Date(lastRun).toISOString() : "",
  };
}

function handleSaveReminder_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  if (user.featureControls.reminder === "off" && data.enabled) {
    return json_({ success: false, message: "Daily reminders are turned off for your account by the admin." });
  }
  const found = findReminder_(user.username);
  const reminder = found.reminder || defaultReminder_(user.username);

  const previousTime = reminder.time;
  if (data.enabled !== undefined) reminder.enabled = Boolean(data.enabled);
  if (data.time !== undefined) reminder.time = normalizeReminderTime_(data.time);
  if (Array.isArray(data.days)) {
    const days = data.days
      .map(Number)
      .filter(function (d) { return d >= 0 && d <= 6; });
    reminder.days = days.join(",");
  }
  if (data.timezone) reminder.timezone = String(data.timezone);
  // A changed time should still fire today if it is later than now. Saving the
  // same time again keeps today's "sent" mark, so it is never sent twice.
  if (reminder.time !== previousTime) reminder.lastSentDate = "";

  writeReminder_(found.sheet, reminder);
  if (reminder.enabled) ensureReminderTrigger_();
  return json_({ success: true, reminder: publicReminder_(reminder, user) });
}

function handleRegisterPushToken_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  const pushToken = String(data.pushToken || "").trim();
  if (!pushToken) return json_({ success: false, message: "Missing device token." });

  const found = findReminder_(user.username);
  const reminder = found.reminder || defaultReminder_(user.username);
  reminder.tokens = (reminder.tokens || []).filter(function (t) { return t.token !== pushToken; });
  const entry = {
    token: pushToken,
    platform: String(data.platform || "web"),
    updatedAt: new Date().toISOString(),
  };
  // New Android builds draw chat notifications themselves (with the unread count),
  // so they get chat pushes as data. Older builds keep normal notifications.
  if (String(data.capabilities || "").split(",").indexOf("chat_native_v1") !== -1) entry.nativeChat = true;
  reminder.tokens.push(entry);
  // Keep the 5 most recent devices.
  reminder.tokens = reminder.tokens.slice(-5);
  writeReminder_(found.sheet, reminder);
  if (reminder.enabled) ensureReminderTrigger_();
  return json_({ success: true, reminder: publicReminder_(reminder, user) });
}

function removePushToken_(username, pushToken) {
  const found = findReminder_(username);
  if (!found.reminder) return;
  const before = found.reminder.tokens.length;
  found.reminder.tokens = found.reminder.tokens.filter(function (t) { return t.token !== pushToken; });
  if (found.reminder.tokens.length !== before) writeReminder_(found.sheet, found.reminder);
}

function handleUnregisterPushToken_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  removePushToken_(user.username, String(data.pushToken || "").trim());
  return json_({ success: true });
}

function handleSendTestReminder_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  if (user.featureControls.reminder === "off") {
    return json_({ success: false, message: "Daily reminders are turned off for your account by the admin." });
  }
  const found = findReminder_(user.username);
  const reminder = found.reminder || defaultReminder_(user.username);
  if (!reminder.tokens.length) {
    return json_({ success: false, message: "No device is registered for notifications yet." });
  }
  const result = sendReminderToUser_(user, reminder, found.sheet);
  return json_({
    success: result.sent > 0,
    sent: result.sent,
    message: result.sent > 0 ? "Test notification sent." : result.error || "Could not send the notification.",
    summary: result.summary,
  });
}

// ---------- Today's summary ----------

function reminderDateKey_(value, sheetTz) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, sheetTz, "dd/MM/yyyy");
  }
  const s = String(value || "").trim().split("T")[0].split(" ")[0];
  let m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return ("0" + m[1]).slice(-2) + "/" + ("0" + m[2]).slice(-2) + "/" + m[3];
  m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return ("0" + m[3]).slice(-2) + "/" + ("0" + m[2]).slice(-2) + "/" + m[1];
  return "";
}

function capitalizeReminderName_(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
}

function formatRupees_(n) {
  const v = Math.round(Math.abs(Number(n) || 0));
  const s = String(v);
  if (s.length <= 3) return "₹" + s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return "₹" + rest + "," + last3;
}

// Mirrors the balance rules in PersonBalance.jsx so the numbers match the app.
function buildDailySummary_(user, timezone, forDate) {
  const sheetName =
    user.sheetName ||
    (user.role === "ADMIN" ? DEFAULT_TAB : "User_" + sanitizeSheetName_(user.username));
  const sheet = getUserSheet_(sheetName);
  const sheetTz = getSpreadsheet_().getSpreadsheetTimeZone();
  const todayKey = Utilities.formatDate(forDate || new Date(), timezone, "dd/MM/yyyy");
  const rows = sheet.getDataRange().getValues().slice(1).filter(function (r) {
    return String(r[1] || "").trim() !== "" && String(r[1]).toLowerCase() !== "person";
  });
  rows.sort(function (a, b) { return (Number(a[0]) || 0) - (Number(b[0]) || 0); });

  const balance = {};
  const closed = {};
  const today = { lent: 0, borrowed: 0, received: 0, paid: 0, lentTo: [], borrowedFrom: [], count: 0 };

  rows.forEach(function (r) {
    const person = capitalizeReminderName_(r[1]);
    const amount = parseFloat(r[2]) || 0;
    let type = String(r[3] || "").trim().toLowerCase();
    if (type === "click" || !type) type = "lent";
    const notes = String(r[5] || "").toLowerCase();
    if (balance[person] === undefined) balance[person] = 0;
    const before = balance[person];
    const isToday = reminderDateKey_(r[4], sheetTz) === todayKey;

    if (type.indexOf("settled") !== -1) {
      if (notes.indexOf("full payment") !== -1 || notes.indexOf("close account") !== -1) {
        if (isToday && before > 0) today.received += before;
        if (isToday && before < 0) today.paid += -before;
        balance[person] = 0;
        closed[person] = true;
      } else if (before > 0) {
        if (isToday) today.received += Math.min(amount, before);
        balance[person] = Math.max(0, before - amount);
      } else if (before < 0) {
        if (isToday) today.paid += Math.min(amount, -before);
        balance[person] = Math.min(0, before + amount);
      }
    } else if (type === "lent") {
      balance[person] = before + amount;
      closed[person] = false;
      if (isToday) {
        today.lent += amount;
        if (today.lentTo.indexOf(person) === -1) today.lentTo.push(person);
      }
    } else if (type === "borrowed") {
      balance[person] = before - amount;
      closed[person] = false;
      if (isToday) {
        today.borrowed += amount;
        if (today.borrowedFrom.indexOf(person) === -1) today.borrowedFrom.push(person);
      }
    } else if (type === "partial payment") {
      if (before > 0) {
        balance[person] = before - amount;
        if (isToday) today.received += amount;
      } else if (before < 0) {
        balance[person] = before + amount;
        if (isToday) today.paid += amount;
      }
      closed[person] = false;
    }
    if (isToday) today.count += 1;
  });

  let toGet = 0;
  let toPay = 0;
  Object.keys(balance).forEach(function (p) {
    const b = balance[p];
    if (closed[p] || Math.abs(b) < 0.01) return;
    if (b > 0) toGet += b;
    else toPay += -b;
  });

  return {
    date: todayKey,
    today: today,
    totals: { toGet: toGet, toPay: toPay, net: toGet - toPay },
  };
}

function formatReminderMessage_(summary, timezone, forDate) {
  const t = summary.today;
  const dayLabel = Utilities.formatDate(forDate || new Date(), timezone, "d MMM");
  // One short line: the lock screen shows no amounts or names, and tapping
  // opens the full day summary in the app.
  const body =
    t.count === 0
      ? "No new entries today"
      : t.count + (t.count === 1 ? " entry" : " entries") + " today · Tap to view";
  return {
    title: "Today's summary · " + dayLabel,
    body: body,
  };
}

// ---------- FCM sending ----------

// Returns { account } when the key is usable, otherwise { error } saying what is wrong.
function readFirebaseServiceAccount_() {
  const raw = PropertiesService.getScriptProperties().getProperty("FIREBASE_SERVICE_ACCOUNT");
  if (!raw || !String(raw).trim()) {
    return {
      error:
        "Script Property FIREBASE_SERVICE_ACCOUNT was not found in this Apps Script project. " +
        "Check the name (no spaces) and that it was saved.",
    };
  }
  let account;
  try {
    account = JSON.parse(String(raw).trim());
  } catch (e) {
    return {
      error:
        "FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole downloaded key file, " +
        "from the first { to the last }.",
    };
  }
  const missing = ["project_id", "client_email", "private_key"].filter(function (k) {
    return !account[k];
  });
  if (missing.length) {
    return {
      error:
        "FIREBASE_SERVICE_ACCOUNT is missing " + missing.join(", ") +
        ". Use the key from Firebase → Project settings → Service accounts → Generate new private key.",
    };
  }
  return { account: account };
}

function getFirebaseServiceAccount_() {
  return readFirebaseServiceAccount_().account || null;
}

/** Run from the editor to check the push setup; the result is shown in the Execution log. */
function checkPushSetup() {
  const result = readFirebaseServiceAccount_();
  if (result.error) {
    Logger.log("❌ " + result.error);
    return result.error;
  }
  try {
    getFcmAccessToken_(result.account);
  } catch (err) {
    Logger.log("❌ Key found but Google rejected it: " + err.message);
    return err.message;
  }
  const hasTrigger = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === "sendDueReminders";
  });
  const msg =
    "✅ Firebase key works (project " + result.account.project_id + "). " +
    (hasTrigger ? "Reminder trigger is installed." : "Now run installReminderTrigger once.");
  Logger.log(msg);
  return msg;
}

function base64UrlEncode_(value) {
  return Utilities.base64EncodeWebSafe(value).replace(/=+$/, "");
}

function getFcmAccessToken_(account) {
  return getServiceAccessToken_(account, "https://www.googleapis.com/auth/firebase.messaging", "fcm_access_token");
}

/** OAuth access token for the Firebase service account (cached ~50 min per scope). */
function getServiceAccessToken_(account, scope, cacheKey) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode_(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlEncode_(JSON.stringify({
    iss: account.client_email,
    scope: scope,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const signature = base64UrlEncode_(
    Utilities.computeRsaSha256Signature(header + "." + claims, account.private_key)
  );
  const res = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
    method: "post",
    payload: {
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: header + "." + claims + "." + signature,
    },
    muteHttpExceptions: true,
  });
  const body = JSON.parse(res.getContentText() || "{}");
  if (!body.access_token) {
    throw new Error("Firebase auth failed: " + (body.error_description || body.error || res.getResponseCode()));
  }
  cache.put(cacheKey, body.access_token, 3000);
  return body.access_token;
}

function sendFcmMessage_(account, accessToken, deviceToken, message) {
  const payload = {
    message: {
      token: deviceToken,
      notification: { title: message.title, body: message.body },
      data: { type: "daily_reminder", date: message.date || "" },
      android: {
        priority: "HIGH",
        notification: {
          channel_id: "daily_reminders",
          sound: "default",
          default_vibrate_timings: true,
          notification_priority: "PRIORITY_HIGH",
          tag: "ashflow_daily_reminder",
        },
      },
      webpush: {
        headers: { Urgency: "high", TTL: "21600" },
        notification: {
          title: message.title,
          body: message.body,
          icon: "./favicon.png",
          tag: "ashflow_daily_reminder",
          renotify: true,
        },
      },
    },
  };
  const res = UrlFetchApp.fetch(
    "https://fcm.googleapis.com/v1/projects/" + account.project_id + "/messages:send",
    {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + accessToken },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    }
  );
  const code = res.getResponseCode();
  const text = res.getContentText() || "";
  return {
    ok: code >= 200 && code < 300,
    // The device uninstalled the app or the token expired: forget it.
    invalidToken: code === 404 || (code === 400 && text.indexOf("INVALID_ARGUMENT") !== -1 && text.indexOf("token") !== -1) || text.indexOf("UNREGISTERED") !== -1,
    error: code >= 300 ? "FCM " + code + ": " + text.slice(0, 200) : "",
  };
}

/**
 * forDate = the reminder's intended moment (scheduled sends go out a little
 * early, possibly just before midnight); the summary and title use its date.
 * Leave it out (test reminder) to use now.
 */
function sendReminderToUser_(user, reminder, sheet, forDate) {
  const setup = readFirebaseServiceAccount_();
  if (setup.error) {
    return { sent: 0, error: "Push is not set up on the server yet: " + setup.error };
  }
  const account = setup.account;
  const summary = buildDailySummary_(user, reminder.timezone, forDate);
  const message = formatReminderMessage_(summary, reminder.timezone, forDate);
  message.date = summary.date;

  const accessToken = getFcmAccessToken_(account);
  let sent = 0;
  let lastError = "";
  const keep = [];
  (reminder.tokens || []).forEach(function (t) {
    const result = sendFcmMessage_(account, accessToken, t.token, message);
    if (result.ok) sent += 1;
    if (!result.invalidToken) keep.push(t);
    if (result.error) lastError = result.error;
  });
  if (keep.length !== reminder.tokens.length) {
    reminder.tokens = keep;
    writeReminder_(sheet, reminder);
  }
  return { sent: sent, error: lastError, summary: summary, message: message };
}

/**
 * Is this reminder row due right now? Returns { due, reason, todayKey, target, ... }.
 * Shared by sendDueReminders and checkReminders so both decide the same way.
 *
 * Everything is judged on the target clock (now + REMINDER_EARLY_OFFSET_SECONDS),
 * so a 17:05 reminder is due from 17:04:15. The date, weekday and "already sent"
 * key belong to the occurrence being sent: a 00:00 reminder sent at 23:59:15 on
 * the 31st is the 1st's reminder. Yesterday's occurrence is checked too, so a
 * late-evening reminder whose check only ran after midnight is still sent
 * (within the send window), for yesterday.
 * `target` in the result is a moment on the occurrence's date (for the summary).
 */
function reminderDueCheck_(reminder, now) {
  if (!reminder.username) return { due: false, reason: "no username" };
  if (!reminder.enabled) return { due: false, reason: "reminder is switched off (enabled = FALSE)" };
  if (!reminder.tokens.length) return { due: false, reason: "no device registered" };

  const target = reminderTargetClock_(now);
  let tz = reminder.timezone;
  let todayKey;
  try {
    todayKey = Utilities.formatDate(target, tz, "dd/MM/yyyy");
  } catch (e) {
    tz = "Asia/Kolkata";
    todayKey = Utilities.formatDate(target, tz, "dd/MM/yyyy");
  }
  const nowText = Utilities.formatDate(now, tz, "HH:mm:ss");
  const clock = "now " + nowText + " " + tz + ", sends " + REMINDER_EARLY_OFFSET_SECONDS + "s early";
  const targetParts = Utilities.formatDate(target, tz, "HH:mm:ss").split(":").map(Number);
  const dueParts = reminder.time.split(":").map(Number);
  const lateToday =
    targetParts[0] * 3600 + targetParts[1] * 60 + targetParts[2] - (dueParts[0] * 3600 + dueParts[1] * 60);
  const allowed = reminder.days.split(",").filter(function (d) { return d !== ""; }).map(Number);

  const occurrences = [
    { label: "today", at: target, key: todayKey, late: lateToday },
    {
      label: "yesterday",
      at: new Date(target.getTime() - 86400000),
      key: Utilities.formatDate(new Date(target.getTime() - 86400000), tz, "dd/MM/yyyy"),
      late: lateToday + 86400,
    },
  ];
  let reason = "";
  for (let i = 0; i < occurrences.length; i++) {
    const occ = occurrences[i];
    let why = "";
    // "u" gives ISO day 1 (Mon) … 7 (Sun); the app stores 0 (Sun) … 6 (Sat).
    const weekday = Number(Utilities.formatDate(occ.at, tz, "u")) % 7;
    if (occ.late < 0) why = "not due yet (due " + reminder.time + ", " + clock + ")";
    else if (occ.late > REMINDER_SEND_WINDOW_MINUTES * 60) {
      why = "missed: more than " + REMINDER_SEND_WINDOW_MINUTES + " min after " + reminder.time + " (" + clock + ")";
    } else if (reminder.lastSentDate === occ.key) why = "already sent today (last_sent_date = " + occ.key + ")";
    else if (allowed.indexOf(weekday) === -1) why = occ.label + " (day " + weekday + ") is not in days " + reminder.days;
    if (!why) {
      return {
        due: true,
        reason: "due now (" + reminder.time + " " + occ.label + ", " + clock + ")",
        todayKey: occ.key,
        target: occ.at,
        tz: tz,
        nowText: nowText,
      };
    }
    // Report today's reason; yesterday's only matters when it was the one in the window.
    if (!reason || (occ.late >= 0 && occ.late <= REMINDER_SEND_WINDOW_MINUTES * 60)) reason = why;
  }
  return { due: false, reason: reason, todayKey: todayKey, target: target, tz: tz, nowText: nowText };
}

/**
 * Run from the Apps Script editor when a scheduled reminder doesn't arrive.
 * The Execution log shows whether the 1-minute check is running and, for each
 * member, why their reminder would or wouldn't be sent right now.
 */
function checkReminders() {
  const lines = [];
  const props = PropertiesService.getScriptProperties();
  const triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === "sendDueReminders";
  });
  lines.push(
    "Reminder trigger: " + (triggers.length ? triggers.length + " installed" : "MISSING – run installReminderTrigger") +
    " (interval setting: " + (props.getProperty(REMINDER_TRIGGER_INTERVAL_KEY) || "unknown – run installReminderTrigger") + " min)"
  );
  const lastRun = Number(props.getProperty(REMINDER_LAST_RUN_KEY)) || 0;
  lines.push(
    "Last check ran: " + (lastRun ? Math.round((Date.now() - lastRun) / 60000) + " min ago" : "never") +
    (lastRun && Date.now() - lastRun > 10 * 60000 ? "  ← the trigger is NOT running" : "")
  );
  lines.push("Firebase key: " + (readFirebaseServiceAccount_().error || "OK"));
  lines.push("Server version: " + ASHFLOW_SERVER_VERSION + " (reminders go out " + REMINDER_EARLY_OFFSET_SECONDS + "s before their time)");

  const rows = getRemindersSheet_().getDataRange().getValues();
  const now = new Date();
  for (let i = 1; i < rows.length; i++) {
    const reminder = parseReminderRow_(rows[i], i + 1);
    if (!reminder.username) continue;
    const check = reminderDueCheck_(reminder, now);
    const user = findUserByUsername_(reminder.username);
    let blocked = "";
    if (!user) blocked = " | BLOCKED: user not found in Users sheet";
    else if (user.status !== "APPROVED") blocked = " | BLOCKED: account is " + user.status;
    else if (user.featureControls.reminder === "off") blocked = " | BLOCKED: admin turned reminders off for this member";
    const devices = reminder.tokens.map(function (t) { return t.platform || "?"; }).join(", ") || "none";
    lines.push(
      "@" + reminder.username + ": " + (reminder.enabled ? "ON" : "OFF") +
      " at " + reminder.time + " " + reminder.timezone +
      ", days " + reminder.days +
      ", devices [" + devices + "]" +
      ", last sent " + (reminder.lastSentDate || "never") +
      " → " + check.reason + blocked
    );
  }
  const msg = lines.join("\n");
  Logger.log(msg);
  return msg;
}

/**
 * Time-driven trigger: runs every minute and sends any reminder that is due
 * (REMINDER_EARLY_OFFSET_SECONDS ahead of its chosen time; see reminderDueCheck_).
 */
function sendDueReminders() {
  // Heartbeat: the app shows a warning if this hasn't run for a while.
  PropertiesService.getScriptProperties().setProperty(REMINDER_LAST_RUN_KEY, String(Date.now()));
  const lock = LockService.getScriptLock();
  // Wait briefly for a busy app request; a skipped run is retried a minute later.
  // (Waiting counts against the daily trigger run-time limit, so keep it short.)
  if (!lock.tryLock(10000)) return;
  try {
    if (!getFirebaseServiceAccount_()) return;
    const sheet = getRemindersSheet_();
    const rows = sheet.getDataRange().getValues();
    const now = new Date();

    for (let i = 1; i < rows.length; i++) {
      const reminder = parseReminderRow_(rows[i], i + 1);
      const check = reminderDueCheck_(reminder, now);
      if (!check.due) continue;

      const user = findUserByUsername_(reminder.username);
      if (!user || user.status !== "APPROVED") continue;
      if (user.featureControls.reminder === "off") continue;

      try {
        sendReminderToUser_(user, reminder, sheet, check.target);
      } catch (err) {
        Logger.log("Reminder for " + reminder.username + " failed: " + err.message);
      }
      // Mark as sent even on failure so a broken token doesn't retry every minute.
      reminder.lastSentDate = check.todayKey;
      writeReminder_(sheet, reminder);
    }
  } finally {
    lock.releaseLock();
  }
}

/**
 * Run once from the Apps Script editor to grant the "external request"
 * permission (UrlFetchApp) needed to send push reminders through Firebase.
 */
function authorizeReminders() {
  const res = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", { muteHttpExceptions: true });
  return "External requests authorized (HTTP " + res.getResponseCode() + ").";
}

// ==========================================
// CHAT: FIREBASE CUSTOM TOKENS
// ==========================================
// Chat runs on Firebase (free Spark plan). Instead of a second login, the app
// asks for a Firebase "custom token" here: Apps Script signs it with the same
// service account the reminders use, and the app signs in with
// signInWithCustomToken(). Only approved members get one (not the admin), so
// only Ash Flow members can use chat. No Cloud Functions needed.

/** Firebase uid for an Ash Flow user: "af" + their numeric id (no "_", so chat ids can use it). */
function chatUidFor_(user) {
  return "af" + String(user.id).replace(/[^A-Za-z0-9]/g, "");
}

function handleGetChatToken_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  if (String(user.role).toUpperCase() === "ADMIN") {
    return json_({ success: false, error: "CHAT_MEMBERS_ONLY", message: "Chat is only for member accounts." });
  }
  if (user.featureControls.chat !== "on") {
    return json_({ success: false, error: "CHAT_OFF", message: "Chat is turned off for your account by the admin." });
  }

  const setup = readFirebaseServiceAccount_();
  if (setup.error) return json_({ success: false, message: "Chat is not set up on the server yet: " + setup.error });
  const account = setup.account;

  const uid = chatUidFor_(user);
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode_(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlEncode_(JSON.stringify({
    iss: account.client_email,
    sub: account.client_email,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now,
    exp: now + 3600,
    uid: uid,
    // Security rules require ashflow == true and use username to stop impersonation.
    claims: { ashflow: true, username: String(user.username).toLowerCase() },
  }));
  const signature = base64UrlEncode_(
    Utilities.computeRsaSha256Signature(header + "." + claims, account.private_key)
  );

  return json_({
    success: true,
    customToken: header + "." + claims + "." + signature,
    uid: uid,
    username: String(user.username).toLowerCase(),
    name: String(user.fullName || user.username),
  });
}

/** Disables (and signs out) or re-enables a member's Firebase Auth account. */
function setFirebaseAccountDisabled_(account, uid, disabled) {
  const token = getServiceAccessToken_(account, "https://www.googleapis.com/auth/identitytoolkit", "identitytoolkit_access_token");
  const body = { localId: uid, disableUser: disabled };
  // Revoke existing sessions too: refresh tokens issued before now stop working.
  if (disabled) body.validSince = String(Math.floor(Date.now() / 1000));
  const res = UrlFetchApp.fetch(
    "https://identitytoolkit.googleapis.com/v1/projects/" + account.project_id + "/accounts:update",
    {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + token },
      payload: JSON.stringify(body),
      muteHttpExceptions: true,
    }
  );
  const code = res.getResponseCode();
  if (code >= 300 && res.getContentText().indexOf("USER_NOT_FOUND") === -1) {
    throw new Error("Firebase Auth " + code + ": " + res.getContentText().slice(0, 200));
  }
}

/**
 * Creates users/{uid} for a member who hasn't opened chat yet, in the same shape
 * the app writes (see src/features/chat/session.js). The app fills in the rest
 * (smaller photo, lastSeen) the first time they open Ash Flow.
 */
function createChatProfile_(account, headers, user) {
  const name = String(user.fullName || user.username || "Ash Flow user").trim().slice(0, 60);
  const avatar = String(user.avatar || "");
  const now = new Date().toISOString();
  const fields = {
    name: { stringValue: name },
    nameLower: { stringValue: name.toLowerCase() },
    username: { stringValue: String(user.username).toLowerCase() },
    // The rules allow photos up to 40,000 characters; larger ones are added by the app later.
    avatarUrl: { stringValue: avatar.indexOf("data:image") === 0 && avatar.length <= 40000 ? avatar : "" },
    headline: { stringValue: "" },
    skills: { arrayValue: {} },
    showInDirectory: { booleanValue: true },
    createdAt: { timestampValue: now },
  };
  const res = UrlFetchApp.fetch(
    "https://firestore.googleapis.com/v1/projects/" + account.project_id +
      "/databases/(default)/documents/users?documentId=" + encodeURIComponent(chatUidFor_(user)),
    {
      method: "post",
      contentType: "application/json",
      headers: headers,
      payload: JSON.stringify({ fields: fields }),
      muteHttpExceptions: true,
    }
  );
  const code = res.getResponseCode();
  if (code >= 300 && code !== 409) { // 409 = created meanwhile by the app
    throw new Error("Firestore " + code + ": " + res.getContentText().slice(0, 200));
  }
}

/**
 * Run once from the Apps Script editor (and again any time): makes sure every
 * approved member with Chat → Allowed has a chat profile, so they all appear in
 * People even if they've never opened the app. Results are in the Execution log.
 */
function syncAllChatProfiles() {
  const rows = getUsersSheet_().getDataRange().getValues();
  let done = 0;
  const failed = [];
  for (let i = 1; i < rows.length; i++) {
    const user = findUserByUsername_(rows[i][1]);
    if (!user || String(user.role).toUpperCase() === "ADMIN") continue;
    if (user.status !== "APPROVED" || user.featureControls.chat !== "on") continue;
    try {
      syncChatAccess_(user, true);
      done += 1;
    } catch (err) {
      failed.push(user.username + ": " + err.message);
    }
  }
  const msg = "Chat profiles ready for " + done + " member(s)." +
    (failed.length ? " Failed: " + failed.join(" | ") : "");
  Logger.log(msg);
  return msg;
}

/** Chat side effect of an account status change; never blocks the status change itself. */
function syncChatAfterStatusChange_(user, approved) {
  if (!user || !user.featureControls || user.featureControls.chat !== "on") return "";
  try {
    syncChatAccess_(user, approved);
    return "";
  } catch (err) {
    return " (Chat access not updated: " + err.message + ")";
  }
}

// ==========================================
// CHAT: PUSH NOTIFICATIONS FOR NEW MESSAGES
// ==========================================
// After sending a message the app calls "notify_chat" with the chat id and the
// new message's id. Nothing from the request is trusted: the sender comes from
// their Ash Flow session, and membership and the message text are read from
// Firestore with the service account. Recipients get a push on every device
// they registered (the same device list the daily reminder uses).

const CHAT_PUSH_CHANNEL = "chat_messages";

function firestoreDocUrl_(account, path) {
  return "https://firestore.googleapis.com/v1/projects/" + account.project_id +
    "/databases/(default)/documents/" + path;
}

/** GET a Firestore document; returns its fields, or null if it doesn't exist. */
function firestoreGetFields_(account, headers, path) {
  const res = UrlFetchApp.fetch(firestoreDocUrl_(account, path), { headers: headers, muteHttpExceptions: true });
  if (res.getResponseCode() === 404) return null;
  if (res.getResponseCode() >= 300) {
    throw new Error("Firestore " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
  }
  return JSON.parse(res.getContentText()).fields || {};
}

function firestoreStrings_(field) {
  const values = (field && field.arrayValue && field.arrayValue.values) || [];
  return values.map(function (v) { return v.stringValue; }).filter(Boolean);
}

function handleNotifyChat_(data) {
  const sender = requireApprovedUser_(data.token);
  if (!sender) return json_({ success: false, error: "UNAUTHORIZED", message: "Invalid or expired session." });
  if (sender.featureControls.chat !== "on") return json_({ success: false, message: "Chat is off for this account." });

  const chatId = String(data.chatId || "");
  const messageId = String(data.messageId || "");
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(chatId) || !/^[A-Za-z0-9]{1,64}$/.test(messageId)) {
    return json_({ success: false, message: "Invalid chat or message id." });
  }

  const setup = readFirebaseServiceAccount_();
  if (setup.error) return json_({ success: false, message: setup.error });
  const account = setup.account;
  const headers = {
    Authorization: "Bearer " + getServiceAccessToken_(account, "https://www.googleapis.com/auth/datastore", "firestore_access_token"),
  };

  const isGroup = chatId.indexOf("_") === -1;
  const base = (isGroup ? "groups/" : "chats/") + chatId;
  const chat = firestoreGetFields_(account, headers, base);
  const senderUid = chatUidFor_(sender);
  const members = chat ? firestoreStrings_(chat.members) : [];
  if (members.indexOf(senderUid) === -1) {
    return json_({ success: false, message: "You're not in this chat." });
  }
  const message = firestoreGetFields_(account, headers, base + "/messages/" + messageId);
  if (!message || !message.senderId || message.senderId.stringValue !== senderUid) {
    return json_({ success: false, message: "Message not found." });
  }
  // Each message is announced once, however often the app asks (checked only
  // after the sender and message are verified).
  const cache = CacheService.getScriptCache();
  const dedupeKey = "chatpush_" + chatId + "_" + messageId;
  if (cache.get(dedupeKey)) return json_({ success: true, sent: 0, duplicate: true });
  cache.put(dedupeKey, "1", 21600);

  const text = String((message.text && message.text.stringValue) || "").replace(/\s+/g, " ").trim();
  const preview = text.length > 140 ? text.slice(0, 137) + "…" : text;
  const senderName = String(sender.fullName || sender.username);
  const groupName = isGroup && chat.name ? chat.name.stringValue : "";
  const note = {
    title: isGroup ? groupName || "Group chat" : senderName,
    body: isGroup ? senderName.split(" ")[0] + ": " + preview : preview,
    chatId: chatId,
  };

  // Look everyone up once: Ash Flow accounts by chat uid, and device tokens by username.
  const accountsByUid = {};
  const userRows = getUsersSheet_().getDataRange().getValues();
  for (let i = 1; i < userRows.length; i++) {
    accountsByUid["af" + String(userRows[i][0]).replace(/[^A-Za-z0-9]/g, "")] = {
      username: String(userRows[i][1]).toLowerCase(),
      status: userRows[i][6],
      chat: parseFeatureControls_(userRows[i][23]).chat,
    };
  }
  const tokensByUser = {};
  const reminderRows = getRemindersSheet_().getDataRange().getValues();
  for (let r = 1; r < reminderRows.length; r++) {
    tokensByUser[String(reminderRows[r][0]).toLowerCase()] = parseReminderRow_(reminderRows[r], r + 1).tokens;
  }

  const recipients = members.filter(function (uid) {
    if (uid === senderUid) return false;
    const recipient = accountsByUid[uid];
    if (!recipient || recipient.status !== "APPROVED" || recipient.chat !== "on") return false;
    if (!(tokensByUser[recipient.username] || []).length) return false;
    // In groups, someone who blocked the sender doesn't get their messages pushed.
    if (isGroup && firestoreGetFields_(account, headers, "users/" + uid + "/blocked/" + senderUid)) return false;
    return true;
  });
  if (!recipients.length) return json_({ success: true, sent: 0 });

  // Badge numbers: this chat's unread count (Android sums these per chat) and
  // the recipient's total unread across all chats (web / iPhone app icon).
  const totals = totalUnreadByUid_(account, headers, recipients);
  const pushToken = getFcmAccessToken_(account);
  let sent = 0;
  recipients.forEach(function (uid) {
    const chatUnread = Math.max(1, firestoreUnreadFor_(chat, uid));
    const badgeNote = {
      title: note.title,
      body: note.body,
      chatId: note.chatId,
      chatUnread: chatUnread,
      totalUnread: Math.max(chatUnread, totals[uid] || 0),
    };
    (tokensByUser[accountsByUid[uid].username] || []).forEach(function (t) {
      if (sendChatPush_(account, pushToken, t, badgeNote)) sent += 1;
    });
  });
  return json_({ success: true, sent: sent });
}

/** A chat/group document's unread count for one member (0 if missing). */
function firestoreUnreadFor_(fields, uid) {
  const map = fields && fields.unread && fields.unread.mapValue && fields.unread.mapValue.fields;
  const value = map && map[uid];
  if (!value) return 0;
  return Number(value.integerValue || value.doubleValue || 0) || 0;
}

/**
 * Total unread messages for each member across their private chats and groups.
 * Two small queries per member, run in parallel; a failed query counts as 0.
 */
function totalUnreadByUid_(account, headers, uids) {
  const url = "https://firestore.googleapis.com/v1/projects/" + account.project_id +
    "/databases/(default)/documents:runQuery";
  const requests = [];
  const owners = [];
  uids.forEach(function (uid) {
    ["chats", "groups"].forEach(function (collection) {
      owners.push(uid);
      requests.push({
        url: url,
        method: "post",
        contentType: "application/json",
        headers: headers,
        muteHttpExceptions: true,
        payload: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: collection }],
            where: {
              fieldFilter: {
                field: { fieldPath: "members" },
                op: "ARRAY_CONTAINS",
                value: { stringValue: uid },
              },
            },
            select: { fields: [{ fieldPath: "unread." + uid }] },
          },
        }),
      });
    });
  });
  const totals = {};
  let responses = [];
  try {
    responses = UrlFetchApp.fetchAll(requests);
  } catch (err) {
    Logger.log("Unread count lookup failed: " + err.message);
    return totals;
  }
  responses.forEach(function (res, i) {
    const uid = owners[i];
    totals[uid] = totals[uid] || 0;
    if (res.getResponseCode() >= 300) return;
    let rows = [];
    try {
      rows = JSON.parse(res.getContentText()) || [];
    } catch (e) {
      rows = [];
    }
    rows.forEach(function (row) {
      if (row && row.document) totals[uid] += firestoreUnreadFor_(row.document.fields, uid);
    });
  });
  return totals;
}

function sendChatPush_(account, accessToken, device, note) {
  const deviceToken = device.token;
  const payload = device.nativeChat
    ? {
        // Data only: the Ash Flow Android app builds the notification itself and
        // sets the unread count in the ways each phone's launcher reads it.
        message: {
          token: deviceToken,
          data: {
            type: "chat_message",
            chatId: note.chatId,
            title: note.title,
            body: note.body,
            badge: String(note.totalUnread || 0),
            chatUnread: String(note.chatUnread || 1),
          },
          android: { priority: "HIGH", ttl: "86400s" },
        },
      }
    : chatNotificationPayload_(deviceToken, note);
  const res = UrlFetchApp.fetch(
    "https://fcm.googleapis.com/v1/projects/" + account.project_id + "/messages:send",
    {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + accessToken },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    }
  );
  return res.getResponseCode() < 300;
}

/** Normal notification push (web, iPhone, and Android builds older than the native chat notifier). */
function chatNotificationPayload_(deviceToken, note) {
  return {
    message: {
      token: deviceToken,
      notification: { title: note.title, body: note.body },
      // Data values must be strings. "badge" = total unread (the web app sets its icon badge from it).
      data: {
        type: "chat_message",
        chatId: note.chatId,
        badge: String(note.totalUnread || 0),
        chatUnread: String(note.chatUnread || 0),
      },
      android: {
        priority: "HIGH",
        notification: {
          channel_id: CHAT_PUSH_CHANNEL,
          sound: "default",
          default_vibrate_timings: true,
          notification_priority: "PRIORITY_HIGH",
          tag: "chat_" + note.chatId, // newest message replaces the older one for the same chat
          // Launchers show the sum of these numbers as the app icon badge, so
          // each chat's notification carries that chat's unread count.
          notification_count: note.chatUnread || 1,
        },
      },
      apns: {
        payload: { aps: { badge: note.totalUnread || 0, sound: "default" } },
      },
      webpush: {
        headers: { Urgency: "high", TTL: "86400" },
        notification: {
          title: note.title,
          body: note.body,
          icon: "./favicon.png",
          tag: "chat_" + note.chatId,
          renotify: true,
        },
      },
    },
  };
}

/** Run once from the Apps Script editor to start the every-minute reminder check. */
function installReminderTrigger() {
  createReminderTrigger_();
  getRemindersSheet_();
  return "Reminder trigger installed (every " + REMINDER_TRIGGER_MINUTES + " minute(s)).";
}

// ==========================================
// ADMIN: PER-MEMBER FEATURE CONTROLS
// ==========================================
function handleAdminSetFeatureControls_(data) {
  const adminUser = findUserByToken_(data.token);
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.status !== "APPROVED") {
    return json_({ success: false, message: "Unauthorized. Admin privileges required." });
  }
  const target = findUserByUsername_(data.targetUsername);
  if (!target) return json_({ success: false, message: "User not found." });

  const previous = target.featureControls;
  const controls = parseFeatureControls_(data.controls);
  const sheet = getUsersSheet_();
  ensureSheetCapacity_(sheet, USERS_HEADERS.length);
  sheet.getRange(target.rowIndex, FEATURE_CONTROLS_COL).setValue(JSON.stringify(controls));

  logPremiumAudit_({
    userId: target.id,
    username: target.username,
    action: "FEATURE_CONTROLS",
    prevStatus: JSON.stringify(previous),
    newStatus: JSON.stringify(controls),
    adminId: adminUser.id,
    adminUsername: adminUser.username,
    notes: "Admin changed member feature controls",
    paymentStatus: "N/A",
  });

  // Chat switched on/off: lock or unlock the member's chat profile in Firestore
  // straight away (security rules stop a disabled member at once).
  let chatNote = "";
  if (previous.chat !== controls.chat) {
    try {
      syncChatAccess_(target, controls.chat === "on" && target.status === "APPROVED");
    } catch (err) {
      chatNote = " Chat profile not updated: " + err.message;
    }
  }

  return json_({ success: true, featureControls: controls, message: chatNote ? chatNote.trim() : undefined });
}

/**
 * Turns a member's chat access off or on, everywhere at once:
 *  1. Firebase Auth account disabled (and its sessions revoked), so a phone
 *     that is still signed in loses chat at its next token refresh (≤ 1 hour).
 *  2. Firestore profile users/{uid}.disabled — the security rules refuse every
 *     chat read and write for a disabled member straight away.
 * Members who never opened chat have no account/profile yet: nothing to change.
 */
function syncChatAccess_(user, enabled) {
  const setup = readFirebaseServiceAccount_();
  if (setup.error) throw new Error(setup.error);
  const account = setup.account;
  setFirebaseAccountDisabled_(account, chatUidFor_(user), !enabled);
  const token = getServiceAccessToken_(account, "https://www.googleapis.com/auth/datastore", "firestore_access_token");
  const docUrl =
    "https://firestore.googleapis.com/v1/projects/" + account.project_id +
    "/databases/(default)/documents/users/" + chatUidFor_(user);
  const headers = { Authorization: "Bearer " + token };

  const getRes = UrlFetchApp.fetch(docUrl, { headers: headers, muteHttpExceptions: true });
  if (getRes.getResponseCode() === 404) {
    // Never opened chat: create their profile now so they show up in People
    // straight away (others can send them a request while they're offline).
    if (enabled) createChatProfile_(account, headers, user);
    return;
  }
  if (getRes.getResponseCode() >= 300) {
    throw new Error("Firestore " + getRes.getResponseCode() + ": " + getRes.getContentText().slice(0, 200));
  }
  const fields = JSON.parse(getRes.getContentText()).fields || {};
  const bool = function (name) {
    return fields[name] && fields[name].booleanValue === true;
  };

  let update;
  if (enabled) {
    update = {
      disabled: { booleanValue: false },
      showInDirectory: { booleanValue: fields.visibleBeforeDisable ? bool("visibleBeforeDisable") : bool("showInDirectory") },
    };
  } else {
    if (bool("disabled")) return; // already off
    update = {
      disabled: { booleanValue: true },
      visibleBeforeDisable: { booleanValue: bool("showInDirectory") },
      showInDirectory: { booleanValue: false },
    };
  }

  const mask = Object.keys(update).map(function (k) { return "updateMask.fieldPaths=" + k; }).join("&");
  const patchRes = UrlFetchApp.fetch(docUrl + "?" + mask + "&currentDocument.exists=true", {
    method: "patch",
    contentType: "application/json",
    headers: headers,
    payload: JSON.stringify({ fields: update }),
    muteHttpExceptions: true,
  });
  if (patchRes.getResponseCode() >= 300) {
    throw new Error("Firestore " + patchRes.getResponseCode() + ": " + patchRes.getContentText().slice(0, 200));
  }
}

// ==========================================
// ASH MAAL INTEGRATION
// ==========================================
// Ash Maal (the income & expense app) sends payments the member marked as loans.
// Each one becomes a normal row in the member's own sheet, so balances, reports
// and reminders treat it exactly like an entry made in Ash Flow.
//
// Auth is a per-member connection key, created and revoked in Settings. Only a
// SHA-256 hash of it is stored, in Script Properties:
//   ASHMAAL_KEY_<hash>      → username
//   ASHMAAL_USER_<username> → { hash, createdAt, hint }
// Apps Script web apps can't read request headers, so the key travels in the body.
const ASHMAAL_EVENTS_SHEET_NAME = "Ashmaal_Events";
const ASHMAAL_EVENTS_HEADERS = [
  "event_id",
  "username",
  "transaction_id",
  "kind",
  "type",
  "person",
  "amount",
  "received_at",
];
const ASHMAAL_KEY_PROP_PREFIX = "ASHMAAL_KEY_";
const ASHMAAL_USER_PROP_PREFIX = "ASHMAAL_USER_";
const ASHMAAL_LOAN_KINDS = ["lent", "borrowed", "repaid_to_me", "repaid_by_me"];
const ASHMAAL_METHODS = ["Cash", "GPay", "Bank"];
// ₹10 crore. Rejects typos and paise/rupee mix-ups.
const ASHMAAL_MAX_AMOUNT = 100000000;

function sha256Hex_(value) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );
  return bytes.map(function (b) { return ("0" + (b & 0xff).toString(16)).slice(-2); }).join("");
}

// Same rule as capitalizeName() in the app, so names group with existing entries.
function capitalizePersonName_(name) {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); })
    .join(" ");
}

function userSheetName_(user) {
  return user.sheetName || (user.role === "ADMIN" ? DEFAULT_TAB : "User_" + sanitizeSheetName_(user.username));
}

function ashmaalUserPropKey_(username) {
  return ASHMAAL_USER_PROP_PREFIX + String(username || "").trim().toLowerCase();
}

function readAshmaalKeyInfo_(username) {
  const raw = PropertiesService.getScriptProperties().getProperty(ashmaalUserPropKey_(username));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function deleteAshmaalKey_(username) {
  const props = PropertiesService.getScriptProperties();
  const info = readAshmaalKeyInfo_(username);
  if (info && info.hash) props.deleteProperty(ASHMAAL_KEY_PROP_PREFIX + info.hash);
  props.deleteProperty(ashmaalUserPropKey_(username));
}

// Exact username match (findUserByUsername_ also matches full names).
function findUserByExactUsername_(username) {
  const want = String(username || "").trim().toLowerCase();
  if (!want) return null;
  const rows = getUsersSheet_().getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][1]).trim().toLowerCase() === want) {
      return {
        username: rows[i][1],
        fullName: rows[i][4],
        role: rows[i][5],
        status: rows[i][6],
        sheetName: rows[i][7],
      };
    }
  }
  return null;
}

// The approved member a connection key belongs to, or null.
function findUserByAshmaalKey_(key) {
  const clean = String(key || "").trim();
  if (clean.length < 32) return null;
  const hash = sha256Hex_(clean);
  const username = PropertiesService.getScriptProperties().getProperty(ASHMAAL_KEY_PROP_PREFIX + hash);
  if (!username) return null;
  const user = findUserByExactUsername_(username);
  if (!user || user.status !== "APPROVED") return null;
  const info = readAshmaalKeyInfo_(user.username);
  if (!info || info.hash !== hash) return null; // replaced by a newer key
  return user;
}

function ashmaalUnauthorized_() {
  return {
    success: false,
    error: "UNAUTHORIZED",
    message: "This connection key isn't valid. Create a new one in Ash Flow → Settings → Ash Maal.",
  };
}

function tokenUnauthorized_() {
  return { success: false, error: "UNAUTHORIZED", message: "Please sign in again." };
}

// ---------- Connection key (called by the Ash Flow app, token auth) ----------

function handleAshmaalKeyStatus_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_(tokenUnauthorized_());
  const info = readAshmaalKeyInfo_(user.username);
  return json_({
    success: true,
    connected: Boolean(info && info.hash),
    createdAt: (info && info.createdAt) || "",
    hint: (info && info.hint) || "",
  });
}

function handleAshmaalKeyCreate_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_(tokenUnauthorized_());

  // One key per member: a new key replaces (and disables) the old one.
  deleteAshmaalKey_(user.username);

  // getUuid() is java.util.UUID.randomUUID(), backed by SecureRandom: two give 244 random bits.
  const key = "ashflow_" + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  const hash = sha256Hex_(key);
  const createdAt = new Date().toISOString();
  const hint = key.slice(-4);
  const props = PropertiesService.getScriptProperties();
  props.setProperty(ASHMAAL_KEY_PROP_PREFIX + hash, String(user.username));
  props.setProperty(
    ashmaalUserPropKey_(user.username),
    JSON.stringify({ hash: hash, createdAt: createdAt, hint: hint })
  );

  // The only time the key is returned. It can't be shown again.
  return json_({ success: true, key: key, createdAt: createdAt, hint: hint });
}

function handleAshmaalKeyRevoke_(data) {
  const user = requireApprovedUser_(data.token);
  if (!user) return json_(tokenUnauthorized_());
  deleteAshmaalKey_(user.username);
  return json_({ success: true, connected: false });
}

// ---------- Balances (mirrors PersonBalance.jsx) ----------

// person → { balance, closed }. Balance: + they owe the member, − the member owes them.
function ashmaalPersonBalances_(rows) {
  const sorted = rows
    .filter(function (r) {
      const p = String(r[1] || "").trim();
      return p !== "" && p.toLowerCase() !== "person";
    })
    .sort(function (a, b) { return (Number(a[0]) || 0) - (Number(b[0]) || 0); });

  const balances = {};
  sorted.forEach(function (r) {
    const person = capitalizePersonName_(r[1]);
    const amount = parseFloat(r[2]) || 0;
    const type = String(r[3] || "").trim().toLowerCase();
    const notes = String(r[5] || "").toLowerCase();
    if (!balances[person]) balances[person] = { balance: 0, closed: false };
    const entry = balances[person];

    if (type.indexOf("settled") !== -1) {
      if (notes.indexOf("full payment") !== -1 || notes.indexOf("close account") !== -1) {
        entry.balance = 0;
        entry.closed = true;
      } else if (entry.balance > 0) {
        entry.balance = Math.max(0, entry.balance - amount);
      } else if (entry.balance < 0) {
        entry.balance = Math.min(0, entry.balance + amount);
      }
    } else if (type === "lent") {
      entry.balance += amount;
      entry.closed = false;
    } else if (type === "borrowed") {
      entry.balance -= amount;
      entry.closed = false;
    } else if (type === "partial payment") {
      if (entry.balance > 0) entry.balance -= amount;
      else if (entry.balance < 0) entry.balance += amount;
      entry.closed = false;
    }
  });
  return balances;
}

function openBalance_(entry) {
  if (!entry || entry.closed) return 0;
  const b = Math.round(entry.balance * 100) / 100;
  return Math.abs(b) < 0.01 ? 0 : b;
}

function ashmaalPeopleList_(balances) {
  return Object.keys(balances)
    .map(function (name) { return { name: name, balance: openBalance_(balances[name]) }; })
    .sort(function (a, b) {
      return Math.abs(b.balance) - Math.abs(a.balance) || a.name.localeCompare(b.name);
    })
    .slice(0, 500);
}

// ---------- Called by Ash Maal (connection-key auth) ----------

// Checks the key and returns who it belongs to plus their people and balances,
// which Ash Maal uses for name suggestions and "Rahul owes you ₹3,000" hints.
function handleAshmaalStatus_(data) {
  const user = findUserByAshmaalKey_(data.key);
  if (!user) return json_(ashmaalUnauthorized_());
  const rows = getUserSheet_(userSheetName_(user)).getDataRange().getValues();
  return json_({
    success: true,
    user: { username: String(user.username), fullName: String(user.fullName || user.username) },
    people: ashmaalPeopleList_(ashmaalPersonBalances_(rows)),
  });
}

function getAshmaalEventsSheet_() {
  const spreadsheet = getSpreadsheet_();
  let sheet = spreadsheet.getSheetByName(ASHMAAL_EVENTS_SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(ASHMAAL_EVENTS_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(ASHMAAL_EVENTS_HEADERS);
    sheet.getRange(1, 1, 1, ASHMAAL_EVENTS_HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findAshmaalEvent_(sheet, username, eventId) {
  const rows = sheet.getDataRange().getValues();
  const u = String(username).toLowerCase();
  for (let i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === eventId && String(rows[i][1]).toLowerCase() === u) {
      return { transactionId: String(rows[i][2]), type: String(rows[i][4]), person: String(rows[i][5]) };
    }
  }
  return null;
}

// Free text going into a sheet cell. A leading = + - @ would make Sheets treat it as a formula.
function cleanAshmaalText_(value, maxLen) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[=+\-@\s]+/, "")
    .slice(0, maxLen)
    .trim();
}

function parseAshmaalEvent_(raw) {
  if (!raw || typeof raw !== "object") return { error: "Missing event." };

  const id = String(raw.id || "").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(id)) return { error: "Missing or invalid event id." };

  const kind = String(raw.kind || "").trim();
  if (ASHMAAL_LOAN_KINDS.indexOf(kind) === -1) return { error: "Unknown loan kind." };

  const person = capitalizePersonName_(cleanAshmaalText_(raw.person, 60));
  if (!person) return { error: "Missing person." };

  const amount = Math.round(Number(raw.amount) * 100) / 100;
  if (!isFinite(amount) || amount <= 0 || amount > ASHMAAL_MAX_AMOUNT) {
    return { error: "Amount must be a positive number of rupees." };
  }

  const m = String(raw.date || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return { error: "Date must be YYYY-MM-DD." };

  const method = ASHMAAL_METHODS.indexOf(String(raw.method)) !== -1 ? String(raw.method) : "Bank";

  return {
    event: {
      id: id,
      kind: kind,
      person: person,
      amount: amount,
      date: m[3] + "/" + m[2] + "/" + m[1], // the app's DD/MM/YYYY
      method: method,
      note: cleanAshmaalText_(raw.note, 200),
    },
  };
}

// Records one loan event. Runs under the script lock (see doPost).
//   lent          → Lent
//   borrowed      → Borrowed
//   repaid_to_me  → Partial Payment, or Settled when it clears what they owe
//   repaid_by_me  → Partial Payment, or Settled when it clears what the member owes
function handleAshmaalLoan_(data) {
  const user = findUserByAshmaalKey_(data.key);
  if (!user) return json_(ashmaalUnauthorized_());

  const parsed = parseAshmaalEvent_(data.event);
  if (parsed.error) return json_({ success: false, error: "INVALID_EVENT", message: parsed.error });
  const ev = parsed.event;
  const username = String(user.username);

  const sheet = getUserSheet_(userSheetName_(user));
  const rows = sheet.getDataRange().getValues();
  const eventsSheet = getAshmaalEventsSheet_();

  // Each Ash Maal transaction is recorded once, however many times it is sent.
  const seen = findAshmaalEvent_(eventsSheet, username, ev.id);
  if (seen) {
    return json_({
      success: true,
      duplicate: true,
      id: seen.transactionId,
      type: seen.type,
      person: seen.person,
      balance: openBalance_(ashmaalPersonBalances_(rows)[seen.person]),
      extra: 0,
    });
  }

  const before = openBalance_(ashmaalPersonBalances_(rows)[ev.person]);
  let type;
  let extra = 0;
  if (ev.kind === "lent") {
    type = "Lent";
  } else if (ev.kind === "borrowed") {
    type = "Borrowed";
  } else {
    const open = ev.kind === "repaid_to_me" ? Math.max(0, before) : Math.max(0, -before);
    if (open <= 0) {
      return json_({
        success: false,
        error: "NO_OPEN_BALANCE",
        message:
          ev.kind === "repaid_to_me"
            ? ev.person + " doesn't owe you anything in Ash Flow."
            : "You don't owe " + ev.person + " anything in Ash Flow.",
        person: ev.person,
        balance: before,
      });
    }
    if (ev.amount >= open - 0.005) {
      type = "Settled";
      extra = Math.max(0, Math.round((ev.amount - open) * 100) / 100);
    } else {
      type = "Partial Payment";
    }
  }

  const noteParts = [];
  // The app reads this phrase to close the account (balance → 0, moves to Settled).
  if (type === "Settled") noteParts.push("Full payment to close account");
  if (ev.note) noteParts.push(ev.note);
  noteParts.push("via Ash Maal");
  const notes = noteParts.join(" · ");

  // Row ids are creation times (the app sorts by them), kept unique within the sheet.
  let maxId = 0;
  for (let i = 1; i < rows.length; i++) maxId = Math.max(maxId, Number(rows[i][0]) || 0);
  const rowId = String(Math.max(Date.now(), maxId + 1));
  const row = [rowId, ev.person, ev.amount, type, ev.date, notes, ev.method];
  sheet.appendRow(row);

  const nowIso = new Date().toISOString();
  getAuditSheet_().appendRow([
    "audit_" + Date.now() + "_" + Utilities.getUuid().slice(0, 6),
    rowId,
    "CREATE",
    "{}",
    JSON.stringify({
      id: rowId,
      person: ev.person,
      amount: ev.amount,
      type: type,
      date: ev.date,
      notes: notes,
      method: ev.method,
    }),
    nowIso,
    username,
    "Added from Ash Maal",
  ]);
  eventsSheet.appendRow([ev.id, username, rowId, ev.kind, type, ev.person, ev.amount, nowIso]);

  rows.push(row);
  return json_({
    success: true,
    duplicate: false,
    id: rowId,
    type: type,
    person: ev.person,
    balance: openBalance_(ashmaalPersonBalances_(rows)[ev.person]),
    extra: extra,
  });
}
