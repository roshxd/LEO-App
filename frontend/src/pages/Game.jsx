// Gamified practice (Report Sections 4.2.7 and 7.7).
// 10 XP per correct answer, 5 extra for a correct first attempt. Stars at
// 60, 80 and 95% accuracy. Difficulty moves up after two rounds at 80% or
// more and down after a round below 50%. Badges after 5 perfect rounds.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import Lion from '../components/Lion.jsx';
import { SpeakerButton } from '../components/activities.jsx';
import { Scene } from '../games/scenes.jsx';
import { GENERATORS, ROUND_SIZE } from '../games/questions.js';
import { BADGES, GAMES, nextLevel, roundRewards, startingLevel } from '../engine/recommend.js';
import { analyze } from '../engine/analysis.js';
import { store, uid, updateChild } from '../lib/store.js';
import { chime, listen, resolveSpeechMode, say, stopSpeaking } from '../lib/speech.js';
import { lastPracticeStreak } from '../lib/format.js';

const META = {
  'letter-detective': { scene: 'meadow', icon: 'search', badge: 'letter-master', ask: (q) => <>Find the letter <span className="reading-word text-coral text-[24px]">{q.target}</span>!</> },
  'sound-safari': { scene: 'savanna', icon: 'ear', badge: 'sound-explorer', ask: () => 'Listen and pick the sound!' },
  'word-builder': { scene: 'workshop', icon: 'blocks', badge: 'word-wizard', ask: () => 'Listen and build the word!' },
  'sentence-train': { scene: 'rail', icon: 'train', badge: 'sentence-star', ask: () => 'Put the words on the train in order!' },
  'read-along': { scene: 'library', icon: 'book', badge: 'reading-rocket', ask: () => 'Read the sentence out loud!' },
};

const fmtClock = (s) => `0:${String(Math.max(0, s)).padStart(2, '0')}`;

