import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/agency/bits";
import { Board } from "@/components/board/board";
import { Pin } from "@/components/board/pin";
import { Answers, period, SyncLine } from "@/components/meta/answers";
import { NotConnected } from "@/components/not-connected";
import { Face } from "@/components/office/face";
import { OrderStrip } from "@/components/order-strip";
import { listChats } from "@/lib/agents/chats";
import { enabledCapabilities } from "@/lib/agents/store";
import { findMember, openJobs, TEAM, type OpenJob } from "@/lib/agents/team";
import { currentUserId } from "@/lib/auth/session";
import { listLinkedAccounts, readSaved } from "@/lib/meta/store";
import { summarise } from "@/lib/meta/summary";
import { orderProfit } from "@/lib/profit/engine";
import { wholeRupees } from "@/lib/profit/money";
import { listClientOverviews, type ClientOverview } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";
import { listLongestAds } from "@/lib/research/manage";
import { daysRunning } from "@/lib/research/score";

// The questions from the build prompt, in its order. They stay unanswered until Meta is connected.
const QUESTIONS = ["Did the ads make or lose money?", "How much is at risk today?", "What changed?"];

// The most a client can pay in ads for one order: the number everything else is judged by.
function Limit({ clients }: { clients: ClientOverview[] }) {
  const ready = clients.filter((c) => c.economics);
  const best = ready.find((c) => orderProfit(c.economics!).breakEvenCpaMinor !== null) ?? ready[0];
  if (!best?.economics) {
    const first = clients[0];
    return (
      <>
        <p className="headline">Know your limit before you spend</p>
        <p className="mt-2 max-w-prose text-[#d9d0ea]">
          {first ? `Enter seven numbers for ${first.name}. Control then shows the most you can pay in ads to win one order.` : "Add a client and seven numbers about an average order. Control then shows the most you can pay in ads to win one order."}
        </p>
        <div aria-hidden className="strip mt-6 h-20 opacity-60 md:h-24">
          <i className="w-[40%] bg-[#5b4690]" /><i className="w-[14%] bg-[#7d68b3]" /><i className="w-[8%] bg-[#a493d1]" /><i className="w-[6%] bg-[#d0c5ec]" /><i className="flex-1 bg-[var(--sun)]" />
        </div>
        <p className="mt-2 text-[13px] text-[#d9d0ea]">Example shape only. Yellow is what would be left for ads.</p>
        <Link href={first ? `/agency/clients/${first.id}` : "/agency/clients"} className="btn btn-sun mt-5">{first ? "Enter the numbers" : "Add your first client"}</Link>
      </>
    );
  }
  const profit = orderProfit(best.economics);
  return (
    <>
      <p className="headline break-words">
        {profit.breakEvenCpaMinor === null ? `${best.name}: ads cannot be profitable at this price` : `${best.name} can spend up to ${wholeRupees(profit.breakEvenCpaMinor)} on ads per order`}
      </p>
      <p className="mb-6 mt-2 max-w-prose text-[#d9d0ea]">
        {profit.breakEvenCpaMinor === null ? "An order leaves nothing to pay for ads. Raise the price or cut a cost first." : "Above that, each order loses money."}{" "}
        <Link href={`/agency/clients/${best.id}`} className="font-semibold text-[var(--sun)] underline underline-offset-4">Change the numbers</Link>
      </p>
      {profit.breakEvenCpaMinor !== null && <OrderStrip economics={best.economics} profit={profit} />}
    </>
  );
}

// Who is in the office, and whether anyone is waiting for a yes.
function Team({ jobs }: { jobs: OpenJob[] }) {
  return (
    <>
      <ul className="faces" aria-label="Your agents">
        {TEAM.map((m) => <li key={m.id} title={`${m.name}, ${m.role.toLowerCase()}`}><span className="sr-only">{m.name}</span><Face id={m.id} size={52} /></li>)}
      </ul>
      {jobs.length ? (
        <><p className="mt-4 font-semibold">{jobs[0].from.name} wants {findMember(jobs[0].to)?.name} to start a job</p><p className="quiet mt-1 line-clamp-3 break-words">{jobs[0].task}</p></>
      ) : <p className="mt-4">Nobody is waiting for your approval.</p>}
      <Link href="/agency/agents" className="btn mt-4">{jobs.length ? `Review ${jobs.length === 1 ? "the job" : `${jobs.length} jobs`}` : "Open the office"}</Link>
    </>
  );
}

