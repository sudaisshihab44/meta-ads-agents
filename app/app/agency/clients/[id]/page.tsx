import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { EconomicsForm } from "@/components/agency/economics-form";
import { DeleteClientForm, RenameClientForm } from "@/components/agency/forms";
import { currentUserId } from "@/lib/auth/session";
import { economicsToText } from "@/lib/profit/parse";
import { getClientOverview } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

async function ClientContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await currentUserId();
  const [context, client] = userId ? await Promise.all([agencyContextFor(userId), getClientOverview(userId, id)]) : [null, null];
  if (!context || !client) notFound();
  return (
    <>
      <Link href="/agency/clients" className="link text-sm">All clients</Link>
      <div className="mt-3"><PageHead title={client.name} /></div>
      <EconomicsForm key={client.id} clientId={client.id} initial={economicsToText(client.economics)} canEdit={context.role !== "analyst"} />
      {context.role !== "analyst" && <RenameClientForm key={`rename-${client.id}`} client={{ id: client.id, name: client.name }} />}
      {context.role !== "analyst" && <DeleteClientForm key={`delete-${client.id}`} client={{ id: client.id, name: client.name }} />}
    </>
  );
}

export default function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<Loading what="client" />}><ClientContent params={params} /></Suspense>;
}
