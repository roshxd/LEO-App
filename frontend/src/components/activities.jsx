// Child activities (Report Sections 7.4 and 7.5). The child is never told an
// answer is wrong during the assessment: every answer gets the same friendly
// "got it" sound so the session does not feel like a test.
import { useEffect, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import { chime, listen, say, stopSpeaking } from '../lib/speech.js';
import { getSettings } from '../lib/settings.js';

/* ---------------------------------------------------------- shared bits */

export function Bubble({ children, className = '' }) {
  return (
    <div className={`relative inline-block rounded-2xl bg-white border border-line shadow-card px-4 py-2.5 text-[15.5px] font-extrabold text-navy ${className}`}>
      {children}
      <span className="absolute -bottom-[7px] left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-white border-r border-b border-line" />
    </div>
  );
}

// Sound bars that follow the real microphone level, so the child can see LEO is hearing them
function Waveform({ active, level = 0 }) {
  const bars = [0.35, 0.6, 0.85, 0.5, 1, 0.7, 0.9, 0.55, 0.8, 0.45, 0.65, 0.95, 0.5, 0.75, 0.4, 0.6];
  return (
    <div className="flex items-center justify-center gap-[3px] h-9" aria-hidden="true">
      {bars.map((h, i) => (
        <span key={i} className={`w-[4px] rounded-full bg-teal transition-[height] duration-75 ${active ? '' : 'opacity-25'}`}
          style={{ height: active ? 4 + h * Math.min(1, level * 1.6) * 30 : 4 + h * 8 }} />
      ))}
    </div>
  );
}

export function SpeakerButton({ onClick, size = 64, label = 'Tap to hear it again' }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <button onClick={onClick} aria-label={label}
        className="grid place-items-center rounded-full bg-sun text-white shadow-[0_0_0_8px_rgba(232,163,58,0.18)] hover:brightness-105 active:scale-95 transition"
        style={{ width: size, height: size }}>
        <Icon name="speaker" size={size * 0.44} strokeWidth={2.1} />
      </button>
      <span className="text-[12.5px] font-bold text-ink-soft">{label}</span>
    </div>
  );
}

/* ----------------------------------------------------- read aloud input */

