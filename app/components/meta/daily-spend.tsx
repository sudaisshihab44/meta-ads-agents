"use client";

import { useState } from "react";
import { count, money } from "@/lib/meta/numbers";

export interface SpendDay { day: string; spend: number; purchases: number }
const label = (day: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

// One bar per day. Hover, tap or arrow keys read a day; the same figures are in the table below.
export function DailySpend({ days, currency }: { days: SpendDay[]; currency: string }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(...days.map((d) => d.spend));
  const shown = at === null ? null : days[at];
  const move = (n: number) => setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length) + n)));
  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="subtitle">Spend per day</h2>
        <p aria-live="polite" className="quiet tabular-nums">{shown ? `${label(shown.day)}: ${money(shown.spend, currency)}, ${count(shown.purchases)} purchases` : `Highest day ${money(top, currency)}`}</p>
      </figcaption>
      <div role="group" tabIndex={0} aria-label="Spend per day. Use the left and right arrow keys to read each day."
        onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); } if (e.key === "ArrowRight") { e.preventDefault(); move(1); } }}
        onPointerLeave={() => setAt(null)} className="mt-4 flex h-44 border-b border-[#8f8a9e]">
        {days.map((d, i) => (
          <div key={d.day} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className="flex h-full min-w-0 flex-1 items-end px-px">
            <div className={`mx-auto w-full max-w-6 rounded-t ${at === i ? "bg-[#4c1d95]" : "bg-[var(--accent)]"}`} style={{ height: d.spend ? `max(2px, ${(d.spend / top) * 100}%)` : 0 }} />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 flex justify-between text-[13px] text-[var(--muted)]"><span>{label(days[0].day)}</span><span>{label(days[days.length - 1].day)}</span></div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-[var(--muted)] underline">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="rows"><thead><tr><th scope="col">Day</th><th scope="col">Spend</th><th scope="col">Purchases</th></tr></thead>
            <tbody>{days.map((d) => <tr key={d.day}><td>{label(d.day)}</td><td>{money(d.spend, currency)}</td><td>{count(d.purchases)}</td></tr>)}</tbody></table>
        </div>
      </details>
    </figure>
  );
}
