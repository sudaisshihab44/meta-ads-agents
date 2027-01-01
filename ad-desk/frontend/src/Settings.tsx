import { useState } from "react";
import { api, useLoad, when, type Me, type Model, type Setup } from "./api.ts";
import { PasswordForm } from "./SignIn.tsx";

type Window = { status: string; percent: number; resetsAt?: string };
const NAMES: Record<string, string> = { rolling: "Last 5 hours", weekly: "This week", monthly: "This month" };

function Key({ provider, name, setting, set, detail }: { provider: "opencode" | "claude"; name: string; setting: string; set: boolean; detail: string }) {
  const [usage, setUsage] = useState<Record<string, Window> | null>(null);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true); setNote(null); setUsage(null);
    try { const r = await api<{ usage: Record<string, Window> | null }>("POST", "/check-key", { provider }); setUsage(r.usage); setNote({ bad: false, text: r.usage || provider === "claude" ? "The key works." : "A key is set. Pay-per-use keys are only checked when an agent runs." }); }
    catch (e) { setNote({ bad: true, text: (e as Error).message }); }
    setBusy(false);
  }
  return (
    <div className="key">
      <h3>{name}</h3>
      <p>{set ? `A key is set. ${detail}` : <>Not set. Paste a key after <code>{setting}=</code> in <code>backend/.env</code>, then restart the app. {detail}</>}</p>
      {set && <div><button className="btn second" disabled={busy} onClick={check}>{busy ? "Checking…" : `Check ${name} key`}</button></div>}
      {note && <p role={note.bad ? "alert" : "status"} className={note.bad ? "problem" : "good"}>{note.text}</p>}
      {usage && <div className="usage">{Object.entries(usage).map(([k, u]) => <div key={k}><label htmlFor={k}>{NAMES[k] ?? k}: {u.percent}% used{u.resetsAt && `, resets ${when(u.resetsAt)}`}</label><progress id={k} max={100} value={u.percent} /></div>)}</div>}
    </div>
  );
}

export function Settings({ me, setup, model, setModel, checker, setChecker }: { me: Me; setup: Setup; model: string; setModel: (m: string) => void; checker: string; setChecker: (m: string) => void }) {
  const models = useLoad<Model[]>("/models");
  const [changed, setChanged] = useState(false);
  const choices = (provider: Model["provider"]) => models.data?.filter((m) => m.provider === provider) ?? [];
  const pick = (id: string, label: string, hint: string, value: string, set: (m: string) => void, standard: string) => (
    <div className="field"><label htmlFor={id}>{label}</label><p className="hint" id={`${id}-h`}>{hint}</p>
      <select id={id} aria-describedby={`${id}-h`} value={value} onChange={(e) => set(e.target.value)}><option value="">Default ({standard})</option>
        {value && models.data && !models.data.some((m) => m.id === value) && <option value={value}>{value} (not available)</option>}
        {(["opencode", "claude"] as const).map((p) => choices(p).length > 0 && <optgroup key={p} label={p === "claude" ? "Claude, billed by Anthropic" : "OpenCode"}>{choices(p).map((m) => <option key={m.id} value={m.id}>{m.name}{m.recommended ? " (recommended)" : ""}</option>)}</optgroup>)}</select></div>
  );
  return (
    <>
      <h1>Settings</h1>
      <section className="form">
        <h2>Models</h2>
        {pick("model", "Model for new runs and questions", "Saved in this browser only. Models that train on what you send are left out.", model, setModel, setup.model)}
        {pick("checker", "Model for final checks", "A different model from the one above is more likely to notice its mistakes.", checker, setChecker, setup.checkModel)}
        {models.error && <p role="alert" className="problem">{models.error}</p>}
      </section>
      {me.role === "admin" && <section className="form">
        <h2>AI keys</h2><p className="hint">Use either one, or both. Keys stay on the backend and are never sent to this page.</p>
        <Key provider="opencode" name={setup.plan === "go" ? "OpenCode Go" : "OpenCode"} setting="OPENCODE_API_KEY" set={setup.keys.opencode} detail="" />
        <Key provider="claude" name="Claude" setting="ANTHROPIC_API_KEY" set={setup.keys.claude} detail="Claude is paid for by use in the Claude Console, separately from a claude.ai plan." />
      </section>}
      <section className="form">
        <h2>Your account</h2>
        <p>Signed in as {me.username}. You had used {me.usedToday} of {me.dailyLimit} AI uses today when this page loaded.</p>
        <PasswordForm label="Change password" done={() => setChanged(true)} />
        {changed && <p role="status" className="good">Password changed. Other browsers were signed out.</p>}
      </section>
    </>
  );
}
