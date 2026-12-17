import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyIncomingShareRewardsSafe,
  buildLeaderboardEntry,
  detectSaveConflict,
  formatSyncError,
  sortLeaderboardEntries,
} from '../src/services/cloudSync.js';
import { bgmManager } from '../src/audio/bgm.js';
import { redeemFriendShareCode } from '../src/storage/account.js';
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
  isBossUnlocked,
  rollBattleDrop,
  SEVEN_DAY_REWARDS,
  SHOP_TOTAL_PRICE,
} from '../src/engine/economy.js';
import { getShiftedBandWeights, pickAdaptiveWord, selectStageWords } from '../src/engine/vocabSelector.js';
import {
  ASSESSMENT_START_BAND_INDEX,
  ASSESSMENT_TOTAL_QUESTIONS,
  applyAssessmentToAccount,
  evaluateAssessment,
  generateAssessmentBank,
  pickNextAssessmentQuestion,
} from '../src/engine/assessment.js';
import { ALL_VOCAB } from '../src/data/vocab.js';
import {
  applyExpGain,
  canEquipRarity,
  computeLegacyMilestoneCompensation,
  getHeroTitle,
  isEnhanceHighUnlocked,
  isJumpTenUnlocked,
  isLegendaryCraftUnlocked,
} from '../src/engine/level.js';
import { createDefaultAccountData, migrateSaveData } from '../src/storage/saveMigration.js';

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

console.log('\n=== 2. 經濟試算與第一天／第一週收入斷言 ===');
console.log(`商店 27 件裝備總價: ${SHOP_TOTAL_PRICE} 金幣 (目標 51080)`);
assert.equal(SHOP_TOTAL_PRICE, 51080);

const defaultAcc = createDefaultAccountData();
assert.equal(defaultAcc.gold, 30, '初始金幣應為 30');
assert.equal(defaultAcc.items.double_gold, 0, '初始不應有雙倍金幣');
assert.equal(isBossUnlocked({ maxStage: 5 }), false, '未通關第 5 關 Boss 應鎖定');
assert.equal(isBossUnlocked({ maxStage: 6 }), true, '通關第 5 關後 Boss 應解鎖');

const preStage1Max = defaultAcc.gold + SEVEN_DAY_REWARDS[0].gold + 30;
console.log(`進第一關前最多金幣: ${preStage1Max} (30初始 + 10登入 + 30分享, 低於最便宜裝備 80)`);
assert.equal(preStage1Max, 70);

// Day 1: 30 init + 10 login + 30 share + stages 1..5 + 3 bosses (at maxStage=6) + daily tasks (120)
const day1Stages = [1, 2, 3, 4, 5].reduce((s, st) => s + getStageGoldReward(st, 0, false), 0);
const day1Bosses = 3 * getBossGoldReward(6, 0, false);
const dailyTasksGold = DAILY_TASKS_TEMPLATE.reduce((s, t) => s + t.reward.gold, 0);
assert.equal(dailyTasksGold, 120, '每日任務總額應為 120');
const day1Total = preStage1Max + day1Stages + day1Bosses + dailyTasksGold;
console.log(`第一天全拿總收入: ${day1Total} 金幣 (關卡1-5: ${day1Stages} + 3Boss: ${day1Bosses} + 每日任務: ${dailyTasksGold} + 前置: ${preStage1Max})`);
assert.ok(day1Total >= 1280 && day1Total <= 1400, `第一天總收入應約 1330，實際 ${day1Total}`);
assert.ok(day1Total >= 800 && day1Total < 2350, '第一天買得起第一件稀有(800~1200)但摸不到史詩(2350+)');

// Week 1 (7 days, playing 5 stages/day + 3 bosses/day + daily tasks + 7-day login)
let week1Total = preStage1Max + dailyTasksGold; // Day 1 init + share + login[0] + tasks
week1Total += day1Stages + day1Bosses;
let curStage = 6;
for (let day = 2; day <= 7; day++) {
  let dStages = 0;
  for (let k = 0; k < 5; k++) {
    dStages += getStageGoldReward(curStage, 0, false);
    curStage++;
  }
  const dBosses = 3 * getBossGoldReward(curStage, 0, false);
  const dLogin = SEVEN_DAY_REWARDS[day - 1].gold;
  week1Total += dStages + dBosses + dailyTasksGold + dLogin;
}
console.log(`第一週 (7天) 累計總收入: ${week1Total} 金幣`);
assert.ok(week1Total >= 9000 && week1Total <= 12500, `第一週收入異常: ${week1Total}`);

