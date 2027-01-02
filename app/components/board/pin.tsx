export type Tone = "lilac" | "yellow" | "mint" | "blue" | "pink";
const TILT = [-0.5, 1.2, -0.9, 0.9, -0.6, 1];

// One card on a Board, with its handwritten note. The note is the heading and the handle.
export function Pin({ id, note, tone, at, dark, className = "", children }: { id: string; note: string; tone: Tone; at: number; dark?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <section data-pin={id} className={`pin ${dark ? "pin-dark on-night" : ""} ${className}`} style={{ "--tilt": `${TILT[at % TILT.length]}deg`, "--at": Math.min(at, 8) } as React.CSSProperties}>
      <h2 className="note" data-tone={tone}><button type="button" data-grip title="Drag to move, or use the arrow keys">{note}</button></h2>
      {children}
    </section>
  );
}
