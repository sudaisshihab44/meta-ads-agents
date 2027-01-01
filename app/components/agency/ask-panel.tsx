"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { MAX_QUESTION, recentTurns, type Turn } from "@/lib/ask/question";

const IDEAS = ["What should I do next?", "Write 3 ad ideas", "What can I learn from competitors?", "Explain my ad results"];

const bold = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));

// Claude's answer is always shown as text, never as HTML.
function Answer({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = /^[-*•]\s+(.*)/.exec(line);
    if (!line) continue;
    if (item && blocks.at(-1)?.list) blocks.at(-1)!.lines.push(item[1]);
    else blocks.push({ list: !!item, lines: [item ? item[1] : line.replace(/^#+\s*/, "")] });
  }
  return <div className="grid gap-2.5 break-words">{blocks.map((b, i) => (b.list ? <ul key={i} className="list-disc pl-5">{b.lines.map((l, j) => <li key={j}>{bold(l)}</li>)}</ul> : <p key={i}>{bold(b.lines[0])}</p>))}</div>;
}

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
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [turns, live, note]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || live !== null) return;
    const asked: Turn[] = [...turns, { role: "user", content: question }];
    const control = new AbortController();
    stop.current = control;
    setTurns(asked); setDraft(""); setNote(""); setLive("");
    let answer = "", problem = "", end = "";
    try {
      const reply = await fetch("/agency/ask/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clientId: clientId || null, turns: recentTurns(asked) }), signal: control.signal });
      if (!reply.headers.get("content-type")?.includes("ndjson") || !reply.body) {
        problem = (await reply.json().catch(() => null))?.message ?? "You may be signed out. Reload the page, then try again.";
      } else {
        const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader();
        for (let rest = ""; ;) {
          const { done, value } = await reader.read();
          if (done) break;
          const lines = (rest + value).split("\n");
          rest = lines.pop()!;
          for (const l of lines) {
            const e = JSON.parse(l) as { text?: string; left?: number; problem?: string; end?: string };
            if (e.text) { answer += e.text; setLive(answer); }
            if (e.left !== undefined) setLeft(e.left);
            if (e.problem) problem = e.problem;
            if (e.end) end = e.end;
          }
        }
        if (end === "declined") { answer = ""; problem = "Claude could not answer that. Try different words."; }
        else if (end === "cut") problem = "The answer was cut short. Ask for a smaller part.";
        else if (!problem && (!end || !answer)) problem = "The answer stopped early. Try again.";
      }
    } catch {
      problem = control.signal.aborted ? "Stopped." : "Control could not be reached. Check your connection, then try again.";
    }
    if (answer) setTurns([...asked, { role: "assistant", content: answer }]);
    else { setTurns(turns); setDraft((now) => now || question); } // nothing came back, so the question can be sent again
    setNote(problem); setLive(null);
  }

  const busy = live !== null;
  return (
    <section className="panel flex h-[calc(100dvh-190px)] min-h-[500px] flex-col">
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
