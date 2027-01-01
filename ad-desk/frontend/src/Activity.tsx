import { useState } from "react";
import { api, useLoad, when } from "./api.ts";

interface Event { id: number; at: string; userName: string; action: string; clientName: string | null; detail: string }

export function Activity() {
  const first = useLoad<Event[]>("/activity");
  const [older, setOlder] = useState<Event[]>([]);
  const [end, setEnd] = useState(false);
  const [problem, setProblem] = useState("");
  const all = [...(first.data ?? []), ...older];
  const more = async () => { setProblem(""); try { const next = await api<Event[]>("GET", `/activity?before=${all.at(-1)!.id}`); setOlder((o) => [...o, ...next]); setEnd(next.length < 100); } catch (e) { setProblem((e as Error).message); } };
  return (
    <>
      <h1>Activity</h1>
      <p className="lead">Who signed in, ran, changed or deleted what. It never holds passwords, questions or client data, and it can't be edited here.</p>
      {(first.error || problem) && <p role="alert" className="problem">{first.error || problem}</p>}
      {!!all.length && <div className="scroll"><table className="runs"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Client</th><th>Details</th></tr></thead>
        <tbody>{all.map((e) => <tr key={e.id}><td className="nowrap">{when(e.at)}</td><td>{e.userName}</td><td>{e.action}</td><td>{e.clientName}</td><td>{e.detail}</td></tr>)}</tbody></table></div>}
      {!end && (first.data?.length ?? 0) === 100 && <div className="gap"><button className="btn second" onClick={more}>Show older activity</button></div>}
    </>
  );
}
