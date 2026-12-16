import { EQUIPMENT_MAP, SHOP_EQUIPMENT } from '../data/equipment.js';

export const SHOP_TOTAL_PRICE = SHOP_EQUIPMENT.reduce((acc, item) => acc + item.price, 0);

export const BOSS_DAILY_FREE = 3;
export const BOSS_GOLD_EXTRA_COST = 250;
export const BOSS_GOLD_EXTRA_LIMIT = 2;

export const ENHANCE_MAX = 5;

export function getEnhanceCost(itemId, currentLevel) {
  const item = EQUIPMENT_MAP.get(itemId);
  if (!item || currentLevel >= ENHANCE_MAX) return null;
  const nextLv = currentLevel + 1;
  const basePrice = item.price || 4500;
  return {
    gold: Math.round(basePrice * (0.12 * nextLv)),
    stones: nextLv * 2,
  };
}

/**
 * Rare/Epic drop rate starts at 16%, +1% per consecutive login day up to +10% (max 26%).
 */
export function getRareEpicDropRate(loginStreak = 1) {
  const bonus = Math.min(10, Math.max(0, loginStreak - 1)) * 0.01;
  return 0.16 + bonus;
}

export function getStageGoldReward(stage, goldBonus = 0, doubleGold = false) {
  // Average ~154 gold per stage (~770 for 5 stages)
  const base = 140 + Math.min(30, Math.floor(stage / 2));
  const total = Math.round(base * (1 + goldBonus) * (doubleGold ? 2 : 1));
  return total;
}

export function getBossGoldReward(goldBonus = 0, doubleGold = false) {
  // Average ~268 gold per boss (~804 for 3 bosses)
  const base = 268;
  return Math.round(base * (1 + goldBonus) * (doubleGold ? 2 : 1));
}

export function rollBattleDrop({ isBoss = false, loginStreak = 1, inventory = [], rng = Math.random }) {
  const dropRate = getRareEpicDropRate(loginStreak);
  const owned = new Set(inventory);
  let droppedEquip = null;

  if (isBoss || rng() < dropRate) {
    const pool = SHOP_EQUIPMENT.filter((e) =>
      isBoss ? e.rarity === 'rare' || e.rarity === 'epic' : e.rarity === 'common' || e.rarity === 'rare'
    );
    const unowned = pool.filter((e) => !owned.has(e.id));
    const pickPool = unowned.length > 0 ? unowned : pool;
    if (pickPool.length > 0 && (isBoss ? rng() < dropRate : true)) {
      droppedEquip = pickPool[Math.floor(rng() * pickPool.length)];
    }
  }

  return {
    shards: isBoss ? (rng() < 0.7 ? 2 : 1) : 0,
    stones: isBoss ? (rng() < 0.5 ? 3 : 2) : rng() < 0.45 ? 1 : 0,
    equip: droppedEquip,
  };
}

export const SEVEN_DAY_REWARDS = [
  { day: 1, gold: 20, label: '20 金幣' },
  { day: 2, gold: 25, label: '25 金幣' },
  { day: 3, gold: 30, stones: 1, label: '30 金幣 + 強化石×1' },
  { day: 4, gold: 35, label: '35 金幣' },
  { day: 5, gold: 40, stones: 2, label: '40 金幣 + 強化石×2' },
  { day: 6, gold: 45, shards: 1, label: '45 金幣 + 碎片×1' },
  { day: 7, gold: 36, shards: 2, stones: 3, label: '36 金幣 + 碎片×2 + 石×3' },
];
// Average daily login gold = (20+25+30+35+40+45+36)/7 = 33 gold/day!

export const DAILY_TASKS_TEMPLATE = [
  { id: 't_correct_10', title: '答對 10 題英文', target: 10, metric: 'correct', reward: { gold: 35 } },
  { id: 't_stage_2', title: '通關 2 個關卡', target: 2, metric: 'stages', reward: { gold: 45, stones: 1 } },
  { id: 't_combo_5', title: '達成 5 連擊', target: 5, metric: 'maxCombo', reward: { gold: 35 } },
  { id: 't_boss_1', title: '挑戰 1 次 Boss', target: 1, metric: 'bossClears', reward: { gold: 40, shards: 1 } },
  { id: 't_correct_30', title: '單日累計答對 30 題', target: 30, metric: 'correct', reward: { gold: 40, tickets: 1 } },
];
// Total daily tasks gold = 35+45+35+40+40 = 195 gold/day!
