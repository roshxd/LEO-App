// Session builder (Report 4.2.1): 24 items, 6 letter, 8 word, 5 spelling,
// 5 sentence (3 reading + 2 ordering), from the child's age band,
// excluding items used in the last two sessions.
import bank from '../data/item_bank.json';

export const ITEMS = bank.items;
export const MIX = { letter: 6, word: 8, spelling: 5, sentence: 3, ordering: 2 };
export const INTERMEDIATE_ORDER = ['spelling', 'sentence', 'sentence', 'spelling', 'ordering',
  'spelling', 'sentence', 'spelling', 'ordering', 'spelling'];

export const bandForAge = (age) => (Number(age) <= 7 ? 1 : Number(age) <= 9 ? 2 : 3);

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(kind, band, count, exclude) {
  const chosen = [];
  const order = [band, band - 1, band + 1, band - 2, band + 2].filter((b) => b >= 1 && b <= 3);
  for (const b of order) {
    const pool = shuffle(ITEMS.filter((i) => i.type === kind && i.band === b && !exclude.has(i.id) && !chosen.includes(i)));
    chosen.push(...pool.slice(0, count - chosen.length));
    if (chosen.length === count) return chosen;
  }
  const extra = shuffle(ITEMS.filter((i) => i.type === kind && i.band === band && !chosen.includes(i)));
  return [...chosen, ...extra.slice(0, count - chosen.length)];
}

export function buildSession(age, excludeIds = []) {
  const band = bandForAge(age);
  const exclude = new Set(excludeIds);
  const picked = Object.fromEntries(Object.entries(MIX).map(([k, n]) => [k, pick(k, band, n, exclude)]));
  const queues = { spelling: [...picked.spelling], sentence: [...picked.sentence], ordering: [...picked.ordering] };
  const intermediate = INTERMEDIATE_ORDER.map((k) => queues[k].shift());
  return { band, items: [...picked.letter, ...picked.word, ...intermediate] };
}
