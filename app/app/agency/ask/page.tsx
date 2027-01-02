import { Suspense } from "react";
import { AskPanel } from "@/components/agency/ask-panel";
import { Loading, PageHead } from "@/components/agency/bits";
import { NotConnected } from "@/components/not-connected";
import { askConfig } from "@/lib/ask/config";
import { questionsLeft } from "@/lib/ask/store";
import { currentUserId } from "@/lib/auth/session";
import { listClientOverviews } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

async function AskContent() {
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Ask Claude">Your account is not linked to an agency yet.</NotConnected>;
  const config = askConfig();
  if (!config) {
    return (
      <><PageHead title="Ask Claude" tone="lilac" art="ask">Questions about your clients, costs, ads and competitors, answered from what is saved here.</PageHead>
      <section className="on-night night-card">
        <h2 className="headline">Add a key to switch Claude on</h2>
        <p className="mt-2 max-w-prose text-[#d9d0ea]">Claude can then use your clients, costs, ad results and saved competitor ads to answer questions.</p>
        <ol className="mt-5 grid max-w-prose list-decimal gap-3 pl-5">
          <li>Get a pay-per-use key from Anthropic, or from OpenCode Zen. An OpenCode Go key won&apos;t work here.</li>
          <li className="break-words">Open <code>.env.local</code> and add one line: <code>ANTHROPIC_API_KEY=</code> or <code>OPENCODE_ZEN_API_KEY=</code>, followed by your key.</li>
          <li>Save the file and restart Control.</li>
        </ol>
      </section></>
    );
  }
  const [clients, left] = await Promise.all([listClientOverviews(userId), questionsLeft(userId, context.orgId, config.dailyLimit)]);
  return (
    <>
      <PageHead title="Ask Claude" tone="lilac" art="ask">Claude can see what is saved here, but can&apos;t change your ads. Check its facts before you use them. Leaving this page clears the chat.</PageHead>
      <AskPanel clients={clients.map((c) => ({ id: c.id, name: c.name }))} left={left} />
    </>
  );
}

export default function AskPage() {
  return <Suspense fallback={<Loading what="Ask Claude" />}><AskContent /></Suspense>;
}
