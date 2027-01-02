"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { clearChatAction, keepAnswerAction, settleHandoffAction } from "@/app/agency/actions";
import { Answer } from "@/components/agency/answer";
import { CapabilitySwitch } from "@/components/agency/capability-switch";
import { findCapability } from "@/lib/agents/catalog";
import type { Exchange } from "@/lib/agents/chats";
import { findMember, LEAD, ROOMS, splitAnswer, TEAM, type Handoff, type Member } from "@/lib/agents/team";
import { MAX_QUESTION } from "@/lib/ask/question";
import { readAnswer } from "@/lib/ask/read-stream";
import { LOOKS, ROOM_LOOKS } from "./looks";
import { Stage } from "./stage";

interface Job { question: string; text: string; step: "sending" | "thinking" | "writing" }
type Tab = "chat" | "results" | "skills";
type Waiting = Handoff & { from: Member; exchange: string };
interface Props { clients: { id: string; name: string }[]; clientId: string; chats: Exchange[]; enabled: string[]; canEdit: boolean; ready: boolean; left: number }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Face({ member, size = 36 }: { member: Member; size?: number }) {
  const look = LOOKS[member.id];
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.42, background: look.top, color: look.top === "#ffb224" ? "#1d1230" : "#fff" }}>{member.name[0]}</span>;
}

