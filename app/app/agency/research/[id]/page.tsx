import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { DeleteCompetitorForm, EditCompetitorForm, PasteAdsForm, RemoveAdForm } from "@/components/agency/forms";
import { currentUserId } from "@/lib/auth/session";
import { COUNTRIES, countryName } from "@/lib/research/countries";
import { getCompetitor, listAds } from "@/lib/research/manage";
import { daysRunning } from "@/lib/research/score";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

async function CompetitorContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const userId = await currentUserId();
  const competitor = userId ? await getCompetitor(userId, id) : null;
  if (!userId || !competitor) notFound();
  const ads = await listAds(userId, competitor.id);
  const now = new Date().getTime();
  return (
    <>
      <Link href="/agency/research" className="link text-sm">All competitors</Link>
      <div className="mt-3"><PageHead title={competitor.name}>For {competitor.clientName}. Ads in {countryName(competitor.country)}. Page ID {competitor.pageId}.</PageHead></div>
      <section className="panel p-6"><PasteAdsForm competitorId={competitor.id} /></section>
      <h2 className="subtitle mt-10">Saved ads ({ads.length})</h2>
      {ads.length === 0 ? (
        <p className="quiet mt-1">None saved yet.</p>
      ) : (
        <>
          <p className="quiet mb-4 mt-1">Oldest first. Days are counted from the start date. The app cannot tell whether an ad has since stopped.</p>
          <ol className="panel divide-y divide-[var(--line)]">
            {ads.map((ad, i) => (
              <li key={ad.id} className="p-5 sm:flex sm:gap-6">
                <p className="mb-2 flex shrink-0 items-baseline gap-1.5 sm:block sm:w-28"><strong className="text-2xl tabular-nums sm:block">{daysRunning(ad.startMs, now)}</strong><span className="quiet">days since {day.format(ad.startMs)}</span></p>
                <div className="min-w-0 flex-1">
                  <p className="mb-3 max-w-prose whitespace-pre-wrap break-words">{ad.bodyText || ad.linkTitle || "No text saved."}</p>
                  <div className="flex flex-wrap items-start gap-5">
                    <a href={ad.snapshotUrl} target="_blank" rel="noreferrer" className="link text-sm">Open in Ad Library</a>
                    <RemoveAdForm adId={ad.id} number={i + 1} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      <EditCompetitorForm key={`edit-${competitor.id}`} competitor={{ id: competitor.id, name: competitor.name, pageId: competitor.pageId, country: competitor.country }} countries={COUNTRIES} />
      <DeleteCompetitorForm key={`delete-${competitor.id}`} competitor={{ id: competitor.id, name: competitor.name }} ads={ads.length} />
    </>
  );
}

export default function CompetitorPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<Loading what="competitor" />}><CompetitorContent params={params} /></Suspense>;
}
