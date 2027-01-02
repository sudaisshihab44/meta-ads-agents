import { Suspense } from "react";
import { Loading } from "@/components/agency/bits";
import { NotConnected } from "@/components/not-connected";
import { Office } from "@/components/office/office";
import { listChats } from "@/lib/agents/chats";
import { enabledCapabilities } from "@/lib/agents/store";
import { askConfig } from "@/lib/ask/config";
import { questionsLeft } from "@/lib/ask/store";
import { currentUserId } from "@/lib/auth/session";
import { listClientOverviews } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

async function AgentsContent({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Agents and skills">Your account is not linked to an agency yet.</NotConnected>;
  const [{ client }, clients] = await Promise.all([searchParams, listClientOverviews(userId)]);
  const clientId = clients.find((c) => c.id === client)?.id ?? "";
  const config = askConfig();
  const [chats, enabled, left] = await Promise.all([listChats(userId, clientId || null), enabledCapabilities(userId), config ? questionsLeft(userId, context.orgId, config.dailyLimit) : 0]);
  return <Office key={clientId} clients={clients.map((c) => ({ id: c.id, name: c.name }))} clientId={clientId} chats={chats} enabled={[...enabled]} canEdit={context.role !== "analyst"} ready={config !== null} left={left} />;
}

export default function AgentsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  return <Suspense fallback={<div className="p-8"><Loading what="the office" /></div>}><AgentsContent searchParams={searchParams} /></Suspense>;
}
