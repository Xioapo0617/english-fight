import { DAILY_TASKS_TEMPLATE } from '../engine/economy.js';
import { VOCAB_MAP } from '../data/vocab.js';

function migrateLearnedBySpelling(rawLearned) {
  const result = {};
  for (const [rawKey, val] of Object.entries(rawLearned || {})) {
    const spelling = String(rawKey).trim().toLowerCase();
    const entry = VOCAB_MAP.get(spelling);
    if (!entry || !val) continue;
    const normalizedVal =
      val === true
        ? { seen: 1, correct: 1 }
        : typeof val === 'object'
          ? val
          : null;
    if (!normalizedVal) continue;
    const prev = result[entry.id];
    if (!prev) {
      result[entry.id] = { ...normalizedVal };
    } else {
      result[entry.id] = {
        ...prev,
        ...normalizedVal,
        seen: Math.max(Number(prev.seen) || 0, Number(normalizedVal.seen) || 0),
        correct: Math.max(Number(prev.correct) || 0, Number(normalizedVal.correct) || 0),
        autoMastered: Boolean(prev.autoMastered || normalizedVal.autoMastered),
      };
    }
  }
  return result;
}

function migrateWrongPoolBySpelling(rawWrongPool) {
  const result = {};
  for (const [rawKey, val] of Object.entries(rawWrongPool || {})) {
    const spelling = String(rawKey).trim().toLowerCase();
    const entry = VOCAB_MAP.get(spelling);
    if (!entry || !val || typeof val !== 'object') continue;
    const prev = result[entry.id];
    if (!prev) {
      result[entry.id] = { ...val };
    } else {
      result[entry.id] = {
        ...prev,
        ...val,
        streak: Math.max(Number(prev.streak) || 0, Number(val.streak) || 0),
      };
    }
  }
  return result;
}

export function getTodayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayDiff(prevStr, todayStr) {
  if (!prevStr) return 999;
  const p = new Date(`${prevStr}T00:00:00`);
  const t = new Date(`${todayStr}T00:00:00`);
  return Math.round((t - p) / (1000 * 60 * 60 * 24));
}

export function createShareCode(name = 'HERO') {
  const prefix = (name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'HERO').slice(0, 4);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${rand}`;
}

export function createDefaultAccountData(overrides = {}) {
  const today = getTodayStr();
  return {
    id: overrides.id || `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: overrides.name || '見習勇者',
    characterCreated: overrides.characterCreated ?? false,
    gender: overrides.gender || 'male',
    hairColor: overrides.hairColor || '#7c4a2d',
    capeColor: overrides.capeColor || '#ef4444',
    level: 1,
    exp: 0,
    stage: 1,
    maxStage: 1,
    gold: 30,
    stars: 0,
    shards: 0,
    stones: 2,
    tickets: 0,
    inventory: ['w_wood_sword', 'a_cloth_tunic'],
    equipped: {
      weapon: 'w_wood_sword',
      armor: 'a_cloth_tunic',
      accessory: null,
    },
    enhancements: {},
    items: {
      hint: 2,
      potion: 2,
      freeze: 1,
      double_gold: 0,
      feather: 1,
    },
    learned: {},
    wrongPool: {},
    stats: {
      totalCorrect: 0,
      totalWrong: 0,
      bestCombo: 0,
      stagesCleared: 0,
    },
    login: {
      streak: 0,
      lastClaimDate: null,
      claimedDays: [],
    },
    daily: {
      date: today,
      correct: 0,
      stages: 0,
      maxCombo: 0,
      bossClears: 0,
      claimedTaskIds: [],
      bossFreeUsed: 0,
      bossGoldExtraUsed: 0,
    },
    shareCode: overrides.shareCode || createShareCode(overrides.name || 'HERO'),
    redeemedFriendCode: null,
    shareHistory: [],
    friends: [],
    dirty: false,
    cloudUpdatedAt: null,
    uid: null,
    milestoneCompensationClaimed: true,
    pendingMilestoneCompensation: false,
    assessment: {
      completed: false,
      background: null,
      assessedBand: null,
      vocabStageOffset: 0,
      dynamicBandShift: 0,
      retestUsed: false,
      autoMasteredCount: 0,
      completedAt: null,
    },
    dailyGoal: {
      date: null,
      topics: [],
      learnedWordIds: [],
    },
    ...overrides,
  };
}

/**
 * Migrate any legacy save structure without losing stage, gold, inventory, learned, or wrongPool.
 */
