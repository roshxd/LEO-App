// Adaptive recommendation and difficulty rules (Report 4.2.7, Table 4.8).

export const GAMES = {
  'letter-detective': { name: 'Letter Detective', skill: 'b, d, p, q practice', domain: 'letter', icon: 'search', tone: 'mint',
    practises: 'Telling b, d, p, q and similar letters apart' },
  'sound-safari': { name: 'Sound Safari', skill: 'Letters and sounds', domain: 'word', icon: 'ear', tone: 'sand',
    practises: 'Matching letters and letter groups to sounds' },
  'word-builder': { name: 'Word Builder', skill: 'Spelling by sounds', domain: 'spelling', icon: 'blocks', tone: 'peach',
    practises: 'Building words letter by letter from their sounds' },
  'sentence-train': { name: 'Sentence Train', skill: 'Word order', domain: 'sentence', icon: 'train', tone: 'sky',
    practises: 'Placing words in the correct order' },
  'read-along': { name: 'Read Along', skill: 'Reading speed', domain: 'sentence', icon: 'book', tone: 'lilac',
    practises: 'Reading short sentences aloud with instant feedback' },
};

const DOMAIN_TO_GAME = { letter: 'letter-detective', word: 'sound-safari', spelling: 'word-builder', sentence: 'sentence-train' };

export function weakestDomain(domainScores) {
  const entries = Object.entries(domainScores).filter(([, s]) => s != null);
  if (!entries.length) return null;
  return entries.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

// result: output of scoreSession
export function recommend(result, limit = 3) {
  const picks = [], reasons = {};
  const add = (g, why) => { if (!picks.includes(g)) { picks.push(g); reasons[g] = why; } };
  const weakest = weakestDomain(result.domainScores);
  const we = result.wordErrors || {}, se = result.sentenceErrors || {};

  if (result.reversalRate >= 0.15) add('letter-detective', `Reversal rate of ${Math.round(result.reversalRate * 100)}%`);
  if (weakest === 'word' && (we.phonetic || 0) + (we.near_miss || 0) > 0) add('sound-safari', 'Word reading is the weakest skill, with sound errors');
  if (weakest === 'spelling') add('word-builder', 'Spelling is the weakest skill');
  if ((se.word_order || 0) + (se.omission || 0) > 0) add('sentence-train', 'Word order or skipped words in sentences');
  if (result.readingWpm != null && result.readingWpm < result.minWpm) add('read-along', `Reading speed ${result.readingWpm} WPM is below ${result.minWpm} WPM`);

  Object.entries(result.domainScores)
    .filter(([, s]) => s != null)
    .sort((a, b) => a[1] - b[1])
    .forEach(([d, s]) => { if (s < result.expected) add(DOMAIN_TO_GAME[d], `${d[0].toUpperCase() + d.slice(1)} score is below the expected level`); });

  if (!picks.length) add('read-along', 'On track. Keep reading every day');
  return picks.slice(0, limit).map((id) => ({ id, ...GAMES[id], reason: reasons[id] }));
}

export function startingLevel(age) {
  const a = Number(age);
  return a <= 7 ? 1 : a <= 9 ? 2 : 3;
}

// Up one band after two consecutive rounds at 80% or more, down one band below 50%.
export function nextLevel(level, recentScores) {
  const last = recentScores[recentScores.length - 1];
  if (recentScores.length && last < 0.5) return Math.max(1, level - 1);
  if (recentScores.length >= 2 && recentScores.slice(-2).every((s) => s >= 0.8)) return Math.min(3, level + 1);
  return level;
}

// 10 XP per correct answer, 5 extra for a correct first attempt. Stars at 60, 80, 95%.
export function roundRewards(firstTryCorrect, correct, total) {
  const xp = 10 * correct + 5 * firstTryCorrect;
  const accuracy = total ? firstTryCorrect / total : 0;
  const stars = accuracy >= 0.95 ? 3 : accuracy >= 0.8 ? 2 : accuracy >= 0.6 ? 1 : 0;
  return { xp, stars, accuracy: Math.round(accuracy * 10000) / 10000, perfect: accuracy === 1 };
}

export const BADGES = {
  'first-session': { name: 'First Session', icon: '🏅', how: 'Finish the first assessment' },
  'streak-7': { name: '7 day streak', icon: '🔥', how: 'Practise 7 days in a row' },
  'letter-master': { name: 'Letter Master', icon: '🔍', how: '5 perfect rounds of Letter Detective', game: 'letter-detective' },
  'sound-explorer': { name: 'Sound Explorer', icon: '🦁', how: '5 perfect rounds of Sound Safari', game: 'sound-safari' },
  'word-wizard': { name: 'Word Wizard', icon: '🧱', how: '5 perfect rounds of Word Builder', game: 'word-builder' },
  'sentence-star': { name: 'Sentence Star', icon: '🚂', how: '5 perfect rounds of Sentence Train', game: 'sentence-train' },
  'reading-rocket': { name: 'Reading Rocket', icon: '🚀', how: '5 perfect rounds of Read Along', game: 'read-along' },
};
