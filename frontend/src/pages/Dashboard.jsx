// Parent progress dashboard (Report Sections 4.2.8 and 7.8)
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CartesianGrid, LabelList, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Icon from '../components/Icons.jsx';
import Lion from '../components/Lion.jsx';
import { Avatar, PageHeader } from '../components/AppShell.jsx';
import { HBar } from '../components/charts.jsx';
import { useChildren, useData } from '../lib/context.jsx';
import { store } from '../lib/store.js';
import { fmtDate, fmtShort, plural, TIER_STYLE } from '../lib/format.js';
import { ERROR_LABELS } from '../engine/analysis.js';
import { BADGES } from '../engine/recommend.js';
import { DOMAIN_LABELS } from '../engine/scoring.js';

const BAND_FILLS = [
  { y1: 0, y2: 25, fill: '#E3F3EA', label: 'Low 0-24' },
  { y1: 25, y2: 50, fill: '#FFF4D9', label: 'Mild 25-49' },
  { y1: 50, y2: 75, fill: '#FDEADF', label: 'Moderate 50-74' },
  { y1: 75, y2: 100, fill: '#FBE1DC', label: 'High 75-100' },
];
const DOMAIN_COLORS = { letter: '#1F8A7A', word: '#1D3A5C', spelling: '#E07A3F', sentence: '#6C5CE7' };
const FOCUS_TEXT = {
  'letter-detective': 'Letter Detective for b, d, p, q',
  'sound-safari': 'Sound Safari for letter sounds',
  'word-builder': 'Word Builder for spelling',
  'sentence-train': 'Sentence Train for word order',
  'read-along': 'Read Along for reading speed',
};

