import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

function isLocalHostname(hostname = '') {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.local')
  );
}

/**
 * Resolve Firebase authDomain.
 * Supports same-origin authDomain on HTTPS custom/Vercel domains (to avoid iOS Safari ITP blocking
 * third-party storage during signInWithRedirect) when VITE_FIREBASE_SAME_ORIGIN_AUTH=true
 * or VITE_FIREBASE_AUTH_DOMAIN=self (or when VITE_FIREBASE_AUTH_DOMAIN is explicitly set to the custom domain).
 */
export function resolveAuthDomain(envObj = env, loc = typeof window !== 'undefined' ? window.location : null) {
  const configured = String(envObj?.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
  const sameOriginFlag = String(envObj?.VITE_FIREBASE_SAME_ORIGIN_AUTH || '').trim().toLowerCase() === 'true';
  const useSameOrigin = sameOriginFlag || configured.toLowerCase() === 'self';

  if (useSameOrigin && loc?.host && loc?.protocol === 'https:' && !isLocalHostname(loc.hostname)) {
    return loc.host;
  }

  if (configured && configured.toLowerCase() !== 'self') {
    return configured;
  }

  const projectId = String(envObj?.VITE_FIREBASE_PROJECT_ID || '').trim();
  return projectId ? `${projectId}.firebaseapp.com` : '';
}

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: resolveAuthDomain(env),
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured()) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }
}

export { app, auth, db, googleProvider };
