// Question generators for the practice games, by difficulty level 1 to 3.
import { ITEMS } from '../engine/sessionBuilder.js';

const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sample = (a, n) => shuffle(a).slice(0, n);

/* Letter Detective: telling b, d, p, q and similar letters apart */
const LD = {
  1: { targets: ['b', 'd'], options: (t) => shuffle(['b', 'd', pick(['a', 'o', 'e', 's'])]), seconds: 20 },
  2: { targets: ['b', 'd', 'p', 'q'], options: () => shuffle(['b', 'd', 'p', 'q']), seconds: 15 },
  3: { targets: ['b', 'd', 'p', 'q', 'm', 'w', 'n', 'u'], options: (t) => shuffle('bdpq'.includes(t) ? ['b', 'd', 'p', 'q'] : ['m', 'w', 'n', 'u']), seconds: 10 },
};
export function letterDetective(level, count = 10) {
  const cfg = LD[level];
  const qs = [];
  let last = null;
  for (let i = 0; i < count; i++) {
    let t = pick(cfg.targets);
    if (t === last) t = pick(cfg.targets);
    last = t;
    qs.push({ id: i, target: t, options: cfg.options(t), say: `Find the letter ${t}`, seconds: cfg.seconds });
  }
  return qs;
}

/* Sound Safari: matching letters and letter groups to sounds */
const SS = {
  1: [ // first letter sound, with sound-alike distractors
    ['fish', '🐟', 'f', ['v', 'p']], ['ball', '⚽', 'b', ['d', 'p']], ['dog', '🐶', 'd', ['b', 't']], ['pig', '🐷', 'p', ['b', 'q']],
    ['sun', '☀️', 's', ['z', 'c']], ['moon', '🌙', 'm', ['n', 'w']], ['van', '🚐', 'v', ['f', 'w']], ['goat', '🐐', 'g', ['k', 'j']],
    ['tiger', '🐯', 't', ['d', 'k']], ['net', '🥅', 'n', ['m', 'u']], ['kite', '🪁', 'k', ['g', 'c']], ['zebra', '🦓', 'z', ['s', 'j']],
    ['lion', '🦁', 'l', ['r', 'i']], ['rabbit', '🐰', 'r', ['l', 'w']], ['web', '🕸️', 'w', ['v', 'm']], ['yak', '🐂', 'y', ['j', 'u']],
  ],
  2: [ // digraphs at the start
    ['ship', '🚢', 'sh', ['ch', 's']], ['chip', '🍟', 'ch', ['sh', 'c']], ['thumb', '👍', 'th', ['f', 't']], ['sheep', '🐑', 'sh', ['ch', 's']],
    ['cheese', '🧀', 'ch', ['sh', 'j']], ['shell', '🐚', 'sh', ['ch', 'th']], ['chair', '🪑', 'ch', ['sh', 'c']], ['three', '3️⃣', 'th', ['f', 'tr']],
    ['whale', '🐋', 'wh', ['w', 'v']], ['phone', '📱', 'ph', ['f', 'p']], ['shoe', '👟', 'sh', ['s', 'ch']], ['cherry', '🍒', 'ch', ['sh', 'tr']],
    ['thorn', '🌹', 'th', ['f', 'v']], ['shark', '🦈', 'sh', ['ch', 's']],
  ],
  3: [ // vowel teams in the middle
    ['boat', '⛵', 'oa', ['ow', 'ai']], ['rain', '🌧️', 'ai', ['ay', 'ee']], ['tree', '🌳', 'ee', ['ea', 'ie']], ['moon', '🌙', 'oo', ['ou', 'oa']],
    ['coat', '🧥', 'oa', ['ow', 'oo']], ['snail', '🐌', 'ai', ['ay', 'ea']], ['bee', '🐝', 'ee', ['ea', 'ey']], ['spoon', '🥄', 'oo', ['ou', 'u']],
    ['leaf', '🍃', 'ea', ['ee', 'ai']], ['cloud', '☁️', 'ou', ['ow', 'oo']], ['train', '🚆', 'ai', ['ay', 'ee']], ['road', '🛣️', 'oa', ['ow', 'o']],
    ['seal', '🦭', 'ea', ['ee', 'ai']], ['house', '🏠', 'ou', ['ow', 'oo']],
  ],
};
const SS_PROMPT = {
  1: (w) => `Which letter does ${w} start with?`,
  2: (w) => `Which sound starts the word ${w}?`,
  3: (w) => `Which letters make the middle sound in ${w}?`,
};
export function soundSafari(level, count = 10) {
  return sample(SS[level], count).map(([word, pic, answer, others], i) => ({
    id: i, word, picture: pic, target: answer, options: shuffle([answer, ...others]),
    prompt: SS_PROMPT[level](word), say: SS_PROMPT[level](word), seconds: level === 3 ? 15 : 20,
  }));
}

/* Word Builder: building words letter by letter from their sounds */
const MIRROR = { b: 'd', d: 'b', p: 'q', q: 'p', m: 'w', w: 'm', n: 'u', u: 'n' };
export function wordBuilder(level, count = 10) {
  const pool = ITEMS.filter((i) => i.type === 'spelling' && i.band === level).map((i) => i.target);
  const pics = Object.fromEntries(ITEMS.filter((i) => i.picture).map((i) => [i.target, i.picture]));
  return sample(pool, count).map((word, i) => {
    const letters = [...word];
    const extra = new Set();
    letters.forEach((l) => { if (MIRROR[l] && !letters.includes(MIRROR[l])) extra.add(MIRROR[l]); });
    while (extra.size < (level === 1 ? 1 : 2)) {
      const c = pick([...'aeioustrnlm']);
      if (!letters.includes(c)) extra.add(c);
    }
    const tiles = shuffle([...letters, ...[...extra].slice(0, level === 1 ? 1 : 2)]).map((ch, k) => ({ ch, k }));
    return { id: i, target: word, picture: pics[word] || null, tiles, say: word, seconds: 30 + word.length * 3 };
  });
}

/* Sentence Train: placing words in the correct order */
export function sentenceTrain(level, count = 10) {
  const pool = ITEMS.filter((i) => i.type === 'ordering' && i.band === level);
  return sample(pool, count).map((it, i) => {
    const words = it.target.split(' ');
    let mixed = shuffle(words);
    if (mixed.join(' ') === it.target) mixed = [...words].reverse();
    return { id: i, target: it.target, words: mixed, say: it.target, seconds: 30 + words.length * 5 };
  });
}

/* Read Along: reading short sentences aloud with instant feedback */
export function readAlong(level, count = 5) {
  const pool = ITEMS.filter((i) => i.type === 'sentence' && i.band === level);
  return sample(pool, count).map((it, i) => ({ id: i, target: it.target, seconds: 40 }));
}

export const GENERATORS = {
  'letter-detective': letterDetective,
  'sound-safari': soundSafari,
  'word-builder': wordBuilder,
  'sentence-train': sentenceTrain,
  'read-along': readAlong,
};
export const ROUND_SIZE = { 'read-along': 5 };