async function OverviewContent() {
  await connection();
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Overview">Your account is not linked to an agency yet.</NotConnected>;
  const [clients, ads, accounts, chats, enabled] = await Promise.all([listClientOverviews(userId), listLongestAds(userId, 4), listLinkedAccounts(userId), listChats(userId, null), enabledCapabilities(userId)]);
  const linked = await Promise.all(accounts.map(async (account) => {
    if (!account.to) return { account, summary: null };
    const { campaigns, days } = await readSaved(userId, account.clientId);
    return { account, summary: summarise(campaigns, days, account.to, account.currency, clients.find((c) => c.id === account.clientId)?.economics ?? null) };
  }));
  const now = new Date().getTime();
  const on = new Set(enabled);
  return (
    <>
      <Board id="overview" className="bleed board-home">
        <h1 className="title board-title">Overview</h1>
        <Pin id="limit" note="your limit" tone="yellow" at={0} dark className="lg:col-span-8 lg:row-span-2"><Limit clients={clients} /></Pin>
        <Pin id="team" note="the team" tone="mint" at={1} className="lg:col-span-4"><Team jobs={openJobs(chats, (id) => on.has(id))} /></Pin>
        <Pin id="clients" note="your clients" tone="pink" at={2} className="lg:col-span-4">
          {clients.length === 0 ? <p>No clients yet. <Link href="/agency/clients" className="link">Add your first client</Link></p> : (
            <>
              <ul className="list">
                {clients.slice(0, 5).map((c) => {
                  const p = c.economics && orderProfit(c.economics);
                  return (
                    <li key={c.id}>
                      <Link href={`/agency/clients/${c.id}`} className="link min-w-0 break-words">{c.name}</Link>
                      <span className="shrink-0 text-right">{!p ? <span className="quiet">No numbers</span> : p.breakEvenCpaMinor === null ? <span className="font-semibold text-[var(--bad)]">Not profitable</span> : <><b className="tabular-nums">{wholeRupees(p.breakEvenCpaMinor)}</b> <span className="quiet">per order</span></>}</span>
                    </li>
                  );
                })}
              </ul>
              <Link href="/agency/clients" className="link mt-4 inline-block">{clients.length > 5 ? `See all ${clients.length} clients` : "Open clients"}</Link>
            </>
          )}
        </Pin>
        {accounts.length === 0 && (
          <Pin id="today" note="ads today" tone="blue" at={3} className="lg:col-span-4">
            <ul className="list">{QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ul>
            <Link href="/agency/connect" className="link mt-4 inline-block">Connect Meta to answer these</Link>
          </Pin>
        )}
        <Pin id="longest" note="running longest" tone="yellow" at={4} className={accounts.length ? "lg:col-span-12" : "lg:col-span-8"}>
          {ads.length === 0 ? <p>No competitor ads saved yet. Ads that run for weeks are worth studying. <Link href="/agency/research" className="link">Go to Research</Link></p> : (
            <ol className="list">
              {ads.map((ad) => (
                <li key={ad.id}>
                  <span className="min-w-0"><Link href={`/agency/research/${ad.competitorId}`} className="link break-words">{ad.competitor}</Link><span className="quiet line-clamp-1 break-words">{ad.text || "No text saved."}</span></span>
                  <span className="shrink-0"><b className="tabular-nums">{daysRunning(ad.startMs, now)}</b> <span className="quiet">days</span></span>
                </li>
              ))}
            </ol>
          )}
        </Pin>
      </Board>

      {linked.map(({ account, summary }) => (
        <section key={account.clientId} className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0"><h2 className="subtitle break-words">{account.clientName}{summary && `, ${period(summary.from, summary.to)}`}</h2><SyncLine account={account} /></div>
            <Link href={`/agency/campaigns?client=${account.clientId}`} className="link text-sm">See campaigns</Link>
          </div>
          {summary && <Answers summary={summary} account={account} />}
        </section>
      ))}
    </>
  );
}

export default function Overview() {
  return <Suspense fallback={<Loading what="overview" />}><OverviewContent /></Suspense>;
}
