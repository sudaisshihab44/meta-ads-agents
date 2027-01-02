import Link from "next/link";
import type { Tone } from "@/components/board/pin";
import { orderProfit } from "@/lib/profit/engine";
import { wholeRupees } from "@/lib/profit/money";
import type { ClientOverview } from "@/lib/profit/store";
import { parts } from "@/components/order-strip";
import { Art, type ArtName } from "./art";

export const Loading = ({ what }: { what: string }) => <p role="status" className="loading quiet">Loading {what}…</p>;

export function PageHead({ title, tone = "lilac", art, back, children }: { title: string; tone?: Tone; art?: ArtName; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <header className="head bleed" data-tone={tone}>
      <div className="min-w-0">
        {back && <Link href={back.href} className="mb-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{back.label}</Link>}
        <h1 className="title break-words">{title}</h1>
        {children && <p className="mt-2 max-w-[62ch] text-[#3a3148]">{children}</p>}
      </div>
      {art && <Art name={art} />}
    </header>
  );
}

// Each client as a card. The bar on top is their average order, and yellow is what is left for ads.
export function ClientCards({ clients }: { clients: ClientOverview[] }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {clients.map((c, i) => {
        const p = c.economics && orderProfit(c.economics);
        const bar = p && p.breakEvenCpaMinor !== null ? parts(p) : null;
        const total = bar?.reduce((sum, x) => sum + x.minor, 0) ?? 0;
        return (
          <li key={c.id}>
            <Link href={`/agency/clients/${c.id}`} className="card group flex h-full flex-col">
              <span aria-hidden className="card-top" style={{ "--at": i } as React.CSSProperties}>
                {bar ? <span className="strip h-14 w-full">{bar.filter((x) => x.minor > 0).map((x) => <i key={x.label} style={{ width: `${(x.minor / total) * 100}%`, background: x.color }} />)}</span>
                  : <span className="h-14 w-full rounded-lg border-2 border-dashed border-[#8d78c4]" />}
              </span>
              <span className="flex flex-1 flex-col p-5">
                <strong className="subtitle break-words">{c.name}</strong>
                {!p ? <span className="mt-1 text-[var(--muted)]">Add seven numbers to see this client&apos;s limit.</span>
                  : p.breakEvenCpaMinor === null ? <span className="mt-1 font-semibold text-[var(--bad)]">Ads cannot be profitable at this price</span>
                  : <span className="mt-1">Up to <b className="tabular-nums">{wholeRupees(p.breakEvenCpaMinor)}</b> on ads per order. Needs a return (ROAS) above {(Math.ceil(p.breakEvenRoas! * 100) / 100).toFixed(2)}.</span>}
                <span className="quiet mt-auto pt-4">{c.competitors === 1 ? "1 competitor" : `${c.competitors} competitors`} saved</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
