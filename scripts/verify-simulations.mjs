import {
  calcHeroDamage,
  calcMonsterDamage,
  computeHeroStats,
  getEffectiveDR,
  getMonsterMaxHp,
} from '../src/engine/damage.js';
import {
  DAILY_TASKS_TEMPLATE,
  getBossGoldReward,
  getRareEpicDropRate,
  getStageGoldReward,
  SEVEN_DAY_REWARDS,
  SHOP_TOTAL_PRICE,
} from '../src/engine/economy.js';
import { selectStageWords } from '../src/engine/vocabSelector.js';
import { ALL_VOCAB } from '../src/data/vocab.js';
import { migrateSaveData } from '../src/storage/saveMigration.js';

console.log('=== 1. 傷害數字驗證 (Lv.3, 120 HP, 龍鱗鎧 46% 減傷, 第5關) ===');
const dr = getEffectiveDR(0.46);
console.log(`有效減傷: ${(dr * 100).toFixed(2)}% (raw 46%)`);
const dNormal1 = calcMonsterDamage({ maxHp: 120, effectiveDR: dr, stage: 5, role: 'normal', wrongStreak: 0 });
const dNormal2 = calcMonsterDamage({ maxHp: 120, effectiveDR: dr, stage: 5, role: 'normal', wrongStreak: 1 });
const dNormal3 = calcMonsterDamage({ maxHp: 120, effectiveDR: dr, stage: 5, role: 'normal', wrongStreak: 2 });
const dElite = calcMonsterDamage({ maxHp: 120, effectiveDR: dr, stage: 5, role: 'elite', wrongStreak: 0 });
const dMini = calcMonsterDamage({ maxHp: 120, effectiveDR: dr, stage: 5, role: 'miniboss', wrongStreak: 0 });
const dBoss = calcMonsterDamage({ maxHp: 120, effectiveDR: dr, stage: 5, role: 'boss', wrongStreak: 0 });
console.log(`小怪: ${dNormal1}, 連錯三下合計: ${dNormal1 + dNormal2 + dNormal3} (${dNormal1}+${dNormal2}+${dNormal3})`);
console.log(`菁英: ${dElite}, 小Boss: ${dMini}, Boss: ${dBoss}`);

// Monte Carlo battle pass rate simulation (Stage 5, Lv.3 hero with iron blade + leather vest -> ~130 HP, ~33 ATK)
function simulatePassRate(accuracy, trials = 1000) {
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    const heroStats = computeHeroStats({
      level: 3,
      equipped: { weapon: 'w_iron_blade', armor: 'a_leather_vest', accessory: null },
      enhancements: {},
    });
    let hp = heroStats.maxHp;
    const roles = ['normal', 'normal', 'elite'];
    let alive = true;
    for (const role of roles) {
      let mHp = getMonsterMaxHp(5, role);
      let streak = 0;
      let combo = 0;
      while (mHp > 0 && hp > 0) {
        if (Math.random() < accuracy) {
          combo++;
          streak = 0;
          mHp -= calcHeroDamage({ atk: heroStats.atk, combo, speedRatio: 0.65 });
        } else {
          combo = 0;
          hp -= calcMonsterDamage({
            maxHp: heroStats.maxHp,
            effectiveDR: heroStats.effectiveDR,
            stage: 5,
            role,
            wrongStreak: streak,
          });
          streak = Math.min(3, streak + 1);
        }
      }
      if (hp <= 0) {
        alive = false;
        break;
      }
    }
    if (alive) wins++;
  }
  return ((wins / trials) * 100).toFixed(1);
}

console.log(`模擬過關率 (1000場): 80%答對=${simulatePassRate(0.80)}%, 60%答對=${simulatePassRate(0.60)}%, 50%答對=${simulatePassRate(0.50)}%`);

