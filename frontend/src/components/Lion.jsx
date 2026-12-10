// LEO's lion mascot, drawn in SVG so it scales cleanly on every screen.
// mood: happy | listen | cheer | think       outfit: none | detective

function Mane({ cx = 100, cy = 100, r = 70, n = 14 }) {
  const petals = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    petals.push(<circle key={i} cx={cx + Math.cos(a) * r} cy={cy + Math.sin(a) * r} r={r * 0.36} />);
  }
  return (
    <g>
      <g fill="#D98A22">{petals}</g>
      <circle cx={cx} cy={cy} r={r} fill="#E79C2E" />
      <circle cx={cx} cy={cy} r={r * 0.86} fill="#EFAA3C" />
    </g>
  );
}

function Face({ mood }) {
  const eyes = mood === 'cheer'
    ? (<g stroke="#3A2A1E" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M70 97q8-9 16 0" /><path d="M114 97q8-9 16 0" /></g>)
    : (<g>
        <ellipse cx="78" cy="98" rx="7.5" ry="9" fill="#2E2219" />
        <ellipse cx="122" cy="98" rx="7.5" ry="9" fill="#2E2219" />
        <circle cx="80.5" cy="94.5" r="2.8" fill="#fff" />
        <circle cx="124.5" cy="94.5" r="2.8" fill="#fff" />
      </g>);
  const brows = mood === 'think'
    ? <g stroke="#B9741B" strokeWidth="4" strokeLinecap="round"><path d="M68 82l16-4" /><path d="M116 79l16 3" /></g>
    : <g stroke="#C98422" strokeWidth="3.5" strokeLinecap="round" opacity=".7"><path d="M70 82q8-5 16-1" /><path d="M114 81q8-4 16 1" /></g>;
  const mouth = mood === 'listen'
    ? <ellipse cx="100" cy="134" rx="7" ry="6" fill="#8A4B2A" />
    : mood === 'cheer'
      ? <path d="M84 128q16 18 32 0z" fill="#8A4B2A" />
      : <path d="M88 129q12 11 24 0" stroke="#7A4524" strokeWidth="4.5" fill="none" strokeLinecap="round" />;
  return (
    <g>
      {/* ears */}
      <circle cx="58" cy="58" r="15" fill="#F5C978" /><circle cx="58" cy="58" r="8" fill="#F3B6A0" />
      <circle cx="142" cy="58" r="15" fill="#F5C978" /><circle cx="142" cy="58" r="8" fill="#F3B6A0" />
      {/* head */}
      <ellipse cx="100" cy="104" rx="54" ry="51" fill="#F9D898" />
      <ellipse cx="100" cy="124" rx="27" ry="21" fill="#FCE7BF" />
      {brows}
      {eyes}
      <circle cx="64" cy="118" r="9" fill="#F4A9A0" opacity=".75" />
      <circle cx="136" cy="118" r="9" fill="#F4A9A0" opacity=".75" />
      <path d="M92 113h16q-2 9-8 10-6-1-8-10z" fill="#7A4524" />
      <path d="M100 123v4" stroke="#7A4524" strokeWidth="3.5" strokeLinecap="round" />
      {mouth}
    </g>
  );
}

export default function Lion({ size = 160, mood = 'happy', outfit = 'none', className = '', title = 'Leo the lion' }) {
  if (outfit === 'detective') {
    return (
      <svg viewBox="0 0 220 260" width={size} height={size * (260 / 220)} className={className} role="img" aria-label={title}>
        <ellipse cx="110" cy="250" rx="70" ry="8" fill="#000" opacity=".12" />
        {/* coat */}
        <path d="M52 250c0-52 22-80 58-80s58 28 58 80z" fill="#7B5434" />
        <path d="M110 172l-20 30 20 48 20-48z" fill="#E9E1D3" />
        <path d="M110 186l-9 14 9 22 9-22z" fill="#1F8A7A" />
        <path d="M64 196l26 8-16 46H58z" fill="#6A4529" />
        <path d="M156 196l-26 8 16 46h16z" fill="#6A4529" />
        <g transform="translate(10 18)"><Mane /><Face mood={mood} /></g>
        {/* hat */}
        <path d="M44 66c6-30 34-46 66-46s60 16 66 46z" fill="#6B4528" />
        <rect x="58" y="48" width="104" height="11" rx="5" fill="#3E2716" />
        <ellipse cx="110" cy="68" rx="84" ry="12" fill="#5A3A21" />
        {/* magnifier */}
        <g transform="translate(178 186) rotate(-20)">
          <rect x="-5" y="18" width="10" height="44" rx="5" fill="#3E2716" />
          <circle r="24" fill="#DDF1F6" fillOpacity=".75" stroke="#2A2F36" strokeWidth="7" />
          <path d="M-10-8q6-8 14-6" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
        <circle cx="160" cy="214" r="13" fill="#F5C978" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className={className} role="img" aria-label={title}>
      <Mane />
      <Face mood={mood} />
    </svg>
  );
}

export function LeoLogo({ size = 30, label = true, className = '' }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <Lion size={size} title="LEO" />
      {label && <span className="text-[19px] font-extrabold tracking-tight text-navy">LEO</span>}
    </div>
  );
}
