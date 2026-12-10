// Child profile and session start (Report Section 7.3, Figure 7.2)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import Lion from '../components/Lion.jsx';
import { Avatar } from '../components/AppShell.jsx';
import { useApp, useChildren, useData } from '../lib/context.jsx';
import { store } from '../lib/store.js';
import { fmtDate, plural } from '../lib/format.js';
import { checkMicrophone, resolveSpeechMode } from '../lib/speech.js';

const CLASSES = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7'];
const EMPTY = { name: '', age: 8, className: 'Class 3' };

export default function Children() {
  const navigate = useNavigate();
  const { user } = useApp();
  const { children, child, setChildId, loading } = useChildren();
  const { data: sessions = {} } = useData(async () => {
    const out = {};
    for (const c of await store.listChildren()) out[c.id] = await store.listSessions(c.id);
    return out;
  }, [user?.uid]);

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (child && editingId !== 'new') {
      setForm({ name: child.name, age: child.age, className: child.className });
      setEditingId(child.id);
    }
    if (!loading && !children.length) { setEditingId('new'); setForm(EMPTY); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child?.id, loading, children.length]);

  const select = (c) => { setChildId(c.id); setEditingId(c.id); setForm({ name: c.name, age: c.age, className: c.className }); setNotice(''); };
  const addNew = () => { setEditingId('new'); setForm(EMPTY); setNotice(''); };

  async function saveProfile(e) {
    e.preventDefault();
    if (!form.name.trim()) { setNotice('Please enter the child’s name.'); return; }
    setSaving(true);
    const saved = await store.saveChild({
      ...(editingId && editingId !== 'new' ? { id: editingId } : {}),
      name: form.name.trim(), age: Number(form.age), className: form.className,
    });
    setChildId(saved.id);
    setEditingId(saved.id);
    setSaving(false);
    setNotice(editingId === 'new' ? `${saved.name}’s profile is ready.` : 'Profile saved.');
  }

  async function removeChild() {
    if (!editingId || editingId === 'new') return;
    const c = children.find((x) => x.id === editingId);
    if (!window.confirm(`Delete ${c.name}’s profile and all results? This cannot be undone.`)) return;
    await store.deleteChild(editingId);
    setChildId(null); addNew();
  }

  const selected = editingId === 'new' ? null : child;
  const childSessions = selected ? sessions[selected.id] || [] : [];
  const inProgress = childSessions.find((s) => s.status === 'in_progress');

  async function start(resume) {
    if (!selected) return;
    setStarting(true);
    const mode = await resolveSpeechMode();
    if (mode !== 'typed' && !(await checkMicrophone())) {
      setStarting(false);
      setNotice('Please allow microphone access in the browser so your child can read aloud. You can also switch to typed answers in Settings.');
      return;
    }
    if (!resume && inProgress) await store.deleteSession(selected.id, inProgress.id);
    navigate(`/assessment?child=${selected.id}${resume ? `&resume=${inProgress.id}` : ''}`);
  }

  return (
    <div className="grid xl:grid-cols-[1fr_380px] gap-6 max-w-[1180px]">
      <div className="contents xl:block min-w-0">
        <div className="min-w-0">
        <h1 className="text-[24px] font-extrabold">Choose a child</h1>
        <p className="text-[14px] text-ink-soft mt-0.5">Select a profile to start a new assessment session.</p>

        <div className="grid sm:grid-cols-2 gap-4 mt-5">
          {children.map((c) => {
            const list = (sessions[c.id] || []).filter((s) => s.status === 'complete');
            const active = selected?.id === c.id;
            return (
              <button key={c.id} onClick={() => select(c)}
                className={`relative text-left card p-4 transition hover:shadow-lift ${active ? 'border-teal ring-2 ring-teal/70' : ''}`}>
                <div className="flex items-center gap-3.5">
                  <Avatar child={c} size={46} />
                  <div className="min-w-0">
                    <div className="text-[17px] font-extrabold text-navy truncate">{c.name}</div>
                    <div className="text-[13.5px] text-ink-soft">{c.age} years · {c.className}</div>
                  </div>
                  {active && <span className="ml-auto grid place-items-center w-6 h-6 rounded-full bg-teal text-white"><Icon name="check" size={15} strokeWidth={2.6} /></span>}
                </div>
                <div className="flex flex-wrap gap-2 mt-3.5">
                  {list.length === 0 ? (
                    <><span className="chip bg-navy-50 text-navy">New profile</span><span className="chip bg-teal-50 text-teal-700">First assessment</span></>
                  ) : (
                    <><span className="chip bg-navy-50 text-navy">{plural(list.length, 'session')}</span>
                      <span className="chip bg-sun-50 text-[#A3620F]">Last: {fmtDate(list[list.length - 1].completedAt)}</span></>
                  )}
                </div>
              </button>
            );
          })}
          <button onClick={addNew}
            className={`flex items-center gap-3.5 rounded-xl2 border-2 border-dashed p-4 min-h-[112px] text-left transition ${editingId === 'new' ? 'border-teal bg-teal-50/50' : 'border-line hover:border-teal/60 bg-white/60'}`}>
            <span className="grid place-items-center w-11 h-11 rounded-full bg-teal-50 text-teal-700"><Icon name="plus" size={22} strokeWidth={2.2} /></span>
            <span className="text-[16px] font-extrabold text-navy">Add a child</span>
          </button>
        </div>
        </div>

        <form onSubmit={saveProfile} className="card p-5 xl:mt-5 order-3 xl:order-none min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-extrabold">{editingId === 'new' ? 'Add a child' : 'Add or edit profile'}</h2>
            {editingId && editingId !== 'new' && (
              <button type="button" onClick={removeChild} className="text-[13px] font-bold text-ink-faint hover:text-coral flex items-center gap-1.5">
                <Icon name="trash" size={15} /> Delete profile
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-[1.4fr_0.8fr_1fr] gap-3 mt-4">
            <div>
              <label className="label" htmlFor="cname">Child’s name</label>
              <input id="cname" className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="First name" />
            </div>
            <div>
              <label className="label" htmlFor="cage">Age</label>
              <select id="cage" className="field" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}>
                {[6, 7, 8, 9, 10, 11, 12].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="cclass">Class</label>
              <select id="cclass" className="field" value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })}>
                {CLASSES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3 mt-4">
            <button className="btn-navy h-10" disabled={saving}>{saving ? 'Saving…' : editingId === 'new' ? 'Add child' : 'Save changes'}</button>
            {notice && <span className="text-[13.5px] font-bold text-teal-700">{notice}</span>}
          </div>
        </form>
      </div>

      {/* Session start panel */}
      <aside className="order-2 xl:order-none card p-5 flex flex-col xl:sticky xl:top-7 self-start w-full xl:min-h-[calc(100vh-56px)]">
        <div className="flex items-center gap-3">
          <Lion size={54} />
          <div>
            <h2 className="text-[18px] font-extrabold leading-tight">Ready for today’s session?</h2>
            <p className="text-[13.5px] text-ink-soft">{selected ? `Assessment for ${selected.name}` : 'Add or select a child first'}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-2">
          {[
            ['Levels', 'Basic and Intermediate'],
            ['Activities', '24 items'],
            ['Item mix (L, W, S, Sn)', '6, 8, 5, 5'],
            ['Time needed', 'About 15 minutes'],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between rounded-xl bg-canvas px-3.5 h-11 text-[14px]">
              <dt className="text-ink-soft">{k}</dt><dd className="font-extrabold text-navy">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 rounded-xl bg-sun-50 px-3.5 py-3 text-[13.5px] leading-snug text-[#7A4A0C]">
          <b>Before you start:</b> sit in a quiet room, allow microphone access, and let your child answer without help.
        </div>
        <div className="mt-6 xl:mt-auto xl:pt-6 space-y-2">
          {inProgress && (
            <button onClick={() => start(true)} disabled={starting} className="btn-ghost w-full h-12">
              Resume unfinished session ({inProgress.responses.length} of 24 done)
            </button>
          )}
          <button onClick={() => start(false)} disabled={!selected || starting} className="btn-teal w-full h-12 text-[16px]">
            <Icon name="play" size={16} /> {starting ? 'Checking microphone…' : 'Start Assessment'}
          </button>
        </div>
      </aside>
    </div>
  );
}
