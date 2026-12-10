import { TIER_STYLE } from '../lib/format.js';

// Dyslexia Risk Indicator gauge with the four tier zones (Report 4.2.8)
const ZONES = [
  { from: 0, to: 25, color: '#9ED5C1' },
  { from: 25, to: 50, color: '#F4CB72' },
  { from: 50, to: 75, color: '#F1A47D' },
  { from: 75, to: 100, color: '#E0705C' },
];

const polar = (cx, cy, r, v) => {
  const a = Math.PI - (v / 100) * Math.PI;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
};

function arc(cx, cy, r, from, to) {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`;
}

export function Gauge({ value, size = 260 }) {
  const cx = 130, cy = 128, r = 92;
  const [nx, ny] = polar(cx, cy, r - 30, value);
  return (
    <svg viewBox="0 0 260 150" width={size} height={size * (150 / 260)} role="img" aria-label={`Risk indicator ${value} out of 100`}>
      {ZONES.map((z) => (
        <path key={z.from} d={arc(cx, cy, r, z.from + (z.from ? 0.6 : 0), z.to - (z.to < 100 ? 0.6 : 0))}
          stroke={z.color} strokeWidth="22" fill="none" strokeLinecap={z.from === 0 || z.to === 100 ? 'round' : 'butt'} />
      ))}
      {[0, 25, 50, 75, 100].map((t) => {
        const [x, y] = polar(cx, cy, r + 24, t);
        return <text key={t} x={x} y={y + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#6B7A8E">{t}</text>;
      })}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#1D3A5C" strokeWidth="5" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="8" fill="#1D3A5C" />
    </svg>
  );
}

export function TierPill({ tier, className = '' }) {
  const s = TIER_STYLE[tier] || TIER_STYLE.Low;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 h-7 text-[13px] font-extrabold ${s.bg} ${s.text} ${className}`}>
      <span className={`w-2 h-2 rounded-full ${s.dot}`} /> {tier}
    </span>
  );
}

// Horizontal bars with the expected score marker (Skill Breakdown Chart)
export function SkillBars({ rows, expected }) {
  return (
    <div className="space-y-3.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[minmax(110px,150px)_1fr_52px] items-center gap-3">
          <span className="text-[14px] font-bold text-ink truncate">{r.label}</span>
          <div className="relative h-[13px] rounded-sm bg-[#E7EDF4]">
            <div className="absolute inset-y-0 left-0 rounded-sm bg-navy" style={{ width: `${r.value ?? 0}%` }} />
            <div className="absolute -top-1.5 -bottom-1.5 w-[2.5px] rounded bg-ink" style={{ left: `calc(${expected}% - 1px)` }} title={`Expected ${expected}%`} />
          </div>
          <span className="text-[14px] font-extrabold text-navy text-right">{r.value == null ? '–' : `${r.value}%`}</span>
        </div>
      ))}
    </div>
  );
}

export function HBar({ value, max, color = '#1D3A5C' }) {
  return (
    <div className="h-[11px] rounded-sm bg-[#E7EDF4]">
      <div className="h-full rounded-sm" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} />
    </div>
  );
}
