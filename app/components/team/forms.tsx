"use client";

import { useActionState, useState } from "react";
import { cancelInviteAction, changeRoleAction, inviteAction, removePersonAction, type FormState } from "@/app/agency/actions";
import { ROLES } from "@/lib/team/roles";

const IDLE: FormState = { status: "idle", message: "", values: {} };
const QUIET_BAD = "min-h-11 rounded-lg border border-[var(--bad)] px-4 font-semibold text-[var(--bad)] disabled:opacity-60";

function Note({ state }: { state: FormState }) {
  return <p role={state.status === "error" ? "alert" : "status"} className={`text-sm empty:hidden ${state.status === "error" ? "text-[var(--bad)]" : "text-[var(--good)]"}`}>{state.message}</p>;
}

function LinkBox({ token, email }: { token: string; email: string }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const link = `${window.location.origin}/join/${token}`;
  const local = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  return (
    <div className="on-night night-card mt-5 !p-6">
      <p className="subtitle break-words">Link for {email}</p>
      <p className="mt-1 text-[#d9d0ea]">Copy it now. For safety it is not shown again.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <input readOnly aria-label={`Invitation link for ${email}`} value={link} onFocus={(e) => e.target.select()} className="field min-w-0 flex-1 basis-60 text-[var(--ink)]" />
        <button type="button" className="btn btn-sun" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied("yes"), () => setCopied("no"))}>Copy link</button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-[#d9d0ea]">{copied === "yes" ? "Copied." : copied === "no" ? "Could not copy. Select the link and press Ctrl + C." : ""}</p>
      {local && <p className="mt-1 font-semibold text-[var(--sun)]">This link only opens on this computer until Control is online.</p>}
    </div>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteAction, IDLE);
  const v = state.status === "error" ? state.values : {};
  return (
    <>
      <form action={action} className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="invite-email" className="label">Their email</label>
          <input id="invite-email" name="email" type="email" required maxLength={254} autoComplete="off" defaultValue={v.email} className="field" />
        </div>
        <div>
          <label htmlFor="invite-role" className="label">What they can do</label>
          <select key={v.role ?? ""} id="invite-role" name="role" defaultValue={v.role ?? "analyst"} className="field">{[...ROLES].reverse().map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button type="submit" disabled={pending} className="btn">{pending ? "Making the link…" : "Make a link"}</button>
          <Note state={state} />
        </div>
      </form>
      {state.status === "ok" && !pending && <LinkBox key={state.values.token} token={state.values.token} email={state.values.email} />}
    </>
  );
}

export function PersonForm({ person }: { person: { id: string; email: string; role: string } }) {
  const [state, action, pending] = useActionState(changeRoleAction, IDLE);
  const [removal, remove, removing] = useActionState(removePersonAction, IDLE);
  const id = `role-${person.id}`;
  return (
    <div className="flex flex-wrap items-start gap-3">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="personId" value={person.id} />
        <label htmlFor={id} className="sr-only">What {person.email} can do</label>
        <select id={id} name="role" defaultValue={person.role} className="field !w-auto">{ROLES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        <button type="submit" disabled={pending} className="chip">{pending ? "Saving…" : "Save"}</button>
        <Note state={state} />
      </form>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-[var(--muted)] underline">Remove</summary>
        <form action={remove} className="mt-2 flex max-w-xs flex-col items-start gap-2 text-sm">
          <input type="hidden" name="personId" value={person.id} />
          <span>They lose access at once. Competitors and ads they saved stay.</span>
          <button type="submit" disabled={removing} aria-label={`Remove ${person.email} from the team`} className={QUIET_BAD}>{removing ? "Removing…" : "Remove from team"}</button>
          <Note state={removal} />
        </form>
      </details>
    </div>
  );
}

export function CancelInviteForm({ invite }: { invite: { id: string; email: string } }) {
  const [state, action, pending] = useActionState(cancelInviteAction, IDLE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="inviteId" value={invite.id} />
      <Note state={state} />
      <button type="submit" disabled={pending} aria-label={`Cancel the invitation for ${invite.email}`} className={QUIET_BAD}>{pending ? "Cancelling…" : "Cancel invitation"}</button>
    </form>
  );
}
