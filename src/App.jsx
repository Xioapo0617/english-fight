import React, { useCallback, useEffect, useRef, useState } from 'react';
import ChibiHero from './components/art/ChibiHero.jsx';
import MapScreen from './components/MapScreen.jsx';
import BattleScreen from './components/BattleScreen.jsx';
import WelcomeScreen from './components/WelcomeScreen.jsx';
import {
  AssessmentModal,
  BossModal,
  CharacterModal,
  CloudConflictModal,
  CodexModal,
  DailyGoalModal,
  DailyTasksModal,
  EquipmentModal,
  FeedbackModal,
  LeaderboardModal,
  LegacyCompModal,
  LevelUpModal,
  LoginShareModal,
  SettingsModal,
  ShopModal,
  WrongPoolModal,
} from './components/Modals.jsx';
import {
  applyExpGain,
  canEquipRarity,
  computeLegacyMilestoneCompensation,
  getExpThreshold,
  getHeroTitle,
  isEnhanceHighUnlocked,
  isJumpTenUnlocked,
  isLegendaryCraftUnlocked,
} from './engine/level.js';
import { applyAssessmentToAccount } from './engine/assessment.js';
import { CONSUMABLES, EQUIPMENT_MAP } from './data/equipment.js';
import {
  BOSS_DAILY_FREE,
  BOSS_GOLD_EXTRA_COST,
  BOSS_GOLD_EXTRA_LIMIT,
  DAILY_TASKS_TEMPLATE,
  getEnhanceCost,
  isBossUnlocked,
  SEVEN_DAY_REWARDS,
} from './engine/economy.js';
import {
  getActiveAccount,
  hasExistingLocalSave,
  loadStore,
  redeemFriendShareCode,
  resetLocalStore,
  saveStore,
} from './storage/account.js';
import { createDefaultAccountData, getDayDiff, getTodayStr } from './storage/saveMigration.js';
import { playSfx } from './audio/sfx.js';
import { bgmManager } from './audio/bgm.js';
import { isFirebaseConfigured } from './services/firebase.js';
import {
  applyIncomingShareRewardsSafe,
  deleteCloudAccountData,
  detectSaveConflict,
  fetchCloudSave,
  formatSyncError,
  lookupFriendByShareCode,
  redeemShareCodeCloud,
  resolveGoogleRedirectResult,
  signInWithGoogle,
  signOutGoogle,
  submitFeedback,
  subscribeAuth,
  uploadCloudSave,
} from './services/cloudSync.js';

const PENDING_SHARE_CODE_KEY = 'toeic_pending_share_code';