// Used for word reading and sentence reading.
// Rules (Table 4.4): if the recogniser is not confident the child gets one more
// try. If nothing at all is heard, nothing is recorded and the child simply tries
// again, so a microphone problem is never counted as a reading mistake.
export function ReadAloud({ item, kind, mode, onAnswer }) {
  const [state, setState] = useState('idle'); // idle | listening | working | retry | nothing | done
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const [typeInstead, setTypeInstead] = useState(false);
  const ctrl = useRef(null);
  const lowConfTries = useRef(0);
  const misses = useRef(0);
  const typedStart = useRef(performance.now());

  useEffect(() => () => ctrl.current?.cancel?.(), []);
  useEffect(() => {
    ctrl.current?.cancel?.();
    setState('idle'); setTyped(''); setError(''); setLevel(0); setTypeInstead(false);
    lowConfTries.current = 0; misses.current = 0; typedStart.current = performance.now();
  }, [item.id]);

  const finish = (text, meta) => {
    setState('done');
    chime('ok');
    onAnswer({ text }, meta);
  };

  function start() {
    stopSpeaking();
    setError('');
    setState('listening');
    ctrl.current = listen(mode, kind, (r) => {
      setLevel(0);
      if (!r.transcript) {
        misses.current += 1;
        setState('nothing');
        say('I could not hear you. Tap the mic and read again.');
        return;
      }
      if (r.retry && lowConfTries.current < 1) {
        lowConfTries.current += 1;
        setState('retry');
        say('I did not hear that clearly. Let us try once more!');
        return;
      }
      finish(r.transcript, { seconds: r.seconds, confidence: r.confidence, source: mode, retried: lowConfTries.current > 0 });
    }, (msg) => { setLevel(0); setError(msg); setState('idle'); misses.current += 1; }, setLevel);
  }

  function toggle() {
    if (state === 'listening') { setState('working'); ctrl.current?.stop(); return; }
    if (state === 'working' || state === 'done') return;
    start();
  }

  if (mode === 'typed' || typeInstead) {
    return (
      <form className="w-full max-w-[420px] mx-auto" onSubmit={(e) => {
        e.preventDefault();
        if (state === 'done' || !typed.trim()) return;
        // Typing time is not reading time, so typed answers do not count towards reading speed
        finish(typed, { seconds: kind === 'sentence' ? null : (performance.now() - typedStart.current) / 1000, confidence: null, source: 'typed' });
      }}>
        <label className="block text-[12.5px] font-bold text-ink-soft mb-1.5 text-center">
          For the grown-up: type exactly what your child read aloud
        </label>
        <div className="flex gap-2">
          <input autoFocus className="field h-12 text-[17px]" value={typed} onChange={(e) => setTyped(e.target.value)}
            placeholder="What your child said" disabled={state === 'done'} />
          <button className="btn-teal h-12 px-5" disabled={state === 'done' || !typed.trim()}>Done</button>
        </div>
      </form>
    );
  }

  const listening = state === 'listening';
  return (
    <div className="flex flex-col items-center gap-3">
      <Waveform active={listening} level={level} />
      <button onClick={toggle} aria-label={listening ? 'Stop recording' : 'Start recording'} disabled={state === 'done' || state === 'working'}
        className="relative grid place-items-center w-[76px] h-[76px] rounded-full bg-coral text-white shadow-lift active:scale-95 transition disabled:opacity-70">
        {listening && <span className="absolute inset-0 rounded-full bg-coral animate-pulsering" />}
        {listening && <span className="absolute -inset-3 rounded-full border-[10px] border-coral/15" />}
        <Icon name={state === 'done' ? 'check' : 'mic'} size={32} strokeWidth={2.2} className="relative" />
      </button>
      <p className={`text-[14.5px] font-extrabold min-h-[22px] text-center ${listening ? 'text-coral' : state === 'retry' || state === 'nothing' ? 'text-[#A3620F]' : 'text-ink-soft'}`}>
        {state === 'idle' && 'Tap the mic and read'}
        {listening && (level > 0.08 ? 'Listening… tap again when you finish' : 'Listening… read it out loud')}
        {state === 'working' && 'Thinking…'}
        {state === 'retry' && 'Let’s try once more. Tap the mic'}
        {state === 'nothing' && 'I couldn’t hear you. Tap the mic and read again'}
        {state === 'done' && 'Got it!'}
      </p>
      {error && <p role="alert" className="text-[13px] font-bold text-coral text-center max-w-[340px] leading-snug">{error}</p>}
      {misses.current >= 2 && state !== 'done' && !listening && (
        <button onClick={() => setTypeInstead(true)} className="text-[12.5px] font-bold text-teal-700 underline">
          Mic not working? Grown-up: type the answer instead
        </button>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- letter */

export function LetterTask({ item, onAnswer }) {
  const [picked, setPicked] = useState(null);
  const t0 = useRef(performance.now());
  const audio = getSettings().audioInstructions;
  const speak = () => say(`Find the letter ${item.target}`, { force: true, rate: 0.8 });
  useEffect(() => { setPicked(null); t0.current = performance.now(); const t = setTimeout(speak, 350); return () => clearTimeout(t); }, [item.id]); // eslint-disable-line

  return (
    <div className="flex flex-col items-center gap-6">
      <SpeakerButton onClick={speak} size={68} label="Hear the letter" />
      <p className="text-[20px] font-extrabold text-navy flex items-baseline gap-2">
        Find the letter {!audio && <span className="reading-word text-coral text-[44px] leading-none">{item.target}</span>}
      </p>
      <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
        {item.options.map((l) => (
          <button key={l} disabled={!!picked}
            onClick={() => { setPicked(l); chime('ok'); onAnswer({ choice: l }, { seconds: (performance.now() - t0.current) / 1000, source: 'tap' }); }}
            className={`reading-word grid place-items-center w-[84px] h-[96px] sm:w-[100px] sm:h-[112px] rounded-2xl text-[52px] sm:text-[60px] font-semibold text-navy bg-white border-2 shadow-card transition
              ${picked === l ? 'border-teal bg-teal-50 scale-105' : 'border-line hover:border-teal/50 hover:-translate-y-0.5'}`}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- spelling */

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function SpellingTask({ item, onAnswer, compact = false }) {
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  const t0 = useRef(performance.now());
  const speak = () => say(item.target, { force: true, rate: 0.75 });
  useEffect(() => { setText(''); setDone(false); t0.current = performance.now(); const t = setTimeout(() => say(`Spell the word ${item.target}`, { force: true, rate: 0.8 }), 350); return () => clearTimeout(t); }, [item.id]); // eslint-disable-line

  const submit = () => {
    if (done || !text) return;
    setDone(true); chime('ok');
    onAnswer({ text }, { seconds: (performance.now() - t0.current) / 1000, source: 'typed' });
  };
  const press = (k) => {
    if (done) return;
    if (k === 'back') setText((t) => t.slice(0, -1));
    else if (k === 'enter') submit();
    else setText((t) => (t.length < 14 ? t + k : t));
  };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (/^[a-z]$/i.test(e.key)) press(e.key.toLowerCase());
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'Enter') press('enter');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const boxes = Math.max(item.target.length, text.length + (done ? 0 : 0));
  const key = compact ? 'w-[32px] sm:w-[40px] h-[40px] sm:h-[46px] text-[16px]' : 'w-[34px] sm:w-[44px] h-[42px] sm:h-[48px] text-[17px]';
  return (
    <div className="flex flex-col items-center">
      <SpeakerButton onClick={speak} size={compact ? 62 : 70} />
      <div className="flex gap-2 mt-6 mb-7">
        {Array.from({ length: boxes }).map((_, i) => (
          <span key={i} className={`reading-word grid place-items-center ${compact ? 'w-12 h-14 text-[28px]' : 'w-14 h-16 text-[32px]'} rounded-xl border-2 font-semibold text-navy
            ${text[i] ? 'border-teal bg-white' : i === text.length ? 'border-teal/50 bg-white' : 'border-line bg-canvas'}`}>
            {text[i] || ''}
          </span>
        ))}
      </div>
      <div className="flex flex-col items-center gap-1.5">
        {ROWS.map((row, r) => (
          <div key={row} className="flex gap-1.5">
            {[...row].map((k) => (
              <button key={k} onClick={() => press(k)} className={`${key} rounded-lg bg-canvas font-bold text-navy hover:bg-navy-50 active:scale-95`}>{k}</button>
            ))}
            {r === 1 && <button onClick={() => press('back')} aria-label="Delete" className={`${key} rounded-lg bg-canvas text-navy grid place-items-center hover:bg-navy-50`}><Icon name="backspace" size={18} /></button>}
            {r === 2 && <button onClick={() => press('enter')} aria-label="Done" disabled={!text || done} className={`${key} rounded-lg bg-teal text-white grid place-items-center disabled:opacity-40`}><Icon name="check" size={18} strokeWidth={2.4} /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- ordering */

const CARD_TONES = ['bg-[#F8E2B4] text-[#6B4A10]', 'bg-[#CFEBE4] text-[#165E52]', 'bg-[#DCE7F6] text-[#24466F]', 'bg-[#F7D9CC] text-[#7A3A22]', 'bg-[#E6DFF5] text-[#4A3A7A]', 'bg-[#F3E8C8] text-[#5F4D16]'];

export function OrderingTask({ item, onAnswer, label = 'Drag a word into the next empty box' }) {
  const [slots, setSlots] = useState(() => item.words.map(() => null));
  const [done, setDone] = useState(false);
  const t0 = useRef(performance.now());
  useEffect(() => { setSlots(item.words.map(() => null)); setDone(false); t0.current = performance.now(); }, [item.id]);

  const placed = new Set(slots.filter((s) => s != null));
  const pool = item.words.map((w, i) => ({ w, i })).filter(({ i }) => !placed.has(i));

  const place = (i, at = null) => {
    if (done) return;
    setSlots((s) => {
      const next = [...s];
      const target = at != null && next[at] == null ? at : next.findIndex((x) => x == null);
      if (target >= 0) next[target] = i;
      return next;
    });
  };
  const unplace = (slot) => { if (!done) setSlots((s) => s.map((x, k) => (k === slot ? null : x))); };
  const full = slots.every((s) => s != null);
  const submit = () => {
    if (!full || done) return;
    setDone(true); chime('ok');
    onAnswer({ order: slots.map((i) => item.words[i]) }, { seconds: (performance.now() - t0.current) / 1000, source: 'tap' });
  };

  return (
    <div className="flex flex-col items-center w-full">
      <div className="flex flex-wrap justify-center gap-2.5 rounded-2xl bg-canvas p-3 sm:p-4">
        {slots.map((s, k) => (
          <button key={k} onClick={() => s != null && unplace(k)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); place(Number(e.dataTransfer.getData('text/plain')), k); }}
            className={`reading-word min-w-[72px] h-[54px] px-4 rounded-xl text-[20px] font-semibold transition
              ${s != null ? 'bg-navy text-white shadow-card' : 'border-2 border-dashed border-[#C5D0DD] bg-white/50'}`}>
            {s != null ? item.words[s] : ''}
          </button>
        ))}
      </div>
      <p className="text-[12.5px] font-bold text-ink-faint mt-3">{label}</p>
      <div className="flex flex-wrap justify-center gap-3 mt-5 min-h-[58px]">
        {pool.map(({ w, i }) => (
          <button key={i} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))}
            onClick={() => place(i)}
            className={`reading-word min-w-[78px] h-[56px] px-5 rounded-xl text-[20px] font-semibold shadow-card hover:-translate-y-0.5 transition cursor-grab active:cursor-grabbing ${CARD_TONES[i % CARD_TONES.length]}`}>
            {w}
          </button>
        ))}
        {full && !done && (
          <button onClick={submit} className="btn-teal h-[56px] px-6 text-[16px] animate-pop"><Icon name="check" size={20} strokeWidth={2.4} /> Done</button>
        )}
      </div>
    </div>
  );
}
