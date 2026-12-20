// Firebase is used only to sign people in (email and password, or Google). Everything else is
// in the TogetherPlan API (see lib/api.ts). These values aren't secrets: Firebase web config is
// built into every site that uses it.
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const missing = Object.entries({
  NEXT_PUBLIC_FIREBASE_API_KEY: firebaseConfig.apiKey,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: firebaseConfig.authDomain,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: firebaseConfig.projectId,
})
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length > 0) {
  console.error(
    `Firebase isn't set up. Add these to .env.local (see .env.example) and restart the dev server:\n` +
      missing.map((name) => `- ${name}`).join('\n'),
  );
}

const app: FirebaseApp | null = missing.length === 0 ? (getApps().length ? getApp() : initializeApp(firebaseConfig)) : null;

/** Null only when the Firebase settings are missing. */
export const auth: Auth | null = app ? getAuth(app) : null;
