import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { CompetitorForm } from "@/components/agency/forms";
import { NotConnected } from "@/components/not-connected";
import { currentUserId } from "@/lib/auth/session";
import { agencyContextFor, listScoredAds } from "@/lib/research/load";
import { COUNTRIES, countryName } from "@/lib/research/countries";
import { listClients, listCompetitorOverviews } from "@/lib/research/manage";
import { RadialChart } from "@/components/research/RadialChart";
import { ScoreTable } from "@/components/research/ScoreTable";
import { daysRunning } from "@/lib/research/score";
import { parseSort, sortScored, type SortKey } from "@/lib/research/sort";

// Real data only: the signed-in user's agency org, read under row-level security.
async function ResearchContent({ sort, deleted }: { sort: SortKey; deleted: boolean }) {
  await connection();
  const userId = await currentUserId();
  if (!userId) {
    return <NotConnected title="Competitor research">Sign in to see competitor research.</NotConnected>;
  }
  const context = await agencyContextFor(userId);
  if (!context) {
    return <NotConnected title="Competitor research">Your account is not linked to an agency yet. Ask an agency owner to add you.</NotConnected>;
  }
  const [competitors, clients, scoredAds] = await Promise.all([listCompetitorOverviews(userId), listClients(userId), listScoredAds(userId)]);
  const scored = sortScored(scoredAds, sort);
  const now = new Date().getTime();
  return (
    <>
      <PageHead title="Competitor research" tone="pink" art="research">Save competitors&apos; ads and see which have been running longest. A long run is a hint that an ad works, not proof.</PageHead>
      {deleted && <p role="status" className="panel mb-6 p-4 text-sm text-[var(--good)]">Competitor deleted.</p>}
      {competitors.length > 0 && (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {competitors.map((c) => (
            <li key={c.id}>
              <Link href={`/agency/research/${c.id}`} className="card flex h-full items-start gap-4 p-5">
                <span className="note-flat" data-tone={c.oldestMs === null ? "blue" : "yellow"}>{c.oldestMs === null ? "no ads yet" : <><b className="tabular-nums">{daysRunning(c.oldestMs, now)}</b> days</>}</span>
                <span className="min-w-0">
                  <strong className="subtitle block break-words">{c.name}</strong>
                  <span className="quiet block break-words">For {c.clientName}, {countryName(c.country)}</span>
                  <span className="mt-2 block">{c.ads === 1 ? "1 saved ad" : `${c.ads} saved ads`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section className="panel mt-8 p-6">
        <h2 className="subtitle mb-4">{competitors.length ? "Add another competitor" : "Add your first competitor"}</h2>
        {clients.length === 0 ? (
          <p className="quiet">Competitors belong to a client. <Link href="/agency/clients" className="link">Add your first client</Link>, then come back here.</p>
        ) : (
          <CompetitorForm clients={clients.map(({ id, name }) => ({ id, name }))} countries={COUNTRIES} />
        )}
      </section>
      <section className="mt-10">
        <h2 className="subtitle mb-2">Scored ads</h2>
        {scored.length === 0 ? (
          <p className="quiet">No scores yet. Scoring needs the Anthropic key, which is not set up.</p>
        ) : (
          <>
            <p className="quiet mb-3">Sort: {(["total", "name", "longevity", "fit"] as const).map((k, i) => (
              <span key={k}>{i > 0 && ", "}<a className="link" href={`/agency/research?sort=${k}`}>{k}</a></span>
            ))}</p>
            <RadialChart items={scored.map(({ id, group, total, confidence }) => ({ id, group, total, confidence }))} />
            <div className="mt-4"><ScoreTable rows={scored} /></div>
          </>
        )}
      </section>
    </>
  );
}

// The data depends on the signed-in user, so it streams in after the shell.
export default function ResearchPage({ searchParams }: { searchParams: Promise<{ sort?: string; result?: string }> }) {
  return (
    <Suspense fallback={<Loading what="research" />}>
      <SortedResearch searchParams={searchParams} />
    </Suspense>
  );
}

async function SortedResearch({ searchParams }: { searchParams: Promise<{ sort?: string; result?: string }> }) {
  const { sort, result } = await searchParams;
  return <ResearchContent sort={parseSort(sort)} deleted={result === "deleted"} />;
}
