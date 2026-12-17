import { ELEMENTARY_WORDS } from './vocabElementary.js';
import { INTERMEDIATE_WORDS } from './vocabIntermediate.js';
import { UPPER_INTERMEDIATE_WORDS } from './vocabUpperIntermediate.js';
import { ADVANCED_WORDS } from './vocabAdvanced.js';
import { VOCAB_TOPICS, VOCAB_TOPIC_MAP } from './vocabTopics.js';

export { VOCAB_TOPICS, VOCAB_TOPIC_MAP };

export const VOCAB_BANDS = {
  elementary: { id: 'elementary', label: 'TOEIC 400以下', targetCount: 450 },
  intermediate: { id: 'intermediate', label: 'TOEIC 400-600', targetCount: 450 },
  upper_intermediate: { id: 'upper_intermediate', label: 'TOEIC 600-800', targetCount: 450 },
  advanced: { id: 'advanced', label: 'TOEIC 800以上', targetCount: 450 },
};

export const ALL_VOCAB = [
  ...ELEMENTARY_WORDS,
  ...INTERMEDIATE_WORDS,
  ...UPPER_INTERMEDIATE_WORDS,
  ...ADVANCED_WORDS,
].map((item, idx) => {
  const id = item.word.toLowerCase();
  return {
    id,
    index: idx,
    ...item,
    topics: VOCAB_TOPIC_MAP[id] || [],
  };
});

export const VOCAB_BY_BAND = {
  elementary: ALL_VOCAB.filter((w) => w.band === 'elementary'),
  intermediate: ALL_VOCAB.filter((w) => w.band === 'intermediate'),
  upper_intermediate: ALL_VOCAB.filter((w) => w.band === 'upper_intermediate'),
  advanced: ALL_VOCAB.filter((w) => w.band === 'advanced'),
};

export const VOCAB_MAP = new Map(ALL_VOCAB.map((w) => [w.id, w]));
