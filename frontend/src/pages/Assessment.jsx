// Assessment session in the child view (Report Sections 4.3 and 7.3 to 7.5).
// Every response is analysed and saved as soon as it is given, so nothing is
// lost if the session is interrupted (Report 3.3 Reliability).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import Lion from '../components/Lion.jsx';
import { Bubble, LetterTask, OrderingTask, ReadAloud, SpellingTask } from '../components/activities.jsx';
import { store, uid, updateChild } from '../lib/store.js';
import { buildSession } from '../engine/sessionBuilder.js';
import { makeResponse, itemById, TYPE_LABELS } from '../lib/session.js';
import { scoreOnServerOrLocally } from '../lib/api.js';
import { chime, resolveSpeechMode, say, stopSpeaking } from '../lib/speech.js';

// Group items into screens: a spelling item followed by an ordering item share one screen.
function toScreens(items) {
  const screens = [];
  for (let i = 0; i < items.length; i++) {
    if (items[i].type === 'spelling' && items[i + 1]?.type === 'ordering') { screens.push([i, i + 1]); i++; }
    else screens.push([i]);
  }
  return screens;
}

const INSTRUCTIONS = {
  letter: 'Listen and tap the letter!',
  word: 'Tap the mic and read the word!',
  sentence: 'Tap the mic and read the sentence!',
  spelling: 'Listen and type the word',
  ordering: 'Put the words in the right order',
};