export function migrateSaveData(raw, todayStr = getTodayStr()) {
  if (!raw || typeof raw !== 'object') {
    return createDefaultAccountData();
  }
  const base = createDefaultAccountData({
    id: raw.id,
    name: raw.name || '勇者',
    shareCode: raw.shareCode,
  });

  const mergedInventory = Array.from(
    new Set([
      ...(Array.isArray(raw.inventory) ? raw.inventory : base.inventory),
    ])
  );

  const migratedLevel = Math.max(1, Number(raw.level) || 1);
  const needsLegacyComp =
    migratedLevel >= 5 && raw.milestoneCompensationClaimed !== true;

  const isAlreadyCreated =
    raw.characterCreated ??
    Boolean(
      (raw.name && raw.gender) ||
        (Number(raw.stage) || 1) > 1 ||
        (Number(raw.level) || 1) > 1 ||
        Object.keys(raw.learned || {}).length > 0
    );

  // Preserve old stage, gold, inventory, equipped, learned, wrongPool
  const migrated = {
    ...base,
    ...raw,
    characterCreated: Boolean(isAlreadyCreated),
    assessment: raw.assessment
      ? { ...base.assessment, ...raw.assessment }
      : { ...base.assessment, completed: Boolean(isAlreadyCreated), retestUsed: false },
    stage: Math.max(1, Number(raw.stage) || 1),
    maxStage: Math.max(1, Number(raw.maxStage) || Number(raw.stage) || 1),
    gold: Math.max(0, Number.isFinite(raw.gold) ? raw.gold : base.gold),
    stars: Math.max(0, Number(raw.stars) || 0),
    shards: Math.max(0, Number(raw.shards) || 0),
    stones: Math.max(0, Number(raw.stones) || 0),
    tickets: Math.max(0, Number(raw.tickets) || 0),
    level: migratedLevel,
    exp: Math.max(0, Number(raw.exp) || 0),
    milestoneCompensationClaimed: !needsLegacyComp,
    pendingMilestoneCompensation: needsLegacyComp,
    inventory: mergedInventory,
    equipped: {
      weapon: raw.equipped?.weapon ?? (mergedInventory.includes('w_wood_sword') ? 'w_wood_sword' : null),
      armor: raw.equipped?.armor ?? (mergedInventory.includes('a_cloth_tunic') ? 'a_cloth_tunic' : null),
      accessory: raw.equipped?.accessory ?? null,
    },
    enhancements: { ...(raw.enhancements || {}) },
    items: {
      ...base.items,
      ...(raw.items || {}),
    },
    learned: migrateLearnedBySpelling(raw.learned),
    wrongPool: migrateWrongPoolBySpelling(raw.wrongPool),
    stats: {
      ...base.stats,
      ...(raw.stats || {}),
    },
    login: {
      ...base.login,
      ...(raw.login || {}),
    },
    daily:
      raw.daily?.date === todayStr
        ? { ...base.daily, ...raw.daily }
        : { ...base.daily, date: todayStr },
    dailyGoal: {
      date: raw.dailyGoal?.date || null,
      topics: Array.isArray(raw.dailyGoal?.topics) ? raw.dailyGoal.topics : [],
      learnedWordIds:
        raw.dailyGoal?.date === todayStr && Array.isArray(raw.dailyGoal?.learnedWordIds)
          ? raw.dailyGoal.learnedWordIds
          : [],
    },
    shareHistory: Array.isArray(raw.shareHistory) ? raw.shareHistory : [],
    friends: Array.isArray(raw.friends) ? raw.friends : [],
    dirty: Boolean(raw.dirty),
    cloudUpdatedAt: raw.cloudUpdatedAt || null,
    uid: raw.uid || null,
  };

  // Check broken login streak if > 1 day passed since last claim
  if (migrated.login.lastClaimDate) {
    const diff = getDayDiff(migrated.login.lastClaimDate, todayStr);
    if (diff > 1) {
      migrated.login.streak = 0;
      migrated.login.claimedDays = [];
    }
  }

  return migrated;
}

export function getDailyTasksProgress(dailyState) {
  return DAILY_TASKS_TEMPLATE.map((task) => {
    const current = Math.min(task.target, dailyState?.[task.metric] || 0);
    const claimed = (dailyState?.claimedTaskIds || []).includes(task.id);
    return {
      ...task,
      current,
      completed: current >= task.target,
      claimed,
    };
  });
}
