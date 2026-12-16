export const TITLES = [
  { minLevel: 40, name: '傳說勇者' },
  { minLevel: 30, name: '詞彙大師' },
  { minLevel: 20, name: '單字騎士' },
  { minLevel: 15, name: '英檢挑戰者' },
  { minLevel: 10, name: '詞彙獵手' },
  { minLevel: 5, name: '單字學徒' },
  { minLevel: 1, name: '新手勇者' },
];

export function getHeroTitle(level = 1) {
  for (const t of TITLES) {
    if (level >= t.minLevel) return t.name;
  }
  return '新手勇者';
}

export function getExpThreshold(level = 1) {
  return Math.max(1, level) * 100;
}

export const EQUIP_REQ_LEVEL = {
  common: 1,
  rare: 3,
  epic: 8,
  legendary: 12,
};

export function canEquipRarity(level = 1, rarity = 'common') {
  return level >= (EQUIP_REQ_LEVEL[rarity] || 1);
}

export function isJumpTenUnlocked(level = 1) {
  return level >= 3;
}

export function isBossUnlockedByLevelOrStage(account) {
  return (account?.level || 1) >= 5 || (account?.maxStage || 1) > 5;
}

export function isEnhanceHighUnlocked(level = 1, targetEnhanceLevel = 1) {
  // +1..+3 open; above +3 (i.e. +4, +5) requires Lv.8
  if (targetEnhanceLevel <= 3) return true;
  return level >= 8;
}

export function isLegendaryCraftUnlocked(level = 1) {
  return level >= 12;
}

/**
 * Compute rewards for leveling up from oldLevel to newLevel.
 * Each level grants: gold = 30 + lv * 10, stones = 1.
 * Every 5-level milestone (5, 10, 15, ...): +1 ticket, +1 extra stone, and new title!
 */
export function getLevelUpReward(newLevel) {
  const isMilestone = newLevel % 5 === 0;
  const gold = 30 + newLevel * 10;
  const stones = isMilestone ? 2 : 1;
  const tickets = isMilestone ? 1 : 0;
  const titleObj = TITLES.find((t) => t.minLevel === newLevel);
  return {
    level: newLevel,
    gold,
    stones,
    tickets,
    isMilestone,
    newTitle: titleObj ? titleObj.name : null,
  };
}

/**
 * Apply EXP gain to an account state and return { level, exp, leveledUpRewards }.
 */
export function applyExpGain(currentLevel = 1, currentExp = 0, gainExp = 0) {
  let lv = Math.max(1, currentLevel);
  let exp = Math.max(0, currentExp) + Math.max(0, gainExp);
  const rewards = [];

  while (exp >= getExpThreshold(lv)) {
    exp -= getExpThreshold(lv);
    lv += 1;
    rewards.push(getLevelUpReward(lv));
  }

  return { level: lv, exp, rewards };
}

/**
 * Retroactive milestone compensation for legacy accounts already at Lv >= 5.
 */
export function computeLegacyMilestoneCompensation(level = 1) {
  if (level < 5) return null;
  let gold = 0;
  let stones = 0;
  let tickets = 0;
  const milestones = [];
  for (let lv = 5; lv <= level; lv += 5) {
    const r = getLevelUpReward(lv);
    gold += r.gold;
    stones += r.stones;
    tickets += r.tickets;
    milestones.push(lv);
  }
  return { gold, stones, tickets, milestones, title: getHeroTitle(level) };
}
