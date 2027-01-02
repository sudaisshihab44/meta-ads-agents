import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClientTable, Loading, PageHead } from "@/components/agency/bits";
import { Answers, period, SyncLine } from "@/components/meta/answers";
import { NotConnected } from "@/components/not-connected";
import { OrderStrip } from "@/components/order-strip";
import { currentUserId } from "@/lib/auth/session";
import { listLinkedAccounts, readSaved } from "@/lib/meta/store";
import { summarise } from "@/lib/meta/summary";
import { orderProfit } from "@/lib/profit/engine";
import { wholeRupees } from "@/lib/profit/money";
import { listClientOverviews, type ClientOverview } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";
import { listLongestAds } from "@/lib/research/manage";
import { daysRunning } from "@/lib/research/score";

// The four questions from the build prompt, in its order. They stay unanswered until Meta is connected.
const QUESTIONS = [
  ["Did the ads make or lose money?", "Needs ad spend and orders from Meta."],
  ["How much is at risk today?", "Needs today's budgets from Meta."],
  ["What changed?", "Needs campaign history from Meta."],
  ["What needs my approval?", "Agents ask you in Agents and skills before a job starts."],
];

function Hero({ clients }: { clients: ClientOverview[] }) {
  const ready = clients.filter((c) => c.economics);
  const best = ready.find((c) => orderProfit(c.economics!).breakEvenCpaMinor !== null) ?? ready[0];
  if (!best?.economics) {
    const first = clients[0];
    return (
      <section className="on-night rounded-xl bg-[var(--night)] p-6 text-white sm:p-8">
        <h2 className="text-2xl font-bold sm:text-[32px] sm:leading-tight">Know your limit before you spend</h2>
        <p className="mt-2 max-w-prose text-[#d9d0ea]">
          {first ? `Enter seven numbers for ${first.name}. Control then shows the most you can pay in ads to win one order.` : "Add a client and seven numbers about an average order. Control then shows the most you can pay in ads to win one order."}
        </p>
        <div aria-hidden className="mt-6 flex h-20 gap-[3px] overflow-hidden rounded-lg opacity-60 md:h-24">
          <i className="w-[40%] bg-[#5b4690]" /><i className="w-[14%] bg-[#7d68b3]" /><i className="w-[8%] bg-[#a493d1]" /><i className="w-[6%] bg-[#d0c5ec]" /><i className="flex-1 bg-[var(--sun)]" />
        </div>
        <p className="mt-2 text-[13px] text-[#d9d0ea]">Example shape only. Yellow is what would be left for ads.</p>
        <Link href={first ? `/agency/clients/${first.id}` : "/agency/clients"} className="btn btn-sun mt-5">{first ? "Enter the numbers" : "Add your first client"}</Link>
      </section>
    );
  }
  const profit = orderProfit(best.economics);
  return (
    <section className="on-night rounded-xl bg-[var(--night)] p-6 text-white sm:p-8">
      <h2 className="break-words text-2xl font-bold sm:text-[32px] sm:leading-tight">
        {profit.breakEvenCpaMinor === null ? `${best.name}: ads cannot be profitable at this price` : `${best.name} can spend up to ${wholeRupees(profit.breakEvenCpaMinor)} on ads per order`}
      </h2>
      <p className="mb-6 mt-2 max-w-prose text-[#d9d0ea]">
        {profit.breakEvenCpaMinor === null ? "An order leaves nothing to pay for ads. Raise the price or cut a cost first." : "Above that, each order loses money."}{" "}
        <Link href={`/agency/clients/${best.id}`} className="font-semibold text-[var(--sun)] underline underline-offset-4">Change the numbers</Link>
      </p>
      {profit.breakEvenCpaMinor !== null && <OrderStrip economics={best.economics} profit={profit} />}
    </section>
  );
}

async function OverviewContent() {
  await connection();
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Overview">Your account is not linked to an agency yet.</NotConnected>;
  const [clients, ads, accounts] = await Promise.all([listClientOverviews(userId), listLongestAds(userId, 4), listLinkedAccounts(userId)]);
  const linked = await Promise.all(accounts.map(async (account) => {
    if (!account.to) return { account, summary: null };
    const { campaigns, days } = await readSaved(userId, account.clientId);
    return { account, summary: summarise(campaigns, days, account.to, account.currency, clients.find((c) => c.id === account.clientId)?.economics ?? null) };
  }));
  const now = new Date().getTime();
  return (
    <>
      <PageHead title="Overview" />
      <Hero clients={clients} />

      {accounts.length === 0 ? (
        <section className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="subtitle">Your ads today</h2>
            <Link href="/agency/connect" className="link text-sm">Connect Meta to fill this in</Link>
          </div>
          <dl className="panel mt-3 grid sm:grid-cols-2 xl:grid-cols-4">
            {QUESTIONS.map(([q, why]) => (
              <div key={q} className="border-[var(--line)] p-5 not-last:border-b sm:not-last:border-b-0 xl:not-last:border-r">
                <dt className="font-semibold">{q}</dt>
                <dd className="quiet mt-1">{why}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : linked.map(({ account, summary }) => (
        <section key={account.clientId} className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0"><h2 className="subtitle break-words">{account.clientName}{summary && `, ${period(summary.from, summary.to)}`}</h2><SyncLine account={account} /></div>
            <Link href={`/agency/campaigns?client=${account.clientId}`} className="link text-sm">See campaigns</Link>
          </div>
          {summary && <Answers summary={summary} account={account} />}
        </section>
      ))}

      <div className="mt-10 grid gap-10 xl:grid-cols-[3fr_2fr] xl:gap-8">
        <section className="min-w-0">
          <h2 className="subtitle mb-3">Clients</h2>
          {clients.length ? <ClientTable clients={clients} /> : <p className="quiet">No clients yet. <Link href="/agency/clients" className="link">Add your first client</Link>.</p>}
        </section>
        <section className="min-w-0">
          <h2 className="subtitle mb-3">Competitor ads that started longest ago</h2>
          {ads.length === 0 ? (
            <p className="quiet">None saved yet. Ads that run for weeks are worth studying. <Link href="/agency/research" className="link">Go to Research</Link>.</p>
          ) : (
            <ol className="panel divide-y divide-[var(--line)]">
              {ads.map((ad) => (
                <li key={ad.id} className="flex gap-4 p-4">
                  <p className="w-14 shrink-0 text-center"><strong className="block text-xl tabular-nums">{daysRunning(ad.startMs, now)}</strong><span className="quiet">days</span></p>
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words">{ad.text || "No text saved."}</p>
                    <Link href={`/agency/research/${ad.competitorId}`} className="link text-sm">{ad.competitor}</Link>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

export default function Overview() {
  return <Suspense fallback={<Loading what="overview" />}><OverviewContent /></Suspense>;
}
