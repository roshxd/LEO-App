// Demo parent account for presentations (local mode only).
// Aarav's sessions follow the report's walkthrough (Chapter 7): his first
// session gives DRI 54 (Moderate) with the 17 errors listed in Table 7.2,
// and the DRI falls to 43 over three sessions while reading speed rises
// from 42 to 51 words per minute.
import { ITEMS } from '../engine/sessionBuilder.js';
import { makeResponse, finishLocally } from './session.js';
import { roundRewards } from '../engine/recommend.js';

export const DEMO_EMAIL = 'priya.parent@gmail.com';
export const DEMO_PASSWORD = 'readwithleo';
// SHA-256 of "leo:readwithleo" (see hash() in store.js)
const DEMO_HASH = 'fca901217d41006b068eb1ca7e03470ce727898a13deafdecda89e8d197bd81d';

const DAY = 86400000;
const daysAgo = (n, hour = 17) => {
  const d = new Date(Date.now() - n * DAY);
  d.setHours(hour, 10, 0, 0);
  return d.toISOString();
};

function find(type, target) {
  const hit = ITEMS.find((i) => i.type === type && i.target.toLowerCase() === target.toLowerCase());
  if (!hit) throw new Error(`seed item missing: ${type} ${target}`);
  return hit;
}

// [type, target, answer, seconds]
function buildSession(id, spec, startedAt, age) {
  const responses = spec.map(([type, target, ans, seconds]) => {
    const item = find(type, target);
    const answer = type === 'letter' ? { choice: ans } : type === 'ordering' ? { order: ans.split(' ') } : { text: ans };
    const source = type === 'letter' || type === 'ordering' ? 'tap' : type === 'spelling' ? 'typed' : 'browser';
    return makeResponse(item, answer, { seconds: seconds ?? 3, confidence: source === 'browser' ? 0.86 : null, source, at: startedAt });
  });
  const session = {
    id, status: 'complete', startedAt, completedAt: startedAt, age, band: 2,
    itemIds: responses.map((r) => r.itemId), responses, index: responses.length,
  };
  session.result = finishLocally(session, age);
  return session;
}

const S1 = [
  ['letter', 'd', 'b'], ['letter', 'q', 'p'], ['letter', 'b', 'b'], ['letter', 'p', 'p'], ['letter', 'm', 'm'], ['letter', 'n', 'n'],
  ['word', 'ship', 'sip'], ['word', 'dog', 'bog'], ['word', 'was', 'saw'], ['word', 'frog', 'frog'],
  ['word', 'duck', 'duck'], ['word', 'cake', 'cake'], ['word', 'tree', 'tree'], ['word', 'moon', 'moon'],
  ['spelling', 'phone', 'fone'], ['sentence', 'The dog ran to the park', 'the dot ran the', 4.3],
  ['sentence', 'He rang the bell', 'he ran the', 3.0], ['spelling', 'cake', 'kake'],
  ['ordering', 'I like my cat', 'I like my cat'], ['spelling', 'train', 'trane'],
  ['sentence', 'A frog sat on the log', 'a fog sat the cup', 4.13], ['spelling', 'fish', 'fish'],
  ['ordering', 'We went to the shop', 'We the went to shop'], ['spelling', 'star', 'star'],
];

const S2 = [
  ['letter', 'b', 'd'], ['letter', 'p', 'q'], ['letter', 'd', 'd'], ['letter', 'q', 'q'], ['letter', 'w', 'w'], ['letter', 'u', 'u'],
  ['word', 'drum', 'drum'], ['word', 'bird', 'bird'], ['word', 'went', 'want'], ['word', 'boat', 'boat'],
  ['word', 'hand', 'hand'], ['word', 'bell', 'dell'], ['word', 'milk', 'milk'], ['word', 'rain', 'rain'],
  ['spelling', 'boat', 'bote'], ['sentence', 'The bird is in the tree', 'the bird is', 3.6],
  ['sentence', 'The fish swam in the pond', 'the fish swim the', 3.8], ['spelling', 'moon', 'moon'],
  ['ordering', 'The frog can jump', 'The frog can jump'], ['spelling', 'kite', 'kight'],
  ['sentence', 'We had cake at the party', 'we had cat', 3.03], ['spelling', 'ship', 'sip'],
  ['ordering', 'She has a doll', 'She a has doll'], ['spelling', 'hand', 'hand'],
];

const S3 = [
  ['letter', 'd', 'd'], ['letter', 'b', 'd'], ['letter', 'p', 'p'], ['letter', 'q', 'q'], ['letter', 'n', 'n'], ['letter', 'm', 'm'],
  ['word', 'chip', 'chip'], ['word', 'flag', 'flag'], ['word', 'swim', 'swin'], ['word', 'sock', 'sock'],
  ['word', 'clock', 'clok'], ['word', 'were', 'where'], ['word', 'snail', 'snail'], ['word', 'crab', 'crab'],
  ['spelling', 'clock', 'clok'], ['sentence', 'The duck went down the hill', 'the duck want the', 3.0],
  ['sentence', 'The sheep are in the field', 'the sheap was in a feel', 2.6], ['spelling', 'snake', 'snale'],
  ['ordering', 'I like to swim', 'I like to swim'], ['spelling', 'sheep', 'sleep'],
  ['sentence', 'The dog ran to the park', 'the bog ran', 2.635], ['spelling', 'bell', 'bell'],
  ['ordering', 'My kite is blue', 'My is kite blue'], ['spelling', 'cloud', 'cloud'],
];

