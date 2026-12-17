import React, { useEffect, useMemo, useRef, useState } from 'react';
import ChibiHero from './art/ChibiHero.jsx';
import ChibiMonster from './art/ChibiMonster.jsx';
import { ConsumableIcon } from './art/EquipIcon.jsx';
import { CONSUMABLES, EQUIPMENT_MAP } from '../data/equipment.js';
import { getWaveMonsters } from '../data/monsters.js';
import { pickAdaptiveWord, pickDistractors, selectStageWords } from '../engine/vocabSelector.js';
import { VOCAB_MAP, VOCAB_TOPICS } from '../data/vocab.js';
import { getTodayStr } from '../storage/saveMigration.js';
import {
  calcHeroDamage,
  calcMonsterDamage,
  computeHeroStats,
  getMonsterMaxHp,
  getRageMultiplier,
} from '../engine/damage.js';
import {
  getBossGoldReward,
  getStageGoldReward,
  rollBattleDrop,
} from '../engine/economy.js';
import { playSfx, speakWord, triggerVibrate } from '../audio/sfx.js';

const QUESTION_TYPES = ['vocab', 'matching', 'cloze', 'spelling', 'listening'];
const QUESTION_TIME = 18;
const MATCHING_TIME = 30;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestion(type, wordObj, stageWords) {
  if (type === 'matching') {
    const pool = shuffle(stageWords).slice(0, 5);
    const left = shuffle(pool).map((w) => ({ id: w.id, text: w.word }));
    const right = shuffle(pool).map((w) => ({ id: w.id, text: w.zh }));
    return { type: 'matching', wordObj: pool[0], pairs: pool, left, right, timeLimit: MATCHING_TIME };
  }

  if (type === 'spelling') {
    const letters = wordObj.word.toUpperCase().split('');
    const tiles = shuffle(letters.map((ch, idx) => ({ idx, ch })));
    return { type: 'spelling', wordObj, letters, tiles, timeLimit: QUESTION_TIME + 4 };
  }

  // vocab, cloze, listening all have 4 options
  const distractors = pickDistractors(wordObj, 3);
  const options = shuffle([wordObj, ...distractors]).map((w) => ({
    id: w.id,
    label: type === 'vocab' ? w.zh : w.word,
  }));
  return { type, wordObj, options, timeLimit: QUESTION_TIME };
}

