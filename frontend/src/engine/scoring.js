// Age aware scoring, Dyslexia Risk Indicator and explanation (Report 4.2.5, 4.2.6).
// Same formula as backend/leo/scoring.py.

export const WEIGHTS = { letter: 0.2, word: 0.3, spelling: 0.25, sentence: 0.25 };
export const DOMAINS = ['letter', 'word', 'spelling', 'sentence'];
export const DOMAIN_LABELS = {
  letter: 'Letter recognition', word: 'Word reading', spelling: 'Spelling', sentence: 'Sentence reading',
};

export const AGE_BANDS = [
  { band: '6-7', minAge: 6, maxAge: 7, expected: 60, minWpm: 40 },
  { band: '8-9', minAge: 8, maxAge: 9, expected: 75, minWpm: 60 },
  { band: '10-12', minAge: 10, maxAge: 12, expected: 88, minWpm: 80 },
];

export const TIERS = [
  { name: 'Low', min: 0, max: 24, action: 'On track. Continue regular reading practice.' },
  { name: 'Mild', min: 25, max: 49, action: 'Targeted practice in the weak area for two to three weeks.' },
  { name: 'Moderate', min: 50, max: 74, action: 'Structured daily practice and a review with the class teacher are suggested.' },
  { name: 'High', min: 75, max: 100, action: 'Please consult a qualified professional for a full assessment.' },
];

const PHRASES = {
  spelling: ['Spelling needs the most practice', 'Spelling needs more practice', 'Spelling is a strength'],
  sentence: ['Reading short sentences is difficult', 'Reading short sentences is difficult', 'Reads short sentences well'],
  word: ['Reading single words needs the most practice', 'Reading single words needs practice', 'Reads single words well'],
  letter: ['Recognising letters needs the most practice', 'Recognising letters needs practice', 'Knows letters well'],
  reversal: ['Often mixes up letters like b and d', 'Often mixes up letters like b and d', ''],
  speed: ['Reads slower than expected for this age', 'Reads slower than expected for this age', ''],
};
const SHORT = {
  spelling: 'spelling', sentence: 'sentence reading', word: 'word reading',
  letter: 'letter recognition', reversal: 'letter reversals', speed: 'slow reading speed',
};

// Half up rounding, identical to round_half_up in backend/leo/scoring.py
export const pyRound = (x) => Math.floor(x + 0.5);
const r1 = (x) => Math.floor(x * 10 + 0.5) / 10;
const r4 = (x) => Math.floor(x * 10000 + 0.5) / 10000;

export function ageBand(age) {
  const a = Number(age);
  return AGE_BANDS.find((b) => a >= b.minAge && a <= b.maxAge) || (a < 6 ? AGE_BANDS[0] : AGE_BANDS[2]);
}

export function tierFor(dri) {
  return TIERS.find((t) => dri >= t.min && dri <= t.max) || TIERS[3];
}

// responses: [{domain, type, score, errors, wordsCorrect, seconds}]
export function summariseResponses(responses) {
  const byDomain = { letter: [], word: [], spelling: [], sentence: [] };
  const errors = {}, sentenceErrors = {}, wordErrors = {};
  let readingWords = 0, readingSeconds = 0;
  for (const r of responses) {
    byDomain[r.domain].push(r.score);
    for (const e of r.errors || []) {
      errors[e] = (errors[e] || 0) + 1;
      if (r.domain === 'sentence') sentenceErrors[e] = (sentenceErrors[e] || 0) + 1;
      if (r.domain === 'word') wordErrors[e] = (wordErrors[e] || 0) + 1;
    }
    if (r.type === 'sentence' && r.seconds) {
      readingWords += r.wordsCorrect || 0;
      readingSeconds += r.seconds;
    }
  }
  const domainScores = {};
  for (const d of DOMAINS) {
    const v = byDomain[d];
    domainScores[d] = v.length ? r1((100 * v.reduce((a, b) => a + b, 0)) / v.length) : null;
  }
  const readingItems = byDomain.letter.length + byDomain.word.length + byDomain.sentence.length;
  const reversalRate = readingItems ? (errors.reversal || 0) / readingItems : 0;
  const wpm = readingSeconds > 0 ? pyRound(readingWords / (readingSeconds / 60)) : null;
  return {
    domainScores, errorCounts: errors, sentenceErrors, wordErrors,
    reversalRate: r4(reversalRate), readingWpm: wpm, items: responses.length,
  };
}

export function computeDri(domainScores, age, reversalRate, readingWpm) {
  const band = ageBand(age);
  const expected = band.expected;
  const scores = {};
  for (const d of DOMAINS) scores[d] = domainScores[d] ?? expected;

  const performance = DOMAINS.reduce((s, d) => s + WEIGHTS[d] * scores[d], 0);
  const gap = Math.max(0, expected - performance);
  const reversalFlag = reversalRate >= 0.15 && Number(age) >= 8;
  const speedFlag = readingWpm != null && readingWpm < band.minWpm;
  const boost = (reversalFlag ? 8 : 0) + (speedFlag ? 5 : 0);
  const dri = Math.min(pyRound(2 * gap + boost), 100);

  const factors = DOMAINS.map((d) => ({
    key: d, label: DOMAIN_LABELS[d], points: r1(WEIGHTS[d] * 2 * (expected - scores[d])),
    detail: `${scores[d]}% against expected ${expected}%`,
  }));
  if (reversalFlag) factors.push({ key: 'reversal', label: 'Letter reversals', points: 8, detail: `Reversals in ${Math.round(reversalRate * 100)}% of reading items` });
  if (speedFlag) factors.push({ key: 'speed', label: 'Reading speed', points: 5, detail: `${readingWpm} WPM against ${band.minWpm} WPM expected` });

  factors.sort((a, b) => b.points - a.points);
  const concerns = factors.filter((f) => f.points > 0);
  concerns.forEach((f, rank) => { f.text = PHRASES[f.key][rank === 0 ? 0 : 1]; });
  const strengths = factors.filter((f) => f.points < 0);
  strengths.forEach((f) => { f.text = PHRASES[f.key][2]; });

  const tier = tierFor(dri);
  return {
    dri, tier: tier.name, action: tier.action,
    performance: Math.round(performance * 100) / 100, expected, minWpm: band.minWpm, ageBand: band.band,
    gap: Math.round(gap * 100) / 100, boost,
    topFactors: concerns.slice(0, 3),
    otherFactors: concerns.slice(3).map((f) => ({ key: f.key, label: SHORT[f.key], points: f.points })),
    strengths,
  };
}

export function scoreSession(responses, age) {
  const summary = summariseResponses(responses);
  return { ...computeDri(summary.domainScores, age, summary.reversalRate, summary.readingWpm), ...summary };
}