// Plateau daily income (stage >= 15) & full shop days
const plateau5Stages = 5 * getStageGoldReward(15, 0, false);
const plateau3Boss = 3 * getBossGoldReward(15, 0, false);
const avgLoginGold = SEVEN_DAY_REWARDS.reduce((s, r) => s + r.gold, 0) / 7;
const plateauDailyGold = plateau5Stages + plateau3Boss + dailyTasksGold + avgLoginGold;
const estDaysFullShop = (SHOP_TOTAL_PRICE * 0.85) / plateauDailyGold;
console.log(`高原期日收入: 5關(${plateau5Stages}) + 3Boss(${plateau3Boss}) + 每日任務(${dailyTasksGold}) + 登入平均(${avgLoginGold.toFixed(1)}) = ${plateauDailyGold.toFixed(1)} 金幣/天`);
console.log(`計入約 15% 掉裝折抵後，集滿商店預估約 ${estDaysFullShop.toFixed(1)} 天`);
assert.ok(estDaysFullShop >= 24.5 && estDaysFullShop <= 26.5, `集滿天數應約 25-26 天，實際 ${estDaysFullShop.toFixed(1)}`);
console.log(`掉率起點: ${(getRareEpicDropRate(1) * 100).toFixed(0)}%, 滿簽上限: ${(getRareEpicDropRate(15) * 100).toFixed(0)}%`);
assert.equal(getRareEpicDropRate(1), 0.10);

// Drop rarity gating assertions
for (let i = 0; i < 30; i++) {
  const d5 = rollBattleDrop({ isBoss: false, stage: 5, rng: () => 0.01 });
  assert.equal(d5.equip.rarity, 'common', '第10關前只掉普通');
  const d15 = rollBattleDrop({ isBoss: false, stage: 15, rng: () => 0.01 });
  assert.ok(['common', 'rare'].includes(d15.equip.rarity), '10-19關不應掉史詩');
}
const d20Boss = rollBattleDrop({ isBoss: true, stage: 20, rng: () => 0.01 });
assert.ok(['rare', 'epic'].includes(d20Boss.equip.rarity), '20關起Boss可掉稀有或史詩');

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
    `第 ${st} 關新字分佈: 400以下 ${((counts.elementary / total) * 100).toFixed(0)}% / 400-600 ${((counts.intermediate / total) * 100).toFixed(0)}% / 600-800 ${((counts.upper_intermediate / total) * 100).toFixed(0)}% / 800以上 ${((counts.advanced / total) * 100).toFixed(0)}%`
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
  learned: { School: { seen: 5, correct: 4 }, aberration: { seen: 3, correct: 2 } },
  wrongPool: { '  Abandon  ': { streak: 1 }, ubiquitous: { streak: 2 } },
};
const migrated = migrateSaveData(legacySave, '2026-12-16');
assert.equal(migrated.learned.school?.seen, 5, '舊存檔已學應依拼字對應遷移為小寫鍵');
assert.equal(migrated.learned.aberration, undefined, '已移除之英檢冷字不應殘留於已學');
assert.equal(migrated.wrongPool.abandon?.streak, 1, '舊存檔錯題應依拼字對應遷移');
assert.equal(migrated.wrongPool.ubiquitous, undefined, '已移除之英檢冷字不應殘留於錯題池');
console.log('保留關卡:', migrated.stage === 18, '保留金幣:', migrated.gold === 4250);
console.log('保留龍鱗鎧:', migrated.inventory.includes('a_dragon_scale'), '保留錯題:', migrated.wrongPool.abandon?.streak === 1);
console.log('自動補齊新欄位:', Array.isArray(migrated.daily.claimedTaskIds) && typeof migrated.shards === 'number');

