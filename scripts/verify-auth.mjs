import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAuthDomain } from '../src/services/firebase.js';
import {
  formatAuthError,
  resolveGoogleRedirectResult,
  signInWithGoogle,
} from '../src/services/cloudSync.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');

// 1. resolveAuthDomain tests
assert.equal(
  resolveAuthDomain(
    { VITE_FIREBASE_AUTH_DOMAIN: 'english-fight-d6090.firebaseapp.com', VITE_FIREBASE_PROJECT_ID: 'english-fight-d6090' },
    { protocol: 'https:', host: 'english-fight.vercel.app', hostname: 'english-fight.vercel.app' }
  ),
  'english-fight-d6090.firebaseapp.com',
  'Default configured authDomain should be preserved'
);

assert.equal(
  resolveAuthDomain(
    { VITE_FIREBASE_AUTH_DOMAIN: 'self', VITE_FIREBASE_PROJECT_ID: 'english-fight-d6090' },
    { protocol: 'https:', host: 'english-fight.vercel.app', hostname: 'english-fight.vercel.app' }
  ),
  'english-fight.vercel.app',
  'VITE_FIREBASE_AUTH_DOMAIN=self on HTTPS production should resolve to same-origin host'
);

assert.equal(
  resolveAuthDomain(
    {
      VITE_FIREBASE_AUTH_DOMAIN: 'english-fight-d6090.firebaseapp.com',
      VITE_FIREBASE_SAME_ORIGIN_AUTH: 'true',
      VITE_FIREBASE_PROJECT_ID: 'english-fight-d6090',
    },
    { protocol: 'https:', host: 'custom.example.com', hostname: 'custom.example.com' }
  ),
  'custom.example.com',
  'VITE_FIREBASE_SAME_ORIGIN_AUTH=true on HTTPS custom domain should resolve to same-origin host'
);

assert.equal(
  resolveAuthDomain(
    {
      VITE_FIREBASE_AUTH_DOMAIN: 'english-fight-d6090.firebaseapp.com',
      VITE_FIREBASE_SAME_ORIGIN_AUTH: 'true',
      VITE_FIREBASE_PROJECT_ID: 'english-fight-d6090',
    },
    { protocol: 'http:', host: 'localhost:5173', hostname: 'localhost' }
  ),
  'english-fight-d6090.firebaseapp.com',
  'Same-origin flag on localhost should fall back to configured authDomain'
);

assert.equal(
  resolveAuthDomain(
    { VITE_FIREBASE_AUTH_DOMAIN: 'self', VITE_FIREBASE_PROJECT_ID: 'english-fight-d6090' },
    { protocol: 'http:', host: '127.0.0.1:4173', hostname: '127.0.0.1' }
  ),
  'english-fight-d6090.firebaseapp.com',
  'authDomain=self on 127.0.0.1 should fall back to <projectId>.firebaseapp.com'
);

// 2. vercel.json same-origin proxy checks
const vercelJson = JSON.parse(readFileSync(resolve(ROOT_DIR, 'vercel.json'), 'utf8'));
assert.ok(Array.isArray(vercelJson.rewrites), 'vercel.json should define rewrites');
const authRewrite = vercelJson.rewrites.find((r) => r.source === '/__/auth/:path*');
assert.ok(authRewrite, 'vercel.json should rewrite /__/auth/:path*');
assert.equal(
  authRewrite.destination,
  'https://english-fight-d6090.firebaseapp.com/__/auth/:path*'
);
const initRewrite = vercelJson.rewrites.find((r) => r.source === '/__/firebase/init.json');
assert.ok(initRewrite, 'vercel.json should rewrite /__/firebase/init.json');

// 3. formatAuthError checks
assert.equal(formatAuthError({ code: 'auth/popup-closed-by-user' }), '已取消 Google 登入');
assert.match(formatAuthError({ code: 'auth/unauthorized-domain' }), /授權網域/);
assert.match(formatAuthError({ code: 'auth/missing-initial-state' }), /同源 authDomain/);
assert.match(formatAuthError({ code: 'auth/web-storage-unsupported' }), /iOS Safari/);
assert.equal(formatAuthError({ message: 'boom' }), 'Google 登入失敗：boom');

// 4. signInWithGoogle & resolveGoogleRedirectResult fallback when unconfigured in Node
const unconfiguredLogin = await signInWithGoogle();
assert.equal(unconfiguredLogin.ok, false);
assert.match(unconfiguredLogin.error, /尚未設定 Firebase/);

const unconfiguredRedirect = await resolveGoogleRedirectResult();
assert.deepEqual(unconfiguredRedirect, { ok: true, user: null });

// 5. Verify cloudSync.js uses signInWithRedirect and getRedirectResult (no signInWithPopup)
const cloudSyncSource = readFileSync(resolve(ROOT_DIR, 'src', 'services', 'cloudSync.js'), 'utf8');
assert.ok(cloudSyncSource.includes('signInWithRedirect'), 'cloudSync.js must use signInWithRedirect');
assert.ok(cloudSyncSource.includes('getRedirectResult'), 'cloudSync.js must use getRedirectResult');
assert.ok(!cloudSyncSource.includes('signInWithPopup'), 'cloudSync.js must not use signInWithPopup');

console.log('ALL AUTH UNIT CHECKS PASSED!');
