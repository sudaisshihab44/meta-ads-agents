import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { DisconnectForm, LinkAccountForm } from "@/components/meta/forms";
import { NotConnected } from "@/components/not-connected";
import { currentUserId } from "@/lib/auth/session";
import { metaConfig } from "@/lib/meta/config";
import { availableAccounts, getConnection, listLinkedAccounts } from "@/lib/meta/store";
import { agencyContextFor } from "@/lib/research/load";
import { listClients } from "@/lib/research/manage";

const RESULTS: Record<string, [good: boolean, text: string]> = {
  connected: [true, "Connected. Now choose each client's ad account."],
  cancelled: [false, "Nothing was connected, because the Facebook login was cancelled."],
  missing: [false, "Facebook did not give permission to read ads. In your Meta app's login configuration, tick ads_read, then connect again."],
  "too-much": [false, "Not connected. The login gave more rights than reading ads, so Control threw the key away. In your Meta app's login configuration, leave only ads_read ticked."],
  "start-again": [false, "That login took too long or was started elsewhere. Click Connect again."],
  "not-ready": [false, "The connection could not start. Check that the Meta settings are filled in and that you are signed in as an owner or manager."],
  failed: [false, "Meta did not accept the login. Check the app ID, app secret and redirect address in your Meta app, then try again."],
};

function ConnectButton({ again }: { again: boolean }) {
  return <form action="/agency/meta/start" method="post"><button type="submit" className="btn btn-sun">{again ? "Connect again" : "Connect with Facebook"}</button></form>;
}

async function ConnectContent({ searchParams }: { searchParams: Promise<{ result?: string; extra?: string }> }) {
  await connection();
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Meta connection">Your account is not linked to an agency yet.</NotConnected>;
  if (context.role === "analyst") return <NotConnected title="Meta connection">Only an owner or manager can open this page.</NotConnected>;
  const { result = "", extra = "" } = await searchParams;
  const note = Object.hasOwn(RESULTS, result) ? RESULTS[result] : null;
  const names = result === "too-much" ? extra.split(",").filter((x) => /^[a-z_]{1,60}$/.test(x)).slice(0, 10) : [];
  const ready = metaConfig() !== null;
  const link = await getConnection(userId);
  const live = ready && link !== null && !link.needsReconnect;
  const [clients, linked, available] = live ? await Promise.all([listClients(userId), listLinkedAccounts(userId), availableAccounts(userId)]) : [[], [], null];
  return (
    <>
      <PageHead title="Meta connection" tone="mint" art="connect">This lets Control read your clients&apos; ad results.</PageHead>
      {note && (note[0] ? live : true) && (
        <p role="status" className={`panel mb-6 p-4 font-medium ${note[0] ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>{note[1]}{names.length > 0 && ` Extra rights: ${names.join(", ")}.`}</p>
      )}
      <section className="on-night night-card">
        <h2 className="headline">{live ? `Connected as ${link.name}` : link ? "The Meta login has ended" : "Control can look, not touch"}</h2>
        <p className="mb-5 mt-2 max-w-prose text-[#d9d0ea]">
          {live ? `Reading only. Control cannot create, change or pause ads.${link.expiresMs ? ` Log in again before ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(link.expiresMs)}.` : ""}`
            : "Control asks Facebook for one right: reading ads. It cannot create, change or pause them, and it refuses a login that allows more."}
        </p>
        {ready ? <ConnectButton again={link !== null} /> : <p className="font-semibold text-[var(--sun)]">First step: set up your Meta app and save its settings. The steps are in META_SETUP.md, in the docs folder.</p>}
      </section>
      {live && available && (
        <section className="mt-8">
          <h2 className="subtitle">Which ad account belongs to which client?</h2>
          <p className="quiet mb-3 mt-1">Saving loads the last 30 days. Changing the account deletes the results loaded for the old one.</p>
          {!available.ok ? <p role="alert" className="text-[var(--bad)]">{available.message}</p>
            : clients.length === 0 ? <p className="quiet"><Link href="/agency/clients" className="link">Add your first client</Link>, then come back here.</p>
            : available.accounts.length === 0 ? <p className="quiet">This Facebook login has no ad accounts that Control can see.</p>
            : <div className="panel divide-y divide-[var(--line)]">{clients.map((c) => (
                <LinkAccountForm key={c.id} client={c} current={linked.find((l) => l.clientId === c.id)?.accountId ?? ""} accounts={available.accounts.map((a) => ({ id: a.id, label: `${a.name} (${a.currency}, ${a.id})` }))} />
              ))}</div>}
        </section>
      )}
      <div className="mt-8"><DisconnectForm connected={link !== null} /></div>
      <p className="quiet mt-8 max-w-prose">Until Meta reviews your app, it can only read ad accounts of people who have a role on it, such as you.</p>
    </>
  );
}

export default function ConnectPage({ searchParams }: { searchParams: Promise<{ result?: string; extra?: string }> }) {
  return <Suspense fallback={<Loading what="Meta connection" />}><ConnectContent searchParams={searchParams} /></Suspense>;
}