console.log('\n=== 5. 等級系統、稱號、解鎖與升級獎勵計入經濟試算 ===');
assert.equal(getHeroTitle(1), '新手勇者');
assert.equal(getHeroTitle(5), '單字學徒');
assert.equal(getHeroTitle(10), '詞彙獵手');
assert.equal(getHeroTitle(15), '多益挑戰者');
assert.equal(getHeroTitle(20), '單字騎士');
assert.equal(getHeroTitle(30), '詞彙大師');
assert.equal(getHeroTitle(40), '傳說勇者');

assert.equal(isJumpTenUnlocked(2), false);
assert.equal(isJumpTenUnlocked(3), true);
assert.equal(isEnhanceHighUnlocked(7, 4), false);
assert.equal(isEnhanceHighUnlocked(8, 4), true);
assert.equal(isLegendaryCraftUnlocked(11), false);
assert.equal(isLegendaryCraftUnlocked(12), true);
assert.equal(canEquipRarity(2, 'rare'), false);
assert.equal(canEquipRarity(3, 'rare'), true);
assert.equal(canEquipRarity(7, 'epic'), false);
assert.equal(canEquipRarity(8, 'epic'), true);
assert.equal(canEquipRarity(11, 'legendary'), false);
assert.equal(canEquipRarity(12, 'legendary'), true);

// Legacy equipped item at Lv.1 is preserved without forced unequip
const legacyWithEpic = migrateSaveData({ level: 1, inventory: ['a_dragon_scale'], equipped: { armor: 'a_dragon_scale' } });
assert.equal(legacyWithEpic.equipped.armor, 'a_dragon_scale', '已穿戴舊裝備不強制卸下');

// Legacy milestone compensation check
const legacyLv12 = migrateSaveData({ level: 12, stage: 20 });
assert.equal(legacyLv12.pendingMilestoneCompensation, true);
const comp12 = computeLegacyMilestoneCompensation(12);
assert.equal(comp12.gold, (30 + 50) + (30 + 100)); // Lv.5 + Lv.10 = 80 + 130 = 210
assert.equal(comp12.tickets, 2);

// 25-day economy including level-up gold (~850 EXP/day: 5 stages + 3 boss + 5 daily tasks)
let simLv = 1;
let simExp = 0;
let levelUpGoldTotal = 0;
for (let d = 1; d <= 25; d++) {
  const dailyExp = 5 * (40 + 24 + 25) + 3 * (60 + 20) + 5 * 20; // ~785 EXP/day
  const res = applyExpGain(simLv, simExp, dailyExp);
  simLv = res.level;
  simExp = res.exp;
  levelUpGoldTotal += res.rewards.reduce((s, r) => s + r.gold, 0);
}
const avgLevelGoldPerDay = levelUpGoldTotal / 25;
const totalDailyWithLevel = plateauDailyGold + avgLevelGoldPerDay;
const estDaysWithLevel = (SHOP_TOTAL_PRICE * 0.85) / totalDailyWithLevel;
console.log(`25天預估升至 Lv.${simLv}，升級金幣合計 ${levelUpGoldTotal} G (平均 +${avgLevelGoldPerDay.toFixed(1)} G/天)`);
console.log(`計入升級獎勵後總日均收入 ${totalDailyWithLevel.toFixed(1)} G/天，集滿商店預估約 ${estDaysWithLevel.toFixed(1)} 天`);
assert.ok(estDaysWithLevel >= 22.0 && estDaysWithLevel <= 26.5, `計入升級獎勵後應維持 25 天上下，實際 ${estDaysWithLevel.toFixed(1)}`);

// ==========================================
// 6. 跨裝置雲端同步、衝突偵測、分享代碼與安全規則驗證
// ==========================================
const freshLocal = createDefaultAccountData({ name: '見習勇者', characterCreated: false });
const cloudExisting = createDefaultAccountData({
  name: '雲端勇者',
  characterCreated: true,
  level: 5,
  maxStage: 12,
  gold: 500,
  learned: { w1: true, w2: true },
  updatedAt: 1700000000000,
});
assert.equal(detectSaveConflict(freshLocal, cloudExisting), false, '全新未創角本機存檔不應觸發衝突');
assert.equal(
  detectSaveConflict(
    { ...cloudExisting, dirty: false, cloudUpdatedAt: cloudExisting.updatedAt },
    cloudExisting
  ),
  false,
  '已同步相同時間戳不應觸發衝突'
);
const divergentLocal = createDefaultAccountData({
  name: '本機勇者',
  characterCreated: true,
  level: 3,
  maxStage: 4,
  gold: 120,
  dirty: true,
});
assert.equal(detectSaveConflict(divergentLocal, cloudExisting), true, '雙方皆有進度且不同應觸發衝突讓玩家選');

