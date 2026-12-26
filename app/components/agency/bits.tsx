import Link from "next/link";
import { orderProfit } from "@/lib/profit/engine";
import { wholeRupees } from "@/lib/profit/money";
import type { ClientOverview } from "@/lib/profit/store";

export const Loading = ({ what }: { what: string }) => <p role="status" className="quiet">Loading {what}…</p>;

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="title break-words">{title}</h1>
      {children && <p className="quiet mt-1.5 max-w-prose">{children}</p>}
    </header>
  );
}

// Each client with the most they can pay for one order. Shared by Overview and Clients.
export function ClientTable({ clients }: { clients: ClientOverview[] }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="rows">
        <thead><tr><th scope="col">Client</th><th scope="col">Most to spend per order</th><th scope="col">Return needed (ROAS)</th><th scope="col">Competitors</th></tr></thead>
        <tbody>
          {clients.map((c) => {
            const p = c.economics && orderProfit(c.economics);
            return (
              <tr key={c.id}>
                <td className="break-words"><Link href={`/agency/clients/${c.id}`} className="link">{c.name}</Link></td>
                <td>{!p ? <span className="text-[var(--muted)]">Numbers not entered</span> : p.breakEvenCpaMinor === null ? <span className="font-semibold text-[var(--bad)]">Not profitable</span> : <strong>{wholeRupees(p.breakEvenCpaMinor)}</strong>}</td>
                <td>{p?.breakEvenRoas ? `Above ${(Math.ceil(p.breakEvenRoas * 100) / 100).toFixed(2)}` : <span className="text-[var(--muted)]">None yet</span>}</td>
                <td>{c.competitors}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
