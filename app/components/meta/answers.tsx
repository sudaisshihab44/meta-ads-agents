import Link from "next/link";
import { count, money } from "@/lib/meta/numbers";
import type { LinkedAccount } from "@/lib/meta/store";
import { FEW_PURCHASES, type Summary } from "@/lib/meta/summary";

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const day = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
export const period = (from: string, to: string) => `${day(from)} to ${day(to)}`;

export function SyncLine({ account }: { account: LinkedAccount }) {
  return (
    <>
      <p className="quiet">{account.syncedMs ? `Measured by Meta. Loaded ${when.format(account.syncedMs)} (India time).` : "Nothing loaded yet."}</p>
      {account.error && <p role="alert" className="mt-1 text-sm text-[var(--bad)]">The last refresh failed. {account.error}{account.syncedMs ? " These are the older figures." : ""}</p>}
    </>
  );
}

function change(now: number, before: number): string {
  if (before === 0) return now === 0 ? "none in either week" : "none the week before";
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? "about the same" : `${Math.abs(pct)}% ${pct > 0 ? "more" : "less"} than the week before`;
}

// The four questions, in the build prompt's order.
export function Answers({ summary: s, account }: { summary: Summary; account: LinkedAccount }) {
  const m = (n: number) => money(n, account.currency);
  const { week } = s;
  let verdict: React.ReactNode;
  let why: React.ReactNode;
  if (week.spend === 0) {
    verdict = "No spend";
    why = "The ads did not spend anything in these seven days.";
  } else if (s.profit === null) {
    verdict = `${m(week.spend)} spent`;
    why = s.whyNoProfit === "currency" ? "Your order numbers are in rupees and this account is not, so profit cannot be worked out." : <>Enter <Link href={`/agency/clients/${account.clientId}`} className="link">this client&apos;s order numbers</Link> to see profit or loss.</>;
  } else {
    verdict = <span className={s.profit < 0 ? "text-[var(--bad)]" : "text-[var(--good)]"}>{s.profit < 0 ? `Lost about ${m(-s.profit)}` : `Made about ${m(s.profit)}`}</span>;
    why = <>Estimate, before the agency fee. {m(week.spend)} spent, {count(week.purchases)} purchases counted by Meta.{week.purchases < FEW_PURCHASES && (week.purchases === 0 ? " If you did get orders, check the tracking." : " That is few, so treat this as a hint.")}</>;
  }
  const cells: [string, React.ReactNode, React.ReactNode][] = [
    ["Did the ads make or lose money?", verdict, why],
    ["How much is at risk today?", !s.running ? "Nothing running" : s.dailyBudget ? `${m(s.dailyBudget)} a day` : "No daily budget",
      s.running ? `${s.running} running ${s.running === 1 ? "campaign" : "campaigns"}, daily budgets added up. Meta can spend more on some days.${s.runningWithoutDaily ? ` Not counted: ${s.runningWithoutDaily} without a daily budget.` : ""}` : "No campaign was running at the last refresh."],
    ["What changed?", `Spend: ${change(week.spend, s.before.spend)}`, `Purchases: ${change(week.purchases, s.before.purchases)}.`],
    ["What needs my approval?", "Nothing", "Control can only read this account."],
  ];
  return (
    <dl className="panel grid sm:grid-cols-2 xl:grid-cols-4">
      {cells.map(([q, a, note]) => (
        <div key={q} className="border-[var(--line)] p-5 not-last:border-b sm:not-last:border-b-0 xl:not-last:border-r">
          <dt className="quiet">{q}</dt>
          <dd><strong className="mt-1 block text-lg leading-snug">{a}</strong><span className="quiet mt-1 block">{note}</span></dd>
        </div>
      ))}
    </dl>
  );
}
