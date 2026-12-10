export const fmtDate = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', opts) : '';
export const fmtShort = (iso) => fmtDate(iso, { day: 'numeric', month: 'short' });
export const pct = (x, digits = 0) => (x == null ? '–' : `${Number(x).toFixed(digits)}%`);
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

export const TIER_STYLE = {
  Low: { bg: 'bg-tier-lowbg', text: 'text-tier-lowtx', dot: 'bg-tier-low', hex: '#5FB58C' },
  Mild: { bg: 'bg-tier-mildbg', text: 'text-tier-mildtx', dot: 'bg-tier-mild', hex: '#F0C35E' },
  Moderate: { bg: 'bg-tier-modbg', text: 'text-tier-modtx', dot: 'bg-tier-mod', hex: '#EE9A6E' },
  High: { bg: 'bg-tier-highbg', text: 'text-tier-hightx', dot: 'bg-tier-high', hex: '#DE6A57' },
};

export function lastPracticeStreak(days) {
  const set = new Set(days);
  let best = 0, run = 0;
  const sorted = [...set].sort();
  let prev = null;
  for (const d of sorted) {
    const t = new Date(d).getTime();
    run = prev != null && t - prev === 86400000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}
