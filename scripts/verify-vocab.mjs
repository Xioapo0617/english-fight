import { ALL_VOCAB, VOCAB_BANDS, VOCAB_BY_BAND, VOCAB_TOPICS } from '../src/data/vocab.js';

let errors = 0;
console.log('Total vocab:', ALL_VOCAB.length, '(expected 1800)');
if (ALL_VOCAB.length !== 1800) {
  console.error(`MISMATCH in total vocab: ${ALL_VOCAB.length} !== 1800`);
  errors++;
}

for (const [band, meta] of Object.entries(VOCAB_BANDS)) {
  const count = VOCAB_BY_BAND[band].length;
  console.log(`  ${band} (${meta.label}): ${count} / ${meta.targetCount}`);
  if (count !== meta.targetCount) {
    console.error(`  MISMATCH in ${band}: ${count} !== ${meta.targetCount}`);
    errors++;
  }
}

const validTopicIds = new Set(VOCAB_TOPICS.map((t) => t.id));
const topicCounts = Object.fromEntries(VOCAB_TOPICS.map((t) => [t.id, 0]));
const bandTopicCounts = Object.fromEntries(
  Object.keys(VOCAB_BANDS).map((b) => [b, Object.fromEntries(VOCAB_TOPICS.map((t) => [t.id, 0]))])
);

const seen = new Map();
for (const item of ALL_VOCAB) {
  const key = item.word.toLowerCase();
  if (seen.has(key)) {
    console.error(`Duplicate word: ${item.word} (${seen.get(key)} and ${item.band})`);
    errors++;
  }
  seen.set(key, item.band);

  if (!Array.isArray(item.topics) || item.topics.length < 1) {
    console.error(`Missing topic tag for ${item.word} (${item.band})`);
    errors++;
  } else {
    for (const tag of item.topics) {
      if (!validTopicIds.has(tag)) {
        console.error(`Invalid topic tag "${tag}" for ${item.word}`);
        errors++;
      } else {
        topicCounts[tag]++;
        bandTopicCounts[item.band][tag]++;
      }
    }
  }

  if (!/^[a-zA-Z]+$/.test(item.word)) {
    console.error(`Non-alpha word: ${item.word} (${item.band})`);
    errors++;
  }
  if (!item.zh || item.zh.includes('replace')) {
    console.error(`Invalid zh for ${item.word}: ${item.zh}`);
    errors++;
  }
  const parts = item.sentence.split('___');
  if (parts.length !== 2) {
    console.error(`Sentence blank count !== 1 for ${item.word}: ${item.sentence}`);
    errors++;
  }
  const withoutBlank = item.sentence.replace('___', '');
  const leakRegex = new RegExp(`\\b${item.word}\\b`, 'i');
  if (leakRegex.test(withoutBlank)) {
    console.error(`Answer leak in sentence for ${item.word}: ${item.sentence}`);
    errors++;
  }
  if (item.sentence.includes('—')) {
    console.error(`Draft note in sentence for ${item.word}: ${item.sentence}`);
    errors++;
  }
}

console.log('\nTopic counts (relaxed balance: daily/business/travel larger, exam/tech/health smaller, min >= 120):');
for (const t of VOCAB_TOPICS) {
  const c = topicCounts[t.id];
  console.log(`  ${t.id} (${t.label}): ${c}`);
  if (c < 120) {
    console.error(`  Topic ${t.id} too small (< 120): ${c}`);
    errors++;
  }
}

console.log('\nBand x Topic matrix:');
for (const [band, meta] of Object.entries(VOCAB_BANDS)) {
  const row = VOCAB_TOPICS.map((t) => `${t.id}=${bandTopicCounts[band][t.id]}`).join(', ');
  console.log(`  ${meta.label}: ${row}`);
  for (const t of VOCAB_TOPICS) {
    if (bandTopicCounts[band][t.id] <= 0) {
      console.error(`  Empty cell: ${band} x ${t.id}`);
      errors++;
    }
  }
}

console.log(`\nVerification finished with ${errors} errors.`);
process.exit(errors > 0 ? 1 : 0);
