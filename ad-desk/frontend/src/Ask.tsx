import { useEffect, useRef, useState, type FormEvent } from "react";
import { PersonalWarning, usePersonal } from "./Personal.tsx";
import { api, type Client } from "./api.ts";
import { Report } from "./Runs.tsx";

type Turn = { role: "user" | "assistant"; content: string };
const IDEAS = ["What should I do next?", "Which ad idea should I test first?", "Explain my last audit simply", "What information is missing?"];

export function Ask({ client, model }: { client: Client; model: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const personal = usePersonal();
  const session = useRef(crypto.randomUUID());
  const stop = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { if (turns.length) end.current?.scrollIntoView({ block: "nearest" }); }, [turns, busy]);

  async function ask(q: string) {
    if (!q.trim() || busy) return;
    const next: Turn[] = [...turns, { role: "user", content: q.trim() }];
    setTurns(next); setDraft(""); setBusy(true); setProblem("");
    const control = (stop.current = new AbortController());
    try {
      const r = await personal.ask((choice) => api<{ answer: string }>("POST", "/ask", { clientId: client.id, session: session.current, model: model || undefined, turns: next.slice(-11), personal: choice }, control.signal));
      if (r) setTurns([...next, { role: "assistant", content: r.answer }]); else { setTurns(turns); setDraft(q); }
    } catch (e) { setTurns(turns); setDraft(q); setProblem(control.signal.aborted ? "Stopped." : (e as Error).message); }
    setBusy(false);
  }
  return (
    <section className="chat">
      <h1>Ask about {client.name}</h1>
      <p className="lead">Answers use the client details and the latest report from each workflow. Leaving this page clears the chat.</p>
      {turns.length === 0 && <div className="ideas">{IDEAS.map((i) => <button key={i} className="btn second" onClick={() => ask(i)}>{i}</button>)}</div>}
      <div role="log" aria-label="Chat">{turns.map((t, i) => t.role === "user" ? <p key={i} className="mine">{t.content}</p> : <Report key={i} text={t.content} />)}{busy && !personal.found && <p className="quiet">Thinking…</p>}</div>
      <PersonalWarning {...personal} />
      {problem && <p role="alert" className="problem">{problem}</p>}
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (busy) stop.current?.abort(); else void ask(draft); }}>
        <label htmlFor="q">Your question</label>
        <div className="row"><textarea id="q" rows={2} maxLength={4000} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(draft); } }} /><button className="btn" disabled={busy ? !!personal.found : !draft.trim()}>{busy ? "Stop" : "Ask"}</button></div>
      </form>
      <div ref={end} />
    </section>
  );
}