export default function BattleScreen({
  account,
  stage,
  isBossChallenge = false,
  settings,
  isPaused = false,
  onUseConsumable,
  onBattleEnd,
  onRetreat,
}) {
  const stats = useMemo(() => computeHeroStats(account), [account]);
  const waves = useMemo(() => getWaveMonsters(stage, isBossChallenge), [stage, isBossChallenge]);
  const vocabStageOffset = account.assessment?.vocabStageOffset || 0;
  const [dynamicBandShift, setDynamicBandShift] = useState(
    () => account.assessment?.dynamicBandShift || 0
  );
  const dynamicBandShiftRef = useRef(dynamicBandShift);
  const fastCorrectStreakRef = useRef(0);
  const adaptiveWrongStreakRef = useRef(0);

  const dailyTopics = useMemo(
    () => (Array.isArray(account.dailyGoal?.topics) ? account.dailyGoal.topics : []),
    [account.dailyGoal?.topics]
  );

  const stageWords = useMemo(
    () =>
      selectStageWords(stage, account.learned, account.wrongPool, Math.random, {
        vocabStageOffset,
        dynamicBandShift: account.assessment?.dynamicBandShift || 0,
        dailyTopics,
      }),
    [stage, vocabStageOffset]
  );

  const [waveIdx, setWaveIdx] = useState(0);
  const [heroHp, setHeroHp] = useState(stats.maxHp);
  const [monsterHp, setMonsterHp] = useState(() => getMonsterMaxHp(stage, waves[0].role));
  const monsterMaxHp = useMemo(() => getMonsterMaxHp(stage, waves[waveIdx].role), [stage, waves, waveIdx]);

  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [wrongStreak, setWrongStreak] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [wordCursor, setWordCursor] = useState(0);

  const [question, setQuestion] = useState(() =>
    buildQuestion('vocab', stageWords[0], stageWords)
  );
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [frozenLeft, setFrozenLeft] = useState(0);

  // Animations & feedback
  const [heroPose, setHeroPose] = useState('idle');
  const [monsterPose, setMonsterPose] = useState('idle');
  const [heroFloat, setHeroFloat] = useState(null);
  const [monsterFloat, setMonsterFloat] = useState(null);
  const [eliminatedIds, setEliminatedIds] = useState([]);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [itemOpen, setItemOpen] = useState(false);

  // Buffs
  const [doubleGold, setDoubleGold] = useState(false);
  const [featherActive, setFeatherActive] = useState(false);

  // Matching state
  const [selLeft, setSelLeft] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const matchingWrapRef = useRef(null);
  const [matchLines, setMatchLines] = useState([]);

  // Spelling state
  const [spellPicked, setSpellPicked] = useState([]); // array of { idx, ch }

  // Battle tracking
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [learnedUpdates, setLearnedUpdates] = useState({});
  const [wrongUpdates, setWrongUpdates] = useState({});
  const [expStats, setExpStats] = useState({ correct: 0, newWord: 0, combo: 0 });
  const newlyAwardedRef = useRef(new Set());
  const comboAwardedRef = useRef(new Set());
  const [battleResult, setBattleResult] = useState(null); // null | { victory, ... }

  const currentMonster = waves[waveIdx];
  const totalConsumables = CONSUMABLES.reduce((s, c) => s + (account.items?.[c.id] || 0), 0);

  const spawnFloat = (target, text, color) => {
    const id = Date.now() + Math.random();
    if (target === 'hero') setHeroFloat({ id, text, color });
    else setMonsterFloat({ id, text, color });
    setTimeout(() => {
      if (target === 'hero') setHeroFloat((prev) => (prev?.id === id ? null : prev));
      else setMonsterFloat((prev) => (prev?.id === id ? null : prev));
    }, 850);
  };

  // Speak on listening question
  useEffect(() => {
    if (question.type === 'listening' && !battleResult) {
      speakWord(question.wordObj.word, {
        enabled: settings.ttsEnabled,
        volume: settings.ttsVolume,
      });
    }
  }, [question, battleResult]);

  // Countdown timer
  useEffect(() => {
    if (battleResult || isPaused) return;
    const timer = setInterval(() => {
      if (frozenLeft > 0) {
        setFrozenLeft((f) => Math.max(0, f - 0.2));
        return;
      }
      setTimeLeft((t) => {
        if (t <= 0.2) {
          handleWrongAnswer(question.wordObj, true);
          return question.timeLimit;
        }
        return t - 0.2;
      });
    }, 200);
    return () => clearInterval(timer);
  }, [battleResult, isPaused, frozenLeft, question, wrongStreak, heroHp, waveIdx]);

  // Update SVG lines for matching
  useEffect(() => {
    if (question.type !== 'matching' || !matchingWrapRef.current) {
      setMatchLines([]);
      return;
    }
    const wrapRect = matchingWrapRef.current.getBoundingClientRect();
    const lines = [];
    for (const id of matchedIds) {
      const lEl = matchingWrapRef.current.querySelector(`[data-match-left="${id}"]`);
      const rEl = matchingWrapRef.current.querySelector(`[data-match-right="${id}"]`);
      if (lEl && rEl) {
        const lr = lEl.getBoundingClientRect();
        const rr = rEl.getBoundingClientRect();
        lines.push({
          id,
          x1: lr.right - wrapRect.left,
          y1: lr.top + lr.height / 2 - wrapRect.top,
          x2: rr.left - wrapRect.left,
          y2: rr.top + rr.height / 2 - wrapRect.top,
        });
      }
    }
    setMatchLines(lines);
  }, [matchedIds, question]);

  const advanceQuestion = (forceNonListening = false, useAdaptivePick = false) => {
    const nextQIdx = qIndex + 1;
    const nextWIdx = (wordCursor + 1) % stageWords.length;
    let nextType = QUESTION_TYPES[nextQIdx % QUESTION_TYPES.length];
    if (forceNonListening && nextType === 'listening') {
      nextType = 'vocab';
    }
    const nextWord = useAdaptivePick
      ? pickAdaptiveWord({
          stage,
          vocabStageOffset,
          dynamicBandShift: dynamicBandShiftRef.current,
          learned: { ...account.learned, ...learnedUpdates },
          excludeIds: new Set([question.wordObj?.id].filter(Boolean)),
          dailyTopics,
        })
      : stageWords[nextWIdx];
    const nextQ = buildQuestion(nextType, nextWord, stageWords);
    setQIndex(nextQIdx);
    setWordCursor(nextWIdx);
    setQuestion(nextQ);
    setTimeLeft(nextQ.timeLimit);
    setEliminatedIds([]);
    setSelectedOpt(null);
    setSelLeft(null);
    setMatchedIds([]);
    setSpellPicked([]);
  };

  const recordWordResult = (wordId, isCorrect) => {
    setLearnedUpdates((prev) => {
      const cur = prev[wordId] || account.learned?.[wordId] || { seen: 0, correct: 0 };
      return {
        ...prev,
        [wordId]: {
          seen: cur.seen + 1,
          correct: cur.correct + (isCorrect ? 1 : 0),
        },
      };
    });

    setWrongUpdates((prev) => {
      const curMap = { ...(account.wrongPool || {}), ...prev };
      if (isCorrect) {
        if (!curMap[wordId]) return prev;
        const nextStreak = (curMap[wordId].streak || 0) + 1;
        if (nextStreak >= 3) {
          return { ...prev, [wordId]: null }; // cleared!
        }
        return { ...prev, [wordId]: { streak: nextStreak } };
      } else {
        return { ...prev, [wordId]: { streak: 0 } };
      }
    });
  };

  const finishBattle = (victory, finalCorrect, finalMaxCombo, finalLearned, finalWrong, finalExpStats) => {
    const clearExp = victory ? (isBossChallenge ? 60 : 40) : 12;
    const expBreakdown = {
      correct: finalExpStats.correct,
      newWord: finalExpStats.newWord,
      combo: finalExpStats.combo,
      clear: clearExp,
    };
    const totalExp = expBreakdown.correct + expBreakdown.newWord + expBreakdown.combo + expBreakdown.clear;

    const practicedIds = Object.keys(finalLearned || {});
    const battleTopicWordIds =
      dailyTopics.length > 0
        ? practicedIds.filter((id) => {
            const w = VOCAB_MAP.get(id);
            return w && Array.isArray(w.topics) && w.topics.some((t) => dailyTopics.includes(t));
          })
        : practicedIds;
    const today = getTodayStr();
    const prevTodayIds =
      account.dailyGoal?.date === today && Array.isArray(account.dailyGoal?.learnedWordIds)
        ? account.dailyGoal.learnedWordIds
        : [];
    const todayTopicTotalCount = new Set([...prevTodayIds, ...battleTopicWordIds]).size;

    const topicSummary = {
      dailyTopics,
      battleTopicWordIds,
      battleTopicCount: battleTopicWordIds.length,
      todayTopicTotalCount,
    };

    if (victory) {
      playSfx('victory', settings.sfxEnabled);
      const gold = isBossChallenge
        ? getBossGoldReward(account.maxStage || stage, stats.goldBonus, doubleGold)
        : getStageGoldReward(stage, stats.goldBonus, doubleGold);
      const drop = rollBattleDrop({
        isBoss: isBossChallenge || currentMonster.role === 'boss',
        stage,
        loginStreak: account.login?.streak || 1,
        inventory: account.inventory,
      });
      setBattleResult({
        victory: true,
        gold,
        stars: isBossChallenge ? 3 : 1,
        shards: drop.shards,
        stones: drop.stones,
        equip: drop.equip,
        correctCount: finalCorrect,
        maxCombo: finalMaxCombo,
        learnedUpdates: finalLearned,
        wrongUpdates: finalWrong,
        expBreakdown,
        totalExp,
        dynamicBandShift: dynamicBandShiftRef.current,
        ...topicSummary,
      });
    } else {
      setBattleResult({
        victory: false,
        gold: Math.round(10 * (doubleGold ? 2 : 1)),
        stars: 0,
        shards: 0,
        stones: 0,
        equip: null,
        correctCount: finalCorrect,
        maxCombo: finalMaxCombo,
        learnedUpdates: finalLearned,
        wrongUpdates: finalWrong,
        expBreakdown,
        totalExp,
        dynamicBandShift: dynamicBandShiftRef.current,
        ...topicSummary,
      });
    }
  };

  const handleCorrectAnswer = (wordObj, isMatchingFinisher = false) => {
    playSfx('slash', settings.sfxEnabled);
    setHeroPose('attack');
    setMonsterPose('hit');
    setTimeout(() => {
      setHeroPose('idle');
      setMonsterPose('idle');
    }, 360);

    const newCombo = combo + 1;
    const newMaxCombo = Math.max(maxCombo, newCombo);
    const newCorrect = correctCount + 1;
    setCombo(newCombo);
    setMaxCombo(newMaxCombo);
    setWrongStreak(0);
    setCorrectCount(newCorrect);

    const answeredWords = isMatchingFinisher ? question.pairs : [wordObj];
    let addNewExp = 0;
    for (const w of answeredWords) {
      recordWordResult(w.id, true);
      if (!account.learned?.[w.id]?.seen && !newlyAwardedRef.current.has(w.id)) {
        newlyAwardedRef.current.add(w.id);
        addNewExp += 5;
      }
    }
    const addCorrectExp = answeredWords.length * 2;
    let addComboExp = 0;
    for (const [m, bonus] of [[5, 5], [10, 10], [20, 20]]) {
      if (newCombo >= m && !comboAwardedRef.current.has(m)) {
        comboAwardedRef.current.add(m);
        addComboExp += bonus;
      }
    }
    const nextExpStats = {
      correct: expStats.correct + addCorrectExp,
      newWord: expStats.newWord + addNewExp,
      combo: expStats.combo + addComboExp,
    };
    setExpStats(nextExpStats);

    const speedRatio = timeLeft / question.timeLimit;
    const isFast = speedRatio >= (isMatchingFinisher ? 0.45 : 0.55);
    adaptiveWrongStreakRef.current = 0;
    let shiftChanged = false;
    if (isFast) {
      fastCorrectStreakRef.current += 1;
      if (fastCorrectStreakRef.current >= 3 && dynamicBandShiftRef.current < 2) {
        dynamicBandShiftRef.current += 1;
        setDynamicBandShift(dynamicBandShiftRef.current);
        fastCorrectStreakRef.current = 0;
        shiftChanged = true;
        spawnFloat('hero', '📈 難度提升!', '#38bdf8');
      }
    } else {
      fastCorrectStreakRef.current = 0;
    }

    const dmg = calcHeroDamage({
      atk: stats.atk,
      combo: newCombo,
      speedRatio,
      isMatchingFinisher,
    });
    spawnFloat('monster', `-${dmg}`, '#fde047');

    const nextMonsterHp = monsterHp - dmg;
    if (nextMonsterHp <= 0) {
      if (waveIdx + 1 < waves.length) {
        const nextWave = waveIdx + 1;
        setWaveIdx(nextWave);
        setMonsterHp(getMonsterMaxHp(stage, waves[nextWave].role));
        setWrongStreak(0);
        setTimeout(() => advanceQuestion(false, shiftChanged || dynamicBandShiftRef.current !== 0), 320);
      } else {
        setMonsterHp(0);
        // Clear heal 30%
        setHeroHp((h) => Math.min(stats.maxHp, h + Math.round(stats.maxHp * 0.3)));
        finishBattle(true, newCorrect, newMaxCombo, learnedUpdates, wrongUpdates, nextExpStats);
      }
    } else {
      setMonsterHp(nextMonsterHp);
      setTimeout(() => advanceQuestion(false, shiftChanged || dynamicBandShiftRef.current !== 0), 320);
    }
  };

  const handleWrongAnswer = (wordObj, isTimeout = false, stayInMatching = false) => {
    playSfx('hit', settings.sfxEnabled);
    triggerVibrate(45, settings.vibrationEnabled);
    setMonsterPose('attack');
    setHeroPose('hit');
    setTimeout(() => {
      setMonsterPose('idle');
      setHeroPose('idle');
    }, 360);

    setCombo(0);
    setWrongCount((c) => c + 1);
    fastCorrectStreakRef.current = 0;
    adaptiveWrongStreakRef.current += 1;
    let shiftChanged = false;
    if (adaptiveWrongStreakRef.current >= 2 && dynamicBandShiftRef.current > -2) {
      dynamicBandShiftRef.current -= 1;
      setDynamicBandShift(dynamicBandShiftRef.current);
      adaptiveWrongStreakRef.current = 0;
      shiftChanged = true;
      spawnFloat('hero', '📉 難度調整', '#a78bfa');
    }
    const variance = 0.95 + Math.random() * 0.1;
    const dmg = calcMonsterDamage({
      maxHp: stats.maxHp,
      effectiveDR: stats.effectiveDR,
      stage,
      role: currentMonster.role,
      wrongStreak,
      variance,
    });
    setWrongStreak((s) => Math.min(3, s + 1));

    if (wordObj) recordWordResult(wordObj.id, false);
    spawnFloat('hero', `-${dmg}`, '#ef4444');

    let nextHp = heroHp - dmg;
    if (nextHp <= 0 && featherActive) {
      setFeatherActive(false);
      nextHp = Math.max(1, Math.round(stats.maxHp * 0.15));
      spawnFloat('hero', '🪶免死!', '#fb923c');
    }

    if (nextHp <= 0) {
      setHeroHp(0);
      finishBattle(false, correctCount, maxCombo, learnedUpdates, wrongUpdates, expStats);
      return;
    }
    setHeroHp(nextHp);

    if (stayInMatching) {
      setTimeLeft((t) => Math.max(1, t - 3));
      return;
    }
    if (!isTimeout) {
      setTimeout(() => advanceQuestion(false, shiftChanged || dynamicBandShiftRef.current !== 0), 420);
    } else {
      advanceQuestion(false, shiftChanged || dynamicBandShiftRef.current !== 0);
    }
  };

  const handleOptionClick = (opt) => {
    if (selectedOpt || battleResult) return;
    setSelectedOpt(opt.id);
    if (opt.id === question.wordObj.id) {
      handleCorrectAnswer(question.wordObj);
    } else {
      handleWrongAnswer(question.wordObj);
    }
  };

  const handleMatchRightClick = (rightItem) => {
    if (!selLeft || matchedIds.includes(rightItem.id)) return;
    if (selLeft === rightItem.id) {
      playSfx('click', settings.sfxEnabled);
      const nextMatched = [...matchedIds, rightItem.id];
      setMatchedIds(nextMatched);
      setSelLeft(null);
      if (nextMatched.length >= question.pairs.length) {
        handleCorrectAnswer(question.wordObj, true);
      }
    } else {
      // Mismatch: -3s and monster strikes, monster never dies early
      const leftWord = question.pairs.find((p) => p.id === selLeft);
      setSelLeft(null);
      handleWrongAnswer(leftWord, false, true);
    }
  };

  const handleSpellTileClick = (tile) => {
    if (spellPicked.some((t) => t.idx === tile.idx)) return;
    const nextPicked = [...spellPicked, tile];
    setSpellPicked(nextPicked);
    if (nextPicked.length === question.letters.length) {
      const attempt = nextPicked.map((t) => t.ch).join('');
      if (attempt === question.wordObj.word.toUpperCase()) {
        handleCorrectAnswer(question.wordObj);
      } else {
        handleWrongAnswer(question.wordObj);
      }
    }
  };

  const handleSkipListening = () => {
    // Skip listening: switch to non-listening question, no penalty, keep combo!
    playSfx('click', settings.sfxEnabled);
    advanceQuestion(true);
  };

  const handleUseItem = (itemId) => {
    if ((account.items?.[itemId] || 0) <= 0) return;
    if (itemId === 'hint') {
      if (!question.options) return;
      const wrongOpts = question.options.filter(
        (o) => o.id !== question.wordObj.id && !eliminatedIds.includes(o.id)
      );
      if (wrongOpts.length === 0) return;
      setEliminatedIds((prev) => [...prev, ...wrongOpts.slice(0, 2).map((o) => o.id)]);
    } else if (itemId === 'potion') {
      const heal = Math.round(stats.maxHp * 0.5);
      setHeroHp((h) => Math.min(stats.maxHp, h + heal));
      spawnFloat('hero', `+${heal}`, '#22c55e');
    } else if (itemId === 'freeze') {
      setFrozenLeft(12);
    } else if (itemId === 'double_gold') {
      setDoubleGold(true);
    } else if (itemId === 'feather') {
      setFeatherActive(true);
    }
    onUseConsumable(itemId);
    setItemOpen(false);
  };

  const rageMult = getRageMultiplier(wrongStreak);
  const isNewWord = !account.learned?.[question.wordObj.id]?.seen;

  return (
    <div className="battle-screen" data-testid="battle-screen">
      {/* Top Bar */}
      <div className="battle-topbar">
        <button type="button" className="retreat-btn" onClick={onRetreat} data-testid="btn-retreat">
          ← 撤退
        </button>
        <div className="wave-pill">
          {isBossChallenge ? 'Boss挑戰' : `第 ${stage} 關`} · {currentMonster.waveLabel}
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          {combo > 1 && <span className="wave-pill" style={{ background: '#fef08a' }}>🔥{combo}</span>}
          {rageMult > 1 && <span className="rage-badge">怒×{rageMult}</span>}
        </div>
      </div>

      {/* Battle Stage: Symmetric Hero & Monster with HP bars underneath */}
      <div className="battle-stage" style={{ backgroundImage: "url('./assets/bg_battle.jpg')" }}>
        <div className="combatant-col">
          {heroFloat && (
            <span className="float-dmg" style={{ color: heroFloat.color }}>
              {heroFloat.text}
            </span>
          )}
          <ChibiHero
            gender={account.gender}
            hairColor={account.hairColor}
            capeColor={account.capeColor}
            equipped={account.equipped}
            size="clamp(124px, 24dvh, 178px)"
            pose={heroPose}
          />
          <div className="combatant-name">
            {account.name} {featherActive ? '🪶' : ''}
          </div>
          <div className="hp-bar-wrap">
            <div
              className="hp-bar-fill"
              style={{
                width: `${Math.max(0, (heroHp / stats.maxHp) * 100)}%`,
                background: heroHp / stats.maxHp > 0.35 ? '#22c55e' : '#ef4444',
              }}
            />
            <span className="hp-bar-text">{heroHp}/{stats.maxHp}</span>
          </div>
        </div>

        <div className="combatant-col">
          {monsterFloat && (
            <span className="float-dmg" style={{ color: monsterFloat.color }}>
              {monsterFloat.text}
            </span>
          )}
          <ChibiMonster monsterId={currentMonster.id} size="clamp(120px, 23dvh, 172px)" pose={monsterPose} />
          <div className="combatant-name">{currentMonster.name}</div>
          <div className="hp-bar-wrap">
            <div
              className="hp-bar-fill"
              style={{
                width: `${Math.max(0, (monsterHp / monsterMaxHp) * 100)}%`,
                background: '#f97316',
              }}
            />
            <span className="hp-bar-text">{monsterHp}/{monsterMaxHp}</span>
          </div>
        </div>
      </div>

      {/* Question Card */}
      <div className="question-card" data-testid="question-card">
        {/* Top-right circular item button */}
        <button
          type="button"
          className="item-fab"
          onClick={() => setItemOpen((o) => !o)}
          aria-label="使用道具"
          data-testid="btn-item-fab"
        >
          🎒
          <span className="item-fab-badge">{totalConsumables}</span>
        </button>

        {itemOpen && (
          <div className="item-popover" data-testid="item-popover">
            {CONSUMABLES.map((item) => {
              const qty = account.items?.[item.id] || 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="item-pop-row"
                  disabled={qty <= 0}
                  onClick={() => handleUseItem(item.id)}
                  data-testid={`use-item-${item.id}`}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <ConsumableIcon id={item.id} size={18} />
                    {item.name}
                  </span>
                  <span>×{qty}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="q-header">
          <span className="q-type-tag" data-testid="q-type-tag">
            {question.type === 'vocab' && '單字戰鬥'}
            {question.type === 'matching' && `連連看 ${matchedIds.length}/5 (蓄力 ${matchedIds.length * 20}%)`}
            {question.type === 'cloze' && '句子填空'}
            {question.type === 'spelling' && '拼字重組'}
            {question.type === 'listening' && '聽力選字'}
          </span>
          {isNewWord && question.type !== 'matching' && (
            <span className="new-word-hint" data-testid="new-word-hint">
              新單字・{question.wordObj.zh}
            </span>
          )}
        </div>

        <div className="timer-track">
          <div
            className="timer-fill"
            style={{
              width: `${Math.max(0, (timeLeft / question.timeLimit) * 100)}%`,
              background: frozenLeft > 0 ? '#06b6d4' : undefined,
            }}
          />
        </div>

        {/* Question Body by Type */}
        {question.type === 'vocab' && (
          <>
            <div className="q-prompt-area">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="q-main-word">{question.wordObj.word}</div>
                <button
                  type="button"
                  className="small-btn secondary"
                  onClick={() =>
                    speakWord(question.wordObj.word, {
                      enabled: settings.ttsEnabled,
                      volume: settings.ttsVolume,
                    })
                  }
                  aria-label="發音"
                >
                  🔊 發音
                </button>
              </div>
              <div className="q-sentence" style={{ color: '#334155', fontSize: 'clamp(13px, 3.5vw, 15px)' }}>
                {question.wordObj.sentence}
              </div>
              <div className="q-sub-zh">請選出正確的中文意思</div>
            </div>
            <div className="options-grid">
              {question.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={eliminatedIds.includes(opt.id)}
                  className={`opt-btn ${eliminatedIds.includes(opt.id) ? 'eliminated' : ''} ${
                    selectedOpt === opt.id
                      ? opt.id === question.wordObj.id
                        ? 'correct'
                        : 'wrong'
                      : ''
                  }`}
                  onClick={() => handleOptionClick(opt)}
                  data-testid={`opt-${opt.id}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </>
        )}

        {question.type === 'cloze' && (
          <>
            <div className="q-prompt-area">
              <div className="q-sentence">{question.wordObj.sentence}</div>
              <div className="q-sub-zh">提示：{question.wordObj.zh}</div>
            </div>
            <div className="options-grid">
              {question.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={eliminatedIds.includes(opt.id)}
                  className={`opt-btn ${eliminatedIds.includes(opt.id) ? 'eliminated' : ''} ${
                    selectedOpt === opt.id
                      ? opt.id === question.wordObj.id
                        ? 'correct'
                        : 'wrong'
                      : ''
                  }`}
                  onClick={() => handleOptionClick(opt)}
                  data-testid={`opt-${opt.id}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </>
        )}

        {question.type === 'listening' && (
          <>
            <div className="q-prompt-area">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="small-btn"
                  onClick={() =>
                    speakWord(question.wordObj.word, {
                      enabled: settings.ttsEnabled,
                      volume: settings.ttsVolume,
                    })
                  }
                >
                  🔊 重播發音
                </button>
                <button
                  type="button"
                  className="small-btn secondary"
                  onClick={handleSkipListening}
                  data-testid="btn-skip-listening"
                >
                  ⏭ 跳過換題
                </button>
              </div>
              <div className="q-sub-zh">聽發音選出正確單字（{question.wordObj.zh}）</div>
            </div>
            <div className="options-grid">
              {question.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={eliminatedIds.includes(opt.id)}
                  className={`opt-btn ${eliminatedIds.includes(opt.id) ? 'eliminated' : ''} ${
                    selectedOpt === opt.id
                      ? opt.id === question.wordObj.id
                        ? 'correct'
                        : 'wrong'
                      : ''
                  }`}
                  onClick={() => handleOptionClick(opt)}
                  data-testid={`opt-${opt.id}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </>
        )}

        {question.type === 'matching' && (
          <div className="matching-wrap" ref={matchingWrapRef} data-testid="matching-board">
            <svg
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }}
            >
              {matchLines.map((ln) => (
                <line
                  key={ln.id}
                  x1={ln.x1}
                  y1={ln.y1}
                  x2={ln.x2}
                  y2={ln.y2}
                  stroke="#22c55e"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              ))}
            </svg>
            <div className="matching-col">
              {question.left.map((item) => {
                const isMatched = matchedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isMatched}
                    data-match-left={item.id}
                    className={`match-item ${selLeft === item.id ? 'selected' : ''} ${isMatched ? 'matched' : ''}`}
                    onClick={() => setSelLeft(item.id)}
                  >
                    {item.text}
                  </button>
                );
              })}
            </div>
            <div className="matching-col">
              {question.right.map((item) => {
                const isMatched = matchedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isMatched}
                    data-match-right={item.id}
                    className={`match-item ${isMatched ? 'matched' : ''}`}
                    onClick={() => handleMatchRightClick(item)}
                  >
                    {item.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {question.type === 'spelling' && (() => {
          const len = question.letters.length;
          const tileSize = len <= 5 ? 62 : len <= 7 ? 56 : len === 8 ? 46 : Math.max(44, 56 - (len - 7) * 5);
          const slotSize = tileSize;
          const tileFont = tileSize >= 62 ? 26 : tileSize >= 56 ? 24 : tileSize >= 50 ? 22 : 20;
          const tileGap = tileSize >= 62 ? 12 : tileSize >= 56 ? 10 : 8;
          return (
            <div
              className="q-prompt-area spelling-area"
              data-testid="spelling-board"
              style={{
                '--spell-tile-size': `${tileSize}px`,
                '--spell-slot-size': `${slotSize}px`,
                '--spell-font-size': `${tileFont}px`,
                '--spell-gap': `${tileGap}px`,
              }}
            >
              <div className="q-sub-zh spelling-zh">
                中文：{question.wordObj.zh}
              </div>
              <div className="spell-slots">
                {question.letters.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className="spell-slot"
                    onClick={() => {
                      if (spellPicked[i]) {
                        setSpellPicked((prev) => prev.filter((_, idx) => idx !== i));
                      }
                    }}
                  >
                    {spellPicked[i]?.ch || ''}
                  </button>
                ))}
              </div>
              <div className="spell-tiles">
                {question.tiles.map((tile) => {
                  const used = spellPicked.some((p) => p.idx === tile.idx);
                  return (
                    <button
                      key={tile.idx}
                      type="button"
                      disabled={used}
                      className="spell-tile"
                      onClick={() => handleSpellTileClick(tile)}
                      data-testid={`spell-tile-${tile.idx}`}
                    >
                      {tile.ch}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Battle End Result Modal */}
      {battleResult && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 360 }} data-testid="battle-result-modal">
            <div className="modal-header">
              <span>{battleResult.victory ? '🎉 冒險勝利！' : '💀 勇者倒下了…'}</span>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 14, fontWeight: 800 }}>
                答對 {battleResult.correctCount} 題 · 最高連擊 {battleResult.maxCombo}
              </div>
              <div className="list-card" style={{ background: '#eff6ff', fontSize: 12 }} data-testid="battle-result-topic-count">
                <span>
                  {battleResult.dailyTopics?.length > 0
                    ? `🎯 今日主題（${battleResult.dailyTopics
                        .map((id) => VOCAB_TOPICS.find((t) => t.id === id)?.label)
                        .filter(Boolean)
                        .join('·')}）`
                    : '📚 今日學習單字'}
                </span>
                <b>
                  已學 {battleResult.todayTopicTotalCount ?? 0} 字（本場 +{battleResult.battleTopicCount ?? 0}）
                </b>
              </div>
              <div className="list-card">
                <span>🪙 獲得金幣</span>
                <b>+{battleResult.gold}</b>
              </div>
              <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 3 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                  <span>✨ 獲得經驗值</span>
                  <span>+{battleResult.totalExp} EXP</span>
                </div>
                <div style={{ fontSize: 11, color: '#475569', textAlign: 'left' }}>
                  答對 +{battleResult.expBreakdown?.correct || 0} · 新字首答 +{battleResult.expBreakdown?.newWord || 0} · 連擊 +{battleResult.expBreakdown?.combo || 0} · 結算 +{battleResult.expBreakdown?.clear || 0}
                </div>
              </div>
              {battleResult.shards > 0 && (
                <div className="list-card">
                  <span>🔮 王核碎片</span>
                  <b>+{battleResult.shards}</b>
                </div>
              )}
              {battleResult.stones > 0 && (
                <div className="list-card">
                  <span>💎 強化石</span>
                  <b>+{battleResult.stones}</b>
                </div>
              )}
              {battleResult.equip && (
                <div className="list-card" style={{ background: '#fffbeb' }}>
                  <span>🎁 掉落裝備</span>
                  <b>{battleResult.equip.name}</b>
                </div>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => onBattleEnd(battleResult)}
                data-testid="btn-battle-finish"
              >
                確認返回地圖
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
