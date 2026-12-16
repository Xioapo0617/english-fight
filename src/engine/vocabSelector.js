import { ALL_VOCAB, VOCAB_BY_BAND, VOCAB_MAP } from '../data/vocab.js';

/**
 * Compute target band weights for a given stage (1-based).
 * Matches spec:
 * - Stage 1..6: ~90-95% elementary
 * - Stage 30: ~50% elementary, ~44% intermediate, ~6% upper_intermediate
 * - Stage 60: upper_intermediate dominant (~48%), intermediate (~30%), elementary (~10%), advanced (~12%)
 * - Stage 80+: advanced plateau (~68% advanced, ~24% upper_intermediate, ~6% intermediate, ~2% elementary)
 */
export function getStageBandWeights(stage) {
  const s = Math.max(1, stage);
  if (s <= 6) {
    return { elementary: 0.92, intermediate: 0.08, upper_intermediate: 0, advanced: 0 };
  }
  if (s <= 30) {
    const t = (s - 6) / 24;
    return {
      elementary: 0.92 - 0.42 * t,        // 0.92 -> 0.50
      intermediate: 0.08 + 0.36 * t,      // 0.08 -> 0.44
      upper_intermediate: 0.06 * t,       // 0 -> 0.06
      advanced: 0,
    };
  }
  if (s <= 60) {
    const t = (s - 30) / 30;
    return {
      elementary: 0.50 - 0.40 * t,        // 0.50 -> 0.10
      intermediate: 0.44 - 0.14 * t,      // 0.44 -> 0.30
      upper_intermediate: 0.06 + 0.42 * t,// 0.06 -> 0.48
      advanced: 0.12 * t,                 // 0 -> 0.12
    };
  }
  if (s <= 80) {
    const t = (s - 60) / 20;
    return {
      elementary: 0.10 - 0.08 * t,        // 0.10 -> 0.02
      intermediate: 0.30 - 0.24 * t,      // 0.30 -> 0.06
      upper_intermediate: 0.48 - 0.24 * t,// 0.48 -> 0.24
      advanced: 0.12 + 0.56 * t,          // 0.12 -> 0.68
    };
  }
  return { elementary: 0.02, intermediate: 0.06, upper_intermediate: 0.24, advanced: 0.68 };
}

function pickBandByWeights(weights, rng = Math.random) {
  const r = rng();
  let acc = 0;
  for (const band of ['elementary', 'intermediate', 'upper_intermediate', 'advanced']) {
    acc += weights[band] || 0;
    if (r <= acc) return band;
  }
  return 'elementary';
}

function weightedPick(pool, weightFn, rng = Math.random) {
  if (pool.length === 0) return null;
  let total = 0;
  const weights = pool.map((item) => {
    const w = Math.max(0.01, weightFn(item));
    total += w;
    return w;
  });
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/**
 * Select words for a stage (~10 new + ~4 review, or ~8-10 new + ~4 review).
 * Unlearned words have higher weight; wrongPool words are mixed into review.
 */
export function selectStageWords(stage, learned = {}, wrongPool = {}, rng = Math.random) {
  const weights = getStageBandWeights(stage);
  const chosen = [];
  const chosenIds = new Set();

  const isLearned = (id) => Boolean(learned[id] && learned[id].seen > 0);

  // Target ~10 new words + ~5-6 review words (always filling up to 15 words/stage so 200 stages average ~5.3 exposures)
  const targetNew = 10;
  const targetTotal = 15;

  // 1. Pick new words according to stage band curve
  for (let i = 0; i < targetNew; i++) {
    const band = pickBandByWeights(weights, rng);
    let candidates = VOCAB_BY_BAND[band].filter((w) => !isLearned(w.id) && !chosenIds.has(w.id));
    if (candidates.length === 0) {
      candidates = ALL_VOCAB.filter((w) => !isLearned(w.id) && !chosenIds.has(w.id));
    }
    if (candidates.length === 0) break;
    const pick = candidates[Math.floor(rng() * candidates.length)];
    chosen.push({ ...pick, isNew: true });
    chosenIds.add(pick.id);
  }

  // 2. Pick review words to fill up to targetTotal (prioritize wrongPool, then low-mastery learned words)
  const wrongIds = Object.keys(wrongPool).filter((id) => VOCAB_MAP.has(id) && !chosenIds.has(id));
  const learnedPool = Object.keys(learned)
    .filter((id) => VOCAB_MAP.has(id) && !chosenIds.has(id))
    .map((id) => VOCAB_MAP.get(id));

  const remainingSlots = Math.max(4, targetTotal - chosen.length);
  for (let i = 0; i < remainingSlots; i++) {
    if (wrongIds.length > 0 && (i < 2 || learnedPool.length === 0)) {
      const idx = Math.floor(rng() * wrongIds.length);
      const id = wrongIds.splice(idx, 1)[0];
      const w = VOCAB_MAP.get(id);
      if (w) {
        chosen.push({ ...w, isNew: false, isWrongReview: true });
        chosenIds.add(w.id);
        continue;
      }
    }
    const availLearned = learnedPool.filter((w) => !chosenIds.has(w.id));
    if (availLearned.length > 0) {
      const pick = weightedPick(
        availLearned,
        (w) => {
          const rec = learned[w.id];
          if (!rec) return 5;
          const acc = rec.correct / Math.max(1, rec.seen);
          return (1.2 - acc) * 5 + 1 / Math.max(1, rec.seen);
        },
        rng
      );
      if (pick) {
        chosen.push({ ...pick, isNew: false });
        chosenIds.add(pick.id);
        continue;
      }
    }
    // Fallback if early stage has few learned words
    const band = pickBandByWeights(weights, rng);
    const fallback = VOCAB_BY_BAND[band].filter((w) => !chosenIds.has(w.id));
    if (fallback.length > 0) {
      const pick = fallback[Math.floor(rng() * fallback.length)];
      chosen.push({ ...pick, isNew: !isLearned(pick.id) });
      chosenIds.add(pick.id);
    }
  }

  return chosen;
}

/**
 * Pick distractors from similar band for multiple choice / listening / fill-in-the-blank.
 */
export function pickDistractors(targetWord, count = 3, rng = Math.random) {
  const pool = VOCAB_BY_BAND[targetWord.band] || ALL_VOCAB;
  const filtered = pool.filter((w) => w.id !== targetWord.id);
  const result = [];
  const used = new Set([targetWord.id]);
  while (result.length < count && filtered.length > 0) {
    const candidate = filtered[Math.floor(rng() * filtered.length)];
    if (!used.has(candidate.id)) {
      used.add(candidate.id);
      result.push(candidate);
    }
  }
  return result;
}
