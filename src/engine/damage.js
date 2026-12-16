import { EQUIPMENT_MAP } from '../data/equipment.js';

/**
 * Diminishing returns for damage reduction:
 * Full effectiveness up to 15%, 45% effectiveness beyond 15%.
 */
export function getEffectiveDR(rawDR) {
  const clamped = Math.max(0, Math.min(0.95, rawDR));
  if (clamped <= 0.15) return clamped;
  return 0.15 + (clamped - 0.15) * 0.45;
}

/**
 * Compute hero stats from level, equipped items, and +1..+5 enhancements.
 */
export function computeHeroStats(saveData) {
  const level = saveData.level || 1;
  const equipped = saveData.equipped || {};
  const enhancements = saveData.enhancements || {};

  // Base Lv.1 = 100 HP, +10 HP per level (Lv.3 = 120 HP)
  let maxHp = 100 + (level - 1) * 10;
  let atk = 18 + (level - 1) * 4;
  let rawDR = 0;
  let goldBonus = 0;

  for (const slot of ['weapon', 'armor', 'accessory']) {
    const itemId = equipped[slot];
    if (!itemId) continue;
    const item = EQUIPMENT_MAP.get(itemId);
    if (!item) continue;
    const enh = Math.min(5, Math.max(0, enhancements[itemId] || 0));
    const mult = 1 + enh * 0.12;
    atk += Math.round((item.atk || 0) * mult);
    maxHp += Math.round((item.hp || 0) * mult);
    rawDR += (item.dr || 0) * (1 + enh * 0.04);
    goldBonus += item.goldBonus || 0;
  }

  return {
    level,
    maxHp,
    atk,
    rawDR,
    effectiveDR: getEffectiveDR(rawDR),
    goldBonus,
  };
}

/**
 * Stage scaling factor for monster damage: 1.0 at stage 5, plateaus around 1.22 at stage 80+.
 */
export function getStageDamageFactor(stage) {
  if (stage <= 5) {
    return 0.88 + ((stage - 1) / 4) * 0.12; // 0.88 .. 1.00
  }
  const extra = Math.min(1, (stage - 5) / 75);
  return 1.0 + extra * 0.22; // 1.00 .. 1.22
}

const ROLE_PCT = {
  normal: 0.1875,
  elite: 0.258,
  miniboss: 0.364,
  boss: 0.387,
};

const RAGE_MULTIPLIERS = [1.0, 1.25, 1.5, 1.75];

export function getRageMultiplier(wrongStreak) {
  const idx = Math.min(RAGE_MULTIPLIERS.length - 1, Math.max(0, wrongStreak));
  return RAGE_MULTIPLIERS[idx];
}

/**
 * Calculate monster counter-attack damage when hero answers wrong.
 * Guaranteed minimum damage = 10% of hero maxHp.
 */
export function calcMonsterDamage({
  maxHp,
  effectiveDR,
  stage = 5,
  role = 'normal',
  wrongStreak = 0,
  variance = 1.0, // 0.94..1.06 in live play, 1.0 for deterministic reference
}) {
  const basePct = ROLE_PCT[role] ?? ROLE_PCT.normal;
  const stageFactor = getStageDamageFactor(stage);
  const rage = getRageMultiplier(wrongStreak);
  const raw = maxHp * basePct * stageFactor * rage * variance;
  const mitigated = raw * (1 - effectiveDR);
  const minFloor = Math.ceil(maxHp * 0.10);
  return Math.max(minFloor, Math.round(mitigated));
}

/**
 * Calculate hero attack damage on correct answer.
 * Faster answers and higher combo deal more damage.
 */
export function calcHeroDamage({ atk, combo = 0, speedRatio = 0.7, isMatchingFinisher = false }) {
  const comboMult = 1 + Math.min(0.6, combo * 0.08);
  const speedMult = 0.85 + Math.max(0, Math.min(1, speedRatio)) * 0.35;
  const base = atk * comboMult * speedMult;
  return Math.max(10, Math.round(isMatchingFinisher ? base * 2.2 : base));
}

/**
 * Calculate wave monster HP based on stage and role.
 * Tuned so 80% accuracy clears ~90%, 60% is challenging, <=50% mostly loses.
 */
export function getMonsterMaxHp(stage, role = 'normal') {
  const base = 92 + Math.min(stage, 120) * 2.3;
  if (role === 'elite') return Math.round(base * 1.45);
  if (role === 'miniboss') return Math.round(base * 1.85);
  if (role === 'boss') return Math.round(base * 2.15);
  return Math.round(base);
}
