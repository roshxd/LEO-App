// All assessment sessions, newest first
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Avatar, PageHeader } from '../components/AppShell.jsx';
import { TierPill } from '../components/charts.jsx';
import { useApp, useData } from '../lib/context.jsx';
import { store } from '../lib/store.js';
import { fmtDate } from '../lib/format.js';

export default function Assessments() {
  const navigate = useNavigate();
  const { user } = useApp();
  const { data: rows = [], loading } = useData(async () => {
    const out = [];
    for (const c of await store.listChildren()) {
      for (const s of await store.listSessions(c.id)) out.push({ child: c, s });
    }
    return out.sort((a, b) => (b.s.completedAt || b.s.startedAt).localeCompare(a.s.completedAt || a.s.startedAt));
  }, [user?.uid]);

  return (
    <div className="max-w-[1180px]">
      <PageHeader title="Assessments" subtitle="Every session is saved as it happens. Open a result or resume an unfinished session."
        actions={<button onClick={() => navigate('/children')} className="btn-teal h-10"><Icon name="play" size={14} /> New assessment</button>} />
      {!loading && rows.length === 0 && (
        <div className="card p-8 text-center text-ink-soft">No sessions yet. Choose a child and start the first assessment.</div>
      )}
      {rows.length > 0 && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead className="bg-canvas text-left text-ink-soft">
                <tr>{['Child', 'Date', 'Risk indicator', 'Reading speed', 'Weakest skill', 'Status', ''].map((h) => <th key={h} className="px-5 py-3 font-bold whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map(({ child, s }) => {
                  const r = s.result;
                  const weakest = r ? Object.entries(r.domainScores).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1])[0] : null;
                  return (
                    <tr key={s.id} className="border-t border-line">
                      <td className="px-5 py-3"><div className="flex items-center gap-2.5"><Avatar child={child} size={32} /><span className="font-extrabold text-navy">{child.name}</span></div></td>
                      <td className="px-5 py-3 whitespace-nowrap">{fmtDate(s.completedAt || s.startedAt)}</td>
                      <td className="px-5 py-3">{r ? <div className="flex items-center gap-2"><b className="text-navy text-[16px]">{r.dri}</b><TierPill tier={r.tier} /></div> : '–'}</td>
                      <td className="px-5 py-3 whitespace-nowrap">{r?.readingWpm != null ? `${r.readingWpm} WPM` : '–'}</td>
                      <td className="px-5 py-3 capitalize whitespace-nowrap">{weakest ? `${weakest[0]} (${weakest[1]}%)` : '–'}</td>
                      <td className="px-5 py-3">
                        {s.status === 'complete' ? <span className="chip bg-teal-50 text-teal-700">Complete</span>
                          : <span className="chip bg-sun-50 text-[#A3620F]">{s.responses.length} of 24 done</span>}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {s.status === 'complete'
                          ? <button onClick={() => navigate(`/results/${s.id}`)} className="btn-soft">View result</button>
                          : <button onClick={() => navigate(`/assessment?child=${child.id}&resume=${s.id}`)} className="btn-soft">Resume</button>}
                        <button aria-label="Delete session" onClick={async () => { if (window.confirm('Delete this session?')) await store.deleteSession(child.id, s.id); }}
                          className="ml-1.5 inline-grid place-items-center w-9 h-9 rounded-lg text-ink-faint hover:text-coral hover:bg-coral-50 align-middle"><Icon name="trash" size={16} /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