const lbEntry = buildLeaderboardEntry('uid_1', cloudExisting);
assert.equal(lbEntry.name, '雲端勇者');
assert.equal(lbEntry.learnedCount, 2);
assert.equal(lbEntry.maxStage, 12);
assert.ok(lbEntry.title, '排行榜應包含稱號');

const sortedLb = sortLeaderboardEntries([
  { uid: 'a', maxStage: 5, level: 3, learnedCount: 20, stars: 10 },
  { uid: 'b', maxStage: 12, level: 4, learnedCount: 10, stars: 5 },
  { uid: 'c', maxStage: 12, level: 5, learnedCount: 8, stars: 1 },
]);
assert.deepEqual(
  sortedLb.map((x) => x.uid),
  ['c', 'b', 'a'],
  '排行榜應依最高關卡、等級、單字數排序'
);

// 分享代碼驗證（防自己輸入自己、查無代碼不發獎、每對限一次）
const accA = createDefaultAccountData({ id: 'acc_a', name: '玩家A', shareCode: 'AAAA-1111' });
const accB = createDefaultAccountData({ id: 'acc_b', name: '玩家B', shareCode: 'BBBB-2222' });
const mockStore = { activeId: 'acc_a', accounts: [accA, accB] };
assert.equal(redeemFriendShareCode(mockStore, 'AAAA-1111').ok, false, '不可輸入自己的代碼');
assert.equal(redeemFriendShareCode(mockStore, 'NOPE-9999').ok, false, '查無代碼不可發獎');
const redeemOk = redeemFriendShareCode(mockStore, 'bbbb-2222');
assert.equal(redeemOk.ok, true);
assert.equal(redeemOk.store.accounts[0].gold, 60);
assert.equal(redeemOk.store.accounts[1].gold, 60);
assert.equal(redeemFriendShareCode(redeemOk.store, 'BBBB-2222').ok, false, '同一帳號不可重複領取');

const rulesText = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.ok(rulesText.includes('match /users/{uid}') && rulesText.includes('request.auth.uid == uid'));
assert.ok(rulesText.includes('match /leaderboard/{uid}') && rulesText.includes('allow read: if true'));
assert.ok(rulesText.includes('fromUid != request.resource.data.toUid'));
assert.ok(
  rulesText.includes('request.auth.uid == resource.data.toUid'),
  'shareRedemptions read 規則應包含 request.auth.uid == resource.data.toUid'
);

assert.equal(
  formatSyncError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }),
  'permission-denied'
);
assert.equal(formatSyncError({ message: 'Network timeout' }), 'Network timeout');
assert.equal(formatSyncError(null), 'unknown');

const safeAcc = await applyIncomingShareRewardsSafe('uid_1', cloudExisting);
assert.deepEqual(safeAcc, cloudExisting, '領取分享獎勵失敗或未連線時不應阻斷並回傳原存檔');

// BGM 背景/前景與手動關閉不自動恢復驗證
bgmManager.unlock();
bgmManager.setTrack('village');
bgmManager.handleBackground(true);
assert.equal(bgmManager.getDebugState().isBackground, true);
assert.equal(bgmManager.getDebugState().activeTrack, null);
bgmManager.handleForeground();
assert.equal(bgmManager.getDebugState().isBackground, false);
bgmManager.updateSettings({ enabled: false });
bgmManager.handleBackground(true);
bgmManager.handleForeground();
assert.equal(bgmManager.getDebugState().enabled, false);
assert.equal(bgmManager.getDebugState().activeTrack, null);

console.log('\n=== 6. 跨裝置同步、衝突偵測、分享代碼與 Firestore 規則驗證 ===');
console.log('衝突偵測: true, 排行榜排序: true, 分享代碼防呆: true, 安全規則與錯誤碼檢查: true');

