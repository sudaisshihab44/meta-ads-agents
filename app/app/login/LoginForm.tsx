"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { linkErrorMessage } from "@/lib/auth/link-error";
import { safeNextPath } from "@/lib/auth/next-path";
import { otpErrorMessage } from "@/lib/auth/otp-error";
import { passwordErrorMessage } from "@/lib/auth/password-error";
import { browserSupabase } from "@/lib/auth/supabase-browser";

const FIELD = "field";

export function LoginForm() {
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const linkProblem = linkErrorMessage(params.get("error"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"password" | "link" | null>(null);
  const [problem, setProblem] = useState<string | null>(linkProblem);
  const [linkSent, setLinkSent] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("password");
    setProblem(null);
    try {
      const { error } = await browserSupabase().auth.signInWithPassword({ email, password });
      if (!error) {
        window.location.assign(next); // full load, so the server sees the new session
        return;
      }
      setProblem(passwordErrorMessage(error.code));
    } catch {
      setProblem(passwordErrorMessage(undefined));
    }
    setBusy(null);
  }

  async function emailLink(event: React.MouseEvent<HTMLButtonElement>) {
    const emailField = event.currentTarget.form?.elements.namedItem("email");
    if (emailField instanceof HTMLInputElement && !emailField.reportValidity()) return;
    setBusy("link");
    setProblem(null);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await browserSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: false },
    });
    if (error) setProblem(otpErrorMessage(error.code, process.env.NODE_ENV === "development"));
    else setLinkSent(true);
    setBusy(null);
  }

  if (linkSent) {
    return <p role="status" className="text-sm">If that email has an account, a sign-in link is on its way. Open it once, in this same browser.</p>;
  }

  return (
    <form onSubmit={signIn} className="flex flex-col gap-3">
      {problem && <p role="alert" className="text-sm text-[var(--bad)]">{problem}</p>}
      <label htmlFor="email" className="text-sm font-medium">Email</label>
      <input id="email" name="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
      <label htmlFor="password" className="text-sm font-medium">Password</label>
      <input id="password" name="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
      <button type="submit" disabled={busy !== null} className="btn mt-2">
        {busy === "password" ? "Signing in…" : "Sign in"}
      </button>
      <button type="button" onClick={emailLink} disabled={busy !== null} className="min-h-11 text-sm text-[var(--muted)] underline disabled:opacity-60">
        {busy === "link" ? "Sending…" : "Email me a link instead"}
      </button>
    </form>
  );
}
