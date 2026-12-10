// Result and explanation screen (Report Sections 4.2.6, 7.6 and 7.7)
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Gauge, SkillBars, TierPill } from '../components/charts.jsx';
import { useData } from '../lib/context.jsx';
import { store } from '../lib/store.js';
import { fmtDate } from '../lib/format.js';
import { DOMAIN_LABELS, DOMAINS } from '../engine/scoring.js';
import { ERROR_LABELS } from '../engine/analysis.js';
import { TYPE_LABELS } from '../lib/session.js';

const GAME_STYLE = {
  'letter-detective': { icon: 'search', bg: 'bg-[#E3F2EE]', fg: 'text-teal-700' },
  'sound-safari': { icon: 'ear', bg: 'bg-[#FBF0DA]', fg: 'text-[#A3620F]' },
  'word-builder': { icon: 'blocks', bg: 'bg-[#FCEADF]', fg: 'text-[#B44D27]' },
  'sentence-train': { icon: 'train', bg: 'bg-[#E3ECF8]', fg: 'text-navy' },
  'read-along': { icon: 'book', bg: 'bg-[#ECE6F7]', fg: 'text-[#5A47A0]' },
};
export { GAME_STYLE };

export default function Result() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [showItems, setShowItems] = useState(false);
  const { data, loading } = useData(async () => {
    const session = await store.getSession(sessionId);
    if (!session) return null;
    const child = (await store.listChildren()).find((c) => c.id === session.childId);
    return { session, child };
  }, [sessionId]);

  if (loading) return null;
  if (!data || !data.session.result) {
    return (
      <div className="card p-8 max-w-[520px]">
        <h1 className="text-[20px] font-extrabold">Result not found</h1>
        <p className="text-ink-soft mt-1">This session may still be in progress.</p>
        <button onClick={() => navigate('/assessments')} className="btn-navy mt-4">All assessments</button>
      </div>
    );
  }

  const { session, child } = data;
  const r = session.result;
  const hasConf = session.responses.some((x) => x.confidence != null);
  const errorsFound = Object.values(r.errorCounts || {}).reduce((a, b) => a + b, 0);
  const minAge = r.ageBand.split('-')[0], maxAge = r.ageBand.split('-')[1];

  return (
    <div className="max-w-[1180px]">
      <div className="print-only mb-3 text-[12px] text-ink-soft">LEO reading screening summary · for the class teacher</div>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="text-[24px] font-extrabold">Session result for {child?.name}</h1>
          <p className="text-[14px] text-ink-soft mt-0.5">
            {session.age} years · {child?.className} · {session.responses.length} items · Completed {fmtDate(session.completedAt)}
          </p>
        </div>
        <div className="flex gap-2 no-print">
          <button onClick={() => window.print()} className="btn-ghost"><Icon name="print" size={17} /> Print summary</button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[0.82fr_1.18fr] print:grid-cols-[0.82fr_1.18fr] gap-5 print:gap-3 [&>*]:min-w-0">
        {/* Gauge */}
        <section className="card p-5 flex flex-col">
          <h2 className="text-[16px] font-extrabold">Dyslexia Risk Indicator</h2>
          <div className="flex flex-col items-center mt-3">
            <Gauge value={r.dri} size={250} />
            <div className="-mt-1 text-navy"><span className="text-[42px] font-extrabold leading-none">{r.dri}</span><span className="text-[17px] font-bold text-ink-soft"> / 100</span></div>
            <TierPill tier={r.tier} className="mt-2.5" />
            <p className="text-[13.5px] text-ink-soft text-center mt-3 max-w-[300px] leading-snug">{r.action}</p>
          </div>
        </section>

        {/* Skill scores */}
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2 className="text-[16px] font-extrabold">Skill scores</h2>
            <span className="flex items-center gap-2 text-[12.5px] font-bold text-ink-soft">
              <span className="w-[2.5px] h-3.5 bg-ink rounded" /> Expected for age {minAge} to {maxAge}: {r.expected}%
            </span>
          </div>
          <SkillBars expected={r.expected} rows={DOMAINS.map((d) => ({ label: DOMAIN_LABELS[d], value: r.domainScores[d] }))} />
          <div className="grid grid-cols-3 gap-3 mt-6">
            <div className="stat-tile"><div className="text-[12.5px] text-ink-soft">Reading speed</div><div className="text-[20px] font-extrabold text-navy">{r.readingWpm != null ? <>{r.readingWpm} <span className="text-[14px]">WPM</span></> : <span className="text-[15px]">Not measured</span>}</div></div>
            <div className="stat-tile"><div className="text-[12.5px] text-ink-soft">Reversal rate</div><div className="text-[20px] font-extrabold text-navy">{Math.round(r.reversalRate * 100)}%</div></div>
            <div className="stat-tile"><div className="text-[12.5px] text-ink-soft">Errors found</div><div className="text-[20px] font-extrabold text-navy">{errorsFound}</div></div>
          </div>
        </section>

      </div>
      <div className="grid lg:grid-cols-[1.08fr_0.92fr] print:grid-cols-[1.08fr_0.92fr] gap-5 print:gap-3 mt-5 print:mt-3 [&>*]:min-w-0">
        {/* Why this result */}
        <section className="card p-5">
          <h2 className="text-[16px] font-extrabold mb-3.5">Why this result</h2>
          {r.topFactors.length === 0 ? (
            <p className="text-[14.5px] text-ink-soft">All four skills are at or above the expected level for this age.</p>
          ) : (
            <ol className="space-y-2.5">
              {r.topFactors.map((f, i) => (
                <li key={f.key} className="flex items-center gap-3">
                  <span className="grid place-items-center w-7 h-7 rounded-lg bg-coral-50 text-coral text-[13px] font-extrabold shrink-0">{i + 1}</span>
                  <span className="flex-1 text-[15px] font-extrabold text-navy" title={f.detail}>{f.text}</span>
                  <span className="text-[14px] font-extrabold text-navy whitespace-nowrap">+{f.points.toFixed(1)} pts</span>
                </li>
              ))}
            </ol>
          )}
          {r.otherFactors?.length > 0 && (
            <p className="text-[13px] text-ink-soft mt-4 leading-snug">
              Other factors: {r.otherFactors.map((f) => `${f.label} +${f.points.toFixed(1)}`).join(', ')} (total {r.dri})
            </p>
          )}
          {r.strengths?.length > 0 && (
            <p className="text-[13px] text-teal-700 font-bold mt-2 leading-snug">Strengths: {r.strengths.map((f) => f.text.toLowerCase()).join(', ')}</p>
          )}
          <p className="text-[12.5px] text-ink-faint mt-3 leading-snug">
            This is a screening indicator, not a diagnosis. For a full assessment, consult a qualified professional.
          </p>
        </section>

        {/* Recommended practice */}
        <section className="card p-5">
          <h2 className="text-[16px] font-extrabold mb-3.5">Recommended practice</h2>
          <div className="space-y-2.5">
            {r.recommendations.map((g) => {
              const st = GAME_STYLE[g.id];
              return (
                <div key={g.id} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 ${st.bg}`}>
                  <span className={`grid place-items-center w-9 h-9 rounded-lg bg-white/80 ${st.fg}`}><Icon name={st.icon} size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-extrabold text-navy">{g.name}</div>
                    <div className="text-[12.5px] text-ink-soft leading-snug">{g.skill} · {g.reason}</div>
                  </div>
                  <button onClick={() => navigate(`/practice/${g.id}?child=${child.id}`)} className="btn bg-white text-navy h-8 px-4 text-[13px] border border-line hover:bg-navy-50 no-print">Play</button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Item by item */}
      <section className="card mt-5 overflow-hidden no-print">
        <button onClick={() => setShowItems((s) => !s)} className="w-full flex items-center justify-between px-5 h-14 text-left no-print">
          <span className="text-[16px] font-extrabold text-navy">Answer by answer</span>
          <span className="flex items-center gap-2 text-[13px] font-bold text-ink-soft">
            <span className="hidden sm:inline">Scored {r.scoredBy === 'server' ? 'by the LEO server' : 'on this device'}</span>
            <Icon name="chevronDown" size={18} className={`transition ${showItems ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {showItems && (
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full text-[13.5px]">
              <thead className="bg-canvas text-ink-soft text-left">
                <tr>
                  {['#', 'Activity', 'Expected', 'Recognised / given', 'Error type', 'Score', 'Time', ...(hasConf ? ['Confidence'] : []), 'Similarity'].map((h) => (
                    <th key={h} className="px-4 py-2.5 font-bold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {session.responses.map((x, i) => (
                  <tr key={x.itemId} className="border-t border-line align-top">
                    <td className="px-4 py-2.5 text-ink-faint">{i + 1}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{TYPE_LABELS[x.type]}</td>
                    <td className="px-4 py-2.5 font-bold text-navy read">{x.expected}</td>
                    <td className="px-4 py-2.5 read">{x.observed || <span className="text-ink-faint">(nothing heard)</span>}</td>
                    <td className="px-4 py-2.5">
                      {x.errors.length === 0 ? <span className="text-teal-700 font-bold">Correct</span>
                        : [...new Set(x.errors)].map((e) => <span key={e} className="chip bg-coral-50 text-coral mr-1 mb-1 whitespace-nowrap">{ERROR_LABELS[e]}{x.errors.filter((y) => y === e).length > 1 ? ` ×${x.errors.filter((y) => y === e).length}` : ''}</span>)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-bold">{x.type === 'sentence' ? `${x.wordsCorrect}/${x.totalWords} words` : x.score ? <span className="text-teal-700">✓</span> : <span className="text-coral">✗</span>}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{x.seconds != null ? `${x.seconds.toFixed(1)} s` : '–'}</td>
                    {hasConf && <td className="px-4 py-2.5">{x.confidence != null ? x.confidence.toFixed(2) : '–'}</td>}
                    <td className="px-4 py-2.5">{x.editSimilarity != null ? x.editSimilarity.toFixed(2) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Error summary (Table 7.2) */}
      <section className="card mt-5 print:mt-3 p-5">
        <h2 className="text-[16px] font-extrabold mb-3">Error summary</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 print:grid-cols-7 gap-2.5">
          {Object.keys(ERROR_LABELS).map((k) => (
            <div key={k} className="stat-tile">
              <div className="text-[12px] text-ink-soft">{ERROR_LABELS[k]}</div>
              <div className="text-[19px] font-extrabold text-navy">{r.errorCounts?.[k] || 0}
                <span className="text-[12px] font-bold text-ink-faint ml-1">{errorsFound ? `${Math.round(((r.errorCounts?.[k] || 0) / errorsFound) * 1000) / 10}%` : ''}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
