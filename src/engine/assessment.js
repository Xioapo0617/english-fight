import { VOCAB_BY_BAND } from '../data/vocab.js';
import { pickDistractors } from './vocabSelector.js';

export const BAND_ORDER = ['elementary', 'intermediate', 'upper_intermediate', 'advanced'];

export const BAND_LABELS = {
  elementary: '初級',
  intermediate: '中級',
  upper_intermediate: '中高級',
  advanced: '高級',
};

export const BAND_START_STAGE = {
  elementary: 1,
  intermediate: 20,
  upper_intermediate: 45,
  advanced: 70,
};

export const EXAM_BACKGROUNDS = [
  { id: 'none', label: '沒考過檢定', group: '無檢定經驗', initialBandIndex: 0 },
  { id: 'gept_elementary', label: '全民英檢 初級', group: '全民英檢 GEPT', initialBandIndex: 0 },
  { id: 'gept_intermediate', label: '全民英檢 中級', group: '全民英檢 GEPT', initialBandIndex: 1 },
  { id: 'gept_high_intermediate', label: '全民英檢 中高級', group: '全民英檢 GEPT', initialBandIndex: 2 },
  { id: 'gept_advanced', label: '全民英檢 高級', group: '全民英檢 GEPT', initialBandIndex: 3 },
  { id: 'toeic_under_400', label: 'TOEIC 400 分以下', group: '多益 TOEIC', initialBandIndex: 0 },
  { id: 'toeic_400_600', label: 'TOEIC 400–600 分', group: '多益 TOEIC', initialBandIndex: 1 },
  { id: 'toeic_600_800', label: 'TOEIC 600–800 分', group: '多益 TOEIC', initialBandIndex: 2 },
  { id: 'toeic_800_plus', label: 'TOEIC 800 分以上', group: '多益 TOEIC', initialBandIndex: 3 },
];

function shuffle(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getInitialBandIndexForBackground(backgroundId) {
  const found = EXAM_BACKGROUNDS.find((b) => b.id === backgroundId);
  return found ? found.initialBandIndex : 0;
}

/**
 * Generate 12 assessment questions: 3 from each of the 4 vocabulary bands.
 */
export function generateAssessmentBank(rng = Math.random) {
  const pools = {};
  for (const band of BAND_ORDER) {
    const candidates = shuffle(VOCAB_BY_BAND[band] || [], rng).slice(0, 3);
    pools[band] = candidates.map((wordObj) => {
      const distractors = pickDistractors(wordObj, 3, rng);
      const options = shuffle([wordObj, ...distractors], rng).map((w) => ({
        id: w.id,
        label: w.zh,
      }));
      return {
        id: wordObj.id,
        wordObj,
        band,
        options,
      };
    });
  }
  return pools;
}

/**
 * Pick the next adaptive question from the 4x3 bank.
 * Prefers `targetBandIndex`, falling back to nearest available band.
 */
export function pickNextAssessmentQuestion(pools, targetBandIndex, preferHigher = true, usedIds = new Set()) {
  const clamped = Math.max(0, Math.min(BAND_ORDER.length - 1, targetBandIndex));
  const candidateOrder = [clamped];
  for (let offset = 1; offset < BAND_ORDER.length; offset++) {
    const up = clamped + offset;
    const down = clamped - offset;
    if (preferHigher) {
      if (up < BAND_ORDER.length) candidateOrder.push(up);
      if (down >= 0) candidateOrder.push(down);
    } else {
      if (down >= 0) candidateOrder.push(down);
      if (up < BAND_ORDER.length) candidateOrder.push(up);
    }
  }

  for (const idx of candidateOrder) {
    const band = BAND_ORDER[idx];
    const nextQ = (pools[band] || []).find((q) => !usedIds.has(q.id));
    if (nextQ) return { question: nextQ, bandIndex: idx };
  }
  return null;
}

/**
 * Evaluate the 12-question adaptive quiz into a starting band & vocab stage offset.
 */
export function evaluateAssessment({ backgroundId = 'none', answers = [], finalBandIndex = 0 }) {
  const totalCorrect = answers.filter((a) => a.isCorrect).length;
  let assessedIndex = 0;

  if (totalCorrect <= 2) {
    assessedIndex = 0;
  } else if (finalBandIndex >= 3 && totalCorrect >= 9) {
    assessedIndex = 3;
  } else if (finalBandIndex >= 2 && totalCorrect >= 6) {
    assessedIndex = 2;
  } else if (finalBandIndex >= 1 && totalCorrect >= 4) {
    assessedIndex = 1;
  } else {
    assessedIndex = 0;
  }

  const assessedBand = BAND_ORDER[assessedIndex];
  const startVocabStage = BAND_START_STAGE[assessedBand];
  const vocabStageOffset = startVocabStage - 1;
  const masteredBands = BAND_ORDER.slice(0, assessedIndex);

  return {
    backgroundId,
    assessedBand,
    assessedLabel: BAND_LABELS[assessedBand],
    startVocabStage,
    vocabStageOffset,
    masteredBands,
    totalCorrect,
    totalQuestions: answers.length,
  };
}

/**
 * Apply assessment result to account without skipping map progress or granting stage rewards.
 * Marks lower-band basic words as autoMastered so they no longer appear.
 */
export function applyAssessmentToAccount(account, result, isRetest = false) {
  const nextLearned = { ...(account.learned || {}) };
  let autoMasteredCount = 0;

  for (const band of result.masteredBands || []) {
    for (const w of VOCAB_BY_BAND[band] || []) {
      if (!nextLearned[w.id] || nextLearned[w.id].seen === 0) {
        nextLearned[w.id] = { seen: 5, correct: 5, autoMastered: true };
        autoMasteredCount++;
      } else {
        nextLearned[w.id] = { ...nextLearned[w.id], autoMastered: true };
      }
    }
  }

  return {
    ...account,
    learned: nextLearned,
    assessment: {
      ...(account.assessment || {}),
      completed: true,
      background: result.backgroundId || 'none',
      assessedBand: result.assessedBand,
      vocabStageOffset: result.vocabStageOffset || 0,
      dynamicBandShift: 0,
      retestUsed: isRetest ? true : Boolean(account.assessment?.retestUsed),
      autoMasteredCount,
      completedAt: Date.now(),
    },
  };
}
