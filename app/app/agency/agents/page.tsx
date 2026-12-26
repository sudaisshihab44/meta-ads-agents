import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { CapabilitySwitch } from "@/components/agency/capability-switch";
import { NotConnected } from "@/components/not-connected";
import { CAPABILITIES, WORKFLOWS } from "@/lib/agents/catalog";
import { enabledCapabilities } from "@/lib/agents/store";
import { currentUserId } from "@/lib/auth/session";
import { agencyContextFor } from "@/lib/research/load";

async function AgentsContent() {
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Agents and skills">Your account is not linked to an agency yet.</NotConnected>;
  const enabled = await enabledCapabilities(userId);
  return (
    <>
      <PageHead title="Agents and skills">
        {enabled.size} of {CAPABILITIES.length} are on, in six workflows. Choose what your agency will use. They cannot run yet, so nothing here costs money.
      </PageHead>
      <nav aria-label="Workflows" className="mb-8 flex flex-wrap gap-2">
        {WORKFLOWS.map((w) => <a key={w.id} href={`#${w.id}`} className="panel flex min-h-11 items-center px-4 text-[15px] font-medium hover:border-[var(--accent)]">{w.name}</a>)}
      </nav>
      <div className="space-y-10">
        {WORKFLOWS.map((w) => (
          <section key={w.id} id={w.id} className="scroll-mt-6 lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8">
            <div className="mb-3">
              <h2 className="subtitle">{w.name}</h2>
              <p className="quiet mt-1">{w.result}</p>
            </div>
            <ul className="panel divide-y divide-[var(--line)]">
              {w.items.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{c.id} <span className="ml-1 text-sm font-normal text-[var(--muted)]">{c.type === "agent" ? `Agent, ${c.model}` : "Skill"}</span></p>
                    <p className="quiet">{c.does}.{c.also && ` Also used in ${c.also.join(", ")}.`}</p>
                    {c.blocked && <p className="mt-1 text-sm font-medium text-[#8a4b00]">{c.blocked}</p>}
                  </div>
                  <CapabilitySwitch id={c.id} enabled={enabled.has(c.id)} disabled={Boolean(c.blocked) || context.role === "analyst"} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export default function AgentsPage() {
  return <Suspense fallback={<Loading what="agents and skills" />}><AgentsContent /></Suspense>;
}
