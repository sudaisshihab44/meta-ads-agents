import { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { PersonalWarning, usePersonal } from "./Personal.tsx";
import { STATUS, api, go, useLoad, when, type Client, type Me, type Run, type Step } from "./api.ts";

// Model output is shown as text and never as HTML. Images and links are not loaded from it.
export const Report = ({ text }: { text: string }) => (
  <div className="report"><Markdown remarkPlugins={[remarkGfm]} components={{ img: () => null, a: ({ children }) => <>{children}</>, table: ({ children }) => <div className="scroll" tabIndex={0}><table>{children}</table></div>, h1: "h2" }}>{text}</Markdown></div>
);

export function RunList({ client }: { client: Client }) {
  const { data, error } = useLoad<Run[]>(`/runs?client=${client.id}`, (r) => r.some((x) => x.status === "running"));
  return (
    <>
      <h1>Runs for {client.name}</h1>
      {error && <p role="alert" className="problem">{error}</p>}
      {data?.length === 0 && <p className="lead">Nothing has run yet. <a href="#/">Choose a workflow</a></p>}
      {!!data?.length && <div className="scroll"><table className="runs"><thead><tr><th>Workflow</th><th>Status</th><th>Started</th><th>By</th><th>Model</th><th>Tokens</th></tr></thead>
        <tbody>{data.map((r) => <tr key={r.id}><td><a href={`#/run/${r.id}`}>{r.workflowName}</a></td><td><span className={`status ${r.status}`}>{STATUS[r.status]}</span></td><td>{when(r.created)}</td><td>{r.by?.name ?? "Not recorded"}</td><td>{r.model}</td><td>{tokens(r.steps)}</td></tr>)}</tbody></table></div>}
    </>
  );
}

const tokens = (steps: Step[]) => steps.reduce((n, s) => n + (s.tokens?.input ?? 0) + (s.tokens?.output ?? 0), 0).toLocaleString();

export function RunPage({ id, me, checkModel }: { id: string; me: Me; checkModel: string }) {
  const { data: run, error, reload } = useLoad<Run>(`/runs/${id}`, (r) => r.status === "running");
  const [chosen, choose] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const personal = usePersonal();
  if (!run) return error ? <><h1>This run can't be shown</h1><p role="alert">{error}</p><a href="#/runs">See all runs</a></> : <p className="quiet">Loading…</p>;

  const act = (f: () => Promise<unknown>) => { setNote(""); f().catch((e) => setNote(e.message)); };
  const shown = run.steps.find((s) => s.id === chosen) ?? run.steps.find((s) => s.status === "failed") ?? run.steps.find((s) => s.status === "running") ?? run.steps.filter((s) => s.output).at(-1) ?? run.steps[0];
  const checked = run.steps.find((s) => s.id === "check");
  const checking = run.status === "running" && !!checked;
  const check = () => act(async () => { await api("POST", `/runs/${id}/check`, { model: checkModel }); choose("check"); reload(); });
  const all = `# ${run.workflowName}: ${run.clientName}\n\n${when(run.created)}, ${run.model}\n\n${run.steps.filter((s) => s.output && s.id !== "page").map((s) => `# ${s.label}\n\n${s.output!.markdown}`).join("\n\n")}\n`;
  const save = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([all], { type: "text/markdown" })); a.download = `${run.clientName}-${run.workflow}-${run.created.slice(0, 10)}.md`.replace(/[^\w.-]+/g, "-"); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const again = () => act(async () => { const r = await personal.ask((choice) => api<{ id: string }>("POST", "/runs", { clientId: run.clientId, workflow: run.workflow, input: run.input, model: run.model, personal: choice })); if (r) go(`/run/${r.id}`); });

  return (
    <>
      <a className="back" href="#/runs">All runs</a>
      <div className="run-head">
        <div><h1>{run.workflowName}</h1><p className="quiet">{run.clientName}, {when(run.created)}, {run.by && `${run.by.name}, `}{run.model}, {tokens(run.steps)} tokens</p></div>
        <div className="actions">
          {run.status === "running" ? <button className="btn second" onClick={() => act(async () => { await api("POST", `/runs/${id}/stop`); reload(); })}>{checking ? "Stop check" : "Stop run"}</button> : <>
            {run.steps.some((s) => s.output) && <button className="btn" onClick={save}>Download report</button>}
            <button className="btn second" onClick={again}>Run again</button>
            {(me.role === "admin" || run.by?.id === me.id) && <button className="text-btn danger" onClick={() => { if (confirm(`Delete this ${run.workflowName} run? This can't be undone.`)) act(async () => { await api("DELETE", `/runs/${id}`); go("/runs"); }); }}>Delete run</button>}</>}
        </div>
      </div>
      {run.status === "done" && <div className="check"><div><strong>{checked ? "Check it again?" : "About to publish or spend money on this?"}</strong><p className="quiet">A second AI, {checkModel}, looks for wrong figures, made-up claims and policy risks. It usually takes a few minutes, uses more of your allowance and can still miss things.</p></div><button className="btn second" onClick={check}>Check with {checkModel}</button></div>}
      <PersonalWarning {...personal} />
      {(note || error) && <p role="alert" className="problem">{note || error}</p>}
      {run.error && <p role="alert" className="problem"><strong>This run did not finish.</strong> {run.error}</p>}
      <div className="bench">
        <ol className="track live" aria-label="Steps">{[...new Set(run.steps.map((s) => s.stage))].map((n) => <li key={n}>{run.steps.filter((s) => s.stage === n).map((s) => (
          <button key={s.id} className={s.status} aria-pressed={s.id === shown.id} onClick={() => choose(s.id)}><strong>{s.label}</strong><span className="quiet">{STATUS[s.status]}{s.ms !== undefined && s.ms >= 1000 && `, ${Math.round(s.ms / 1000)} s`}</span></button>))}</li>)}</ol>
        <article aria-busy={shown.status === "running"}>
          <header><h2>{shown.label}</h2><span className="quiet">{shown.uses}</span></header>
          {shown.error && <p className="problem">{shown.error}</p>}
          {shown.output ? <Report text={shown.output.markdown} /> : shown.partial ? <Report text={shown.partial} /> : !shown.error && <p className="quiet">{shown.status === "running" ? "Thinking. This can take a few minutes." : shown.status === "waiting" ? "Waiting for the steps before it." : "This step did not run."}</p>}
        </article>
      </div>
      <p className="quiet foot">Written by an AI model. Check facts and prices before you use them in an ad.</p>
    </>
  );
}
