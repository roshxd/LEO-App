// Backgrounds for the practice games (drawn in SVG, scale to any screen)

function Cloud({ x, y, s = 1, className = '' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className={className}>
      <ellipse cx="0" cy="12" rx="56" ry="20" fill="#fff" />
      <circle cx="-18" cy="2" r="22" fill="#fff" />
      <circle cx="16" cy="-4" r="28" fill="#fff" />
    </g>
  );
}

function House({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="40" width="120" height="86" fill="#F6E3C3" />
      <path d="M-14 46 60 -6 134 46z" fill="#CF5B43" />
      <rect x="48" y="78" width="26" height="48" fill="#7B5434" rx="2" />
      <rect x="14" y="62" width="24" height="22" fill="#BFE1F1" stroke="#E7CFA6" strokeWidth="4" />
      <rect x="86" y="62" width="24" height="22" fill="#BFE1F1" stroke="#E7CFA6" strokeWidth="4" />
    </g>
  );
}

function Acacia({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-4 0 L-2 -70 L-30 -96 M-2 -70 L24 -100" stroke="#6E5233" strokeWidth="9" fill="none" strokeLinecap="round" />
      <ellipse cx="-34" cy="-104" rx="54" ry="14" fill="#6E8B3D" />
      <ellipse cx="26" cy="-110" rx="46" ry="13" fill="#7C9A45" />
    </g>
  );
}

export function Scene({ kind }) {
  const base = 'absolute inset-0 w-full h-full';
  if (kind === 'meadow' || kind === 'rail') {
    return (
      <svg className={base} viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#84C9EA" /><stop offset="1" stopColor="#C7E8F6" /></linearGradient>
          <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8DCB72" /><stop offset="1" stopColor="#6DB35C" /></linearGradient>
        </defs>
        <rect width="1200" height="700" fill="url(#sky)" />
        <g className="animate-drift"><Cloud x={210} y={110} /><Cloud x={700} y={90} s={0.85} /><Cloud x={1040} y={160} s={0.7} /></g>
        <ellipse cx="160" cy="470" rx="420" ry="80" fill="#7BB463" />
        <ellipse cx="1080" cy="452" rx="360" ry="70" fill="#73AD5C" />
        <rect y="440" width="1200" height="260" fill="url(#grass)" />
        {kind === 'meadow' && <House x={960} y={318} />}

      </svg>
    );
  }
  if (kind === 'savanna') {
    return (
      <svg className={base} viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="ssky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7C98B" /><stop offset="1" stopColor="#FBE6C4" /></linearGradient></defs>
        <rect width="1200" height="700" fill="url(#ssky)" />
        <circle cx="930" cy="170" r="70" fill="#FCE3A3" />
        <ellipse cx="300" cy="470" rx="520" ry="70" fill="#E3B866" />
        <rect y="450" width="1200" height="250" fill="#E9C46F" />
        <Acacia x={160} y={470} s={1.1} /><Acacia x={1040} y={460} s={0.9} />
      </svg>
    );
  }
  if (kind === 'workshop') {
    return (
      <svg className={base} viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="1200" height="700" fill="#FBEADC" />
        <rect y="520" width="1200" height="180" fill="#E9C8A6" />
        <rect x="70" y="150" width="300" height="14" rx="4" fill="#C89A6B" /><rect x="830" y="150" width="300" height="14" rx="4" fill="#C89A6B" />
        {[['#F2A97E', 96], ['#9FD3C4', 162], ['#F4CB72', 228], ['#AFC6EA', 294]].map(([c, x], i) => <rect key={i} x={x} y={100} width="50" height="50" rx="8" fill={c} />)}
        {[['#AFC6EA', 856], ['#F4CB72', 922], ['#F2A97E', 988], ['#9FD3C4', 1054]].map(([c, x], i) => <rect key={i} x={x} y={100} width="50" height="50" rx="8" fill={c} />)}
      </svg>
    );
  }
  // library
  return (
    <svg className={base} viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="1200" height="700" fill="#EEE8F8" />
      <rect y="540" width="1200" height="160" fill="#D9CDEE" />
      {[60, 900].map((x) => (
        <g key={x}>
          <rect x={x} y="120" width="240" height="380" rx="10" fill="#B99A78" />
          {[150, 270, 390].map((y) => (
            <g key={y}>{Array.from({ length: 8 }).map((_, i) => <rect key={i} x={x + 16 + i * 27} y={y} width="21" height="90" rx="3" fill={['#E07A5F', '#F2CC8F', '#81B29A', '#3D5A80', '#9C89B8', '#F4A261', '#7FB7BE', '#E5989B'][i]} />)}</g>
          ))}
        </g>
      ))}
    </svg>
  );
}
