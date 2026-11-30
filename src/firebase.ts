// CatchUpCard — Firebase setup.
//
// HOW TO CONNECT YOUR REAL PROJECT (do this in your own browser):
//   1. Go to https://console.firebase.google.com → create a project.
//   2. Add a Web app → copy the firebaseConfig object.
//   3. Paste it into `firebaseConfig` below, replacing the placeholders.
//      (Or set VITE_FIREBASE_API_KEY etc. in a .env file — see README.)
//   4. In the console: Build → App Check → register the web app, enable the
//      debug provider for local testing, and add your reCAPTCHA v3 site key
//      as VITE_APPCHECK_RECAPTCHA_KEY for production.
//   5. Enable Firestore (Build → Firestore Database) for the CHW dashboard
//      sync. The app works fully offline without it — children are stored
//      in localStorage until Firestore is configured.
//
// WITHOUT a real config the app still runs and demos fully: AI calls are
// skipped with an honest on-screen message, and the card is read from the
// synthetic DEMO card or from dates you type in. Nothing is faked as a
// live AI result — the badge always says which path actually ran.

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'YOUR_FIREBASE_API_KEY',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? 'YOUR_PROJECT.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'YOUR_PROJECT_ID',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? 'YOUR_PROJECT.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? 'YOUR_SENDER_ID',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? 'YOUR_APP_ID',
};

/** True only when a real (non-placeholder) config is present. */
export const isFirebaseConfigured: boolean =
  typeof firebaseConfig.apiKey === 'string' &&
  firebaseConfig.apiKey !== '' &&
  !firebaseConfig.apiKey.startsWith('YOUR_');

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let ai: AI | null = null;
let appCheckError: string | null = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);

    // App Check: debug token in dev so local testing works without a
    // reCAPTCHA key. In production set VITE_APPCHECK_RECAPTCHA_KEY.
    // See https://firebase.google.com/docs/app-check/web/debug-provider
    if (import.meta.env.DEV) {
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    const recaptchaKey = import.meta.env.VITE_APPCHECK_RECAPTCHA_KEY as string | undefined;
    if (recaptchaKey) {
      initializeAppCheck(app, { provider: new ReCaptchaV3Provider(recaptchaKey), isTokenAutoRefreshEnabled: true });
    }

    db = getFirestore(app);
    // Firestore offline persistence is on by default in the web SDK v13
    // (persistent local cache); the local child list also lives in
    // localStorage, so the app works with no network at all.
    ai = getAI(app, { backend: new GoogleAIBackend() });
  } catch (err) {
    appCheckError = err instanceof Error ? err.message : String(err);
    app = null;
    db = null;
    ai = null;
  }
}

export { app, db, ai, appCheckError };
