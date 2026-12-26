import Link from "next/link";
import { PageHead } from "@/components/agency/bits";

export default function RunsPage() {
  return (
    <>
      <PageHead title="Runs">Each time an agent works, its result, time and cost will be listed here.</PageHead>
      <div className="panel overflow-x-auto">
        <table className="rows">
          <thead><tr>{["Agent or skill", "Client", "Status", "Cost", "Time"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody><tr><td colSpan={5} className="text-[var(--muted)]">No runs yet. Agents cannot run until the Anthropic key and the part that runs them are in place. <Link href="/agency/agents" className="link">See the agents</Link></td></tr></tbody>
        </table>
      </div>
    </>
  );
}
