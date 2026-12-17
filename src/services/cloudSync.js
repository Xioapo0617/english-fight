import {
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from './firebase.js';
import { getHeroTitle } from '../engine/level.js';
import { migrateSaveData } from '../storage/saveMigration.js';

/**
 * Build public leaderboard document payload from an account.
 */
export function buildLeaderboardEntry(uid, account) {
  const level = Math.max(1, Number(account?.level) || 1);
  return {
    uid,
    name: account?.name || '見習勇者',
    title: getHeroTitle(level),
    level,
    maxStage: Math.max(1, Number(account?.maxStage) || 1),
    learnedCount: Object.keys(account?.learned || {}).length,
    stars: Math.max(0, Number(account?.stars) || 0),
    shareCode: String(account?.shareCode || '').toUpperCase(),
    updatedAt: Date.now(),
  };
}

/**
 * Determine if local save and cloud save conflict and require user choice.
 * Returns false if local has no meaningful progress or timestamps match.
 */
export function detectSaveConflict(localAccount, cloudAccount) {
  if (!cloudAccount) return false;
  if (!localAccount) return false;

  // Same synced timestamp => no conflict
  if (
    localAccount.cloudUpdatedAt &&
    cloudAccount.updatedAt &&
    localAccount.cloudUpdatedAt === cloudAccount.updatedAt &&
    !localAccount.dirty
  ) {
    return false;
  }

  // Fresh uncreated local character with zero progress => safe to load cloud directly
  const isFreshLocal =
    !localAccount.characterCreated &&
    (localAccount.maxStage || 1) <= 1 &&
    (localAccount.level || 1) <= 1 &&
    (localAccount.gold ?? 30) <= 30 &&
    Object.keys(localAccount.learned || {}).length === 0 &&
    (localAccount.stats?.totalCorrect || 0) === 0;

  if (isFreshLocal) return false;

  // If local and cloud are effectively identical in key progress, no conflict
  const sameProgress =
    localAccount.name === cloudAccount.name &&
    (localAccount.level || 1) === (cloudAccount.level || 1) &&
    (localAccount.exp || 0) === (cloudAccount.exp || 0) &&
    (localAccount.maxStage || 1) === (cloudAccount.maxStage || 1) &&
    (localAccount.gold ?? 0) === (cloudAccount.gold ?? 0) &&
    Object.keys(localAccount.learned || {}).length ===
      Object.keys(cloudAccount.learned || {}).length;

  if (sameProgress && !localAccount.dirty) return false;

  return true;
}

export function sortLeaderboardEntries(entries) {
  return [...entries].sort(
    (a, b) =>
      (b.maxStage || 1) - (a.maxStage || 1) ||
      (b.level || 1) - (a.level || 1) ||
      (b.learnedCount || 0) - (a.learnedCount || 0) ||
      (b.stars || 0) - (a.stars || 0)
  );
}

export function subscribeAuth(callback) {
  if (!isFirebaseConfigured() || !auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export function formatAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return '已取消 Google 登入';
  }
  if (code === 'auth/unauthorized-domain') {
    return '目前網域尚未加入 Firebase 授權網域（Authorized domains）';
  }
  if (code === 'auth/operation-not-allowed') {
    return '尚未在 Firebase 啟用 Google 登入';
  }
  if (code === 'auth/network-request-failed') {
    return '網路連線失敗，請檢查網路後再試';
  }
  if (code === 'auth/web-storage-unsupported' || code === 'auth/missing-initial-state') {
    return '瀏覽器阻擋了登入狀態存取（常見於 iOS Safari 跨網站追蹤防護），請改用同源 authDomain 或關閉「防止跨網站追蹤」後再試';
  }
  return err?.message ? `Google 登入失敗：${err.message}` : 'Google 登入失敗';
}

export async function signInWithGoogle() {
  if (!isFirebaseConfigured() || !auth || !googleProvider) {
    return { ok: false, error: '尚未設定 Firebase 環境變數，目前僅支援本機模式' };
  }
  try {
    await signInWithRedirect(auth, googleProvider);
    return { ok: true, redirecting: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err), code: err?.code || null };
  }
}

export async function resolveGoogleRedirectResult() {
  if (!isFirebaseConfigured() || !auth) {
    return { ok: true, user: null };
  }
  try {
    const result = await getRedirectResult(auth);
    return { ok: true, user: result?.user || null };
  } catch (err) {
    return { ok: false, error: formatAuthError(err), code: err?.code || null };
  }
}

export async function signOutGoogle() {
  if (!auth) return;
  await signOut(auth);
}

