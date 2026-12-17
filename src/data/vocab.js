import { ELEMENTARY_WORDS } from './vocabElementary.js';
import { INTERMEDIATE_WORDS } from './vocabIntermediate.js';
import { UPPER_INTERMEDIATE_WORDS } from './vocabUpperIntermediate.js';
import { ADVANCED_WORDS } from './vocabAdvanced.js';
import { VOCAB_TOPICS, VOCAB_TOPIC_MAP } from './vocabTopics.js';

export { VOCAB_TOPICS, VOCAB_TOPIC_MAP };

export const VOCAB_BANDS = {
  elementary: { id: 'elementary', label: '初級', targetCount: 287 },
  intermediate: { id: 'intermediate', label: '中級', targetCount: 278 },
  upper_intermediate: { id: 'upper_intermediate', label: '中高級', targetCount: 290 },
  advanced: { id: 'advanced', label: '中高級進階', targetCount: 271 },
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