// ==========================================
// 7. 程度評估、難度即時調整、舊玩家鎖定與 feedback 規則驗證
// ==========================================
const bank = generateAssessmentBank();
assert.equal(bank.elementary.length, 4);
assert.equal(bank.intermediate.length, 4);
assert.equal(bank.upper_intermediate.length, 4);
assert.equal(bank.advanced.length, 4);
assert.equal(ASSESSMENT_TOTAL_QUESTIONS, 16);
assert.equal(ASSESSMENT_START_BAND_INDEX, 1);

// Simulate 16-question adaptive quiz starting from intermediate band (1)
const usedQ = new Set();
let bIdx = ASSESSMENT_START_BAND_INDEX;
const simAnswers = [];
for (let i = 0; i < 16; i++) {
  const picked = pickNextAssessmentQuestion(bank, bIdx, true, usedQ);
  assert.ok(picked && picked.question, `第 ${i + 1} 題應成功選題`);
  if (i === 0) assert.equal(picked.bandIndex, 1, '第 1 題應從中級帶開始');
  usedQ.add(picked.question.id);
  const ok = i < 9;
  simAnswers.push({ band: picked.question.band, isCorrect: ok, bandIndex: picked.bandIndex });
  bIdx = ok ? Math.min(3, picked.bandIndex + 1) : Math.max(0, picked.bandIndex - 1);
}
assert.equal(usedQ.size, 16);

const midEval = evaluateAssessment({
  answers: Array.from({ length: 16 }, (_, idx) => ({
    band: 'intermediate',
    isCorrect: idx < 8,
    bandIndex: 1,
  })),
  finalBandIndex: 1,
});
assert.equal(midEval.assessedBand, 'intermediate');
assert.equal(midEval.startVocabStage, 20);
assert.equal(midEval.vocabStageOffset, 19);
assert.deepEqual(midEval.masteredBands, ['elementary']);

const newHero = createDefaultAccountData({ name: '測驗勇者', characterCreated: true });
const assessedHero = applyAssessmentToAccount(newHero, midEval, false);
assert.equal(assessedHero.stage, 1, '程度評估不跳關地圖進度');
assert.equal(assessedHero.maxStage, 1, '程度評估不跳關 maxStage');
assert.equal(assessedHero.gold, 30, '程度評估不發放跳關金幣');
assert.equal(assessedHero.assessment.vocabStageOffset, 19);
assert.equal(assessedHero.assessment.retestUsed, false);

// Ensure elementary autoMastered words do not appear in selectStageWords or pickAdaptiveWord
const stageWordsAfter = selectStageWords(1, assessedHero.learned, {}, Math.random, {
  vocabStageOffset: assessedHero.assessment.vocabStageOffset,
  dynamicBandShift: 0,
});
assert.ok(
  stageWordsAfter.every((w) => w.band !== 'elementary'),
  '太基礎的初級詞彙自動標已學後不應再出現在關卡選詞'
);
const adaptiveUp = pickAdaptiveWord({
  stage: 1,
  vocabStageOffset: 19,
  dynamicBandShift: 2,
  learned: assessedHero.learned,
});
assert.ok(adaptiveUp && adaptiveUp.band !== 'elementary', '即時調高難度不應選到已標自動精通之初級詞');

// Dynamic band shift weights move toward harder bands
const baseW = getShiftedBandWeights(1, 0, 0);
const shiftedUpW = getShiftedBandWeights(1, 0, 2);
assert.ok(shiftedUpW.upper_intermediate + shiftedUpW.advanced > baseW.upper_intermediate + baseW.advanced);

// Old player migration locks appearance and allows 1 retest
const legacyLocked = migrateSaveData({ name: '老玩家', stage: 12, level: 8, gold: 400 });
assert.equal(legacyLocked.characterCreated, true, '舊玩家應直接鎖定現有造型');
assert.equal(legacyLocked.assessment.completed, true);
assert.equal(legacyLocked.assessment.retestUsed, false, '舊玩家可在設定重新評估一次');

