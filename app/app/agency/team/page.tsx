import { connection } from "next/server";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { NotConnected } from "@/components/not-connected";
import { CancelInviteForm, InviteForm, PersonForm } from "@/components/team/forms";
import { currentUserId } from "@/lib/auth/session";
import { agencyContextFor } from "@/lib/research/load";
import { ROLES, roleName } from "@/lib/team/roles";
import { listInvites, listPeople } from "@/lib/team/store";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

async function TeamContent() {
  await connection();
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Team" />;
  const owner = context.role === "owner";
  const [people, invites] = await Promise.all([listPeople(userId), owner ? listInvites(userId) : []]);
  const now = new Date().getTime();
  return (
    <>
      <PageHead title="Team" tone="mint" art="team">Everyone here sees the same business, results and competitor ads. Chats with the agents stay private to each person.</PageHead>
      <ul className="panel divide-y divide-[var(--line)]">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
            <span aria-hidden className="person" data-role={p.role}>{p.email[0].toUpperCase()}</span>
            <span className="min-w-0 flex-1 basis-52"><strong className="block break-words font-semibold">{p.email}</strong><span className="quiet">{roleName(p.role)}{p.id === userId && ", you"}</span></span>
            {owner && p.id !== userId && <PersonForm key={p.role} person={p} />}
          </li>
        ))}
      </ul>

      {owner ? (
        <section className="panel mt-8 p-6">
          <h2 className="subtitle">Add someone</h2>
          <p className="quiet mb-4 mt-1 max-w-prose">Control makes a private link for them. Send it yourself, for example on WhatsApp. It works once, for that email address only, for 7 days.</p>
          <InviteForm />
        </section>
      ) : <p className="quiet mt-6">Only an owner can add or remove people.</p>}

      {invites.length > 0 && (
        <section className="mt-8">
          <h2 className="subtitle mb-3">Not joined yet</h2>
          <ul className="panel divide-y divide-[var(--line)]">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                <span className="min-w-0"><strong className="block break-words font-semibold">{i.email}</strong><span className="quiet">{roleName(i.role)}. {i.expiresMs > now ? `The link works until ${day.format(i.expiresMs)}.` : "The link has ended. Make a new one above."}</span></span>
                <CancelInviteForm invite={{ id: i.id, email: i.email }} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="subtitle mb-3">What each person can do</h2>
        <dl className="grid gap-4 sm:grid-cols-3">{ROLES.map((r) => <div key={r.id} className="panel p-5"><dt className="font-semibold">{r.name}</dt><dd className="quiet mt-1">{r.can}</dd></div>)}</dl>
      </section>
    </>
  );
}

export default function TeamPage() {
  return <Suspense fallback={<Loading what="your team" />}><TeamContent /></Suspense>;
}
