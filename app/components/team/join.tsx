"use client";

import { useState } from "react";
import { joinAction } from "@/app/join/actions";
import { passwordErrorMessage } from "@/lib/auth/password-error";
import { signUpErrorMessage } from "@/lib/auth/signup-error";
import { browserSupabase } from "@/lib/auth/supabase-browser";

const PROBLEMS = {
  ended: "This link has ended. Ask for a new one.",
  "other-email": "This link is for a different email address.",
  already: "This login already belongs to a team in Control.",
  "signed-out": "You are signed out. Sign in below, then try again.",
  failed: "Something went wrong and you have not joined yet. Try again.",
};

const HOME = "/agency";
async function join(token: string): Promise<string> {
  const result = await joinAction(token).catch(() => "failed" as const);
  if (result !== "joined") return PROBLEMS[result];
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the whole page must load again with the new access
  window.location.assign(HOME); // full load, so every page sees the new place on the team
  return "";
}

export function JoinNow({ token, email }: { token: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <>
      <p className="quiet mb-4 break-words">Signed in as {email}.</p>
      {problem && <p role="alert" className="mb-3 text-sm text-[var(--bad)]">{problem}</p>}
      <button type="button" disabled={busy} className="btn" onClick={async () => { setBusy(true); const p = await join(token); setProblem(p); if (p) setBusy(false); }}>{busy ? "Joining…" : "Join the team"}</button>
    </>
  );
}

export function JoinForm({ token, email }: { token: string; email: string }) {
  const [known, setKnown] = useState(false); // has a login already
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [check, setCheck] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setProblem("");
    let said = "";
    try {
      const auth = browserSupabase().auth;
      if (known) {
        const { error } = await auth.signInWithPassword({ email, password });
        said = error ? passwordErrorMessage(error.code) : await join(token);
      } else {
        const back = `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/join/${token}`)}`;
        const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back } });
        if (error?.code === "user_already_exists" || error?.code === "email_exists" || (data.user && !data.user.identities?.length)) { setKnown(true); setPassword(""); said = "This email already has a login. Type its password to join."; }
        else if (error) said = signUpErrorMessage(error.code);
        else if (data.session) said = await join(token);
        else { setCheck(true); return; }
      }
    } catch { said = signUpErrorMessage(undefined); }
    if (said) { setProblem(said); setBusy(false); }
  }

  if (check) return <p role="status">One more step: we sent an email to <b className="break-words">{email}</b>. Open the link in it, in this same browser, then press Join the team.</p>;
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {problem && <p role="alert" className="text-sm text-[var(--bad)]">{problem}</p>}
      <div>
        <label htmlFor="join-email" className="label">Email</label>
        <input id="join-email" type="email" readOnly autoComplete="username" value={email} className="field" />
      </div>
      <div>
        <label htmlFor="join-password" className="label">{known ? "Your password" : "Choose a password"}</label>
        <input id="join-password" type="password" required minLength={known ? undefined : 8} maxLength={72} autoComplete={known ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={known ? undefined : "join-hint"} className="field" />
        {!known && <p id="join-hint" className="hint">At least 8 characters.</p>}
      </div>
      <button type="submit" disabled={busy} className="btn">{busy ? "Joining…" : known ? "Sign in and join" : "Create login and join"}</button>
      <button type="button" disabled={busy} onClick={() => { setKnown(!known); setProblem(""); }} className="min-h-11 text-sm text-[var(--muted)] underline">{known ? "I need a new login" : "I already have a login"}</button>
    </form>
  );
}
