import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { EconomicsForm } from "@/components/agency/economics-form";
import { BusinessForm, DeleteBusinessForm, RenameBusinessForm, SwitchBusinessForm } from "@/components/agency/forms";
import { NotConnected } from "@/components/not-connected";
import { currentUserId } from "@/lib/auth/session";
import { economicsToText } from "@/lib/profit/parse";
import { listClientOverviews } from "@/lib/profit/store";
import { agencyContextFor, agencyName } from "@/lib/research/load";

async function BusinessContent({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const { result } = await searchParams;
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="My business" />;
  const canEdit = context.role !== "analyst";
  const [business, ...others] = await listClientOverviews(userId);
  return (
    <>
      <PageHead title={business?.name ?? "My business"} tone="yellow" art="business">{business ? "What one order costs you, and how much of it can go to ads." : "Start with its name. The order numbers come next."}</PageHead>
      {result === "deleted" && <p role="status" className="panel mb-6 p-4 text-sm text-[var(--good)]">Deleted.</p>}
      {business ? (
        <>
          <EconomicsForm key={business.id} clientId={business.id} initial={economicsToText(business.economics)} canEdit={canEdit} />
          {canEdit && <RenameBusinessForm key={`rename-${business.id}`} business={{ id: business.id, name: business.name }} />}
        </>
      ) : (
        <section className="panel p-6">{canEdit ? <BusinessForm suggested={(await agencyName(userId)) ?? ""} /> : <p className="quiet">An owner or manager needs to add the business first.</p>}</section>
      )}
      {canEdit && others.length > 0 && (
        <section className="mt-10">
          <h2 className="subtitle">Also saved here</h2>
          <p className="quiet mb-3 mt-1">Control works on one business at a time. These are kept, but not shown on other pages.</p>
          <ul className="panel divide-y divide-[var(--line)]">
            {others.map((b) => (
              <li key={b.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3"><strong className="min-w-0 break-words">{b.name}</strong><SwitchBusinessForm business={{ id: b.id, name: b.name }} /></div>
                <DeleteBusinessForm business={{ id: b.id, name: b.name }} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function BusinessPage({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  return <Suspense fallback={<Loading what="your business" />}><BusinessContent searchParams={searchParams} /></Suspense>;
}
