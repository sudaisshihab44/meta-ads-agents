import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, useLoad, type Client, type Me, type Person } from "./api.ts";

type Draft = { id?: string; name: string; username: string; role: "admin" | "member"; dailyLimit: string; clients: string[]; active: boolean };
const blank: Draft = { name: "", username: "", role: "member", dailyLimit: "40", clients: [], active: true };

export function People({ me, clients }: { me: Me; clients: Client[] }) {
  const { data, error, reload } = useLoad<Person[]>("/users");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [given, setGiven] = useState<{ name: string; username: string; password: string } | null>(null);
  const [note, setNote] = useState("");
  const names = (p: Person) => (p.role === "admin" ? "All clients" : clients.filter((c) => p.clients.includes(c.id)).map((c) => c.name).join(", ") || "None yet");
  async function reset(p: Person) {
    if (!confirm(`Reset the password for ${p.name}? They will be signed out and need the new one from you.`)) return;
    setNote("");
    try { const r = await api<{ password: string }>("POST", `/users/${p.id}/reset`); setGiven({ ...p, password: r.password }); reload(); } catch (e) { setNote((e as Error).message); }
  }
  if (draft) return <PersonForm key={draft.id ?? "new"} start={draft} clients={clients} close={() => setDraft(null)} saved={(g) => { setDraft(null); setGiven(g); reload(); }} />;
  return (
    <>
      <div className="run-head"><div><h1>People</h1><p className="lead">Members only see the clients you give them. Admins see everything.</p></div><button className="btn" onClick={() => { setGiven(null); setDraft(blank); }}>Add a person</button></div>
      {given && <Given {...given} close={() => setGiven(null)} />}
      {(note || error) && <p role="alert" className="problem">{note || error}</p>}
      {data && <div className="scroll"><table className="runs"><thead><tr><th>Name</th><th>Role</th><th>Clients</th><th>AI uses today</th><th>Access</th><th><span className="sr">Actions</span></th></tr></thead>
        <tbody>{data.map((p) => <tr key={p.id}><td><strong>{p.name}</strong>{p.id === me.id && " (you)"}<br /><span className="quiet">{p.username}</span></td><td>{p.role === "admin" ? "Admin" : "Member"}</td><td>{names(p)}</td><td>{p.usedToday} of {p.dailyLimit}</td><td>{!p.active ? "Switched off" : p.mustChange ? "Not signed in yet" : "Active"}</td>
          <td className="nowrap"><button className="text-btn" aria-label={`Edit ${p.name}`} onClick={() => { setGiven(null); setDraft({ ...p, dailyLimit: String(p.dailyLimit) }); }}>Edit</button>{p.id !== me.id && <> <button className="text-btn" aria-label={`Reset password for ${p.name}`} onClick={() => reset(p)}>Reset password</button></>}</td></tr>)}</tbody></table></div>}
    </>
  );
}

function Given({ name, username, password, close }: { name: string; username: string; password: string; close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), [password]);
  return <div className="warn calm" role="status" tabIndex={-1} ref={box}><h2>Give {name} this temporary password</h2><p>Username <code>{username}</code>, password <code>{password}</code></p><p>It is shown once. They choose their own when they sign in, so send it privately, not in a group chat.</p><div><button className="btn second" onClick={close}>I've saved it</button></div></div>;
}

function PersonForm({ start, clients, close, saved }: { start: Draft; clients: Client[]; close: () => void; saved: (given: { name: string; username: string; password: string } | null) => void }) {
  const [d, setD] = useState(start);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<Draft>) => { setD((o) => ({ ...o, ...part })); setProblem(""); };
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setProblem("");
    try {
      if (d.id) { await api("PUT", `/users/${d.id}`, d); saved(null); }
      else { const r = await api<{ user: Person; password: string }>("POST", "/users", d); saved({ ...r.user, password: r.password }); }
    } catch (x) { setProblem((x as Error).message); setBusy(false); }
  }
  return (
    <>
      <button className="text-btn" onClick={close}>Back to people</button>
      <h1>{d.id ? `Edit ${start.name}` : "Add a person"}</h1>
      <form className="form gap" onSubmit={save}>
        <div className="field"><label htmlFor="p-name">Name</label><input id="p-name" required maxLength={80} value={d.name} onChange={(e) => set({ name: e.target.value })} autoFocus /></div>
        {!d.id && <div className="field"><label htmlFor="p-user">Username</label><p className="hint" id="p-user-h">They sign in with this. An email address is fine. It can't be changed later.</p><input id="p-user" required minLength={3} maxLength={80} autoCapitalize="none" spellCheck={false} autoComplete="off" aria-describedby="p-user-h" value={d.username} onChange={(e) => set({ username: e.target.value })} /></div>}
        <div className="field"><label htmlFor="p-role">Role</label><p className="hint">Admins can manage people, see every client and read the activity record.</p><select id="p-role" value={d.role} onChange={(e) => set({ role: e.target.value as Draft["role"] })}><option value="member">Member</option><option value="admin">Admin</option></select></div>
        {d.role === "member" && <fieldset className="ticks"><legend>Clients they can see</legend>{clients.length === 0 && <p className="hint">Add a client first.</p>}{clients.map((c) => <label key={c.id}><input type="checkbox" checked={d.clients.includes(c.id)} onChange={(e) => set({ clients: e.target.checked ? [...d.clients, c.id] : d.clients.filter((x) => x !== c.id) })} />{c.name}</label>)}</fieldset>}
        <div className="field"><label htmlFor="p-limit">AI uses a day</label><p className="hint" id="p-limit-h">Each run, final check or question counts as one.</p><input id="p-limit" type="number" required min={0} max={1000} step={1} aria-describedby="p-limit-h" value={d.dailyLimit} onChange={(e) => set({ dailyLimit: e.target.value })} /></div>
        {d.id && <fieldset className="ticks"><legend>Access</legend><label><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />Can sign in</label><p className="hint">Untick this when someone leaves. They are signed out at once, and their work is kept.</p></fieldset>}
        {problem && <p role="alert" className="problem">{problem}</p>}
        <div className="actions"><button className="btn" disabled={busy}>{busy ? "Saving…" : d.id ? "Save changes" : "Add person"}</button><button type="button" className="text-btn" onClick={close}>Cancel</button></div>
      </form>
    </>
  );
}
