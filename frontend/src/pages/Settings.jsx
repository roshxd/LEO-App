// Settings: account, speech input, backend status, privacy (DPDP Act 2023)
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { PageHeader } from '../components/AppShell.jsx';
import { useApp } from '../lib/context.jsx';
import { store, MODE, isDemoAvailable } from '../lib/store.js';
import { getSettings, setSettings } from '../lib/settings.js';
import { API_URL, health } from '../lib/api.js';
import { browserSpeechSupported, listen, recorderSupported, resolveSpeechMode, say } from '../lib/speech.js';
import { fmtDate } from '../lib/format.js';
import { ITEMS } from '../engine/sessionBuilder.js';

const SPEECH = [
  { id: 'auto', title: 'Automatic', text: 'Use the LEO server when it is running, otherwise the browser.' },
  { id: 'server', title: 'LEO server', text: 'Records audio and sends it to the Flask backend (Google Web Speech, en-IN).' },
  { id: 'browser', title: 'Browser', text: 'Uses the browser’s own speech recognition. Works in Chrome and Edge.' },
  { id: 'typed', title: 'Typed answers', text: 'A parent types what the child read. Useful for testing and demos.' },
];

function Section({ title, icon, children }) {
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-[16px] font-extrabold mb-4"><Icon name={icon} size={18} className="text-teal-700" /> {title}</h2>
      {children}
    </section>
  );
}

// Records one phrase with the current speech mode and shows what LEO heard
function MicTest({ mode }) {
  const [state, setState] = useState('idle');
  const [level, setLevel] = useState(0);
  const [out, setOut] = useState(null);
  const ctrl = useRef(null);
  useEffect(() => () => ctrl.current?.cancel?.(), []);
  if (mode === 'typed') return <p className="text-[12.5px] text-ink-soft mt-3">Typed answers mode does not use the microphone.</p>;
  const run = () => {
    if (state === 'listening') { ctrl.current?.stop(); setState('working'); return; }
    setOut(null); setState('listening');
    ctrl.current = listen(mode, 'sentence',
      (r) => { setState('idle'); setOut(r.transcript ? { ok: true, text: `Heard: “${r.transcript}” · confidence ${r.confidence.toFixed(2)} · ${r.seconds.toFixed(1)} s` } : { ok: false, text: r.heard ? 'Your voice reached the mic, but no words were recognised. Speak a little louder and closer.' : 'Nothing was heard. Check the microphone is plugged in and not muted.' }); },
      (msg) => { setState('idle'); setOut({ ok: false, text: msg }); }, setLevel);
  };
  return (
    <div className="mt-4 rounded-xl bg-canvas p-3.5">
      <div className="flex items-center gap-3">
        <button onClick={run} disabled={state === 'working'} className="btn-navy h-10 shrink-0"><Icon name="mic" size={16} /> {state === 'listening' ? 'Stop' : state === 'working' ? 'Checking…' : 'Test microphone'}</button>
        <div className="flex-1 h-2.5 rounded-full bg-[#DCE5EE] overflow-hidden"><div className="h-full bg-teal transition-[width] duration-75" style={{ width: `${Math.min(100, level * 160)}%` }} /></div>
      </div>
      <p className={`text-[13px] mt-2.5 font-bold ${out ? (out.ok ? 'text-teal-700' : 'text-coral') : 'text-ink-soft'}`}>
        {out ? out.text : state === 'listening' ? 'Say “The dog ran to the park”. The bar should move as you speak.' : 'Say a short sentence to check what LEO hears.'}
      </p>
    </div>
  );
}

