"use client";

import { useEffect, useRef, useState } from "react";
import { TEAM, type Member } from "@/lib/agents/team";
import type { OfficeScene, PersonState } from "./scene";

interface Props { room: string | null; states: Record<string, PersonState>; onPick: (id: string) => void; label: (member: Member) => React.ReactNode; raised: string | null }

// The 3D picture with a real button over each person. Without 3D, the buttons are shown as a simple list.
export function Stage({ room, states, onPick, label, raised }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const pick = useRef(onPick);
  const [scene, setScene] = useState<OfficeScene | null>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    let made: OfficeScene | null = null, left = false;
    import("./scene").then(({ OfficeScene }) => {
      if (left || !box.current) return;
      made = new OfficeScene(box.current, labels.current, (id) => pick.current(id));
      setScene(made);
    }).catch((error) => { console.warn("3D is not available:", error); if (!left) setFlat(true); });
    return () => { left = true; made?.dispose(); setScene(null); };
  }, []);
  useEffect(() => { scene?.focus(room); }, [scene, room]);
  useEffect(() => { if (scene) for (const [id, state] of Object.entries(states)) scene.set(id, state); }, [scene, states]);

  return (
    <div ref={box} className={`office-stage ${flat ? "is-flat" : ""}`} data-ready={Boolean(scene) || flat}>
      {!scene && !flat && <p role="status" className="quiet absolute inset-0 grid place-items-center">Opening the office…</p>}
      {TEAM.map((m) => (
        <div key={m.id} ref={(el) => { if (el) labels.current.set(m.id, el); else labels.current.delete(m.id); }}
          className="office-label" data-away={room !== null && m.room !== room} style={{ zIndex: raised === m.id ? 30 : states[m.id]?.selected ? 20 : 10 }}>
          <div className="office-label-in">{label(m)}</div>
        </div>
      ))}
    </div>
  );
}
