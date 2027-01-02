// Small drawings for the page headers. Each one acts out what its page does, once, when the page opens.
const INK = "#1d1230";
const line = { stroke: INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
const wait = (n: number) => ({ "--at": n }) as React.CSSProperties;

const ART = {
  // One order paying its costs, step by step. Yellow is what is left for ads.
  business: [[0, 92, INK], [92, 46, "#4b3780"], [138, 30, "#7d68b3"], [168, 62, "#ffb224"]].map(([x, w, fill], i) => (
    <rect key={i} className={i === 3 ? "art-pop" : "art-grow"} style={wait(i * 2)} x={12 + Number(x)} y={14 + i * 34} width={w} height="28" rx="6" fill={String(fill)} />
  )),
  // People arriving, one after another.
  team: [[62, "#7c3aed"], [128, "#ffb224"], [194, INK]].map(([x, fill], i) => (
    <g key={i} className="art-pop" style={wait(i * 2)}><circle cx={x} cy="58" r="22" fill="#fff" stroke={INK} strokeWidth="3" /><path d={`M${Number(x) - 30} 138c0-34 12-48 30-48s30 14 30 48Z`} fill={String(fill)} stroke={INK} strokeWidth="3" strokeLinejoin="round" /></g>
  )),
  // Bars climbing towards the profit limit.
  campaigns: (<>
    {[46, 70, 58, 92, 80].map((h, i) => <rect key={i} className="art-rise" style={wait(i)} x={24 + i * 42} y={142 - h} width="30" height={h} rx="6" fill={i === 3 ? "#7c3aed" : INK} />)}
    <path className="art-draw" style={wait(5)} pathLength={1} d="M12 36H240" {...line} stroke="#fff" strokeWidth="5" />
  </>),
  // Saved ads, and a glass looking over them.
  research: (<>
    {[[22, 30, -7, "#fff"], [92, 20, 4, "#ffb224"], [160, 34, -3, "#fff"]].map(([x, y, r, fill], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}><g className="art-pop" style={wait(i)}>
        <rect width="66" height="88" rx="6" fill={String(fill)} stroke={INK} strokeWidth="3" /><rect x="10" y="10" width="46" height="34" rx="3" fill={INK} /><path d="M10 58H52M10 70H38" {...line} />
      </g></g>
    ))}
    <g className="art-search"><circle cx="186" cy="96" r="27" fill="#ffffffb8" stroke="#7c3aed" strokeWidth="6" /><path d="M206 116l22 22" {...line} stroke="#7c3aed" strokeWidth="9" /></g>
  </>),
  // A plug meeting its socket.
  connect: (<>
    <g className="art-plug-left"><path d="M4 80H62" {...line} strokeWidth="7" /><rect x="60" y="50" width="52" height="60" rx="10" fill={INK} /><path d="M112 68H130M112 92H130" {...line} strokeWidth="7" stroke="#7c3aed" /></g>
    <g className="art-plug-right"><path d="M194 80H250" {...line} strokeWidth="7" /><rect x="136" y="44" width="58" height="72" rx="10" fill="#ffb224" stroke={INK} strokeWidth="3" /></g>
  </>),
  // A question, then an answer being written.
  ask: (<>
    <g className="art-pop" style={wait(0)}><path d="M96 14H226a10 10 0 0 1 10 10V50a10 10 0 0 1-10 10H214l4 14-20-14H96a10 10 0 0 1-10-10V24a10 10 0 0 1 10-10Z" fill="#fff" stroke={INK} strokeWidth="3" /><path d="M104 37H206" {...line} /></g>
    <g className="art-pop" style={wait(3)}><path d="M26 72H172a10 10 0 0 1 10 10V128a10 10 0 0 1-10 10H52L34 152V138H26a10 10 0 0 1-10-10V82a10 10 0 0 1 10-10Z" fill={INK} /></g>
    {["M34 90H160", "M34 105H142", "M34 120H104"].map((d, i) => <path key={d} className="art-draw" style={wait(6 + i * 2)} pathLength={1} d={d} {...line} stroke={i === 2 ? "#ffb224" : "#fff"} strokeWidth="4" />)}
  </>),
  // A list being ticked off.
  runs: [0, 1, 2].map((i) => (
    <g key={i} transform={`translate(26 ${14 + i * 47})`}>
      <rect width="34" height="34" rx="8" fill="#fff" stroke={INK} strokeWidth="3" /><path className="art-draw" style={wait(1 + i * 2)} pathLength={1} d="M9 18l6 7 11-15" {...line} stroke="#7c3aed" strokeWidth="5" />
      <rect x="48" y="9" width={[150, 112, 134][i]} height="16" rx="5" fill={INK} />
    </g>
  )),
};
export type ArtName = keyof typeof ART;

export function Art({ name }: { name: ArtName }) {
  return <svg aria-hidden viewBox="0 0 254 160" className="art">{ART[name]}</svg>;
}