export default function Game() {
  const { gameId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const game = GAMES[gameId];
  const meta = META[gameId];

  const [child, setChild] = useState(null);
  const [level, setLevel] = useState(1);
  const [questions, setQuestions] = useState([]);
  const [qi, setQi] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState([]); // {firstTry, correct}
  const [toast, setToast] = useState(null);
  const [locked, setLocked] = useState(false);
  const [remaining, setRemaining] = useState(20);
  const [phase, setPhase] = useState('loading');
  const [summary, setSummary] = useState(null);
  const [mode, setMode] = useState('typed');
  const startedAt = useRef(Date.now());

  useEffect(() => {
    (async () => {
      const kids = await store.listChildren();
      const c = kids.find((k) => k.id === params.get('child')) || kids[0];
      if (!c || !game) { navigate('/practice'); return; }
      setChild(c);
      setLevel(c.progress?.levels?.[gameId] || startingLevel(c.age));
      setMode(await resolveSpeechMode());
      setPhase('ready');
    })();
    return () => stopSpeaking();
  }, [gameId]); // eslint-disable-line

  const total = ROUND_SIZE[gameId] || 10;
  const q = questions[qi];

  function startRound(lvl = level) {
    setQuestions(GENERATORS[gameId](lvl, total));
    setQi(0); setAttempt(0); setResults([]); setToast(null); setLocked(false); setSummary(null);
    startedAt.current = Date.now();
    setPhase('play');
  }

  // Per question timer
  useEffect(() => {
    if (phase !== 'play' || !q || locked) return;
    setRemaining(q.seconds);
    if (q.say && gameId !== 'read-along') setTimeout(() => say(q.say, { force: true, rate: 0.8 }), 250);
    const t = setInterval(() => setRemaining((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase, qi, attempt === 0]); // eslint-disable-line

  useEffect(() => {
    if (phase === 'play' && remaining <= 0 && !locked && q) answer(false, true);
  }, [remaining]); // eslint-disable-line

  function answer(correct, timedOut = false) {
    if (locked) return;
    if (correct) {
      const firstTry = attempt === 0;
      chime('ok');
      setToast({ tone: 'ok', text: `Correct! +10 XP${firstTry ? ' +5 first try' : ''}` });
      advance({ correct: true, firstTry });
    } else if (attempt === 0 && !timedOut) {
      chime('no');
      setToast({ tone: 'try', text: 'Not quite. Try again!' });
      setAttempt(1);
    } else {
      chime('no');
      setToast({ tone: 'show', text: `${timedOut ? 'Time is up. ' : ''}The answer is “${q.target}”` });
      advance({ correct: false, firstTry: false });
    }
  }

  function advance(res) {
    setLocked(true);
    const next = [...results, res];
    setResults(next);
    setTimeout(() => {
      setToast(null);
      setLocked(false);
      setAttempt(0);
      if (qi + 1 >= questions.length) finishRound(next);
      else setQi(qi + 1);
    }, res.correct ? 1100 : 1800);
  }

  async function finishRound(res) {
    const firstTry = res.filter((r) => r.firstTry).length;
    const correct = res.filter((r) => r.correct).length;
    const rewards = roundRewards(firstTry, correct, res.length);
    const recent = [...(child.progress?.recent?.[gameId] || []), rewards.accuracy];
    const newLevel = nextLevel(level, recent);
    const round = { id: `r-${uid()}`, game: gameId, level, total: res.length, firstTry, correct, ...rewards,
      seconds: Math.round((Date.now() - startedAt.current) / 1000), at: new Date().toISOString() };
    await store.saveRound(child.id, round);

    const unlocked = [];
    const updated = await updateChild(child.id, (c) => {
      const p = c.progress;
      p.xp += rewards.xp; p.stars += rewards.stars;
      p.levels[gameId] = newLevel;
      p.recent[gameId] = newLevel === level ? recent.slice(-2) : [];
      if (rewards.perfect) p.perfect[gameId] = (p.perfect[gameId] || 0) + 1;
      const today = new Date().toISOString().slice(0, 10);
      if (!p.practiceDays.includes(today)) p.practiceDays.push(today);
      const add = (b) => { if (!p.badges.includes(b)) { p.badges.push(b); unlocked.push(b); } };
      if ((p.perfect[gameId] || 0) >= 5) add(meta.badge);
      if (lastPracticeStreak(p.practiceDays) >= 7) add('streak-7');
      return c;
    });
    setChild(updated);
    setSummary({ ...rewards, firstTry, correct, total: res.length, oldLevel: level, newLevel, unlocked });
    setLevel(newLevel);
    setPhase('summary');
    chime(rewards.stars >= 2 ? 'win' : 'ok');
    say(rewards.stars === 3 ? 'Amazing! Three stars!' : rewards.stars ? `Well done! ${rewards.stars} stars.` : 'Good try! Let’s practise again.');
  }

  const done = results.length;
  const firstTryCount = results.filter((r) => r.firstTry).length;
  const acc = done ? firstTryCount / done : 0;
  const liveStars = acc >= 0.95 ? 3 : acc >= 0.8 ? 2 : acc >= 0.6 ? 1 : 0;
  const roundXp = results.reduce((s, r) => s + (r.correct ? 10 : 0) + (r.firstTry ? 5 : 0), 0);
  const perfectSoFar = child?.progress?.perfect?.[gameId] || 0;

  if (!game) return null;

  return (
    <div className="relative min-h-full overflow-hidden flex flex-col">
      <Scene kind={meta.scene} />

      {/* HUD */}
      <header className="relative z-10 flex flex-wrap items-center gap-2 sm:gap-3 px-4 sm:px-6 pt-4">
        <button onClick={() => navigate('/practice')} aria-label="Back to practice" className="grid place-items-center w-10 h-10 rounded-xl bg-white/95 shadow-card text-navy"><Icon name="arrowLeft" size={18} /></button>
        <div className="flex items-center gap-2 rounded-xl bg-white/95 shadow-card px-3 h-10">
          <Icon name={meta.icon} size={17} className="text-navy" />
          <span className="text-[14.5px] font-extrabold text-navy">{game.name}</span>
          <span className="chip bg-teal-50 text-teal-700">Level {level}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-xl bg-white/95 shadow-card px-3 h-10 text-[14.5px] font-extrabold text-[#A3620F]">
            <Icon name="star" size={18} className="text-sun" /> {((child?.progress?.xp || 0) + roundXp).toLocaleString('en-IN')} XP
          </span>
          {phase === 'play' && (
            <>
              <span className={`flex items-center gap-1.5 rounded-xl bg-white/95 shadow-card px-3 h-10 text-[14.5px] font-extrabold ${remaining <= 5 ? 'text-coral' : 'text-navy'}`}>
                <Icon name="clock" size={17} /> {fmtClock(remaining)}
              </span>
              <span className="rounded-xl bg-white/95 shadow-card px-3 h-10 grid place-items-center text-[14.5px] font-extrabold text-navy">Round {Math.min(qi + 1, total)} / {total}</span>
            </>
          )}
        </div>
      </header>

      {/* Play area */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pt-6 pb-60 sm:pb-48">
        {phase === 'ready' && child && (
          <div className="card p-7 max-w-[440px] w-full text-center animate-pop">
            <h1 className="text-[26px] font-extrabold">{game.name}</h1>
            <p className="text-ink-soft mt-1">{game.practises}</p>
            <div className="flex justify-center gap-2 mt-4 text-[13px] font-bold">
              <span className="chip bg-teal-50 text-teal-700 h-7 px-3">Level {level}</span>
              <span className="chip bg-navy-50 text-navy h-7 px-3">{total} questions</span>
              <span className="chip bg-sun-50 text-[#A3620F] h-7 px-3">For {child.name}</span>
            </div>
            <button onClick={() => startRound()} className="btn-teal h-12 px-10 text-[17px] mt-6"><Icon name="play" size={16} /> Play</button>
          </div>
        )}

        {phase === 'play' && q && (
          <div key={`${q.id}-${attempt}`} className={`w-full flex flex-col items-center ${toast?.tone === 'try' ? 'animate-shake' : ''}`}>
            {gameId === 'letter-detective' && <LetterPick q={q} onAnswer={answer} locked={locked} />}
            {gameId === 'sound-safari' && <SoundPick q={q} onAnswer={answer} locked={locked} />}
            {gameId === 'word-builder' && <BuildWord q={q} onAnswer={answer} locked={locked} />}
            {gameId === 'sentence-train' && <TrainOrder q={q} onAnswer={answer} locked={locked} />}
            {gameId === 'read-along' && <ReadAlongTask q={q} mode={mode} onAnswer={answer} locked={locked} />}
          </div>
        )}

        {toast && (
          <div className={`mt-6 rounded-xl px-4 py-2.5 text-[15px] font-extrabold shadow-card animate-pop
            ${toast.tone === 'ok' ? 'bg-white text-teal-700' : toast.tone === 'try' ? 'bg-white text-[#A3620F]' : 'bg-white text-navy'}`}>
            {toast.text}
          </div>
        )}
      </div>

      {/* Mascot */}
      {phase === 'play' && q && (
        <div className="absolute z-10 left-2 sm:left-8 bottom-4 pointer-events-none">
          <div className="relative">
            {gameId === 'letter-detective'
              ? <Lion outfit="detective" size={150} mood={toast?.tone === 'ok' ? 'cheer' : 'happy'} className="w-[96px] h-auto sm:w-[150px]" />
              : <Lion size={160} mood={toast?.tone === 'ok' ? 'cheer' : 'happy'} className="w-[100px] h-auto sm:w-[160px]" />}
            <div className="absolute left-[72%] -top-3 w-max max-w-[210px] sm:max-w-[250px] rounded-2xl bg-white shadow-lift px-4 py-2.5 text-[14px] sm:text-[15px] font-extrabold text-navy leading-snug">
              {meta.ask(q)}
              <span className="absolute -bottom-[6px] left-5 w-3.5 h-3.5 rotate-45 bg-white" />
            </div>
          </div>
        </div>
      )}

      {/* This round */}
      {phase === 'play' && (
        <aside className="absolute z-10 right-3 sm:right-8 bottom-4 card p-4 w-[220px] sm:w-[250px]">
          <div className="text-[14px] font-extrabold text-navy">This round</div>
          <div className="flex gap-1 mt-1.5">{[1, 2, 3].map((s) => <Icon key={s} name="star" size={28} className={s <= liveStars ? 'text-sun' : 'text-[#F1E6CC]'} />)}</div>
          <div className="h-[8px] rounded-full bg-[#E7EDF4] mt-2.5 overflow-hidden"><div className="h-full rounded-full bg-teal transition-all" style={{ width: `${(done / total) * 100}%` }} /></div>
          <div className="text-[12.5px] font-bold text-ink-soft mt-1.5">{done ? `${firstTryCount} of ${done} correct · ${Math.round(acc * 100)}%` : 'First question'}</div>
          <div className="flex items-start gap-2 mt-3 text-[12px] text-ink-soft leading-snug">
            <span>{BADGES[meta.badge].icon}</span>
            <span>{BADGES[meta.badge].name} badge: {Math.min(perfectSoFar, 5)} of 5 perfect rounds</span>
          </div>
        </aside>
      )}

      {/* Round summary */}
      {phase === 'summary' && summary && (
        <div className="absolute inset-0 z-20 bg-navy/30 backdrop-blur-[2px] grid place-items-center p-5">
          <div className="card p-7 w-full max-w-[420px] text-center animate-pop">
            <Lion size={96} mood="cheer" className="mx-auto" />
            <div className="flex justify-center gap-1.5 mt-3">{[1, 2, 3].map((s) => <Icon key={s} name="star" size={44} className={s <= summary.stars ? 'text-sun' : 'text-[#EFE5CF]'} />)}</div>
            <h2 className="text-[24px] font-extrabold mt-2">{summary.stars === 3 ? 'Perfect round!' : summary.stars ? 'Round complete!' : 'Good try!'}</h2>
            <p className="text-ink-soft mt-1">{summary.firstTry} of {summary.total} right first time · {Math.round(summary.accuracy * 100)}%</p>
            <div className="grid grid-cols-2 gap-2.5 mt-4">
              <div className="stat-tile"><div className="text-[12px] text-ink-soft">XP earned</div><div className="text-[20px] font-extrabold text-navy">+{summary.xp}</div></div>
              <div className="stat-tile"><div className="text-[12px] text-ink-soft">Next round</div><div className="text-[20px] font-extrabold text-navy">Level {summary.newLevel}</div></div>
            </div>
            <p className="text-[13px] font-bold mt-3 text-teal-700">
              {summary.newLevel > summary.oldLevel ? 'Level up! Two strong rounds in a row.' : summary.newLevel < summary.oldLevel ? 'Next round is a little easier.' : summary.newLevel === 3 && summary.accuracy >= 0.8 ? 'Top level. Keep it up!' : 'Score 80% twice in a row to level up.'}
            </p>
            {summary.unlocked.map((b) => (
              <div key={b} className="mt-3 rounded-xl bg-sun-50 px-4 py-2.5 text-[14px] font-extrabold text-[#8A560C]">{BADGES[b].icon} New badge: {BADGES[b].name}</div>
            ))}
            <div className="grid grid-cols-2 gap-2 mt-5">
              <button onClick={() => navigate('/practice')} className="btn-ghost h-11">Back</button>
              <button onClick={() => startRound(summary.newLevel)} className="btn-teal h-11">Play again</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- games */

function Tile({ children, onClick, state, className = '' }) {
  const look = state === 'right' ? 'border-teal bg-[#DDF3EE] text-teal-700 ring-4 ring-teal/25'
    : state === 'wrong' ? 'border-coral/60 bg-coral-50 text-coral' : 'border-white bg-white text-navy hover:-translate-y-1';
  return (
    <button onClick={onClick} className={`reading-word grid place-items-center rounded-2xl border-[3px] shadow-lift font-semibold transition ${look} ${className}`}>
      {children}
    </button>
  );
}

function LetterPick({ q, onAnswer, locked }) {
  const [picked, setPicked] = useState(null);
  return (
    <div className="flex flex-wrap justify-center gap-3 sm:gap-6">
      {q.options.map((l) => (
        <Tile key={l} className="w-[96px] h-[110px] sm:w-[128px] sm:h-[138px] text-[66px] sm:text-[84px]"
          state={picked === l ? (l === q.target ? 'right' : 'wrong') : null}
          onClick={() => { if (locked || picked) return; setPicked(l); onAnswer(l === q.target); }}>
          {l}
        </Tile>
      ))}
    </div>
  );
}

function SoundPick({ q, onAnswer, locked }) {
  const [picked, setPicked] = useState(null);
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="card px-8 py-5 flex items-center gap-6">
        <span className="text-[84px] leading-none" aria-hidden="true">{q.picture}</span>
        <div className="flex flex-col items-center gap-2">
          <SpeakerButton onClick={() => say(q.word, { force: true, rate: 0.75 })} size={54} label="Hear the word" />
          {picked && <span className="reading-word text-[22px] font-semibold text-navy">{q.word}</span>}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-4">
        {q.options.map((o) => (
          <Tile key={o} className="min-w-[104px] h-[96px] px-5 text-[48px]"
            state={picked === o ? (o === q.target ? 'right' : 'wrong') : null}
            onClick={() => { if (locked || picked) return; setPicked(o); onAnswer(o === q.target); }}>
            {o}
          </Tile>
        ))}
      </div>
    </div>
  );
}

function BuildWord({ q, onAnswer, locked }) {
  const [slots, setSlots] = useState(() => Array(q.target.length).fill(null));
  const used = new Set(slots.filter((s) => s != null));
  const full = slots.every((s) => s != null);
  useEffect(() => {
    if (full && !locked) onAnswer(slots.map((k) => q.tiles.find((t) => t.k === k).ch).join('') === q.target);
  }, [full]); // eslint-disable-line
  const add = (k) => { if (locked) return; setSlots((s) => { const n = [...s]; const i = n.indexOf(null); if (i >= 0) n[i] = k; return n; }); };
  const remove = (i) => { if (!locked) setSlots((s) => s.map((x, j) => (j === i ? null : x))); };
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="card px-7 py-4 flex items-center gap-6">
        {q.picture && <span className="text-[72px] leading-none" aria-hidden="true">{q.picture}</span>}
        <SpeakerButton onClick={() => say(q.target, { force: true, rate: 0.75 })} size={54} label="Hear the word" />
      </div>
      <div className="flex gap-2 sm:gap-3 rounded-2xl bg-white/70 p-3">
        {slots.map((k, i) => (
          <button key={i} onClick={() => k != null && remove(i)}
            className={`reading-word grid place-items-center w-[54px] h-[64px] sm:w-[64px] sm:h-[74px] rounded-xl text-[34px] font-semibold ${k != null ? 'bg-navy text-white shadow-card' : 'border-2 border-dashed border-[#C9B8A4] bg-white/60'}`}>
            {k != null ? q.tiles.find((t) => t.k === k).ch : ''}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3 max-w-[560px]">
        {q.tiles.map((t) => (
          <button key={t.k} disabled={used.has(t.k)} onClick={() => add(t.k)}
            className="reading-word w-[56px] h-[60px] sm:w-[62px] sm:h-[66px] rounded-xl bg-[#F8E2B4] text-[#6B4A10] text-[30px] font-semibold shadow-card disabled:opacity-0 hover:-translate-y-0.5 transition">
            {t.ch}
          </button>
        ))}
      </div>
    </div>
  );
}

function TrainOrder({ q, onAnswer, locked }) {
  const [slots, setSlots] = useState(() => q.words.map(() => null));
  const used = new Set(slots.filter((s) => s != null));
  const full = slots.every((s) => s != null);
  useEffect(() => {
    if (full && !locked) onAnswer(slots.map((i) => q.words[i]).join(' ') === q.target);
  }, [full]); // eslint-disable-line
  const add = (i) => { if (locked) return; setSlots((s) => { const n = [...s]; const k = n.indexOf(null); if (k >= 0) n[k] = i; return n; }); };
  const remove = (k) => { if (!locked) setSlots((s) => s.map((x, j) => (j === k ? null : x))); };
  const tones = ['#F2A97E', '#9FD3C4', '#F4CB72', '#AFC6EA', '#D3BFEA', '#F3B5B5'];
  return (
    <div className="flex flex-col items-center gap-7 w-full">
      <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
        {q.words.map((w, i) => (
          <button key={i} disabled={used.has(i)} onClick={() => add(i)}
            className="reading-word h-[54px] px-5 rounded-xl bg-white text-navy text-[22px] font-semibold shadow-lift disabled:opacity-0 hover:-translate-y-0.5 transition">
            {w}
          </button>
        ))}
      </div>
      <div className="w-full overflow-x-auto">
        <div className="relative flex items-end justify-center gap-1.5 min-w-max mx-auto px-2 pb-3">
          <span className="absolute left-0 right-0 bottom-0 h-[14px] rounded-sm" style={{ background: 'repeating-linear-gradient(90deg,#8A6542 0 18px,transparent 18px 34px), linear-gradient(#6B7380 0 0) 0 3px/100% 3px no-repeat, linear-gradient(#6B7380 0 0) 0 9px/100% 3px no-repeat' }} />
          {slots.map((s, k) => (
            <button key={k} onClick={() => s != null && remove(k)} className="relative flex flex-col items-center">
              <span className="reading-word grid place-items-center min-w-[92px] h-[62px] px-3 rounded-t-xl rounded-b-md text-[21px] font-semibold text-navy border-[3px] border-black/10"
                style={{ background: s != null ? tones[k % tones.length] : 'rgba(255,255,255,0.55)' }}>
                {s != null ? q.words[s] : ''}
              </span>
              <span className="flex gap-6 -mt-1.5"><span className="w-5 h-5 rounded-full bg-[#2E3640] border-4 border-[#5E6874]" /><span className="w-5 h-5 rounded-full bg-[#2E3640] border-4 border-[#5E6874]" /></span>
            </button>
          ))}
          {/* engine */}
          <div className="relative flex flex-col items-center ml-1">
            <div className="relative w-[96px] h-[78px] rounded-t-2xl rounded-br-[34px] rounded-bl-md bg-coral border-[3px] border-black/10">
              <span className="absolute -top-6 left-3 w-6 h-8 rounded-t-md bg-[#3B4450]" />
              <span className="absolute top-3 right-3 w-8 h-7 rounded-md bg-[#CDE9F6]" />
            </div>
            <span className="flex gap-6 -mt-1.5"><span className="w-6 h-6 rounded-full bg-[#2E3640] border-4 border-[#5E6874]" /><span className="w-6 h-6 rounded-full bg-[#2E3640] border-4 border-[#5E6874]" /></span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReadAlongTask({ q, mode, onAnswer, locked }) {
  const [state, setState] = useState('idle');
  const [result, setResult] = useState(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const ctrl = useRef(null);
  const t0 = useRef(performance.now());
  useEffect(() => () => ctrl.current?.cancel?.(), []);

  const judge = (text, seconds) => {
    const r = analyze(q.target, text);
    const wpm = seconds ? Math.round(r.correct / (seconds / 60)) : null;
    setResult({ ...r, wpm });
    setState('done');
    onAnswer(r.score >= 0.8);
  };
  const tokens = useMemo(() => {
    if (!result) return q.target.split(' ').map((w) => ({ w, t: null }));
    const exp = result.tokens.filter((t) => t.expected);
    return q.target.split(' ').map((w, i) => ({ w, t: exp[i]?.type || null }));
  }, [result, q.target]);

  return (
    <div className="card p-6 sm:p-8 max-w-[600px] w-full flex flex-col items-center">
      <p className="reading-word text-center text-[30px] sm:text-[36px] leading-snug font-semibold">
        {tokens.map(({ w, t }, i) => (
          <span key={i} className={`rounded-md px-0.5 ${t === 'correct' ? 'bg-[#DDF3EE] text-teal-700' : t ? 'bg-sun-50 text-[#A3620F] underline decoration-wavy decoration-2' : 'text-navy'}`}>{w}{i === tokens.length - 1 ? '.' : ''}{i < tokens.length - 1 ? ' ' : ''}</span>
        ))}
      </p>
      {result?.wpm != null && <p className="mt-3 text-[14px] font-bold text-ink-soft">{result.correct} of {result.total} words · {result.wpm} words per minute</p>}
      <div className="mt-6">
        {mode === 'typed' ? (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!locked && state !== 'done') judge(typed, (performance.now() - t0.current) / 1000); }}>
            <input className="field h-12 w-[240px] sm:w-[320px]" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Grown-up: type what was read" autoFocus />
            <button className="btn-teal h-12">Check</button>
          </form>
        ) : (
          <button disabled={locked || state === 'done' || state === 'working'}
            onClick={() => {
              if (state === 'listening') { setState('working'); ctrl.current?.stop(); return; }
              setState('listening'); setError(''); stopSpeaking();
              ctrl.current = listen(mode, 'sentence', (r) => {
                // Nothing heard: let the child try again instead of marking it wrong
                if (!r.transcript) { setState('nothing'); return; }
                judge(r.transcript, r.seconds);
              }, (msg) => { setError(msg); setState('idle'); }, setLevel);
            }}
            className="relative grid place-items-center w-[74px] h-[74px] rounded-full bg-coral text-white shadow-lift disabled:opacity-60">
            {state === 'listening' && <span className="absolute rounded-full bg-coral/25 transition-all duration-75" style={{ inset: -4 - level * 26 }} />}
            {state === 'listening' && <span className="absolute inset-0 rounded-full bg-coral animate-pulsering" />}
            <Icon name="mic" size={30} strokeWidth={2.2} className="relative" />
          </button>
        )}
      </div>
      {mode !== 'typed' && <p className="mt-2 text-[13.5px] font-bold text-ink-soft">{state === 'listening' ? 'Listening… tap again when you finish' : state === 'working' ? 'Checking…' : state === 'nothing' ? 'I couldn’t hear you. Tap the mic and read again' : state === 'done' ? '' : 'Tap the mic and read'}</p>}
      {error && <p role="alert" className="mt-2 text-[13px] font-bold text-coral text-center max-w-[360px]">{error}</p>}
    </div>
  );
}
