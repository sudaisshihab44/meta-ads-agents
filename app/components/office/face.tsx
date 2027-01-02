import { LOOKS, type Hair } from "./looks";

// The same people as in the 3D office, as small round pictures.
const HAIR: Record<Hair, React.ReactNode> = {
  short: <path d="M13 23C12 12 18 8 25 8s13 4 12 14c-3-5-8-6-12-6s-9 2-12 7Z" />,
  bun: <><circle cx="25" cy="6" r="5" /><path d="M13 23C12 12 18 9 25 9s13 3 12 14c-3-5-7-7-12-7s-9 2-12 7Z" /></>,
  bob: <path d="M11 32C9 15 15 8 25 8s16 7 14 24h-4c1-7 0-11-2-14-5 1-11 0-14-2-4 4-4 9-4 16Z" />,
  curls: <>{[[14, 17], [18, 11], [25, 8], [32, 11], [36, 17], [12, 23], [38, 23]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="5" />)}</>,
  long: <path d="M10 40C8 16 14 8 25 8s17 8 15 32h-5c1-10 1-17-2-22-6 1-10 0-14-2-4 5-5 12-4 24Z" />,
  spiky: <path d="M13 22l-1-9 5 3 2-8 5 5 4-7 3 7 6-3-1 7 3 5c-4-3-8-6-14-6s-9 2-12 6Z" />,
  ponytail: <><path d="M36 12c8 2 8 12 5 19-3-4-5-8-6-14Z" /><path d="M13 23C12 12 18 8 25 8s13 4 12 14c-4-5-8-6-12-6s-9 2-12 7Z" /></>,
  cap: <path d="M12 20C12 11 18 7 25 7s13 4 13 12l7 2v3H12Z" />,
};

export function Face({ id, size = 32 }: { id: string; size?: number }) {
  const look = LOOKS[id];
  return (
    <svg aria-hidden viewBox="0 0 50 50" width={size} height={size} className="face shrink-0">
      <circle cx="25" cy="25" r="25" fill={`color-mix(in srgb, ${look.top} 28%, #fff)`} />
      <path d="M7 50c0-11 8-14 18-14s18 3 18 14Z" fill={look.top} clipPath="circle(25px at 25px 25px)" />
      <rect x="21" y="30" width="8" height="9" rx="4" fill={look.skin} />
      <ellipse cx="25" cy="23" rx="11.5" ry="12.5" fill={look.skin} />
      {look.beard && <path d="M13.5 24c0 9 5 12.5 11.5 12.5S36.5 33 36.5 24c-2 5-5 5-11.5 5s-9.5 0-11.5-5Z" fill={look.hair} />}
      <g fill={look.style === "cap" ? look.top : look.hair}>{HAIR[look.style]}</g>
      <circle cx="20.5" cy="24" r="1.5" fill="#1d1230" /><circle cx="29.5" cy="24" r="1.5" fill="#1d1230" />
      {look.glasses && <g fill="none" stroke="#1d1230" strokeWidth="1.3"><circle cx="20.5" cy="24" r="4" /><circle cx="29.5" cy="24" r="4" /></g>}
      <path d="M22 30c2 1.8 4 1.8 6 0" fill="none" stroke={look.beard ? "#fff" : "#1d1230"} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
