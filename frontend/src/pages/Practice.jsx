// Practice games hub: recommended games first (Report Table 4.8)
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Avatar, PageHeader } from '../components/AppShell.jsx';
import { useChildren, useData } from '../lib/context.jsx';
import { store } from '../lib/store.js';
import { BADGES, GAMES, startingLevel } from '../engine/recommend.js';
import { GAME_STYLE } from './Result.jsx';

const BADGE_FOR = { 'letter-detective': 'letter-master', 'sound-safari': 'sound-explorer', 'word-builder': 'word-wizard', 'sentence-train': 'sentence-star', 'read-along': 'reading-rocket' };

export default function Practice() {
  const navigate = useNavigate();
  const { children, child, setChildId } = useChildren();
  const { data } = useData(async () => {
    if (!child) return null;
    const [sessions, rounds] = await Promise.all([store.listSessions(child.id), store.listRounds(child.id)]);
    const latest = sessions.filter((s) => s.result).pop();
    return { recs: latest?.result.recommendations || [], rounds };
  }, [child?.id]);

  if (!child) {
    return <div className="card p-8 max-w-[520px] text-ink-soft">Add a child profile first, then practice games appear here.</div>;
  }
  const recIds = (data?.recs || []).map((r) => r.id);
  const order = [...recIds, ...Object.keys(GAMES).filter((g) => !recIds.includes(g))];
  const p = child.progress || {};

  return (
    <div className="max-w-[1180px]">
      <PageHeader avatar={<Avatar child={child} size={46} />} title="Practice games"
        subtitle={recIds.length ? `Chosen for ${child.name} from the latest assessment. Short rounds of 10, about 3 minutes each.` : `Finish an assessment and LEO will pick the right games for ${child.name}.`}
        actions={children.length > 1 && (
          <select value={child.id} onChange={(e) => setChildId(e.target.value)} className="field h-10 w-auto font-bold" aria-label="Choose child">
            {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )} />

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {order.map((id) => {
          const g = GAMES[id];
          const st = GAME_STYLE[id];
          const rec = recIds.indexOf(id);
          const played = (data?.rounds || []).filter((r) => r.game === id);
          const best = played.reduce((m, r) => Math.max(m, r.stars), 0);
          const level = p.levels?.[id] || startingLevel(child.age);
          const perfect = p.perfect?.[id] || 0;
          const badge = BADGES[BADGE_FOR[id]];
          return (
            <article key={id} className={`card p-5 flex flex-col ${rec >= 0 ? 'ring-2 ring-teal/60 border-teal' : ''}`}>
              <div className="flex items-start gap-3.5">
                <span className={`grid place-items-center w-12 h-12 rounded-xl ${st.bg} ${st.fg}`}><Icon name={st.icon} size={23} /></span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[17px] font-extrabold">{g.name}</h2>
                    {rec >= 0 && <span className="chip bg-teal-50 text-teal-700">Recommended #{rec + 1}</span>}
                  </div>
                  <p className="text-[13.5px] text-ink-soft mt-0.5 leading-snug">{g.practises}</p>
                </div>
              </div>
              {rec >= 0 && <p className="text-[12.5px] font-bold text-teal-700 mt-3 min-h-[36px]">Why: {data.recs[rec].reason}</p>}
              <div className="grid grid-cols-3 gap-2 mt-4">
                <div className="stat-tile py-2"><div className="text-[11.5px] text-ink-soft">Level</div><div className="text-[16px] font-extrabold text-navy">{level} of 3</div></div>
                <div className="stat-tile py-2"><div className="text-[11.5px] text-ink-soft">Rounds</div><div className="text-[16px] font-extrabold text-navy">{played.length}</div></div>
                <div className="stat-tile py-2"><div className="text-[11.5px] text-ink-soft">Best</div><div className="text-[16px] font-extrabold text-sun">{best ? '★'.repeat(best) : '–'}</div></div>
              </div>
              <div className="mt-3 mb-4 text-[12.5px] text-ink-soft">
                {badge.icon} {badge.name}: {(p.badges || []).includes(BADGE_FOR[id]) ? <b className="text-teal-700">earned</b> : `${Math.min(perfect, 5)} of 5 perfect rounds`}
              </div>
              <button onClick={() => navigate(`/practice/${id}?child=${child.id}`)} className={`${rec >= 0 ? 'btn-teal' : 'btn-navy'} mt-auto h-11`}>
                <Icon name="play" size={14} /> Play
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
