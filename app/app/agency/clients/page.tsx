import { Suspense } from "react";
import { ClientCards, Loading, PageHead } from "@/components/agency/bits";
import { ClientForm } from "@/components/agency/forms";
import { NotConnected } from "@/components/not-connected";
import { currentUserId } from "@/lib/auth/session";
import { listClientOverviews } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

async function ClientsContent({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const { result } = await searchParams;
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Clients">Your account is not linked to an agency yet.</NotConnected>;
  const clients = await listClientOverviews(userId);
  return (
    <>
      <PageHead title="Clients" tone="yellow" art="clients">Open a client to work out the most they can pay in ads for one order.</PageHead>
      {result === "deleted" && <p role="status" className="panel mb-6 p-4 text-sm text-[var(--good)]">Client deleted.</p>}
      {clients.length > 0 && <ClientCards clients={clients} />}
      <section className="panel mt-8 p-6">
        <h2 className="subtitle mb-4">{clients.length ? "Add another client" : "Add your first client"}</h2>
        {context.role === "analyst" ? <p className="quiet">Only an owner or manager can add clients.</p> : <ClientForm />}
      </section>
    </>
  );
}

export default function ClientsPage({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  return <Suspense fallback={<Loading what="clients" />}><ClientsContent searchParams={searchParams} /></Suspense>;
}
