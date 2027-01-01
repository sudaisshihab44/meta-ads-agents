import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { App } from "./App.tsx";
import { api, whenSignedOut, type Session } from "./api.ts";

// Decides what someone sees before the app itself: setup, sign-in, or choosing their own password.
export function Gate() {
  const [s, setS] = useState<Session | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(() => api<Session>("GET", "/session").then((x) => { setS(x); setProblem(""); }).catch((e) => setProblem(e.message)), []);
  useEffect(() => { whenSignedOut(() => void load()); void load(); }, [load]);
  const signOut = () => { void api("POST", "/logout").catch(() => {}).then(() => { sessionStorage.clear(); localStorage.removeItem("client"); location.hash = ""; return load(); }); };

  if (problem) return <main className="alone"><h1>Ad Desk can't load</h1><p>{problem}</p><button className="btn" onClick={() => void load()}>Try again</button></main>;
  if (!s) return <main className="alone" aria-busy="true"><p className="quiet">Loading…</p></main>;
  if (s.needsSetup) return <Setup needsCode={s.needsCode} done={load} />;
  if (!s.user) return <SignIn done={load} />;
  if (s.user.mustChange) return <main className="door"><h1>Choose your own password</h1><p className="lead">The one you were given only works once. Nobody else, admins included, can see the new one.</p><PasswordForm label="Save and continue" done={load} /><button className="text-btn" onClick={signOut}>Sign out</button></main>;
  return <App key={s.user.id} me={s.user} signOut={signOut} />;
}

export function useForm(send: (v: Record<string, string>) => Promise<unknown>, done: () => unknown) {
  const [v, setV] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setProblem("");
    try { await send(v); setV({}); await done(); } catch (x) { setProblem((x as Error).message); }
    setBusy(false);
  };
  const field = (k: string, label: string, extra: Record<string, unknown> = {}, hint?: ReactNode) => <div className="field"><label htmlFor={k}>{label}</label>{hint && <p className="hint" id={`${k}-h`}>{hint}</p>}<input id={k} required value={v[k] ?? ""} aria-describedby={hint ? `${k}-h` : undefined} onChange={(e) => { setV((o) => ({ ...o, [k]: e.target.value })); setProblem(""); }} {...extra} /></div>;
  return { submit, field, busy, note: problem && <p role="alert" className="problem">{problem}</p> };
}

const LENGTH = "At least 12 characters. A few random words work well.";

function SignIn({ done }: { done: () => unknown }) {
  const f = useForm((v) => api("POST", "/login", v), done);
  return (
    <main className="door"><p className="brand">Ad Desk</p><h1>Sign in</h1>
      <form className="form" onSubmit={f.submit}>
        {f.field("username", "Username", { autoComplete: "username", autoCapitalize: "none", spellCheck: false, maxLength: 80, autoFocus: true })}
        {f.field("password", "Password", { type: "password", autoComplete: "current-password", maxLength: 200 })}
        {f.note}<button className="btn" disabled={f.busy}>{f.busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="quiet">Forgotten your password? Ask an admin to reset it.</p></main>
  );
}

function Setup({ needsCode, done }: { needsCode: boolean; done: () => unknown }) {
  const f = useForm((v) => api("POST", "/first-admin", v), done);
  return (
    <main className="door"><p className="brand">Ad Desk</p><h1>Create the first admin</h1><p className="lead">Admins add people, choose which clients they see, and read the activity record. Clients and runs already saved here are kept.</p>
      <form className="form" onSubmit={f.submit}>
        {needsCode && f.field("code", "Setup code", { autoComplete: "off", maxLength: 40 }, "Shown in the backend window when the app starts.")}
        {f.field("name", "Your name", { autoComplete: "name", maxLength: 80 })}
        {f.field("username", "Username", { autoComplete: "username", autoCapitalize: "none", spellCheck: false, maxLength: 80 }, "You will sign in with this. An email address is fine.")}
        {f.field("password", "Password", { type: "password", autoComplete: "new-password", minLength: 12, maxLength: 200 }, `${LENGTH} Save it in a password manager.`)}
        {f.note}<button className="btn" disabled={f.busy}>{f.busy ? "Creating…" : "Create admin"}</button>
      </form></main>
  );
}

export function PasswordForm({ label, done }: { label: string; done: () => unknown }) {
  const f = useForm((v) => api("POST", "/password", v), done);
  return (
    <form className="form" onSubmit={f.submit}>
      {f.field("current", "Current password", { type: "password", autoComplete: "current-password", maxLength: 200 })}
      {f.field("next", "New password", { type: "password", autoComplete: "new-password", minLength: 12, maxLength: 200 }, LENGTH)}
      {f.note}<div><button className="btn" disabled={f.busy}>{f.busy ? "Saving…" : label}</button></div>
    </form>
  );
}
