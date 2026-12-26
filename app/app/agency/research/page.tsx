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
      <PageHead title="Competitor research">Save competitors&apos; ads and see which have been running longest. A long run is a hint that an ad works, not proof.</PageHead>
      {deleted && <p role="status" className="panel mb-6 p-4 text-sm text-[var(--good)]">Competitor deleted.</p>}
      {competitors.length > 0 && (
        <div className="panel overflow-x-auto">
          <table className="rows">
            <thead><tr>{["Competitor", "For client", "Country", "Saved ads", "Oldest ad started"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {competitors.map((c) => (
                <tr key={c.id}>
                  <td className="break-words"><Link href={`/agency/research/${c.id}`} className="link">{c.name}</Link></td>
                  <td className="break-words">{c.clientName}</td>
                  <td>{countryName(c.country)}</td>
                  <td>{c.ads}</td>
                  <td>{c.oldestMs === null ? <span className="text-[var(--muted)]">No ads yet</span> : `${daysRunning(c.oldestMs, now)} days ago`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="panel mt-6 p-6">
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