export function Office({ clients, clientId, chats, enabled, canEdit, ready, left: startLeft }: Props) {
  const router = useRouter();
  const [room, setRoom] = useState<string | null>(null);
  const [who, setWho] = useState(LEAD);
  const [tab, setTab] = useState<Tab>("chat");
  const [list, setList] = useState(chats);
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [left, setLeft] = useState(startLeft);
  const [clearing, setClearing] = useState(false);
  const running = useRef(new Map<string, AbortController>());
  const open = useRef(who); // who is on screen when an answer arrives
  const frame = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const on = useMemo(() => new Set([LEAD, ...enabled]), [enabled]);
  const member = findMember(who)!;
  const job = jobs[who];
  const busy = Object.keys(jobs).length > 0;
  const thread = list.filter((e) => e.agent === who);
  const results = list.filter((e) => e.kept);
  const client = clients.find((c) => c.id === clientId);

  // Next.js keeps a page you left in memory, so the full-width layout is switched off on the way out.
  useLayoutEffect(() => {
    const main = frame.current?.closest("main");
    main?.classList.add("has-office");
    return () => main?.classList.remove("has-office");
  }, []);
  useEffect(() => { const all = running.current; return () => { for (const c of all.values()) c.abort(); }; }, []);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [who, tab, thread.length, job?.text, job?.step]);

  // Jobs an agent suggested for a teammate, from each agent's newest answer, still waiting for a yes.
  const waiting = useMemo(() => TEAM.flatMap((from): Waiting[] => {
    const newest = list.findLast((e) => e.agent === from.id);
    if (!newest?.id || newest.ending === "stopped") return [];
    return splitAnswer(from.id, newest.answer).handoffs.filter((h) => !newest.settled.includes(h.index) && on.has(h.to)).map((h) => ({ ...h, from, exchange: newest.id }));
  }), [list, on]);
  const next = waiting.find((w) => w.from.id === who) ?? waiting[0];
  const states = useMemo(() => Object.fromEntries(TEAM.map((m) => [m.id, { working: Boolean(jobs[m.id]), off: !on.has(m.id), selected: m.id === who }])), [jobs, on, who]);

  function choose(id: string, goTo?: string | null) {
    open.current = id;
    setWho(id); setClearing(false);
    setTab((t) => (t === "results" ? "chat" : t));
    setUnread((u) => new Set([...u].filter((x) => x !== id)));
    if (goTo !== undefined) setRoom(goTo);
    else setRoom((r) => (r === null ? null : findMember(id)!.room));
  }

  async function send(to: string, raw: string) {
    const question = raw.trim().slice(0, MAX_QUESTION);
    if (!question || running.current.has(to) || !ready || left === 0) return;
    const control = new AbortController();
    running.current.set(to, control);
    const put = (change: Partial<Job>) => setJobs((j) => (j[to] ? { ...j, [to]: { ...j[to], ...change } } : j));
    setJobs((j) => ({ ...j, [to]: { question, text: "", step: "sending" } }));
    setNotes((n) => ({ ...n, [to]: "" }));
    let saved: Exchange | null = null;
    const { answer, problem, stopped } = await readAnswer("/agency/agents/answer", { agent: to, clientId: clientId || null, question }, control.signal, (line, soFar) => {
      if (line.left !== undefined) setLeft(line.left);
      if (line.step === "thinking") put({ step: "thinking" });
      if (line.text) put({ step: "writing", text: soFar });
      if (line.saved) saved = line.saved as Exchange;
    });
    running.current.delete(to);
    // A stopped answer is saved too, but its number never reaches the browser, so it cannot be changed until a reload.
    const done = saved ?? (answer && stopped ? { id: "", agent: to, question, answer, ending: "stopped" as const, tookMs: 0, kept: false, settled: [], atMs: 0 } : null);
    if (done) setList((l) => [...l, done]);
    else setDrafts((d) => ({ ...d, [to]: d[to] || question })); // nothing came back, so it can be sent again
    setNotes((n) => ({ ...n, [to]: stopped && answer ? "" : problem }));
    setJobs((j) => Object.fromEntries(Object.entries(j).filter(([id]) => id !== to)));
    if (open.current !== to) setUnread((u) => new Set(u).add(to));
  }

  function submit() {
    const draft = drafts[who] ?? "";
    // "@Meera write three ads" goes to Meera, whoever is open.
    const named = /^@([A-Za-z]+)[\s:,]+([^]+)/.exec(draft.trim());
    const other = named && TEAM.find((m) => m.name.toLowerCase() === named[1].toLowerCase());
    const to = other ? other.id : who;
    if (!on.has(to)) { setNotes((n) => ({ ...n, [who]: `${findMember(to)!.name} is switched off. Switch ${findMember(to)!.name} on under Skills.` })); return; }
    if (running.current.has(to)) return;
    setDrafts((d) => ({ ...d, [who]: "" }));
    if (to !== who) choose(to);
    setTab("chat");
    void send(to, other ? named![2] : draft);
  }

  function settle(w: Waiting) {
    setList((l) => l.map((e) => (e.id === w.exchange ? { ...e, settled: [...e.settled, w.index] } : e)));
    void settleHandoffAction(w.exchange, w.index);
  }
  function approve(w: Waiting) { settle(w); void send(w.to, w.task); }
  function edit(w: Waiting) { settle(w); setDrafts((d) => ({ ...d, [w.to]: w.task })); choose(w.to); setTab("chat"); requestAnimationFrame(() => input.current?.focus()); }

  async function keep(e: Exchange) {
    const change = (kept: boolean) => setList((l) => l.map((x) => (x.id === e.id ? { ...x, kept } : x)));
    change(!e.kept);
    if (!(await keepAnswerAction(e.id, !e.kept))) change(e.kept);
  }
  async function clear() {
    setClearing(false);
    if (await clearChatAction(who, clientId || null)) setList((l) => l.filter((e) => e.agent !== who || e.kept));
    else setNotes((n) => ({ ...n, [who]: "The chat could not be cleared. Try again." }));
  }

  const askFirst = (w: Waiting, small: boolean) => (
    <>
      <p className="flex items-center gap-2 text-[13px]"><strong className="rounded bg-[var(--night)] px-1.5 py-0.5 text-white">Needs you</strong><span>{w.from.name} to {findMember(w.to)!.name}</span></p>
      <p className={`mt-2 break-words text-left ${small ? "line-clamp-3 text-sm" : ""}`}>{w.task}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="office-pill bg-[var(--accent)] text-white hover:bg-[#6527d3] disabled:opacity-55" disabled={Boolean(jobs[w.to]) || left === 0 || !ready} onClick={() => approve(w)}>Approve</button>
        <button type="button" className="office-pill border border-[var(--line)] bg-white hover:border-[var(--accent)]" onClick={() => edit(w)}>Edit first</button>
        {!small && <button type="button" className="office-pill text-[var(--muted)] underline underline-offset-4" onClick={() => settle(w)}>Dismiss</button>}
      </div>
    </>
  );

  const label = (m: Member) => {
    const working = jobs[m.id];
    const bubble = next?.from.id === m.id && (room === null || m.room === room);
    return (
      <>
        {bubble ? <><div className="office-bubble office-bubble-ask">{askFirst(next, true)}</div><button type="button" className="office-bubble office-bubble-mini" onClick={() => { choose(m.id); setTab("chat"); }}>Needs you</button></>
          : working ? <div className="office-bubble"><span className="office-dots" aria-hidden><i /><i /><i /></span>{working.step === "writing" ? "Writing" : "Thinking"}</div> : null}
        <button type="button" onClick={() => choose(m.id)} aria-pressed={m.id === who} className="office-name" data-on={m.id === who} data-off={!on.has(m.id)}>
          {(unread.has(m.id)) && <i aria-label="New answer" className="h-2 w-2 rounded-full bg-[#e5484d]" />}
          <strong>{m.name}</strong><span className="office-role">{on.has(m.id) ? m.role : "Off"}</span>
        </button>
      </>
    );
  };

  const shown = room ? TEAM.filter((m) => m.room === room) : TEAM;
  const roomButton = (id: string | null, name: string, members: Member[]) => {
    const active = room === id;
    const alerts = members.filter((m) => unread.has(m.id) || waiting.some((w) => w.from.id === m.id)).length;
    const at = members.filter((m) => jobs[m.id]).length;
    return (
      <li key={name} className="office-room" data-on={active}>
        <button type="button" aria-pressed={active} onClick={() => (id === null ? setRoom(null) : choose(members.some((m) => m.id === who) ? who : members[0].id, id))} className="flex w-full items-center gap-3 text-left">
          <span aria-hidden className="office-swatch" style={{ background: id ? ROOM_LOOKS[id].tint : "linear-gradient(135deg,#cdbcf3 25%,#f9d28b 25% 50%,#a9c6f5 50% 75%,#a9dccb 75%)" }} />
          <span className="min-w-0"><span className="flex items-center gap-1.5 font-semibold">{name}{alerts > 0 && <i aria-label={`${alerts} waiting`} className="h-2 w-2 rounded-full bg-[#e5484d]" />}</span>
            <span className="office-room-sub quiet block">{at ? `${at} working` : plural(members.length, "agent")}</span></span>
        </button>
        {active && id && (
          <ul className="office-members">{members.map((m) => <li key={m.id}><button type="button" onClick={() => choose(m.id)} aria-pressed={m.id === who} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-[15px] hover:bg-[#f3eefc] aria-pressed:font-semibold"><Face member={m} size={24} />{m.name}</button></li>)}</ul>
        )}
      </li>
    );
  };

  const steps = job && [
    ["Message received", job.step !== "sending"],
    [client ? `Read ${client.name}'s saved numbers` : "Read every client's saved numbers", job.step !== "sending"],
    ["Thinking it through", job.step === "writing"],
    ["Writing the answer", false],
  ] as const;
  const currentStep = steps?.findIndex(([, done]) => !done);
  const noKey = <p className="rounded-lg bg-[#fff3d6] p-4">The team needs a Claude key before it can answer. <Link href="/agency/ask" className="link">See how to add one</Link></p>;

  const exchange = (e: Exchange, i: number) => {
    const { text, handoffs } = splitAnswer(e.agent, e.answer);
    return (
      <li key={e.id || `s${i}`} className="grid gap-3">
        <p className="max-w-[88%] justify-self-end whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-[var(--night)] px-3.5 py-2.5 text-white">{e.question}</p>
        <div>
          {text && <Answer text={text} />}
          {handoffs.length > 0 && <p className="quiet mt-2">Suggested {handoffs.map((h) => findMember(h.to)!.name).join(", ")} for the next {handoffs.length === 1 ? "job" : "jobs"}.</p>}
          <Tools e={e} onKeep={keep} />
        </div>
      </li>
    );
  };

  return (
    <div ref={frame} className="office">
      <h1 className="sr-only">Agents and skills</h1>
      <nav aria-label="Rooms" className="office-rooms">
        <p className="subtitle office-rooms-title">Rooms</p>
        <ul className="office-room-list">
          {roomButton(null, "Whole office", TEAM)}
          {ROOMS.map((r) => roomButton(r.id, r.name, TEAM.filter((m) => m.room === r.id)))}
        </ul>
      </nav>

      <section aria-label="Office" className="office-main" data-room={room ? "one" : "all"}>
        <header className="office-head">
          <div className="min-w-0">
            <p className="title !text-[22px]">{room ? ROOMS.find((r) => r.id === room)!.name : "Whole office"}</p>
            <p className="quiet">{room ? ROOMS.find((r) => r.id === room)!.about : plural(shown.length, "agent")}, {ready ? plural(left, "question") + " left today" : "no Claude key yet"}</p>
          </div>
          <div className="w-44 max-w-full">
            <label htmlFor="office-client" className="sr-only">Client</label>
            <select id="office-client" className="field" value={clientId} disabled={busy} onChange={(e) => router.push(`/agency/agents${e.target.value ? `?client=${e.target.value}` : ""}`)}>
              <option value="">All clients</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </header>
        <Stage room={room} states={states} onPick={choose} label={label} raised={next?.from.id ?? null} />
      </section>

      <form className="office-bar" onSubmit={(e) => { e.preventDefault(); if (job) running.current.get(who)?.abort(); else submit(); }}>
        <label htmlFor="office-who" className="sr-only">Agent</label>
        <select id="office-who" className="office-who" value={who} onChange={(e) => choose(e.target.value)}>{TEAM.map((m) => <option key={m.id} value={m.id}>@{m.name}</option>)}</select>
        <label htmlFor="office-text" className="sr-only">Message to {member.name}</label>
        <textarea ref={input} id="office-text" rows={1} maxLength={MAX_QUESTION} value={drafts[who] ?? ""} placeholder={`Message ${member.name}`} onChange={(e) => setDrafts((d) => ({ ...d, [who]: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready && left > 0) submit(); } }} />
        <button className="btn btn-sun shrink-0 !rounded-full" disabled={!job && (!ready || left === 0 || !(drafts[who] ?? "").trim())}>{job ? "Stop" : "Send"}</button>
      </form>

      <section aria-label={`${member.name}, ${member.role}`} className="office-side">
        <div className="flex items-center gap-3 border-b border-[var(--line)] p-4">
          <Face member={member} size={44} />
          <div className="min-w-0 flex-1"><h2 className="subtitle">{member.name}</h2><p className="quiet">{member.role}</p></div>
          <span className="text-sm font-semibold" style={{ color: !on.has(who) ? "var(--muted)" : job ? "#6527d3" : "var(--good)" }}>{!on.has(who) ? "Off" : job ? "Working" : ready ? "Ready" : "Waiting for key"}</span>
        </div>
        <div role="group" aria-label="View" className="flex gap-1 px-4 pt-3">
          {([["chat", "Chat"], ["results", `Results${results.length ? ` (${results.length})` : ""}`], ["skills", "Skills"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className="office-tab">{name}</button>)}
        </div>
        <div ref={log} tabIndex={0} role="region" aria-label={tab} className="office-log">
          {tab === "chat" && (
            <>
              {!ready && noKey}
              {thread.length === 0 && !job && (
                <div>
                  <p>{member.about}</p>
                  <div className="mt-4 grid gap-2">{member.starts.map((s) => <button key={s} type="button" disabled={!ready || left === 0 || !on.has(who)} onClick={() => void send(who, s)} className="min-h-12 rounded-xl border border-[var(--line)] bg-white px-4 py-2 text-left font-semibold text-[#6527d3] hover:border-[var(--accent)] disabled:text-[var(--muted)]">{s}</button>)}</div>
                </div>
              )}
              {thread.length > 0 && <ol className="grid gap-6">{thread.map(exchange)}</ol>}
              {job && steps && (
                <div className="grid gap-3">
                  <p className="max-w-[88%] justify-self-end whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-[var(--night)] px-3.5 py-2.5 text-white">{job.question}</p>
                  <ol className="office-steps" aria-label={`What ${member.name} is doing`}>{steps.map(([name, done], i) => <li key={name} data-state={done ? "done" : i === currentStep ? "now" : "later"}>{name}</li>)}</ol>
                  {job.text && <Answer text={splitAnswer(who, job.text).text} />}
                </div>
              )}
              {notes[who] && <p role="status" className="font-semibold text-[var(--bad)]">{notes[who]}</p>}
              {waiting.filter((w) => w.from.id === who).map((w) => <div key={`${w.exchange}${w.index}`} className="rounded-xl border-2 border-[#c9b3f5] bg-[#faf7ff] p-4">{askFirst(w, false)}</div>)}
              {thread.length > 0 && !job && (clearing
                ? <p className="text-sm">Delete this chat with {member.name}? Saved results stay. <button type="button" className="min-h-11 px-2 font-semibold text-[var(--bad)] underline" onClick={() => void clear()}>Delete chat</button><button type="button" className="link min-h-11 px-2" onClick={() => setClearing(false)}>Keep it</button></p>
                : <button type="button" className="link min-h-11 justify-self-start text-sm" onClick={() => setClearing(true)}>Clear chat</button>)}
            </>
          )}
          {tab === "results" && (results.length === 0
            ? <p className="quiet">Nothing saved yet. Press Save under an answer to keep it here.</p>
            : <ol className="grid gap-4">{results.toReversed().map((e) => (
              <li key={e.id} className="rounded-xl border border-[var(--line)] bg-white p-4">
                <p className="flex items-center gap-2 font-semibold"><Face member={findMember(e.agent)!} size={24} />{findMember(e.agent)!.name}</p>
                <p className="quiet mb-3 mt-1 break-words">{e.question}</p>
                <Answer text={splitAnswer(e.agent, e.answer).text} />
                <Tools e={e} onKeep={keep} />
              </li>))}</ol>)}
          {tab === "skills" && (
            <>
              <p>{member.about}</p>
              <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-white">
                {(who === LEAD ? member.skills : [who, ...member.skills]).map((id) => {
                  const c = findCapability(id)!;
                  return (
                    <li key={id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0"><p className="font-semibold">{id === who ? member.name : c.does}</p><p className="quiet break-words">{id === who ? "Can work and answer" : id}</p>{c.blocked && <p className="mt-1 text-sm font-medium text-[#8a4b00]">{c.blocked}</p>}</div>
                      <CapabilitySwitch id={id} enabled={on.has(id)} disabled={Boolean(c.blocked) || !canEdit} />
                    </li>
                  );
                })}
              </ul>
              {!canEdit && <p className="quiet">Only an owner or manager can change these.</p>}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Tools({ e, onKeep }: { e: Exchange; onKeep: (e: Exchange) => void }) {
  const [copied, setCopied] = useState(false);
  const { text } = splitAnswer(e.agent, e.answer);
  const name = findMember(e.agent)!.name;
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`${e.question}\n\n${text.replaceAll("**", "")}\n`], { type: "text/plain;charset=utf-8" }));
    link.download = `${name.toLowerCase()}-answer.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-4 text-sm">
      {e.id && <button type="button" aria-pressed={e.kept} className="link min-h-11" onClick={() => onKeep(e)}>{e.kept ? "Remove from results" : "Save"}</button>}
      <button type="button" className="link min-h-11" onClick={() => navigator.clipboard.writeText(text.replaceAll("**", "")).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}>{copied ? "Copied" : "Copy"}</button>
      <button type="button" className="link min-h-11" onClick={download}>Download</button>
      <span className="quiet">{e.ending === "stopped" ? "Stopped" : e.ending === "cut" ? "Cut short" : `${Math.max(1, Math.round(e.tookMs / 1000))} s`}</span>
    </div>
  );
}
