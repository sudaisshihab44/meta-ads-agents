import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { Answers, period, SyncLine } from "@/components/meta/answers";
import { DailySpend } from "@/components/meta/daily-spend";
import { RefreshForm } from "@/components/meta/forms";
import { NotConnected } from "@/components/not-connected";
import { currentUserId } from "@/lib/auth/session";
import { addDays, count, money, totals } from "@/lib/meta/numbers";
import { listLinkedAccounts, readSaved } from "@/lib/meta/store";
import { campaignStatus, summarise } from "@/lib/meta/summary";
import { wholeRupees } from "@/lib/profit/money";
import { getBusiness } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

type Search = { days?: string };

async function CampaignsContent({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Campaigns" />;
  const [business, accounts] = await Promise.all([getBusiness(userId), listLinkedAccounts(userId)]);
  const account = accounts.find((a) => a.clientId === business?.id);
  if (!business || !account) {
    return (
      <><PageHead title="Campaigns" tone="blue" art="campaigns">Spend, purchases and cost per purchase, next to your limit.</PageHead>
      <section className="on-night night-card">
        <h2 className="headline">See every campaign next to its profit limit</h2>
        <p className="mb-5 mt-2 max-w-prose text-[#d9d0ea]">Connect Meta and choose your ad account. Control then shows spend, purchases and cost per purchase. It can only read, never change your ads.</p>
        {context.role === "analyst" ? <p className="font-semibold text-[var(--sun)]">Ask an owner or manager to connect it.</p> : <Link href="/agency/connect" className="btn btn-sun">Set up the connection</Link>}
      </section></>
    );
  }
  const query = await searchParams;
  const span = query.days === "30" ? 30 : 7;
  const { campaigns, days } = await readSaved(userId, business.id);
  const m = (n: number) => money(n, account.currency);
  const chip = (on: boolean) => `chip ${on ? "chip-on" : ""}`;

  const summary = account.to ? summarise(campaigns, days, account.to, account.currency, business.economics) : null;
  // 7 full days, or the whole loaded period including today so far.
  const [from, to] = summary && account.from && account.to ? (span === 30 ? [account.from, account.to] : [summary.from, summary.to]) : ["", ""];
  const rows = campaigns.map((c) => ({ ...c, t: totals(days.filter((d) => d.campaign === c.id), from, to) }))
    .filter((c) => c.t.spend > 0 || c.status === "ACTIVE" || c.status === "WITH_ISSUES").sort((a, b) => b.t.spend - a.t.spend);
  const series = from ? Array.from({ length: 30 }, (_, i) => addDays(account.from!, i)).map((day) => { const t = totals(days, day, day); return { day, spend: t.spend, purchases: t.purchases }; }) : [];
  return (
    <>
      <PageHead title="Campaigns" tone="blue" art="campaigns">Spend, purchases and cost per purchase, next to your limit.</PageHead>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><p className="break-words font-semibold">{account.name}</p><SyncLine account={account} /></div>
        {context.role !== "analyst" && <RefreshForm key={account.clientId} clientId={account.clientId} />}
      </div>
      {summary && (
        <>
          <p className="quiet mb-2">Seven full days, {period(summary.from, summary.to)}</p>
          <Answers summary={summary} account={account} />
          <section className="panel mt-6 p-6"><DailySpend key={account.clientId} days={series} currency={account.currency} /></section>
          <section className="mt-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="subtitle">Campaigns, {period(from, to)}</h2>
              <nav aria-label="Period" className="flex gap-2">{[7, 30].map((d) => <Link key={d} href={`/agency/campaigns?days=${d}`} scroll={false} aria-current={d === span ? "page" : undefined} className={chip(d === span)}>{d === 7 ? "7 full days" : "30 days with today"}</Link>)}</nav>
            </div>
            {rows.length === 0 ? <p className="quiet">No campaign was running or spent money in this period.</p> : (
              <div className="panel overflow-x-auto">
                <table className="rows min-w-[760px]">
                  <thead><tr>{["Campaign", "Daily budget", "Spend", "Purchases", "Cost per purchase", "Return (ROAS)"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                  <tbody>{rows.map((c) => {
                    const each = c.t.purchases > 0 ? c.t.spend / c.t.purchases : null;
                    const over = each !== null && summary.limit !== null && each > summary.limit;
                    return (
                      <tr key={c.id}>
                        <td className="max-w-72 break-words"><strong className="font-semibold">{c.name}</strong><span className="quiet block">{campaignStatus(c.status)}</span></td>
                        <td>{c.daily !== null ? m(c.daily) : c.lifetime !== null ? <>{m(c.lifetime)}<span className="quiet block">whole campaign</span></> : <span className="quiet">None shown</span>}</td>
                        <td>{m(c.t.spend)}</td>
                        <td>{count(c.t.purchases)}</td>
                        <td>{each === null ? <span className="quiet">No purchases</span> : <>{m(each)}{summary.limit !== null && <span className={`block text-sm ${over ? "font-semibold text-[var(--bad)]" : "text-[var(--good)]"}`}>{over ? "Over" : "Within"} the {wholeRupees(summary.limit)} limit</span>}</>}</td>
                        <td>{c.t.spend > 0 && c.t.value > 0 ? (c.t.value / c.t.spend).toFixed(2) : <span className="quiet">None</span>}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            )}
            <p className="quiet mt-3 max-w-prose">Purchases are what Meta credits to the ads, and can differ from your real orders. Recent days can still change.</p>
          </section>
        </>
      )}
    </>
  );
}

export default function CampaignsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense fallback={<Loading what="campaigns" />}><CampaignsContent searchParams={searchParams} /></Suspense>;
}
