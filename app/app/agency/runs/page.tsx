import Link from "next/link";
import { Suspense } from "react";
import { Loading, PageHead } from "@/components/agency/bits";
import { NotConnected } from "@/components/not-connected";
import { listRuns } from "@/lib/agents/chats";
import { findMember } from "@/lib/agents/team";
import { currentUserId } from "@/lib/auth/session";
import { agencyContextFor } from "@/lib/research/load";

const ENDINGS = { done: "Done", cut: "Cut short", stopped: "Stopped" };
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

async function RunsContent() {
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return <NotConnected title="Runs">Your account is not linked to an agency yet.</NotConnected>;
  const runs = await listRuns(userId);
  return (
    <>
      <PageHead title="Runs" tone="blue" art="runs">Your last 50 answers from the agents. What they cost is shown in your Claude account.</PageHead>
      <div className="panel overflow-x-auto">
        <table className="rows">
          <thead><tr>{["Agent", "Asked", "Client", "Status", "Took", "When"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {runs.length === 0 && <tr><td colSpan={6} className="text-[var(--muted)]">No answers yet. <Link href="/agency/agents" className="link">Ask an agent</Link></td></tr>}
            {runs.map((r) => (
              <tr key={r.id}>
                <td className="font-semibold">{findMember(r.agent)?.name ?? r.agent}</td>
                <td><span className="line-clamp-2 min-w-48 break-words">{r.question}</span></td>
                <td>{r.client ?? "All clients"}</td><td>{ENDINGS[r.ending]}</td>
                <td className="whitespace-nowrap">{Math.max(1, Math.round(r.tookMs / 1000))} s</td>
                <td className="whitespace-nowrap">{when.format(r.atMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function RunsPage() {
  return <Suspense fallback={<Loading what="runs" />}><RunsContent /></Suspense>;
}