export async function fetchCloudSave(uid) {
  if (!db || !uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return migrateSaveData(data);
}

export async function uploadCloudSave(uid, account, settings = null) {
  if (!db || !uid) throw new Error('Firestore not ready');
  const now = Date.now();
  const resolvedGlobalLeaderboard =
    typeof settings?.globalLeaderboardEnabled === 'boolean'
      ? settings.globalLeaderboardEnabled
      : typeof account?.settings?.globalLeaderboardEnabled === 'boolean'
        ? account.settings.globalLeaderboardEnabled
        : true;
  const payload = {
    ...account,
    settings: {
      ...(account?.settings || {}),
      globalLeaderboardEnabled: resolvedGlobalLeaderboard,
    },
    uid,
    dirty: false,
    updatedAt: now,
    cloudUpdatedAt: now,
  };
  await setDoc(doc(db, 'users', uid), payload);
  await setDoc(doc(db, 'leaderboard', uid), buildLeaderboardEntry(uid, payload));

  const code = String(account.shareCode || '').trim().toUpperCase();
  if (code) {
    await setDoc(
      doc(db, 'shareCodes', code),
      {
        uid,
        name: account.name || '見習勇者',
        shareCode: code,
        updatedAt: now,
      },
      { merge: true }
    );
  }
  return payload;
}

export async function redeemShareCodeCloud(uid, activeAccount, inputCode) {
  if (!db || !uid) {
    return { ok: false, error: '請先登入 Google 帳號才能使用線上分享代碼' };
  }
  const code = String(inputCode || '').trim().toUpperCase();
  if (!code) return { ok: false, error: '請輸入分享代碼' };

  const myCode = String(activeAccount?.shareCode || '').trim().toUpperCase();
  if (code === myCode) {
    return { ok: false, error: '不能使用自己的分享代碼喔！' };
  }

  const codeSnap = await getDoc(doc(db, 'shareCodes', code));
  if (!codeSnap.exists()) {
    return { ok: false, error: '查無此分享代碼，請確認朋友代碼是否正確' };
  }

  const target = codeSnap.data();
  const targetUid = target.uid;
  if (!targetUid || targetUid === uid) {
    return { ok: false, error: '不能使用自己的分享代碼喔！' };
  }

  const pair = [uid, targetUid].sort();
  const pairId = pair.join('_');
  const redemptionRef = doc(db, 'shareRedemptions', pairId);
  const existing = await getDoc(redemptionRef);
  if (existing.exists()) {
    return { ok: false, error: '你與此好友已領取過分享獎勵（每對帳號限一次）' };
  }

  await setDoc(redemptionRef, {
    pair,
    fromUid: uid,
    fromName: activeAccount?.name || '見習勇者',
    toUid: targetUid,
    toName: target.name || '好友',
    code,
    gold: 30,
    claimedByTo: false,
    createdAt: Date.now(),
  });

  return {
    ok: true,
    targetUid,
    targetName: target.name || '好友',
    code,
    gold: 30,
    message: `成功兌換好友「${target.name || '好友'}」的代碼，雙方各獲得 30 金幣！`,
  };
}

export async function claimIncomingShareRewards(uid) {
  if (!db || !uid) return { gold: 0, items: [] };
  const q = query(
    collection(db, 'shareRedemptions'),
    where('toUid', '==', uid),
    where('claimedByTo', '==', false)
  );
  const snap = await getDocs(q);
  if (snap.empty) return { gold: 0, items: [] };

  let totalGold = 0;
  const items = [];
  const nowStr = new Date().toLocaleDateString('zh-TW');

  for (const d of snap.docs) {
    const data = d.data();
    const rewardGold = Number(data.gold) || 30;
    await updateDoc(d.ref, { claimedByTo: true });
    totalGold += rewardGold;
    items.push({
      type: 'friend_used',
      from: data.fromName || '好友',
      gold: rewardGold,
      date: nowStr,
    });
  }
  return { gold: totalGold, items };
}

export function formatSyncError(err) {
  if (!err) return 'unknown';
  const code = typeof err.code === 'string' && err.code.trim() ? err.code.trim() : '';
  if (code) return code;
  const msg = typeof err.message === 'string' && err.message.trim() ? err.message.trim() : '';
  return msg ? msg.slice(0, 48) : 'unknown';
}

export async function applyIncomingShareRewardsSafe(uid, account) {
  if (!account) return account;
  try {
    const incoming = await claimIncomingShareRewards(uid);
    if (incoming.gold <= 0) return account;
    const withRewards = {
      ...account,
      gold: (account.gold || 0) + incoming.gold,
      shareHistory: [...incoming.items, ...(account.shareHistory || [])],
    };
    return await uploadCloudSave(uid, withRewards);
  } catch (err) {
    console.warn('[cloudSync] claimIncomingShareRewards failed:', err);
    return account;
  }
}

export async function lookupFriendByShareCode(uid, myShareCode, inputCode) {
  if (!db) return { ok: false, error: '尚未連線至雲端資料庫' };
  const code = String(inputCode || '').trim().toUpperCase();
  if (!code) return { ok: false, error: '請輸入好友代碼' };
  if (myShareCode && code === myShareCode.toUpperCase()) {
    return { ok: false, error: '不能加自己為好友喔！' };
  }

  const codeSnap = await getDoc(doc(db, 'shareCodes', code));
  if (!codeSnap.exists()) {
    return { ok: false, error: '查無此分享代碼，請確認是否正確' };
  }
  const targetUid = codeSnap.data().uid;
  if (uid && targetUid === uid) {
    return { ok: false, error: '不能加自己為好友喔！' };
  }

  const lbSnap = await getDoc(doc(db, 'leaderboard', targetUid));
  const profile = lbSnap.exists()
    ? lbSnap.data()
    : {
        uid: targetUid,
        name: codeSnap.data().name || '好友',
        title: getHeroTitle(1),
        level: 1,
        maxStage: 1,
        learnedCount: 0,
        stars: 0,
        shareCode: code,
      };

  return { ok: true, friend: profile };
}

export async function fetchFriendLeaderboard(uid, selfAccount, friendUids = []) {
  const entries = [];
  if (selfAccount) {
    entries.push({
      ...buildLeaderboardEntry(uid || selfAccount.id, selfAccount),
      isSelf: true,
    });
  }
  if (!db || !Array.isArray(friendUids) || friendUids.length === 0) {
    return sortLeaderboardEntries(entries);
  }

  const uniqueUids = Array.from(new Set(friendUids)).filter((fid) => fid && fid !== uid);
  const results = await Promise.all(
    uniqueUids.map(async (fid) => {
      try {
        const snap = await getDoc(doc(db, 'leaderboard', fid));
        return snap.exists() ? { ...snap.data(), uid: fid, isSelf: false } : null;
      } catch {
        return null;
      }
    })
  );

  for (const r of results) {
    if (r) entries.push(r);
  }
  return sortLeaderboardEntries(entries);
}

export async function fetchGlobalLeaderboard(limitCount = 50) {
  if (!db) return [];
  const q = query(
    collection(db, 'leaderboard'),
    orderBy('maxStage', 'desc'),
    limit(limitCount)
  );
  const snap = await getDocs(q);
  const list = snap.docs.map((d) => ({ ...d.data(), uid: d.id }));
  return sortLeaderboardEntries(list).slice(0, limitCount);
}

export async function deleteCloudAccountData(uid) {
  if (!isFirebaseConfigured() || !db) {
    return { ok: false, error: '尚未設定 Firebase，無法清除雲端存檔' };
  }
  if (!uid) {
    return { ok: false, error: '請先登入 Google 帳號才能清除雲端存檔' };
  }
  try {
    await Promise.all([
      deleteDoc(doc(db, 'users', uid)),
      deleteDoc(doc(db, 'leaderboard', uid)),
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `清除雲端存檔失敗：${formatSyncError(err)}` };
  }
}

export function createFeedbackId() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `FB-${ts}-${rand}`;
}

export async function submitFeedback({ uid, type, message, stage, level, screenSize }) {
  const cleanMessage = String(message || '').trim();
  if (!cleanMessage) {
    return { ok: false, error: '請輸入意見說明內容' };
  }
  if (!isFirebaseConfigured() || !db) {
    return { ok: false, error: '尚未設定 Firebase，目前無法送出雲端回饋' };
  }
  if (!uid) {
    return { ok: false, error: '請先於「登入/分享」使用 Google 登入後再送出意見回饋' };
  }
  try {
    const feedbackId = createFeedbackId();
    await setDoc(doc(db, 'feedback', feedbackId), {
      id: feedbackId,
      uid,
      type: String(type || '其他'),
      message: cleanMessage,
      stage: Math.max(1, Number(stage) || 1),
      level: Math.max(1, Number(level) || 1),
      screenSize: String(screenSize || ''),
      createdAt: Date.now(),
    });
    return { ok: true, feedbackId };
  } catch (err) {
    return { ok: false, error: `送出失敗：${formatSyncError(err)}` };
  }
}
