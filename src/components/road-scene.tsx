const leaves = [-100, -75, -50, -25, 0, 25, 50, 75, 100, 130, -130];

function SugarPalm({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-5 0Q-1-90-3-190h7Q4-90 7 0z" fill="var(--trunk)" />
      {leaves.map((angle) => (
        <path key={angle} d="M0 0l-13-40 6 3 2-9 5 7 5-7 2 9 6-3z" fill="var(--leaf)" transform={`translate(0 -192) rotate(${angle}) scale(1.35)`} />
      ))}
      <circle cy="-192" r="15" fill="var(--leaf-core)" />
    </g>
  );
}

function Stone({ x, y, scale, label }: { x: number; y: number; scale: number; label: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="4" cy="1" rx="44" ry="7" fill="#0a4339" opacity=".25" />
      <path d="M-34 0v-66a34 34 0 0 1 68 0V0z" fill="#fff" stroke="#12312c" strokeWidth="3" />
      <path d="M-34-62v-4a34 34 0 0 1 68 0v4z" fill="#ffc62b" stroke="#12312c" strokeWidth="3" />
      <text textAnchor="middle" y="-37" fontSize="15" fontWeight="600" fill="#12312c">KM</text>
      <text textAnchor="middle" y="-11" fontSize="27" fontWeight="700" fill="#12312c">{label}</text>
    </g>
  );
}

export function RoadScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 620" preserveAspectRatio="xMaxYMax slice" className={className} aria-hidden>
      <rect width="1440" height="620" fill="var(--color-sky)" />
      <circle cx="1090" cy="210" r="74" fill="var(--sun)" />
      <path d="M0 330q130-64 250-34 120-72 270-22 110-46 220-8 130-92 270-28 120-50 230-6 110-32 200 6v200H0z" fill="var(--hill-far)" />
      <path d="M0 366q200-52 400-14 210-54 420-10 180-48 330-8 160-32 290 6v200H0z" fill="var(--hill-near)" />
      <path d="M0 392h1440v228H0z" fill="var(--field-1)" />
      <path d="M0 420q360-20 760 4t680-10v206H0z" fill="var(--field-2)" />
      <path d="M0 466q420-26 800 2t640-8v160H0z" fill="var(--field-3)" />
      <path d="M0 530q400-28 760 0t680-10v100H0z" fill="var(--field-4)" />
      <path d="M1012 392q-60 22-14 46t-26 58q-150 48-232 124h330q34-70 58-112 34-44-26-74-44-20-6-42z" fill="var(--road)" />
      <path d="M1008 398q-34 18 8 38 40 26 2 62-70 54-108 122" fill="none" stroke="var(--lane)" strokeWidth="5" strokeDasharray="16 18" />
      <SugarPalm x={880} y={416} scale={0.42} />
      <SugarPalm x={846} y={424} scale={0.54} />
      <SugarPalm x={1290} y={462} scale={1.05} />
      <SugarPalm x={1376} y={486} scale={1.3} />
      <Stone x={1072} y={414} scale={0.36} label="96" />
      <Stone x={930} y={492} scale={0.72} label="42" />
      <Stone x={1190} y={590} scale={1.45} label="0" />
    </svg>
  );
}