const D1 = [
  ['letter', 'b', 'b'], ['letter', 'd', 'b'], ['letter', 'm', 'm'], ['letter', 'u', 'n'], ['letter', 'p', 'p'], ['letter', 'n', 'n'],
  ['word', 'cat', 'cat'], ['word', 'sun', 'sun'], ['word', 'bed', 'bed'], ['word', 'pig', 'big'],
  ['word', 'hat', 'hat'], ['word', 'map', 'mop'], ['word', 'box', 'box'], ['word', 'hen', 'hen'],
  ['spelling', 'cat', 'cat'], ['sentence', 'The cat sat on a mat', 'the cat sat on mat', 4.8],
  ['sentence', 'I can see a red bus', 'I can see red bus', 5.6], ['spelling', 'sun', 'son'],
  ['ordering', 'I see a dog', 'I see a dog'], ['spelling', 'bed', 'bed'],
  ['sentence', 'The pig is big', 'the pig is big', 3.6], ['spelling', 'dog', 'dog'],
  ['ordering', 'My hat is red', 'My hat is red'], ['spelling', 'hen', 'hin'],
];

// Practice rounds: [daysAgo, game, level, firstTry, correct]
const ROUNDS = [
  [20, 'letter-detective', 2, 6, 8], [20, 'word-builder', 2, 7, 9], [19, 'letter-detective', 2, 7, 9], [18, 'sentence-train', 2, 6, 8],
  [17, 'letter-detective', 2, 8, 10], [16, 'word-builder', 2, 6, 8], [15, 'letter-detective', 2, 10, 10], [14, 'sentence-train', 2, 7, 9],
  [13, 'letter-detective', 2, 9, 10], [12, 'word-builder', 2, 7, 9], [11, 'letter-detective', 2, 10, 10], [10, 'sentence-train', 2, 8, 9],
  [9, 'word-builder', 2, 6, 9], [8, 'letter-detective', 2, 8, 10], [8, 'sentence-train', 2, 7, 9], [7, 'word-builder', 2, 7, 9],
  [7, 'letter-detective', 2, 10, 10], [6, 'sentence-train', 2, 8, 10], [5, 'word-builder', 2, 8, 9], [5, 'letter-detective', 2, 9, 10],
  [4, 'sentence-train', 2, 7, 9], [3, 'word-builder', 2, 6, 8], [3, 'letter-detective', 2, 8, 9], [2, 'sentence-train', 2, 8, 10],
  [2, 'word-builder', 2, 7, 9], [1, 'letter-detective', 2, 9, 10],
];

function buildRounds() {
  return ROUNDS.map(([ago, game, level, firstTry, correct], k) => {
    const r = roundRewards(firstTry, correct, 10);
    return { id: `seed-r${k}`, game, level, total: 10, firstTry, correct, ...r, seconds: 140 + ((k * 37) % 60), at: daysAgo(ago, 18) };
  });
}

function progressFrom(rounds) {
  const p = { xp: 0, stars: 0, badges: ['first-session'], levels: {}, recent: {}, perfect: {}, practiceDays: [] };
  for (const r of rounds) {
    p.xp += r.xp; p.stars += r.stars;
    p.levels[r.game] = r.level;
    p.recent[r.game] = [...(p.recent[r.game] || []), r.accuracy].slice(-2);
    if (r.perfect) p.perfect[r.game] = (p.perfect[r.game] || 0) + 1;
    const day = r.at.slice(0, 10);
    if (!p.practiceDays.includes(day)) p.practiceDays.push(day);
  }
  p.badges.push('streak-7');
  return p;
}

export function seedDemo() {
  const uidDemo = 'demo-parent';
  const aaravRounds = buildRounds();
  const aarav = {
    id: 'child-aarav', name: 'Aarav', age: 8, className: 'Class 3', color: '#1F8A7A',
    createdAt: daysAgo(22, 9), progress: progressFrom(aaravRounds),
  };
  const diya = {
    id: 'child-diya', name: 'Diya', age: 6, className: 'Class 1', color: '#6C5CE7',
    createdAt: daysAgo(22, 10),
    progress: { xp: 0, stars: 0, badges: ['first-session'], levels: {}, recent: {}, perfect: {}, practiceDays: [] },
  };
  const s1 = buildSession('session-1', S1, daysAgo(21), 8);
  const s2 = buildSession('session-2', S2, daysAgo(11), 8);
  const s3 = buildSession('session-3', S3, daysAgo(1), 8);
  const d1 = buildSession('session-diya-1', D1, daysAgo(18), 6);
  d1.band = 1;
  return {
    profile: { uid: uidDemo, name: 'Priya S', email: DEMO_EMAIL, pwHash: DEMO_HASH, consentAt: daysAgo(22, 9), demo: true },
    children: { [aarav.id]: aarav, [diya.id]: diya },
    sessions: { [aarav.id]: { [s1.id]: s1, [s2.id]: s2, [s3.id]: s3 }, [diya.id]: { [d1.id]: d1 } },
    rounds: { [aarav.id]: aaravRounds },
  };
}