// Feedback Firestore rules check
assert.ok(rulesText.includes('match /feedback/{feedbackId}'), '應包含 feedback 集合規則');
assert.ok(
  rulesText.includes('allow create: if request.auth != null') &&
    rulesText.includes('request.resource.data.uid == request.auth.uid'),
  'feedback 只允許登入者新增自己的紀錄'
);
assert.ok(
  rulesText.includes('allow read: if request.auth != null') &&
    rulesText.includes('resource.data.uid == request.auth.uid'),
  'feedback 不可讀別人的紀錄'
);

console.log('\n=== 7. 程度評估、難度即時調整、舊玩家鎖定與 feedback 規則驗證 ===');
console.log('4x3 測驗與不跳關: true, 自動標已學排除: true, 舊玩家鎖定與重測: true, feedback 規則: true');

// ==========================================
// 8. 每日學習目的：70/20/10 抽題權重、主題學完自動補其他、跨日沿用
// ==========================================
const seededRng = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
};
const nonTravelIds = ALL_VOCAB.filter((w) => !w.topics.includes('travel')).slice(0, 5).map((w) => w.id);
const wrongSample = Object.fromEntries(nonTravelIds.map((id) => [id, { streak: 0 }]));
const topicPicked = selectStageWords(5, {}, wrongSample, seededRng(123), {
  dailyTopics: ['travel'],
});
assert.equal(topicPicked.length, 15, '選定主題後每關仍應選滿 15 字');
const topicNewCount = topicPicked.filter((w) => w.isTopicGoal && w.isNew).length;
const wrongRevCount = topicPicked.filter((w) => w.isWrongReview).length;
assert.ok(topicNewCount >= 10, `選定主題新字應占約七成 (10-11 字), 實際 ${topicNewCount}`);
assert.equal(wrongRevCount, 3, `錯題複習應占兩成 (3 字), 實際 ${wrongRevCount}`);

// Verify autoMastered exclusion still holds with dailyTopics
const autoMasteredTravel = {};
for (const w of ALL_VOCAB) {
  if (w.topics.includes('travel') && w.band === 'elementary') {
    autoMasteredTravel[w.id] = { seen: 1, correct: 1, autoMastered: true };
  }
}
const pickedNoAutoMastered = selectStageWords(1, autoMasteredTravel, {}, seededRng(456), {
  dailyTopics: ['travel'],
});
assert.ok(
  pickedNoAutoMastered.every((w) => !autoMasteredTravel[w.id]?.autoMastered),
  '選定主題時 autoMastered 詞彙仍應完全排除'
);

// Verify fallback when all words in selected topic ('tech') are learned
const allTechLearned = {};
for (const w of ALL_VOCAB) {
  if (w.topics.includes('tech')) {
    allTechLearned[w.id] = { seen: 2, correct: 2 };
  }
}
const pickedAfterTechDone = selectStageWords(1, allTechLearned, {}, seededRng(789), {
  dailyTopics: ['tech'],
});
assert.equal(pickedAfterTechDone.length, 15, '主題字學完後應自動降權重並補滿 15 字其他單字');

// Verify cross-day migration preserves previous topics while resetting today learnedWordIds
const prevDaySave = {
  name: '隔日勇者',
  dailyGoal: {
    date: '2026-12-16',
    topics: ['travel', 'tech'],
    learnedWordIds: ['airport', 'laptop'],
  },
};
const nextDayMigrated = migrateSaveData(prevDaySave, '2026-12-17');
assert.deepEqual(nextDayMigrated.dailyGoal.topics, ['travel', 'tech'], '隔天應保留上次選定主題供沿用');
assert.equal(nextDayMigrated.dailyGoal.date, '2026-12-16', '隔天尚未確認前保留舊日期以便提示重新選擇或沿用');
assert.deepEqual(nextDayMigrated.dailyGoal.learnedWordIds, [], '隔天應清空今日主題已學字數');

console.log('\n=== 8. 每日學習目的：70/20/10 權重、autoMastered 排除、學完補其他與跨日沿用 ===');
console.log(`選定主題新字: ${topicNewCount}/15, 錯題複習: ${wrongRevCount}/15, 學完補齊: 15/15, 跨日沿用: true`);