console.log('\n=== 2. 經濟試算驗證 ===');
console.log(`商店 27 件裝備總價: ${SHOP_TOTAL_PRICE} 金幣 (目標 51080)`);
const daily5Stages = 5 * getStageGoldReward(15, 0, false);
const daily3Boss = 3 * getBossGoldReward(0, false);
const dailyTasksGold = DAILY_TASKS_TEMPLATE.reduce((s, t) => s + t.reward.gold, 0);
const avgLoginGold = Math.round(SEVEN_DAY_REWARDS.reduce((s, r) => s + r.gold, 0) / 7);
const totalDailyGold = daily5Stages + daily3Boss + dailyTasksGold + avgLoginGold;
console.log(`日收入估算: 5關(${daily5Stages}) + 3Boss(${daily3Boss}) + 每日任務(${dailyTasksGold}) + 登入平均(${avgLoginGold}) = ${totalDailyGold} 金幣/天`);
console.log(`計入約 12% 掉裝折抵後，集滿商店預估約 ${((SHOP_TOTAL_PRICE * 0.88) / totalDailyGold).toFixed(1)} 天`);
console.log(`掉率起點: ${(getRareEpicDropRate(1) * 100).toFixed(0)}%, 滿簽上限: ${(getRareEpicDropRate(15) * 100).toFixed(0)}%`);

console.log('\n=== 3. 詞庫漸進分佈與 120/200 關覆蓋模擬 ===');
for (const st of [1, 30, 60, 90]) {
  const counts = { elementary: 0, intermediate: 0, upper_intermediate: 0, advanced: 0 };
  const samples = 200;
  for (let i = 0; i < samples; i++) {
    const picked = selectStageWords(st, {}, {});
    for (const w of picked.slice(0, 10)) {
      counts[w.band]++;
    }
  }
  const total = samples * 10;
  console.log(
    `第 ${st} 關新字分佈: 初級 ${((counts.elementary / total) * 100).toFixed(0)}% / 中級 ${((counts.intermediate / total) * 100).toFixed(0)}% / 中高級 ${((counts.upper_intermediate / total) * 100).toFixed(0)}% / 進階 ${((counts.advanced / total) * 100).toFixed(0)}%`
  );
}

// Simulate 200 stages coverage
const simLearned = {};
let totalExposures = 0;
let coveredAt120 = 0;
for (let s = 1; s <= 200; s++) {
  const words = selectStageWords(s, simLearned, {});
  for (const w of words) {
    if (!simLearned[w.id]) simLearned[w.id] = { seen: 0, correct: 0 };
    simLearned[w.id].seen += 2; // average 2 exposures per picked word across 3 waves
    simLearned[w.id].correct += 1.6;
    totalExposures += 2;
  }
  if (s === 120) {
    coveredAt120 = Object.keys(simLearned).length;
  }
}
console.log(`第 120 關已學字數: ${coveredAt120} / ${ALL_VOCAB.length}`);
console.log(`第 200 關平均每字曝光次數: ${(totalExposures / ALL_VOCAB.length).toFixed(2)} 次`);

console.log('\n=== 4. 舊存檔相容測試 ===');
const legacySave = {
  name: '老玩家測試',
  stage: 18,
  gold: 4250,
  inventory: ['w_wood_sword', 'a_dragon_scale'],
  equipped: { weapon: 'w_wood_sword', armor: 'a_dragon_scale', accessory: null },
  learned: { school: { seen: 5, correct: 4 } },
  wrongPool: { abandon: { streak: 1 } },
};
const migrated = migrateSaveData(legacySave, '2026-12-16');
console.log('保留關卡:', migrated.stage === 18, '保留金幣:', migrated.gold === 4250);
console.log('保留龍鱗鎧:', migrated.inventory.includes('a_dragon_scale'), '保留錯題:', migrated.wrongPool.abandon?.streak === 1);
console.log('自動補齊新欄位:', Array.isArray(migrated.daily.claimedTaskIds) && typeof migrated.shards === 'number');
