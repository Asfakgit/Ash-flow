/*
 * The one place Firebase is set up for chat: the app, Auth, Firestore and the
 * Realtime Database. Everything in src/features/chat imports from here.
 *
 * This file is only ever loaded with a dynamic import() (see
 * src/features/chat/ChatProvider.jsx), so Firebase stays out of the main bundle
 * and the rest of Ash Flow loads exactly as fast as before.
 *
 * Config comes from VITE_FIREBASE_* environment variables (.env / Vercel).
 */
import { initializeApp, getApps } from "firebase/app";
import {
  initializeAuth,
  getAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
};

/** True when every value chat needs is present. */
export const chatConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId && firebaseConfig.databaseURL
);

// The daily-reminder code may have created the app already (same config), so reuse it.
export const app = getApps()[0] || initializeApp(firebaseConfig);

// initializeAuth without a popup/redirect resolver: chat only signs in with a
// custom token, and this form also works inside the Android/iOS app WebView.
let authInstance;
try {
  authInstance = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
} catch {
  authInstance = getAuth(app); // already initialised (hot reload)
}
export const auth = authInstance;

export const db = getFirestore(app);

// Pass the URL explicitly in case the reminder code created the app without it.
export const rtdb = firebaseConfig.databaseURL ? getDatabase(app, firebaseConfig.databaseURL) : null;
