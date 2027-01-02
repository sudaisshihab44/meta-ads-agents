import { Suspense } from "react";
import { Loading } from "@/components/agency/bits";
import { NotConnected } from "@/components/not-connected";
import { Office } from "@/components/office/office";
import { listChats } from "@/lib/agents/chats";
import { enabledCapabilities } from "@/lib/agents/store";
import { askConfig } from "@/lib/ask/config";
import { questionsLeft } from "@/lib/ask/store";
import { currentUserId } from "@/lib/auth/session";
import { getBusiness } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

async function AgentsContent() {
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Agents and skills" />;
  const business = await getBusiness(userId);
  const config = askConfig();
  const [chats, enabled, left] = await Promise.all([listChats(userId, business?.id ?? null), enabledCapabilities(userId), config ? questionsLeft(userId, context.orgId, config.dailyLimit) : 0]);
  return <Office key={business?.id} business={business?.name ?? null} chats={chats} enabled={[...enabled]} canEdit={context.role !== "analyst"} ready={config !== null} left={left} />;
}

export default function AgentsPage() {
  return <Suspense fallback={<div className="p-8"><Loading what="the office" /></div>}><AgentsContent /></Suspense>;
}