function StatCard({ label, value, sub, subTone = 'text-ink-soft' }) {
  return (
    <div className="card p-4">
      <div className="text-[13.5px] font-bold text-ink-soft">{label}</div>
      <div className="text-[25px] font-extrabold text-navy leading-tight mt-1.5">{value}</div>
      <div className={`text-[12.5px] font-bold mt-1 ${subTone}`}>{sub}</div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { children, child, setChildId, loading } = useChildren();
  const [view, setView] = useState('dri');
  const { data } = useData(async () => {
    if (!child) return null;
    const [sessions, rounds] = await Promise.all([store.listSessions(child.id), store.listRounds(child.id)]);
    return { sessions: sessions.filter((s) => s.status === 'complete' && s.result), rounds };
  }, [child?.id]);

  if (loading) return null;
  if (!child) {
    return (
      <div className="card p-8 max-w-[560px] flex flex-col items-center text-center mx-auto mt-8">
        <Lion size={110} />
        <h1 className="text-[22px] font-extrabold mt-4">Welcome to LEO</h1>
        <p className="text-ink-soft mt-1.5">Add your child’s profile to start the first reading session.</p>
        <button onClick={() => navigate('/children')} className="btn-teal mt-5"><Icon name="plus" size={18} /> Add a child</button>
      </div>
    );
  }

  const sessions = data?.sessions || [];
  const rounds = data?.rounds || [];
  const latest = sessions[sessions.length - 1];
  const first = sessions[0];
  const p = child.progress || {};
  const since = Date.now() - 21 * 86400000;
  const recentRounds = rounds.filter((r) => new Date(r.at).getTime() >= since);

  const switcher = children.length > 1 && (
    <select value={child.id} onChange={(e) => setChildId(e.target.value)} className="field h-10 w-auto pr-8 font-bold" aria-label="Choose child">
      {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );

  const header = (
    <PageHeader
      avatar={<Avatar child={child} size={46} />}
      title={`${child.name}’s progress`}
      subtitle={`${child.age} years · ${child.className} · ${plural(sessions.length, 'assessment session')}${latest ? ` · Last session ${fmtDate(latest.completedAt)}` : ''}`}
      actions={<>{switcher}<button onClick={() => navigate('/children')} className="btn-teal h-10"><Icon name="play" size={14} /> New assessment</button></>}
    />
  );

  if (!latest) {
    return (
      <div className="max-w-[1180px]">
        {header}
        <div className="card p-8 flex flex-col sm:flex-row items-center gap-6">
          <Lion size={120} />
          <div>
            <h2 className="text-[20px] font-extrabold">No sessions yet</h2>
            <p className="text-ink-soft mt-1">Start {child.name}’s first assessment. It takes about 15 minutes and works best in a quiet room.</p>
            <button onClick={() => navigate('/children')} className="btn-teal mt-4"><Icon name="play" size={14} /> Start first assessment</button>
          </div>
        </div>
      </div>
    );
  }

  const r = latest.result;
  const change = first && first !== latest ? r.dri - first.result.dri : null;
  const wpmChange = first && first !== latest && first.result.readingWpm != null ? first.result.readingWpm : null;
  const chartData = sessions.map((s) => ({
    date: fmtShort(s.completedAt), dri: s.result.dri,
    letter: s.result.domainScores.letter, word: s.result.domainScores.word,
    spelling: s.result.domainScores.spelling, sentence: s.result.domainScores.sentence,
  }));
  const errorRows = Object.entries(r.errorCounts || {}).sort((a, b) => b[1] - a[1]);
  const maxErr = Math.max(1, ...errorRows.map(([, v]) => v));
  const focus = r.recommendations.slice(0, 2);

  return (
    <div className="max-w-[1180px]">
      {header}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Latest risk indicator" value={<>{r.dri} <span className="text-ink-faint">·</span> {r.tier}</>}
          sub={change == null ? 'First session' : change <= 0 ? `▼ ${Math.abs(change)} points since first session` : `▲ ${change} points since first session`}
          subTone={change == null ? 'text-ink-soft' : change <= 0 ? 'text-teal-700' : 'text-coral'} />
        <StatCard label="Games played" value={recentRounds.length} sub="Last 21 days" />
        <StatCard label="XP earned" value={(p.xp || 0).toLocaleString('en-IN')} sub={`⭐ ${p.stars || 0} stars · ${plural((p.badges || []).length, 'badge')}`} subTone="text-[#A3620F]" />
        <StatCard label="Reading speed" value={r.readingWpm != null ? `${r.readingWpm} WPM` : '–'}
          sub={wpmChange != null ? `${r.readingWpm >= wpmChange ? '▲' : '▼'} from ${wpmChange} WPM` : `Expected ${r.minWpm} WPM for age`}
          subTone={wpmChange != null && r.readingWpm >= wpmChange ? 'text-teal-700' : 'text-ink-soft'} />
      </div>

      <div className="grid lg:grid-cols-[1.45fr_1fr] gap-4 mt-4 [&>*]:min-w-0">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-[16px] font-extrabold">{view === 'dri' ? 'Dyslexia Risk Indicator over time' : 'Skill scores over time'}</h2>
            <div className="flex items-center gap-3">
              <span className="text-[12.5px] font-bold text-ink-faint">{view === 'dri' ? 'Lower is better' : 'Higher is better'}</span>
              <div className="flex rounded-lg bg-canvas p-0.5 no-print">
                {[['dri', 'Risk'], ['skills', 'Skills']].map(([k, l]) => (
                  <button key={k} onClick={() => setView(k)} className={`px-2.5 h-7 rounded-md text-[12.5px] font-bold ${view === k ? 'bg-white text-navy shadow-card' : 'text-ink-soft'}`}>{l}</button>
                ))}
              </div>
            </div>
          </div>
          <div className="h-[250px] -ml-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 18, right: 26, bottom: 0, left: 4 }}>
                {view === 'dri' && BAND_FILLS.map((b) => <ReferenceArea key={b.y1} y1={b.y1} y2={b.y2} fill={b.fill} fillOpacity={1} ifOverflow="hidden" />)}
                <CartesianGrid stroke="#E3E9F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#55657A' }} axisLine={false} tickLine={false} padding={{ left: 0, right: 0 }} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 12, fill: '#8593A6' }} axisLine={false} tickLine={false} width={40} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E3E9F0', fontSize: 13 }} />
                {view === 'dri' ? (
                  <Line type="linear" dataKey="dri" name="Risk indicator" stroke="#1D3A5C" strokeWidth={2.5} dot={{ r: 4.5, fill: '#1D3A5C' }} isAnimationActive={false}>
                    <LabelList dataKey="dri" position="top" offset={10} style={{ fontSize: 13, fontWeight: 800, fill: '#1D3A5C' }} />
                  </Line>
                ) : (
                  Object.keys(DOMAIN_COLORS).map((d) => (
                    <Line key={d} type="monotone" dataKey={d} name={DOMAIN_LABELS[d]} stroke={DOMAIN_COLORS[d]} strokeWidth={2.2} dot={{ r: 3.5 }} isAnimationActive={false} />
                  ))
                )}
                {view === 'skills' && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {view === 'dri' && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 pl-2">
              {BAND_FILLS.map((b) => (
                <span key={b.label} className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  <span className="w-3 h-3 rounded-sm border border-black/5" style={{ background: b.fill }} /> {b.label}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="card p-5">
          <h2 className="text-[16px] font-extrabold mb-4">Error patterns (latest session)</h2>
          {errorRows.length === 0 ? <p className="text-ink-soft text-[14px]">No errors in the latest session.</p> : (
            <div className="space-y-3.5">
              {errorRows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[112px_1fr_22px] items-center gap-3">
                  <span className="text-[14px] font-bold text-ink">{ERROR_LABELS[k]}</span>
                  <HBar value={v} max={maxErr} />
                  <span className="text-[14px] font-extrabold text-navy text-right">{v}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid lg:grid-cols-[1.45fr_1fr] gap-4 mt-4 [&>*]:min-w-0">
        <section className="card p-5 flex items-start gap-3.5">
          <span className="grid place-items-center w-9 h-9 rounded-full bg-coral-50 text-coral shrink-0"><Icon name="target" size={19} /></span>
          <div className="flex-1">
            <h2 className="text-[16px] font-extrabold">Focus for the week</h2>
            <p className="text-[14.5px] text-ink-soft mt-1 leading-snug">
              {focus.map((g, i) => `${FOCUS_TEXT[g.id]}${i === 0 ? ' (15 minutes a day)' : ''}`).join(' and ')}.
            </p>
            <div className="flex flex-wrap gap-2 mt-3 no-print">
              {focus.map((g) => <button key={g.id} onClick={() => navigate(`/practice/${g.id}?child=${child.id}`)} className="btn-soft"><Icon name="play" size={12} /> {g.name}</button>)}
              <button onClick={() => navigate(`/results/${latest.id}`)} className="btn-soft">Latest result</button>
            </div>
          </div>
        </section>
        <section className="card p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[16px] font-extrabold mr-1">Badges</h2>
            {(p.badges || []).length === 0 && <span className="text-[13.5px] text-ink-soft">Finish practice rounds to earn badges.</span>}
            {(p.badges || []).map((b) => (
              <span key={b} className="chip h-8 px-3 bg-sun-50 text-[#8A560C] text-[13px]">{BADGES[b]?.icon} {BADGES[b]?.name}</span>
            ))}
          </div>
          <div className="mt-4 text-[12.5px] text-ink-soft">
            Risk tier now: <b className={TIER_STYLE[r.tier].text}>{r.tier}</b>. {r.action}
          </div>
        </section>
      </div>
    </div>
  );
}
