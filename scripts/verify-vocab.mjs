import { ALL_VOCAB, VOCAB_BANDS, VOCAB_BY_BAND } from '../src/data/vocab.js';

let errors = 0;
console.log('Total vocab:', ALL_VOCAB.length, '(expected 1126)');
for (const [band, meta] of Object.entries(VOCAB_BANDS)) {
  const count = VOCAB_BY_BAND[band].length;
  console.log(`  ${band} (${meta.label}): ${count} / ${meta.targetCount}`);
  if (count !== meta.targetCount) {
    console.error(`  MISMATCH in ${band}: ${count} !== ${meta.targetCount}`);
    errors++;
  }
}

const seen = new Map();
for (const item of ALL_VOCAB) {
  const key = item.word.toLowerCase();
  if (seen.has(key)) {
    console.error(`Duplicate word: ${item.word} (${seen.get(key)} and ${item.band})`);
    errors++;
  }
  seen.set(key, item.band);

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

console.log(`Verification finished with ${errors} errors.`);
process.exit(errors > 0 ? 1 : 0);