function TopBar({ label, done, total, current, stars, onPause }) {
  return (
    <header className="flex items-center gap-3 sm:gap-4 px-4 sm:px-7 pt-4 pb-3">
      <Lion size={40} className="shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] sm:text-[14px] font-extrabold text-navy truncate">{label}</span>
          <span className="text-[13px] sm:text-[14px] font-extrabold text-navy whitespace-nowrap">Item {current} of {total}</span>
        </div>
        <div className="mt-1.5 h-[9px] rounded-full bg-[#DCE5EE] overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-teal to-[#2BB3A0] transition-all duration-500" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-[18px] font-extrabold text-[#C27A12] pl-1">
        <Icon name="star" size={24} className="text-sun" /> <span className="text-[15px]">x</span>{stars}
      </div>
      <button onClick={onPause} aria-label="Pause" className="grid place-items-center w-10 h-10 rounded-xl bg-white border border-line text-navy hover:bg-canvas">
        <Icon name="pause" size={16} />
      </button>
    </header>
  );
}

export default function Assessment() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const childId = params.get('child');
  const resumeId = params.get('resume');

  const [child, setChild] = useState(null);
  const [session, setSession] = useState(null);
  const [mode, setMode] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading | intro | levelup | active | paused | scoring | finished | error
  const [screen, setScreen] = useState(0);
  const sessionRef = useRef(null);

  // Load child, build or resume the session (once, even under React StrictMode)
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return undefined;
    loaded.current = true;
    (async () => {
      const kids = await store.listChildren();
      const c = kids.find((k) => k.id === childId);
      if (!c) { setPhase('error'); return; }
      setChild(c);
      setMode(await resolveSpeechMode());
      const past = await store.listSessions(c.id);
      let s = resumeId ? past.find((p) => p.id === resumeId) : null;
      if (!s) {
        const recent = past.filter((p) => p.status === 'complete').slice(-2).flatMap((p) => p.itemIds);
        const built = buildSession(c.age, recent);
        s = {
          id: `s-${uid()}`, status: 'in_progress', startedAt: new Date().toISOString(),
          age: c.age, band: built.band, itemIds: built.items.map((i) => i.id), responses: [],
        };
        await store.saveSession(c.id, s);
      }
      sessionRef.current = s;
      setSession(s);
      setPhase('intro');
    })();
    return () => stopSpeaking();
  }, [childId, resumeId]);

  const items = useMemo(() => (session ? session.itemIds.map(itemById) : []), [session?.id]); // eslint-disable-line
  const screens = useMemo(() => toScreens(items), [items]);

  // When resuming, jump to the first unanswered screen
  useEffect(() => {
    if (!session || !screens.length) return;
    const answered = new Set(session.responses.map((r) => r.itemId));
    const first = screens.findIndex((sc) => sc.some((i) => !answered.has(items[i].id)));
    setScreen(first < 0 ? screens.length - 1 : first);
  }, [screens]); // eslint-disable-line

  const answered = new Set((session?.responses || []).map((r) => r.itemId));
  const current = screens[screen] || [];
  const currentItems = current.map((i) => items[i]);
  const total = items.length;

  useEffect(() => {
    if (phase !== 'active' || !currentItems.length) return;
    const first = currentItems[0];
    if (first.type === 'word' || first.type === 'sentence') {
      const t = setTimeout(() => say(INSTRUCTIONS[first.type]), 300);
      return () => clearTimeout(t);
    }
  }, [phase, screen]); // eslint-disable-line

  async function record(item, answer, meta) {
    const s = sessionRef.current;
    if (s.responses.some((r) => r.itemId === item.id)) return;
    const response = makeResponse(item, answer, meta);
    const next = { ...s, responses: [...s.responses, response] };
    sessionRef.current = next;
    setSession(next);
    await store.saveSession(child.id, next);

    const screenDone = current.every((i) => next.responses.some((r) => r.itemId === items[i].id));
    if (!screenDone) return;
    setTimeout(() => {
      if (screen + 1 >= screens.length) { finish(next); return; }
      const nextFirst = items[screens[screen + 1][0]];
      setScreen(screen + 1);
      if (nextFirst.level === 'intermediate' && currentItems[0].level === 'basic') setPhase('levelup');
    }, 650);
  }

  async function finish(s) {
    setPhase('scoring');
    const result = await scoreOnServerOrLocally(s.responses, s.age);
    const done = { ...s, status: 'complete', completedAt: new Date().toISOString(), result, index: s.responses.length };
    await store.saveSession(child.id, done);
    await updateChild(child.id, (c) => {
      if (!c.progress.badges.includes('first-session')) c.progress.badges.push('first-session');
      return c;
    });
    sessionRef.current = done;
    setSession(done);
    setPhase('finished');
    chime('win');
    say(`Well done ${child.name}! You finished all the activities.`);
  }

  if (phase === 'error') {
    return (
      <div className="h-full grid place-items-center p-6 text-center">
        <div><p className="text-[18px] font-extrabold text-navy">This child profile was not found.</p>
          <button onClick={() => navigate('/children')} className="btn-navy mt-4">Back to children</button></div>
      </div>
    );
  }
  if (phase === 'loading' || !session) {
    return <div className="h-full grid place-items-center"><Lion size={80} className="animate-floaty" /></div>;
  }

  const shell = 'min-h-full flex flex-col bg-gradient-to-b from-[#EEF4FB] to-[#F6F9FC]';

  if (phase === 'intro') {
    const resumed = session.responses.length > 0;
    return (
      <div className={shell}>
        <div className="flex-1 grid place-items-center px-6 py-10">
          <div className="flex flex-col items-center text-center max-w-[520px]">
            <Bubble className="mb-4">{resumed ? `Welcome back, ${child.name}!` : `Hi ${child.name}! I’m Leo.`}</Bubble>
            <Lion size={200} mood="cheer" className="animate-floaty" />
            <h1 className="mt-6 text-[28px] sm:text-[32px] font-extrabold">{resumed ? 'Let’s carry on' : 'Let’s read together'}</h1>
            <p className="mt-2 text-[16px] text-ink-soft">
              {resumed ? `${session.responses.length} of ${total} done. Only ${total - session.responses.length} more to go.`
                : 'You will tap letters, read words, spell and make sentences. Take your time. There is no rush.'}
            </p>
            <button onClick={() => { setPhase('active'); say(resumed ? 'Let’s carry on!' : 'Let’s start! Listen carefully.'); }}
              className="btn-teal h-14 px-10 text-[18px] mt-8"><Icon name="play" size={18} /> {resumed ? 'Continue' : 'Start'}</button>
            {mode === 'typed' && <p className="mt-5 text-[12.5px] text-ink-faint max-w-[360px]">Typed answer mode is on. A parent types what the child reads aloud. Change this in Settings.</p>}
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'levelup') {
    return (
      <div className={shell}>
        <div className="flex-1 grid place-items-center px-6 py-10 text-center">
          <div className="flex flex-col items-center max-w-[480px]">
            <Lion size={170} mood="cheer" />
            <h1 className="mt-6 text-[28px] font-extrabold">Great reading!</h1>
            <p className="mt-2 text-[16px] text-ink-soft">Now some spelling and sentences. Only {total - session.responses.length} more to go.</p>
            <button onClick={() => setPhase('active')} className="btn-teal h-14 px-10 text-[18px] mt-8"><Icon name="play" size={18} /> Keep going</button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'scoring' || phase === 'finished') {
    return (
      <div className={shell}>
        <div className="flex-1 grid place-items-center px-6 py-10 text-center">
          <div className="flex flex-col items-center max-w-[500px]">
            <Lion size={190} mood={phase === 'finished' ? 'cheer' : 'think'} className="animate-floaty" />
            {phase === 'scoring' ? (
              <h1 className="mt-6 text-[26px] font-extrabold">Leo is checking your answers…</h1>
            ) : (
              <>
                <h1 className="mt-6 text-[30px] font-extrabold">You did it, {child.name}!</h1>
                <div className="flex items-center gap-1 mt-3">{[0, 1, 2].map((i) => <Icon key={i} name="star" size={38} className="text-sun" />)}</div>
                <p className="mt-3 text-[16px] text-ink-soft">All {total} activities finished. Please give the device back to your parent.</p>
                <button onClick={() => navigate(`/results/${session.id}`)} className="btn-navy h-12 px-8 text-[16px] mt-7">Show my grown-up</button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Active
  const label = (() => {
    const lvl = currentItems[0].level === 'basic' ? 'Basic level' : 'Intermediate level';
    if (currentItems.length === 2) {
      const [a, b] = current;
      return `${lvl} · Spelling (item ${a + 1}) and sentence ordering (item ${b + 1})`;
    }
    return `${lvl} · ${TYPE_LABELS[currentItems[0].type]}`;
  })();
  const remaining = total - session.responses.length;
  const intermediate = currentItems[0].level === 'intermediate';

  return (
    <div className={shell}>
      <TopBar label={label} done={session.responses.length} total={total} current={current[current.length - 1] + 1}
        stars={session.responses.length} onPause={() => { stopSpeaking(); setPhase('paused'); }} />

      <div className="flex-1 flex flex-col px-4 sm:px-7 pb-5">
        {currentItems.length === 2 ? (
          <div className="flex-1 grid lg:grid-cols-2 gap-4 sm:gap-5 mt-2">
            <div className="card p-5 sm:p-6 flex flex-col items-center justify-center">
              <span className="chip bg-sun-50 text-[#A3620F]">Spelling</span>
              <h2 className="mt-2.5 mb-4 text-[19px] font-extrabold">Listen and type the word</h2>
              <SpellingTask item={currentItems[0]} compact onAnswer={(a, m) => record(currentItems[0], a, m)} />
              {answered.has(currentItems[0].id) && <p className="mt-3 text-[14px] font-extrabold text-teal-700">Got it!</p>}
            </div>
            <div className="card p-5 sm:p-6 flex flex-col items-center">
              <span className="chip bg-navy-50 text-navy">Sentence ordering</span>
              <h2 className="mt-2.5 mb-5 text-[19px] font-extrabold">Put the words in the right order</h2>
              <OrderingTask item={currentItems[1]} onAnswer={(a, m) => record(currentItems[1], a, m)} />
              <div className="mt-auto pt-6 w-full">
                <Encourage remaining={remaining} />
              </div>
            </div>
          </div>
        ) : (
          <SingleScreen item={currentItems[0]} mode={mode} onAnswer={(a, m) => record(currentItems[0], a, m)} answered={answered.has(currentItems[0].id)} />
        )}
        {intermediate && currentItems.length === 1 && <div className="max-w-[720px] w-full mx-auto mt-4"><Encourage remaining={remaining} /></div>}
      </div>

      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 bg-navy/40 backdrop-blur-sm grid place-items-center p-6">
          <div className="card p-7 w-full max-w-[380px] text-center animate-pop">
            <Lion size={90} mood="think" className="mx-auto" />
            <h2 className="mt-3 text-[22px] font-extrabold">Taking a break</h2>
            <p className="text-[14px] text-ink-soft mt-1">{session.responses.length} of {total} answers are saved.</p>
            <button onClick={() => setPhase('active')} className="btn-teal w-full h-12 mt-6"><Icon name="play" size={16} /> Resume</button>
            <button onClick={() => navigate('/children')} className="btn-ghost w-full h-11 mt-2">Save and exit</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Encourage({ remaining }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-teal-50 px-4 py-3">
      <Lion size={30} />
      <span className="text-[15px] font-extrabold text-teal-700">
        {remaining <= 0 ? 'All done!' : remaining === 1 ? 'Great work! Just one more.' : `Great work! Only ${remaining} more to go.`}
      </span>
    </div>
  );
}

function SingleScreen({ item, mode, onAnswer, answered }) {
  const reading = item.type === 'word' || item.type === 'sentence';
  return (
    <div className="flex-1 grid md:grid-cols-[0.9fr_1.1fr] items-center gap-6 lg:gap-10 max-w-[1080px] w-full mx-auto py-4">
      <div className="hidden md:flex flex-col items-center">
        <Bubble className="mb-5">{INSTRUCTIONS[item.type]}</Bubble>
        <Lion size={190} mood={answered ? 'cheer' : reading ? 'listen' : 'happy'} />
      </div>
      <div className="card p-6 sm:p-8 flex flex-col items-center min-h-[440px] lg:min-h-[calc(100vh-150px)] justify-center">
        <p className="md:hidden mb-4 text-[15px] font-extrabold text-navy">{INSTRUCTIONS[item.type]}</p>
        {item.type === 'letter' && <LetterTask item={item} onAnswer={onAnswer} />}
        {item.type === 'spelling' && <SpellingTask item={item} onAnswer={onAnswer} />}
        {item.type === 'ordering' && <OrderingTask item={item} onAnswer={onAnswer} />}
        {item.type === 'word' && (
          <>
            {item.picture ? (
              <div className="relative w-full max-w-[380px] h-[170px] grid place-items-center mb-4">
                <span className="absolute inset-x-0 bottom-3 h-[46px] rounded-full bg-gradient-to-b from-[#DCEFFA] to-[#C4E3F5]" />
                <span className="relative text-[124px] leading-none drop-shadow-sm" aria-hidden="true">{item.picture}</span>
              </div>
            ) : <div className="h-6" />}
            <div className="reading-word text-[72px] sm:text-[88px] font-bold text-navy leading-none mb-6">{item.target}</div>
            <ReadAloud item={item} kind="word" mode={mode} onAnswer={onAnswer} />
          </>
        )}
        {item.type === 'sentence' && (
          <>
            <div className="reading-word text-center text-[30px] sm:text-[38px] font-semibold text-navy leading-snug mb-8 max-w-[600px]">{item.target}.</div>
            <ReadAloud item={item} kind="sentence" mode={mode} onAnswer={onAnswer} />
          </>
        )}
      </div>
    </div>
  );
}
