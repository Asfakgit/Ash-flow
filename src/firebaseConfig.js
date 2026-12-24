/*
 * Firebase web settings for Ash Flow (project ash-flow-29866).
 *
 * These values are public by design: every browser that opens Ash Flow
 * downloads them, and Firebase protects the data with the security rules in
 * firestore.rules / database.rules.json, not by hiding this config.
 *
 * The VITE_FIREBASE_* environment variables (.env locally, Vercel settings in
 * production) take priority. If one is missing or obviously wrong — e.g. the
 * VAPID key pasted into the API key — the built-in value below is used, so a
 * typo in the hosting settings can't break chat or reminders.
 */
const BUILT_IN = {
  apiKey: "AIzaSyA-eCx0S0YBVQIhGjYg7yqi3ZWtQfght4Q",
  authDomain: "ash-flow-29866.firebaseapp.com",
  projectId: "ash-flow-29866",
  storageBucket: "ash-flow-29866.firebasestorage.app",
  messagingSenderId: "1026761808313",
  appId: "1:1026761808313:web:5e6f215a8301240a84fe68",
  databaseURL: "https://ash-flow-29866-default-rtdb.asia-southeast1.firebasedatabase.app/",
  vapidKey: "BLkg0KCbZA5QEhON1eUOVRCEprAHP2w2IdniyTjJoNB9qLTgj1qsGpLFJg71F-eW182YdiQemN4VXC2nH0jS6M8",
};

// Use the environment value only when it looks like the right kind of value.
// Read each one by its full name: passing import.meta.env around as an object makes
// Vite copy every VITE_ variable, secret or not, into the published app.
const pick = (value, fallback, looksValid) => {
  const clean = String(value || "").trim().replace(/^["']|["']$/g, "");
  return clean && looksValid(clean) ? clean : fallback;
};

export const firebaseConfig = {
  apiKey: pick(import.meta.env.VITE_FIREBASE_API_KEY, BUILT_IN.apiKey, (v) => /^AIza[\w-]{35}$/.test(v)),
  authDomain: pick(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, BUILT_IN.authDomain, (v) => /^[\w.-]+\.[a-z]{2,}$/i.test(v)),
  projectId: pick(import.meta.env.VITE_FIREBASE_PROJECT_ID, BUILT_IN.projectId, (v) => /^[a-z0-9-]{4,40}$/.test(v)),
  storageBucket: pick(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, BUILT_IN.storageBucket, (v) => /^[\w.-]+$/.test(v)),
  messagingSenderId: pick(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID, BUILT_IN.messagingSenderId, (v) => /^\d{6,}$/.test(v)),
  appId: pick(import.meta.env.VITE_FIREBASE_APP_ID, BUILT_IN.appId, (v) => /^\d+:\d+:web:[0-9a-f]+$/.test(v)),
  databaseURL: pick(import.meta.env.VITE_FIREBASE_DATABASE_URL, BUILT_IN.databaseURL, (v) => /^https:\/\/[\w.-]+\/?$/.test(v)),
};

/** Web push key for the daily reminder (Firebase → Cloud Messaging → Web Push certificates). */
export const firebaseVapidKey = pick(import.meta.env.VITE_FIREBASE_VAPID_KEY, BUILT_IN.vapidKey, (v) => /^B[\w-]{80,}$/.test(v));
