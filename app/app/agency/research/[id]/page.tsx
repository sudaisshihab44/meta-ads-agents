import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { DeleteCompetitorForm, EditCompetitorForm, PasteAdsForm, RemoveAdForm } from "@/components/agency/forms";
import { Board } from "@/components/board/board";
import { Pin } from "@/components/board/pin";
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
      <PageHead title={competitor.name} tone="pink" back={{ href: "/agency/research", label: "All competitors" }}>For {competitor.clientName}. Ads in {countryName(competitor.country)}. Page ID {competitor.pageId}.</PageHead>
      <section className="panel p-6"><PasteAdsForm competitorId={competitor.id} /></section>
      <h2 className="subtitle mt-10">Saved ads ({ads.length})</h2>
      {ads.length === 0 ? (
        <p className="quiet mt-1">None saved yet.</p>
      ) : (
        <>
          <p className="quiet mb-4 mt-1">Oldest first. Days are counted from the start date. The app cannot tell whether an ad has since stopped.</p>
          <Board id={competitor.id} className="bleed board-ads">
            {ads.map((ad, i) => {
              const text = ad.bodyText || ad.linkTitle || "No text saved.", long = text.length > 260;
              const days = daysRunning(ad.startMs, now);
              return (
                <Pin key={ad.id} id={ad.id} at={i} note={`${days} ${days === 1 ? "day" : "days"}`} tone={days >= 30 ? "yellow" : "blue"}>
                  <p className="quiet mb-2">Started {day.format(ad.startMs)}</p>
                  {long ? <details className="more"><summary><span className="line-clamp-6 whitespace-pre-wrap break-words">{text}</span><span className="link text-sm">Read all of it</span></summary><p className="whitespace-pre-wrap break-words">{text}</p></details>
                    : <p className="whitespace-pre-wrap break-words">{text}</p>}
                  <div className="mt-4 flex flex-wrap items-start gap-5">
                    <a href={ad.snapshotUrl} target="_blank" rel="noreferrer" className="link text-sm">Open in Ad Library</a>
                    <RemoveAdForm adId={ad.id} number={i + 1} />
                  </div>
                </Pin>
              );
            })}
          </Board>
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
