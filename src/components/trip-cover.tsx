const palettes = [
  { sky: "#bfe3f2", sun: "#ffe08a", far: "#7fb0c9", near: "#4d8f7c", ground: "#8dbb58" },
  { sky: "#ffd9b8", sun: "#ff8f5a", far: "#c98a8f", near: "#7c5f86", ground: "#4f4a78" },
  { sky: "#c9ecf0", sun: "#fff2b0", far: "#6fc0cf", near: "#2f97b5", ground: "#f0dcae" },
  { sky: "#dcebc9", sun: "#ffd45e", far: "#93bd84", near: "#4f8f5c", ground: "#2f6d4b" },
  { sky: "#1f3560", sun: "#f6efd4", far: "#33548a", near: "#264273", ground: "#182c50" },
];

/** A landscape drawn from the trip's ID, so each trip keeps its own look until it has a photo. */
export function TripCover({ id, className = "" }: { id: string; className?: string }) {
  const seed = parseInt(id.replace(/-/g, "").slice(-6), 16) || 0;
  const { sky, sun, far, near, ground } = palettes[seed % palettes.length];
  const shift = (seed >> 4) % 90;
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <path fill={sky} d="M0 0h400v180H0z" />
      <circle cx={90 + shift * 2.4} cy="64" r="26" fill={sun} />
      <path fill={far} d={`M0 ${104 - shift / 6}q60-44 120-8 50-${40 + shift / 3} 130 4 60-34 150-6v90H0z`} />
      <path fill={near} d={`M0 ${132 - shift / 9}q90-36 180-4 100-30 220 2v60H0z`} />
      <path fill={ground} d="M0 150q200-16 400 0v30H0z" />
      <path fill="#fff" opacity=".75" d={`M${170 + shift / 2} 148q-14 8 2 14t-22 18h44q0-12 4-18t-16-14z`} />
    </svg>
  );
}
