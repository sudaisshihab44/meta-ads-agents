"use client";

import { useEffect, useRef, useState } from "react";
import { Answer } from "@/components/agency/answer";
import { MAX_QUESTION, recentTurns, type Turn } from "@/lib/ask/question";
import { readAnswer } from "@/lib/ask/read-stream";

const IDEAS = ["What should I do next?", "Write 3 ad ideas", "What can I learn from competitors?", "Explain my ad results"];

export function AskPanel({ clients, left: startLeft }: { clients: { id: string; name: string }[]; left: number }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [clientId, setClientId] = useState(clients.length === 1 ? clients[0].id : "");
  const [live, setLive] = useState<string | null>(null); // the answer being written; null when idle
  const [note, setNote] = useState("");
  const [left, setLeft] = useState(startLeft);
  const stop = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { if (turns.length) log.current?.scrollTo({ top: log.current.scrollHeight }); }, [turns, live, note]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || live !== null) return;
    const asked: Turn[] = [...turns, { role: "user", content: question }];
    const control = new AbortController();
    stop.current = control;
    setTurns(asked); setDraft(""); setNote(""); setLive("");
    const { answer, problem } = await readAnswer("/agency/ask/answer", { clientId: clientId || null, turns: recentTurns(asked) }, control.signal, (line, soFar) => {
      if (line.text) setLive(soFar);
      if (line.left !== undefined) setLeft(line.left);
    });
    if (answer) setTurns([...asked, { role: "assistant", content: answer }]);
    else { setTurns(turns); setDraft((now) => now || question); } // nothing came back, so the question can be sent again
    setNote(problem); setLive(null);
  }

  const busy = live !== null;
  return (
    <section className="panel flex h-[calc(100dvh-260px)] min-h-[460px] flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--line)] p-4">
        <div className="min-w-0 max-w-full">
          <label htmlFor="ask-client" className="label">About</label>
          <select id="ask-client" className="field" value={clientId} disabled={busy} onChange={(e) => { setClientId(e.target.value); setTurns([]); setNote(""); }}>
            <option value="">All clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-4">
          <span className="quiet">{left} {left === 1 ? "question" : "questions"} left today</span>
          {turns.length > 0 && !busy && <button type="button" className="link min-h-11 text-sm" onClick={() => { setTurns([]); setNote(""); }}>Clear chat</button>}
        </div>
      </div>
      <div ref={log} tabIndex={0} role="log" aria-label="Chat" className="flex flex-1 flex-col gap-5 overflow-y-auto p-4 sm:p-6">
        {turns.length === 0 && !busy && (
          <div className="my-auto">
            <h2 className="subtitle">What do you want to work out?</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{IDEAS.map((idea) => <button key={idea} type="button" disabled={left === 0} onClick={() => ask(idea)} className="panel min-h-14 px-4 text-left font-semibold text-[#6527d3] hover:border-[var(--accent)] disabled:opacity-60">{idea}</button>)}</div>
          </div>
        )}
        {turns.map((t, i) => (t.role === "user"
          ? <p key={i} className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-xl bg-[var(--night)] px-4 py-2.5 text-white">{t.content}</p>
          : <div key={i} className="max-w-[72ch]"><Answer text={t.content} /></div>))}
        {busy && (live ? <div className="max-w-[72ch]"><Answer text={live} /></div> : <p className="quiet">Thinking…</p>)}
        {note && <p role="status" className="font-semibold text-[var(--bad)]">{note}</p>}
      </div>
      <form className="flex items-end gap-2 border-t border-[var(--line)] p-4" onSubmit={(e) => { e.preventDefault(); if (busy) stop.current?.abort(); else void ask(draft); }}>
        <div className="min-w-0 flex-1">
          <label htmlFor="ask-question" className="label">Your question</label>
          <textarea id="ask-question" className="field block resize-none" rows={2} maxLength={MAX_QUESTION} value={draft} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(draft); } }} />
        </div>
        <button className="btn btn-sun" disabled={!busy && (left === 0 || !draft.trim())}>{busy ? "Stop" : "Ask"}</button>
      </form>
    </section>
  );
}