function Toggle({ on, onChange, label }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-center justify-between w-full gap-4 text-left">
      <span className="text-[14.5px] text-ink">{label}</span>
      <span className={`relative w-11 h-6 rounded-full transition ${on ? 'bg-teal' : 'bg-[#CBD5E1]'}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

export default function Settings() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [s, setS] = useState(getSettings());
  const [name, setName] = useState(user?.name || '');
  const [status, setStatus] = useState(null);
  const [active, setActive] = useState('');
  const [saved, setSaved] = useState('');

  const update = (patch) => setS(setSettings(patch));
  const refresh = async () => { setStatus(await health(true)); setActive(await resolveSpeechMode()); };
  useEffect(() => { refresh(); }, [s.speechMode]); // eslint-disable-line

  const counts = ITEMS.reduce((m, i) => ({ ...m, [i.type]: (m[i.type] || 0) + 1 }), {});

  async function download() {
    const data = await store.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `leo-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="max-w-[980px]">
      <PageHeader title="Settings" subtitle="Account, speech input and privacy." />
      <div className="grid lg:grid-cols-2 gap-4">
        <Section title="Parent account" icon="users">
          <label className="label" htmlFor="pname">Name</label>
          <div className="flex gap-2">
            <input id="pname" className="field" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn-navy h-11" onClick={async () => { await store.updateProfile({ name: name.trim() }); setSaved('Saved'); setTimeout(() => setSaved(''), 1500); }}>{saved || 'Save'}</button>
          </div>
          <dl className="mt-4 space-y-2 text-[14px]">
            <div className="flex justify-between"><dt className="text-ink-soft">Email</dt><dd className="font-bold text-navy">{user?.email}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-soft">Consent given</dt><dd className="font-bold text-navy">{user?.consentAt ? fmtDate(user.consentAt) : 'Not recorded'}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-soft">Data storage</dt><dd className="font-bold text-navy">{MODE === 'firebase' ? 'Firebase (Cloud Firestore)' : 'This browser (local mode)'}</dd></div>
          </dl>
        </Section>

        <Section title="Speech input" icon="mic">
          <div className="space-y-2">
            {SPEECH.map((o) => (
              <label key={o.id} className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer ${s.speechMode === o.id ? 'border-teal bg-teal-50/60' : 'border-line'}`}>
                <input type="radio" name="speech" className="mt-1 accent-teal" checked={s.speechMode === o.id} onChange={() => update({ speechMode: o.id })} />
                <span><span className="block text-[14.5px] font-extrabold text-navy">{o.title}</span><span className="block text-[12.5px] text-ink-soft leading-snug">{o.text}</span></span>
              </label>
            ))}
          </div>
          <p className="text-[12.5px] text-ink-soft mt-3">
            In use now: <b className="text-navy">{active === 'server' ? 'LEO server' : active === 'browser' ? 'Browser' : 'Typed answers'}</b>
            {!browserSpeechSupported && ' · This browser has no built-in speech recognition'}
            {!recorderSupported && ' · Audio recording is not supported here'}
          </p>
          <MicTest mode={active} />
        </Section>

        <Section title="LEO server" icon="server">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[14px]">
              <div className="font-bold text-navy break-all">{API_URL || 'Not connected (set VITE_API_URL to connect)'}</div>
              <div className={`mt-0.5 font-bold ${status?.ok ? 'text-teal-700' : 'text-ink-soft'}`}>
                {status == null ? 'Checking…' : status.ok ? `Online · ${status.items} items · FFmpeg ${status.ffmpeg ? 'found' : 'missing'} · auth ${status.auth}` : `Offline. ${status.reason}. Scoring runs in the browser.`}
              </div>
            </div>
            <button onClick={refresh} className="btn-ghost h-9 shrink-0"><Icon name="refresh" size={15} /> Check</button>
          </div>
          <div className="mt-4"><Toggle on={s.useServer} onChange={(v) => update({ useServer: v })} label="Score sessions on the server when it is online" /></div>
        </Section>

        <Section title="Child view" icon="speaker">
          <Toggle on={s.audioInstructions} onChange={(v) => update({ audioInstructions: v })} label="Spoken instructions for children who cannot read yet" />
          <div className="mt-4 flex items-center gap-3">
            <label className="text-[14px] text-ink shrink-0" htmlFor="rate">Voice speed</label>
            <input id="rate" type="range" min="0.6" max="1.1" step="0.05" value={s.voiceRate} onChange={(e) => update({ voiceRate: Number(e.target.value) })} className="flex-1 accent-teal" />
            <button onClick={() => say('Find the letter d', { force: true })} className="btn-soft">Test</button>
          </div>
        </Section>

        <Section title="Privacy and your data" icon="shield">
          <p className="text-[13.5px] text-ink-soft leading-snug">
            Each child’s data is visible only to this parent account. Audio is used only to get a transcript and is never stored. Only the transcript and its confidence are kept, as required for parental consent under the Digital Personal Data Protection Act, 2023.
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <button onClick={download} className="btn-ghost h-10"><Icon name="download" size={16} /> Download my data</button>
            <button onClick={async () => {
              if (!window.confirm('Delete this parent account, all child profiles and all results? This cannot be undone.')) return;
              await store.deleteAccount(); navigate('/signin');
            }} className="btn h-10 px-4 bg-coral-50 text-coral hover:bg-[#F8D5CC]"><Icon name="trash" size={16} /> Delete account and data</button>
          </div>
          {isDemoAvailable && user?.email === 'priya.parent@gmail.com' && (
            <button onClick={async () => { await store.resetDemo(); navigate('/signin'); }} className="mt-3 text-[13px] font-bold text-teal-700 hover:underline">Reset the demo account to its original data</button>
          )}
        </Section>

        <Section title="Item bank" icon="book">
          <p className="text-[13.5px] text-ink-soft">{ITEMS.length} items tagged by activity, difficulty band and age group. Items used in a child’s last two sessions are not repeated.</p>
          <div className="grid grid-cols-5 gap-2 mt-3 text-center">
            {[['letter', 'Letters'], ['word', 'Words'], ['spelling', 'Spelling'], ['sentence', 'Sentences'], ['ordering', 'Ordering']].map(([k, l]) => (
              <div key={k} className="stat-tile px-1"><div className="text-[18px] font-extrabold text-navy">{counts[k]}</div><div className="text-[11.5px] text-ink-soft">{l}</div></div>
            ))}
          </div>
          <p className="text-[12px] text-ink-faint mt-3">LEO is a screening and learning support tool. It does not replace assessment by a qualified professional.</p>
        </Section>
      </div>
    </div>
  );
}