function readInitialPendingShareCode() {
  if (typeof window === 'undefined') return '';
  try {
    const paramCode = new URLSearchParams(window.location.search).get('code');
    const normalized = String(paramCode || '').trim().toUpperCase();
    if (normalized) {
      window.sessionStorage?.setItem(PENDING_SHARE_CODE_KEY, normalized);
      return normalized;
    }
    return String(window.sessionStorage?.getItem(PENDING_SHARE_CODE_KEY) || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export default function App() {
  const [showWelcome, setShowWelcome] = useState(() => !hasExistingLocalSave());
  const [welcomeAuthBusy, setWelcomeAuthBusy] = useState(false);
  const [welcomeAuthError, setWelcomeAuthError] = useState('');
  const [store, setStore] = useState(() => loadStore());
  const account = getActiveAccount(store);
  const firebaseReady = isFirebaseConfigured();

  const [battle, setBattle] = useState(null); // null | { stage, isBossChallenge }
  const [modal, setModal] = useState(null); // null | 'character' | 'equip' | 'shop' | 'codex' | 'wrongPool' | 'boss' | 'daily' | 'loginShare' | 'leaderboard' | 'settings'
  const [equipInitialSlot, setEquipInitialSlot] = useState('weapon');
  const [levelUpData, setLevelUpData] = useState(null);
  const [legacyComp, setLegacyComp] = useState(null);
  const [pendingShareCode, setPendingShareCode] = useState(() => readInitialPendingShareCode());

  const clearPendingShareCode = useCallback(() => {
    setPendingShareCode('');
    try {
      window.sessionStorage?.removeItem(PENDING_SHARE_CODE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const [cloudUser, setCloudUser] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [syncStatus, setSyncStatus] = useState(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local'
  );
  const [syncError, setSyncError] = useState(null);
  const [conflictCloudAccount, setConflictCloudAccount] = useState(null);
  const syncingRef = useRef(false);
  const accountRef = useRef(account);
  accountRef.current = account;
  const settingsRef = useRef(store.settings);
  settingsRef.current = store.settings;
  const showWelcomeRef = useRef(showWelcome);
  showWelcomeRef.current = showWelcome;
  const skipPostLoadPromptsRef = useRef(false);

  useEffect(() => {
    if (!showWelcome) {
      saveStore(store);
    }
  }, [store, showWelcome]);

  // Unlock BGM on first user gesture (mobile autoplay policy safe)
  useEffect(() => {
    const unlockOnce = () => {
      bgmManager.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Sync BGM settings & active screen track
  useEffect(() => {
    bgmManager.updateSettings({
      enabled: store.settings.bgmEnabled ?? true,
      volume: store.settings.bgmVolume ?? 0.45,
    });
  }, [store.settings.bgmEnabled, store.settings.bgmVolume]);

  useEffect(() => {
    if (!battle) {
      bgmManager.setTrack('village');
    } else if (battle.isBossChallenge || battle.stage % 5 === 0) {
      bgmManager.setTrack('boss');
    } else {
      bgmManager.setTrack('battle');
    }
  }, [battle]);

  useEffect(() => {
    if (showWelcome) return;
    if (skipPostLoadPromptsRef.current) {
      skipPostLoadPromptsRef.current = false;
      return;
    }
    if (!account.characterCreated) {
      setModal('character');
    } else if (
      !account.assessment?.completed &&
      (account.stage || 1) === 1 &&
      (account.level || 1) === 1 &&
      Object.keys(account.learned || {}).length === 0
    ) {
      setModal('assessment');
    } else if (account.pendingMilestoneCompensation) {
      const comp = computeLegacyMilestoneCompensation(account.level || 1);
      setStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === prev.activeId
            ? {
                ...a,
                gold: a.gold + (comp?.gold || 0),
                stones: (a.stones || 0) + (comp?.stones || 0),
                tickets: (a.tickets || 0) + (comp?.tickets || 0),
                milestoneCompensationClaimed: true,
                pendingMilestoneCompensation: false,
              }
            : a
        ),
      }));
      if (comp) setLegacyComp(comp);
    }
  }, [account.id, showWelcome]);

  const updateActiveAccount = useCallback((updater) => {
    setStore((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => {
        if (a.id !== prev.activeId) return a;
        const next = updater(a);
        if (next === a) return a;
        return { ...next, dirty: true, updatedAt: Date.now() };
      }),
    }));
  }, []);

  const replaceActiveAccountFromCloud = useCallback((cloudAcc) => {
    setStore((prev) => ({
      ...prev,
      settings:
        cloudAcc?.settings && typeof cloudAcc.settings.globalLeaderboardEnabled === 'boolean'
          ? {
              ...prev.settings,
              globalLeaderboardEnabled: cloudAcc.settings.globalLeaderboardEnabled,
            }
          : prev.settings,
      accounts: prev.accounts.map((a) =>
        a.id === prev.activeId
          ? { ...cloudAcc, id: a.id, dirty: false, cloudUpdatedAt: cloudAcc.updatedAt || Date.now() }
          : a
      ),
    }));
  }, []);

  const syncNow = useCallback(async (uid, targetAccount, overrideSettings = null) => {
    if (!uid || !targetAccount || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncError(null);
      setSyncStatus('offline');
      return;
    }
    syncingRef.current = true;
    setSyncError(null);
    setSyncStatus('syncing');
    try {
      // 上傳存檔優先，領取分享獎勵分開處理且失敗不阻斷上傳
      const uploaded = await uploadCloudSave(uid, targetAccount, overrideSettings || settingsRef.current);
      const finalSaved = await applyIncomingShareRewardsSafe(uid, uploaded);
      setStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === prev.activeId
            ? { ...finalSaved, id: a.id, dirty: false, cloudUpdatedAt: finalSaved.updatedAt }
            : a
        ),
      }));
      setSyncError(null);
      setSyncStatus('synced');
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncError(null);
        setSyncStatus('offline');
      } else {
        setSyncError(formatSyncError(err));
        setSyncStatus('error');
      }
    } finally {
      syncingRef.current = false;
    }
  }, []);

  // Online/offline listeners + auto-sync on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (cloudUser && !conflictCloudAccount) {
        syncNow(cloudUser.uid, accountRef.current);
      } else if (!cloudUser) {
        setSyncStatus('local');
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [cloudUser, conflictCloudAccount, syncNow]);

  // Firebase Auth listener & Google redirect result handler
  useEffect(() => {
    let active = true;
    resolveGoogleRedirectResult().then((res) => {
      if (!active) return;
      if (res && !res.ok && res.error) {
        setWelcomeAuthBusy(false);
        setWelcomeAuthError(res.error);
      }
    });

    const unsub = subscribeAuth(async (user) => {
      setCloudUser(user || null);
      if (!user) {
        setConflictCloudAccount(null);
        setSyncError(null);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local');
        return;
      }
      setWelcomeAuthError('');
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncError(null);
        setSyncStatus('offline');
        return;
      }
      setSyncError(null);
      setSyncStatus('syncing');
      try {
        const cloudAcc = await fetchCloudSave(user.uid);
        const currentLocal = accountRef.current;
        if (!cloudAcc) {
          if (showWelcomeRef.current || !currentLocal.characterCreated) {
            setWelcomeAuthBusy(false);
            setShowWelcome(false);
            setModal('character');
            setSyncError(null);
            setSyncStatus('local');
          } else {
            await syncNow(user.uid, currentLocal);
          }
        } else if (detectSaveConflict(currentLocal, cloudAcc)) {
          setConflictCloudAccount(cloudAcc);
          setSyncError(null);
          setSyncStatus('conflict');
          setWelcomeAuthBusy(false);
          setShowWelcome(false);
        } else {
          const merged = await applyIncomingShareRewardsSafe(user.uid, cloudAcc);
          const readyCloudAcc = merged.characterCreated ? merged : { ...merged, characterCreated: true };
          skipPostLoadPromptsRef.current = true;
          replaceActiveAccountFromCloud(readyCloudAcc);
          setModal(null);
          setWelcomeAuthBusy(false);
          setShowWelcome(false);
          setSyncError(null);
          setSyncStatus('synced');
        }
      } catch (err) {
        const msg = formatSyncError(err);
        setWelcomeAuthBusy(false);
        setWelcomeAuthError(msg);
        setSyncError(msg);
        setSyncStatus('error');
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [replaceActiveAccountFromCloud, syncNow]);

  // Debounced auto-sync when local account changes while signed in & online
  useEffect(() => {
    if (!cloudUser || !isOnline || conflictCloudAccount || !account.dirty) return;
    const timer = setTimeout(() => {
      syncNow(cloudUser.uid, accountRef.current);
    }, 1200);
    return () => clearTimeout(timer);
  }, [account.dirty, account.updatedAt, cloudUser, isOnline, conflictCloudAccount, syncNow]);

  const handleWelcomeGuestLogin = () => {
    setWelcomeAuthError('');
    setShowWelcome(false);
    if (!account.characterCreated) {
      setModal('character');
    }
  };

  const handleWelcomeGoogleLogin = async () => {
    if (!isOnline) {
      setWelcomeAuthError('目前處於離線狀態，無法使用 Google 登入');
      return;
    }
    setWelcomeAuthBusy(true);
    setWelcomeAuthError('');
    const res = await signInWithGoogle();
    if (!res?.ok) {
      setWelcomeAuthBusy(false);
      setWelcomeAuthError(res?.error || 'Google 登入失敗');
    }
  };

  const handleSaveCharacter = ({ name, gender, hairColor, capeColor }) => {
    if (account.characterCreated) {
      setModal(null);
      return;
    }
    updateActiveAccount((a) => ({
      ...a,
      name,
      gender,
      hairColor,
      capeColor,
      characterCreated: true,
    }));
    setModal('assessment');
  };

  const handleCompleteAssessment = (result) => {
    updateActiveAccount((a) => applyAssessmentToAccount(a, result, false));
    setModal(null);
  };

  const handleSaveDailyGoal = (topics) => {
    const today = getTodayStr();
    const cleanTopics = Array.isArray(topics) ? topics : [];
    updateActiveAccount((a) => {
      const prevLearned =
        a.dailyGoal?.date === today && Array.isArray(a.dailyGoal?.learnedWordIds)
          ? a.dailyGoal.learnedWordIds
          : [];
      return {
        ...a,
        dailyGoal: {
          date: today,
          topics: cleanTopics,
          learnedWordIds: prevLearned,
        },
      };
    });
    setModal(null);
  };

  const handleEquip = (slot, itemId) => {
    const item = EQUIPMENT_MAP.get(itemId);
    if (!item || !canEquipRarity(account.level || 1, item.rarity)) return;
    playSfx('click', store.settings.sfxEnabled);
    updateActiveAccount((a) => ({
      ...a,
      equipped: { ...a.equipped, [slot]: itemId },
    }));
  };

  const handleEnhance = (itemId) => {
    updateActiveAccount((a) => {
      const curLv = a.enhancements?.[itemId] || 0;
      if (!isEnhanceHighUnlocked(a.level || 1, curLv + 1)) return a;
      const cost = getEnhanceCost(itemId, curLv);
      if (!cost || a.gold < cost.gold || (a.stones || 0) < cost.stones) return a;
      playSfx('coin', store.settings.sfxEnabled);
      return {
        ...a,
        gold: a.gold - cost.gold,
        stones: a.stones - cost.stones,
        enhancements: { ...a.enhancements, [itemId]: curLv + 1 },
      };
    });
  };

  const handleCraftLegendary = (itemId) => {
    const item = EQUIPMENT_MAP.get(itemId);
    if (!item || item.rarity !== 'legendary') return;
    if (!isLegendaryCraftUnlocked(account.level || 1)) return;
    updateActiveAccount((a) => {
      if ((a.shards || 0) < 30 || a.gold < 4500 || a.inventory.includes(itemId)) return a;
      playSfx('victory', store.settings.sfxEnabled);
      return {
        ...a,
        shards: a.shards - 30,
        gold: a.gold - 4500,
        inventory: [...a.inventory, itemId],
        equipped: { ...a.equipped, [item.slot]: itemId },
      };
    });
  };

  const handleBuyEquip = (itemId) => {
    const item = EQUIPMENT_MAP.get(itemId);
    if (!item || item.price === null) return;
    updateActiveAccount((a) => {
      if (a.gold < item.price || a.inventory.includes(itemId)) return a;
      playSfx('coin', store.settings.sfxEnabled);
      const canAutoEquip = canEquipRarity(a.level || 1, item.rarity);
      return {
        ...a,
        gold: a.gold - item.price,
        inventory: [...a.inventory, itemId],
        equipped: canAutoEquip ? { ...a.equipped, [item.slot]: itemId } : a.equipped,
      };
    });
  };

  const handleBuyItem = (itemId) => {
    const item = CONSUMABLES.find((c) => c.id === itemId);
    if (!item) return;
    updateActiveAccount((a) => {
      if (a.gold < item.price) return a;
      playSfx('coin', store.settings.sfxEnabled);
      return {
        ...a,
        gold: a.gold - item.price,
        items: { ...a.items, [itemId]: (a.items?.[itemId] || 0) + 1 },
      };
    });
  };

  const handleUseConsumable = (itemId) => {
    updateActiveAccount((a) => ({
      ...a,
      items: { ...a.items, [itemId]: Math.max(0, (a.items?.[itemId] || 0) - 1) },
    }));
  };

  const handleBattleEnd = (res) => {
    updateActiveAccount((a) => {
      const nextLearned = { ...a.learned, ...res.learnedUpdates };
      const nextWrong = { ...a.wrongPool };
      for (const [wid, val] of Object.entries(res.wrongUpdates || {})) {
        if (val === null) delete nextWrong[wid];
        else nextWrong[wid] = val;
      }
      const nextInventory =
        res.equip && !a.inventory.includes(res.equip.id)
          ? [...a.inventory, res.equip.id]
          : a.inventory;

      const nextStage =
        res.victory && !battle.isBossChallenge
          ? Math.max(a.stage, battle.stage + 1)
          : a.stage;
      const nextMaxStage = Math.max(a.maxStage || 1, nextStage);

      const expResult = applyExpGain(a.level || 1, a.exp || 0, res.totalExp || 0);
      const lvGold = expResult.rewards.reduce((s, r) => s + r.gold, 0);
      const lvStones = expResult.rewards.reduce((s, r) => s + r.stones, 0);
      const lvTickets = expResult.rewards.reduce((s, r) => s + r.tickets, 0);
      if (expResult.rewards.length > 0) {
        setLevelUpData({ newLevel: expResult.level, rewards: expResult.rewards });
      }

      const today = getTodayStr();
      const prevGoalIds =
        a.dailyGoal?.date === today && Array.isArray(a.dailyGoal?.learnedWordIds)
          ? a.dailyGoal.learnedWordIds
          : [];
      const mergedGoalIds = Array.from(
        new Set([...prevGoalIds, ...(Array.isArray(res.battleTopicWordIds) ? res.battleTopicWordIds : [])])
      );

      return {
        ...a,
        gold: a.gold + res.gold + lvGold,
        stars: (a.stars || 0) + res.stars,
        shards: (a.shards || 0) + res.shards,
        stones: (a.stones || 0) + res.stones + lvStones,
        tickets: (a.tickets || 0) + lvTickets,
        stage: nextStage,
        maxStage: nextMaxStage,
        level: expResult.level,
        exp: expResult.exp,
        inventory: nextInventory,
        learned: nextLearned,
        wrongPool: nextWrong,
        assessment:
          typeof res.dynamicBandShift === 'number'
            ? { ...(a.assessment || {}), dynamicBandShift: res.dynamicBandShift }
            : a.assessment,
        stats: {
          ...a.stats,
          totalCorrect: (a.stats?.totalCorrect || 0) + res.correctCount,
          bestCombo: Math.max(a.stats?.bestCombo || 0, res.maxCombo),
          stagesCleared: (a.stats?.stagesCleared || 0) + (res.victory ? 1 : 0),
        },
        daily: {
          ...a.daily,
          correct: (a.daily?.correct || 0) + res.correctCount,
          stages: (a.daily?.stages || 0) + (res.victory && !battle.isBossChallenge ? 1 : 0),
          maxCombo: Math.max(a.daily?.maxCombo || 0, res.maxCombo),
          bossClears: (a.daily?.bossClears || 0) + (res.victory && battle.isBossChallenge ? 1 : 0),
        },
        dailyGoal: {
          date: a.dailyGoal?.date || today,
          topics: Array.isArray(a.dailyGoal?.topics) ? a.dailyGoal.topics : [],
          learnedWordIds: mergedGoalIds,
        },
      };
    });
    setBattle(null);
  };

  const handleStartBoss = () => {
    if (!isBossUnlocked(account)) return;
    const freeLeft = BOSS_DAILY_FREE - (account.daily?.bossFreeUsed || 0);
    if (freeLeft <= 0) return;
    updateActiveAccount((a) => ({
      ...a,
      daily: { ...a.daily, bossFreeUsed: (a.daily?.bossFreeUsed || 0) + 1 },
    }));
    setModal(null);
    setBattle({ stage: account.maxStage || account.stage, isBossChallenge: true });
  };

  const handleAddBossTicket = () => {
    if ((account.tickets || 0) <= 0) return;
    updateActiveAccount((a) => ({
      ...a,
      tickets: a.tickets - 1,
      daily: { ...a.daily, bossFreeUsed: Math.max(0, (a.daily?.bossFreeUsed || 0) - 1) },
    }));
  };

  const handleAddBossGold = () => {
    const used = account.daily?.bossGoldExtraUsed || 0;
    if (used >= BOSS_GOLD_EXTRA_LIMIT || account.gold < BOSS_GOLD_EXTRA_COST) return;
    updateActiveAccount((a) => ({
      ...a,
      gold: a.gold - BOSS_GOLD_EXTRA_COST,
      daily: {
        ...a.daily,
        bossGoldExtraUsed: used + 1,
        bossFreeUsed: Math.max(0, (a.daily?.bossFreeUsed || 0) - 1),
      },
    }));
  };

  const handleClaimDailyLogin = () => {
    const today = getTodayStr();
    if (account.login?.lastClaimDate === today) return;
    playSfx('coin', store.settings.sfxEnabled);
    updateActiveAccount((a) => {
      const diff = getDayDiff(a.login?.lastClaimDate, today);
      const nextStreak = diff === 1 ? (a.login?.streak || 0) + 1 : 1;
      const dayIdx = ((nextStreak - 1) % 7) + 1;
      const reward = SEVEN_DAY_REWARDS[dayIdx - 1];
      const claimedDays = dayIdx === 1 ? [1] : Array.from(new Set([...(a.login?.claimedDays || []), dayIdx]));

      return {
        ...a,
        gold: a.gold + (reward.gold || 0),
        stones: (a.stones || 0) + (reward.stones || 0),
        shards: (a.shards || 0) + (reward.shards || 0),
        login: {
          streak: nextStreak,
          lastClaimDate: today,
          claimedDays,
        },
      };
    });
  };

  const handleClaimTask = (taskId) => {
    const task = DAILY_TASKS_TEMPLATE.find((t) => t.id === taskId);
    if (!task) return;
    playSfx('coin', store.settings.sfxEnabled);
    updateActiveAccount((a) => {
      if ((a.daily?.claimedTaskIds || []).includes(taskId)) return a;
      const expResult = applyExpGain(a.level || 1, a.exp || 0, 20);
      const lvGold = expResult.rewards.reduce((s, r) => s + r.gold, 0);
      const lvStones = expResult.rewards.reduce((s, r) => s + r.stones, 0);
      const lvTickets = expResult.rewards.reduce((s, r) => s + r.tickets, 0);
      if (expResult.rewards.length > 0) {
        setLevelUpData({ newLevel: expResult.level, rewards: expResult.rewards });
      }
      return {
        ...a,
        gold: a.gold + (task.reward.gold || 0) + lvGold,
        stones: (a.stones || 0) + (task.reward.stones || 0) + lvStones,
        shards: (a.shards || 0) + (task.reward.shards || 0),
        tickets: (a.tickets || 0) + (task.reward.tickets || 0) + lvTickets,
        level: expResult.level,
        exp: expResult.exp,
        daily: {
          ...a.daily,
          claimedTaskIds: [...(a.daily?.claimedTaskIds || []), taskId],
        },
      };
    });
  };

  const handleRedeemCode = async (code) => {
    if (cloudUser && isOnline && firebaseReady) {
      const res = await redeemShareCodeCloud(cloudUser.uid, account, code);
      if (res.ok) {
        clearPendingShareCode();
        playSfx('coin', store.settings.sfxEnabled);
        const nowStr = new Date().toLocaleDateString('zh-TW');
        updateActiveAccount((a) => ({
          ...a,
          gold: (a.gold || 0) + res.gold,
          redeemedFriendCode: res.code,
          friends: Array.from(new Set([...(a.friends || []), res.targetUid])),
          shareHistory: [
            { type: 'redeem', code: res.code, gold: res.gold, date: nowStr },
            ...(a.shareHistory || []),
          ],
        }));
      }
      return res;
    }

    const res = redeemFriendShareCode(store, code);
    if (res.ok) {
      clearPendingShareCode();
      playSfx('coin', store.settings.sfxEnabled);
      setStore(res.store);
    }
    return res;
  };

  const handleAddFriendByCode = async (code) => {
    if (!isOnline || !firebaseReady) {
      return { ok: false, error: '需連線至雲端資料庫才能搜尋好友代碼' };
    }
    const res = await lookupFriendByShareCode(cloudUser?.uid || null, account.shareCode, code);
    if (!res.ok) return res;
    const friendUid = res.friend.uid;
    if ((account.friends || []).includes(friendUid)) {
      return { ok: false, error: `「${res.friend.name}」已經在好友名單中了` };
    }
    updateActiveAccount((a) => ({
      ...a,
      friends: [...(a.friends || []), friendUid],
    }));
    return { ok: true, message: `已將「${res.friend.name}」加入好友排行榜！` };
  };

  const handleChooseCloudSave = async () => {
    if (!conflictCloudAccount || !cloudUser) return;
    const cloudAcc = conflictCloudAccount;
    setConflictCloudAccount(null);
    setSyncError(null);
    setSyncStatus('syncing');
    try {
      const merged = await applyIncomingShareRewardsSafe(cloudUser.uid, cloudAcc);
      replaceActiveAccountFromCloud(merged);
      setSyncError(null);
      setSyncStatus('synced');
    } catch (err) {
      setSyncError(formatSyncError(err));
      setSyncStatus('error');
    }
  };

  const handleChooseLocalSave = async () => {
    if (!cloudUser) return;
    setConflictCloudAccount(null);
    await syncNow(cloudUser.uid, accountRef.current);
  };

  const handleDevLogout = async () => {
    if (cloudUser) {
      await signOutGoogle();
    }
    setConflictCloudAccount(null);
  };

  const handleDevResetLocal = () => {
    setBattle(null);
    setConflictCloudAccount(null);
    setLevelUpData(null);
    setLegacyComp(null);
    setModal(null);
    setWelcomeAuthBusy(false);
    setWelcomeAuthError('');
    const freshStore = resetLocalStore();
    setStore(freshStore);
    setShowWelcome(true);
  };

  const handleDevClearCloud = async () => {
    if (!cloudUser?.uid) {
      return { ok: false, error: '請先登入 Google 帳號才能清除雲端存檔' };
    }
    if (!isOnline) {
      return { ok: false, error: '目前為離線狀態，無法清除雲端存檔' };
    }
    const res = await deleteCloudAccountData(cloudUser.uid);
    if (!res.ok) {
      return res;
    }
    try {
      await signOutGoogle();
    } catch {
      // ignore signOut error after cloud data deletion
    }
    handleDevResetLocal();
    return { ok: true };
  };

  const handleCreateAccount = (nickname) => {
    const newAcc = createDefaultAccountData({
      name: nickname,
      characterCreated: true,
      assessment: {
        completed: true,
        background: null,
        assessedBand: null,
        vocabStageOffset: 0,
        dynamicBandShift: 0,
        retestUsed: false,
        autoMasteredCount: 0,
        completedAt: null,
      },
      dailyGoal: {
        date: getTodayStr(),
        topics: [],
        learnedWordIds: [],
      },
    });
    setStore((prev) => ({
      ...prev,
      activeId: newAcc.id,
      accounts: [...prev.accounts, newAcc],
    }));
  };

  const handleJumpTen = () => {
    if (!isJumpTenUnlocked(account.level || 1)) return;
    const target = account.stage + 10;
    setBattle({ stage: target, isBossChallenge: false });
  };

  const expThreshold = getExpThreshold(account.level || 1);
  const expRemain = Math.max(0, expThreshold - (account.exp || 0));
  const expPct = Math.min(100, Math.round(((account.exp || 0) / expThreshold) * 100));

  return (
    <div className="app-shell">
      {!showWelcome && welcomeAuthError && (
        <div
          role="alert"
          data-testid="redirect-auth-error"
          style={{
            background: '#fef2f2',
            border: '2px solid #dc2626',
            color: '#991b1b',
            borderRadius: 10,
            padding: '8px 12px',
            margin: '6px 8px 0',
            fontSize: 12,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span>⚠️ {welcomeAuthError}</span>
          <button
            type="button"
            onClick={() => setWelcomeAuthError('')}
            aria-label="關閉登入錯誤提示"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#991b1b',
              fontWeight: 900,
              fontSize: 15,
              cursor: 'pointer',
              padding: '0 4px',
            }}
          >
            ✕
          </button>
        </div>
      )}
      {/* Top Status Bar */}
      <header className="top-bar">
        <button
          type="button"
          className="hero-pill"
          onClick={() => setModal('character')}
          data-testid="btn-hero-profile"
        >
          <ChibiHero
            gender={account.gender}
            hairColor={account.hairColor}
            capeColor={account.capeColor}
            equipped={account.equipped}
            size={30}
            bustOnly
          />
          <div className="hero-pill-meta">
            <div className="hero-pill-row">
              <span className="hero-pill-name">{account.name}</span>
              <span className="hero-pill-lv">Lv.{account.level}</span>
              <span className="hero-pill-title">{getHeroTitle(account.level)}</span>
            </div>
            <div className="hero-exp-wrap">
              <div className="hero-exp-track">
                <div className="hero-exp-fill" style={{ width: `${expPct}%` }} />
              </div>
              <span className="hero-exp-text">差{expRemain}</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          className="capsule topic-pill"
          onClick={() => setModal('dailyGoal')}
          data-testid="btn-daily-goal"
          aria-label="學習主題"
        >
          🎯 主題
        </button>

        <div className="currency-group">
          <div className="capsule" data-testid="hud-gold">🪙 {account.gold}</div>
          <div className="capsule" data-testid="hud-stars">⭐ {account.stars || 0}</div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setModal('settings')}
            aria-label="設定"
            data-testid="btn-settings"
          >
            ⚙️
          </button>
        </div>
      </header>

      {/* Main Content: Map or Battle */}
      {battle ? (
        <BattleScreen
          account={account}
          stage={battle.stage}
          isBossChallenge={battle.isBossChallenge}
          settings={store.settings}
          isPaused={modal === 'settings' || modal === 'feedback'}
          onUseConsumable={handleUseConsumable}
          onBattleEnd={handleBattleEnd}
          onRetreat={() => setBattle(null)}
        />
      ) : (
        <MapScreen
          account={account}
          onStartStage={(st) => setBattle({ stage: st, isBossChallenge: false })}
          onOpenBoss={() => setModal('boss')}
          onOpenEquip={(slot) => {
            setEquipInitialSlot(slot);
            setModal('equip');
          }}
          onOpenModal={(m) => setModal(m)}
          onJumpTen={handleJumpTen}
        />
      )}

      {/* Modals */}
      {modal === 'character' && (
        <CharacterModal
          account={account}
          isFirstTime={!account.characterCreated}
          cloudUser={cloudUser}
          syncStatus={syncStatus}
          syncError={syncError}
          isOnline={isOnline}
          firebaseReady={firebaseReady}
          onGoogleLogin={signInWithGoogle}
          onSyncNow={() => cloudUser && syncNow(cloudUser.uid, account)}
          onOpenFeedback={() => setModal('feedback')}
          onDevLogout={handleDevLogout}
          onDevResetLocal={handleDevResetLocal}
          onDevClearCloud={handleDevClearCloud}
          onSave={handleSaveCharacter}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'assessment' && (
        <AssessmentModal
          onComplete={handleCompleteAssessment}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'equip' && (
        <EquipmentModal
          account={account}
          initialSlot={equipInitialSlot}
          onEquip={handleEquip}
          onEnhance={handleEnhance}
          onCraftLegendary={handleCraftLegendary}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'shop' && (
        <ShopModal
          account={account}
          onBuyEquip={handleBuyEquip}
          onBuyItem={handleBuyItem}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'codex' && <CodexModal account={account} onClose={() => setModal(null)} />}
      {modal === 'wrongPool' && <WrongPoolModal account={account} onClose={() => setModal(null)} />}
      {modal === 'boss' && (
        <BossModal
          account={account}
          onStartBoss={handleStartBoss}
          onAddAttemptTicket={handleAddBossTicket}
          onAddAttemptGold={handleAddBossGold}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'daily' && (
        <DailyTasksModal
          account={account}
          onClaimTask={handleClaimTask}
          onClose={() => setModal(null)}
        />
      )}
      {(modal === 'loginShare' || modal === 'friends') && (
        <LoginShareModal
          store={store}
          account={account}
          cloudUser={cloudUser}
          syncStatus={syncStatus}
          syncError={syncError}
          isOnline={isOnline}
          firebaseReady={firebaseReady}
          onGoogleLogin={signInWithGoogle}
          onGoogleLogout={signOutGoogle}
          onSyncNow={() => cloudUser && syncNow(cloudUser.uid, account)}
          onClaimDailyLogin={handleClaimDailyLogin}
          onRedeemCode={handleRedeemCode}
          initialShareCode={pendingShareCode}
          onSwitchAccount={(id) => setStore((p) => ({ ...p, activeId: id }))}
          onCreateAccount={handleCreateAccount}
          onEditCharacter={() => setModal('character')}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'leaderboard' && (
        <LeaderboardModal
          store={store}
          account={account}
          cloudUser={cloudUser}
          isOnline={isOnline}
          firebaseReady={firebaseReady}
          onAddFriendByCode={handleAddFriendByCode}
          onClose={() => setModal(null)}
        />
      )}
      {conflictCloudAccount && (
        <CloudConflictModal
          localAccount={account}
          cloudAccount={conflictCloudAccount}
          onChooseCloud={handleChooseCloudSave}
          onChooseLocal={handleChooseLocalSave}
        />
      )}
      {modal === 'settings' && (
        <SettingsModal
          settings={store.settings}
          account={account}
          onChangeSettings={(patch) => {
            const nextSettings = { ...store.settings, ...patch };
            setStore((p) => ({ ...p, settings: nextSettings }));
            if ('globalLeaderboardEnabled' in patch && cloudUser && isOnline && !conflictCloudAccount) {
              syncNow(cloudUser.uid, accountRef.current, nextSettings);
            }
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'dailyGoal' && (
        <DailyGoalModal
          account={account}
          onSave={handleSaveDailyGoal}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'feedback' && (
        <FeedbackModal
          account={account}
          onSubmit={(payload) =>
            submitFeedback({
              ...payload,
              uid: cloudUser?.uid || null,
            })
          }
          onClose={() => setModal(null)}
        />
      )}
      {levelUpData && (
        <LevelUpModal data={levelUpData} onClose={() => setLevelUpData(null)} />
      )}
      {legacyComp && (
        <LegacyCompModal comp={legacyComp} onClose={() => setLegacyComp(null)} />
      )}
      {showWelcome && (
        <WelcomeScreen
          onGoogleLogin={handleWelcomeGoogleLogin}
          onGuestLogin={handleWelcomeGuestLogin}
          authBusy={welcomeAuthBusy}
          authError={welcomeAuthError}
          isOnline={isOnline}
          firebaseReady={firebaseReady}
        />
      )}
    </div>
  );
}
