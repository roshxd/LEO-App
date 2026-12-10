// NLP based error analysis (Report Section 4.2.4).
// Same rules as backend/leo/analysis.py:
//   reversal -> sound alike (Metaphone) -> near miss (similarity >= 0.5) -> unrelated
import { SequenceMatcher, levenshtein } from './difflib.js';
import { metaphone } from './metaphone.js';

export const NEAR_MISS_THRESHOLD = 0.5;
const CONFUSABLE_PAIRS = ['bd', 'pq', 'mw', 'nu'];
const CONFUSABLE_GROUPS = ['bdpq', 'mw', 'nu'];

export const ERROR_LABELS = {
  reversal: 'Letter reversal',
  near_miss: 'Near miss',
  phonetic: 'Sound-alike',
  omission: 'Omission',
  insertion: 'Insertion',
  word_order: 'Word order',
  unrelated: 'Unrelated',
};

export function normalise(text) {
  return (String(text || '').toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g)) || [];
}

export function similarity(expected, observed) {
  const longest = Math.max(expected.length, observed.length);
  if (!longest) return 1;
  return 1 - levenshtein(expected, observed) / longest;
}

function isPair(x, y) {
  return CONFUSABLE_PAIRS.some((p) => (p[0] === x && p[1] === y) || (p[0] === y && p[1] === x));
}

export function isReversal(expected, observed) {
  if (expected.length > 1 && observed === [...expected].reverse().join('') && observed !== expected) return true;
  if (expected.length !== observed.length) return false;
  const diffs = [];
  for (let k = 0; k < expected.length; k++) if (expected[k] !== observed[k]) diffs.push([expected[k], observed[k]]);
  return diffs.length === 1 && isPair(diffs[0][0], diffs[0][1]);
}

export function classifyPair(expected, observed) {
  if (expected === observed) return 'correct';
  if (isReversal(expected, observed)) return 'reversal';
  const ce = metaphone(expected), co = metaphone(observed);
  if (ce && ce === co) return 'phonetic';
  if (similarity(expected, observed) >= NEAR_MISS_THRESHOLD) return 'near_miss';
  return 'unrelated';
}

export function classifyLetter(expected, chosen) {
  const e = String(expected || '').toLowerCase(), c = String(chosen || '').toLowerCase();
  if (e === c) return 'correct';
  if (CONFUSABLE_GROUPS.some((g) => g.includes(e) && g.includes(c))) return 'reversal';
  return 'unrelated';
}

export function analyze(expectedText, observedText) {
  const exp = normalise(expectedText);
  const obs = normalise(observedText);
  if (!exp.length) return { tokens: [], errors: [], correct: 0, total: 0, score: 0 };

  const sortedEq = exp.length === obs.length && [...exp].sort().join(' ') === [...obs].sort().join(' ');
  if (exp.join(' ') !== obs.join(' ') && exp.length > 1 && sortedEq) {
    const tokens = exp.map((e, k) => ({ expected: e, observed: obs[k], type: e === obs[k] ? 'correct' : 'word_order' }));
    return {
      tokens, errors: ['word_order'], correct: tokens.filter((t) => t.type === 'correct').length,
      total: exp.length, score: 0, word_order: true,
    };
  }

  const tokens = [];
  for (const [op, i1, i2, j1, j2] of new SequenceMatcher(exp, obs).getOpcodes()) {
    if (op === 'equal') exp.slice(i1, i2).forEach((e) => tokens.push({ expected: e, observed: e, type: 'correct' }));
    else if (op === 'delete') exp.slice(i1, i2).forEach((e) => tokens.push({ expected: e, observed: null, type: 'omission' }));
    else if (op === 'insert') obs.slice(j1, j2).forEach((o) => tokens.push({ expected: null, observed: o, type: 'insertion' }));
    else {
      const ep = exp.slice(i1, i2), opart = obs.slice(j1, j2);
      for (let k = 0; k < Math.max(ep.length, opart.length); k++) {
        const e = k < ep.length ? ep[k] : null;
        const o = k < opart.length ? opart[k] : null;
        const type = e === null ? 'insertion' : o === null ? 'omission' : classifyPair(e, o);
        tokens.push({ expected: e, observed: o, type });
      }
    }
  }
  const errors = tokens.filter((t) => t.type !== 'correct').map((t) => t.type);
  const correct = tokens.filter((t) => t.type === 'correct').length;
  return { tokens, errors, correct, total: exp.length, score: Math.round((correct / exp.length) * 10000) / 10000 };
}

// item: {type: letter|word|spelling|sentence|ordering, target}
// answer: {choice} | {text} | {order: []}
export function analyzeItem(item, answer) {
  if (item.type === 'letter') {
    const label = classifyLetter(item.target, answer.choice);
    return {
      score: label === 'correct' ? 1 : 0,
      errors: label === 'correct' ? [] : [label],
      tokens: [{ expected: item.target, observed: answer.choice, type: label }],
    };
  }
  if (item.type === 'ordering') {
    const r = analyze(item.target, (answer.order || []).join(' '));
    return { ...r, score: r.errors.length ? 0 : 1 };
  }
  const r = analyze(item.target, answer.text || '');
  if (item.type === 'word' && r.correct === r.total) r.errors = [];
  if (item.type === 'word' || item.type === 'spelling') r.score = r.errors.length ? 0 : 1;
  return r;
}
