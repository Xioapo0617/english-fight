import { createDefaultAccountData, getTodayStr, migrateSaveData } from './saveMigration.js';

const STORAGE_KEY = 'toeic_rpg_v2_store';
const LEGACY_KEYS = ['toeic_rpg_save', 'dan_zi_yong_zhe_save', 'english_fight_save'];

const DEFAULT_SETTINGS = {
  bgmEnabled: true,
  bgmVolume: 0.45,
  sfxEnabled: true,
  ttsEnabled: true,
  ttsVolume: 0.85,
  vibrationEnabled: true,
  globalLeaderboardEnabled: true,
};

function readRawStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore parse error
  }
  return null;
}

function findLegacySave() {
  for (const key of LEGACY_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function isCompletedSaveAccount(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (typeof raw.characterCreated === 'boolean') {
    return raw.characterCreated;
  }
  return Boolean(
    (raw.name && raw.gender) ||
      (Number(raw.stage) || 1) > 1 ||
      (Number(raw.level) || 1) > 1 ||
      Object.keys(raw.learned || {}).length > 0
  );
}

export function hasExistingLocalSave() {
  try {
    const existing = readRawStorage();
    if (
      existing &&
      Array.isArray(existing.accounts) &&
      existing.accounts.some((acc) => isCompletedSaveAccount(acc))
    ) {
      return true;
    }
    const legacy = findLegacySave();
    if (legacy && isCompletedSaveAccount(legacy)) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function loadStore(todayStr = getTodayStr()) {
  const existing = readRawStorage();
  if (existing && Array.isArray(existing.accounts) && existing.accounts.length > 0) {
    const accounts = existing.accounts.map((acc) => migrateSaveData(acc, todayStr));
    const activeId = accounts.some((a) => a.id === existing.activeId) ? existing.activeId : accounts[0].id;
    return {
      activeId,
      accounts,
      settings: { ...DEFAULT_SETTINGS, ...(existing.settings || {}) },
    };
  }

  // First launch or migrating from single-save legacy
  const legacy = findLegacySave();
  const firstAccount = legacy
    ? migrateSaveData(legacy, todayStr)
    : createDefaultAccountData({ name: '見習勇者', characterCreated: false });

  const store = {
    activeId: firstAccount.id,
    accounts: [firstAccount],
    settings: { ...DEFAULT_SETTINGS },
  };
  if (legacy) {
    saveStore(store);
  }
  return store;
}

export function saveStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function resetLocalStore() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    for (const key of LEGACY_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
  const freshAccount = createDefaultAccountData({ name: '見習勇者', characterCreated: false });
  const freshStore = {
    activeId: freshAccount.id,
    accounts: [freshAccount],
    settings: { ...DEFAULT_SETTINGS },
  };
  return freshStore;
}

export function getActiveAccount(store) {
  return store.accounts.find((a) => a.id === store.activeId) || store.accounts[0];
}

export function redeemFriendShareCode(store, inputCode) {
  const code = String(inputCode || '').trim().toUpperCase();
  if (!code) return { ok: false, error: '請輸入分享代碼' };

  const active = getActiveAccount(store);
  if (active.redeemedFriendCode) {
    return { ok: false, error: '每個帳號限領取一次朋友分享獎勵' };
  }
  if (code === active.shareCode.toUpperCase()) {
    return { ok: false, error: '不能使用自己的分享代碼喔！' };
  }

  const friendAcc = store.accounts.find((a) => a.shareCode.toUpperCase() === code);
  if (!friendAcc) {
    return { ok: false, error: '查無此分享代碼，請確認朋友代碼是否正確' };
  }
  const nowStr = new Date().toLocaleDateString('zh-TW');

  const updatedAccounts = store.accounts.map((acc) => {
    if (acc.id === active.id) {
      return {
        ...acc,
        gold: acc.gold + 30,
        redeemedFriendCode: code,
        shareHistory: [
          { type: 'redeem', code, gold: 30, date: nowStr },
          ...(acc.shareHistory || []),
        ],
      };
    }
    if (acc.id === friendAcc.id) {
      return {
        ...acc,
        gold: acc.gold + 30,
        shareHistory: [
          { type: 'friend_used', from: active.name, gold: 30, date: nowStr },
          ...(acc.shareHistory || []),
        ],
      };
    }
    return acc;
  });

  return {
    ok: true,
    store: { ...store, accounts: updatedAccounts },
    message: `成功兌換好友「${friendAcc.name}」的代碼，雙方各獲得 30 金幣！`,
  };
}
