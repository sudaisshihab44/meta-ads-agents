"use client";

import { useActionState } from "react";
import { disconnectAction, linkAccountAction, syncAction, type FormState } from "@/app/agency/actions";

const IDLE: FormState = { status: "idle", message: "", values: {} };

function Note({ state }: { state: FormState }) {
  return <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-[var(--bad)]" : "text-[var(--good)]"}`}>{state.message}</p>;
}

export function RefreshForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState(syncAction, IDLE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="clientId" value={clientId} />
      <button type="submit" disabled={pending} className="btn">{pending ? "Loading from Meta…" : "Refresh from Meta"}</button>
      <Note state={state} />
    </form>
  );
}

export function LinkAccountForm({ client, current, accounts }: { client: { id: string; name: string }; current: string; accounts: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(linkAccountAction, IDLE);
  const id = `account-${client.id}`;
  return (
    <form action={action} className="p-5">
      <input type="hidden" name="clientId" value={client.id} />
      <label htmlFor={id} className="label break-words">{client.name}</label>
      <div className="flex flex-wrap items-center gap-3">
        <select key={`${current}-${state.values.accountId ?? ""}`} id={id} name="accountId" defaultValue={state.values.accountId ?? current} className="field max-w-md">
          <option value="">No ad account</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <button type="submit" disabled={pending} className="btn">{pending ? "Loading from Meta…" : "Save"}</button>
        <Note state={state} />
      </div>
    </form>
  );
}

export function DisconnectForm({ connected }: { connected: boolean }) {
  const [state, action, pending] = useActionState(disconnectAction, IDLE);
  if (!connected) return <Note state={state} />; // stays on the page so the result can be read
  return (
    <details>
      <summary className="cursor-pointer text-sm text-[var(--muted)] underline">Disconnect Meta</summary>
      <form action={action} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <span>This ends Control&apos;s access and deletes the loaded campaigns and results from this app. Your ads on Meta are not touched.</span>
        <button type="submit" disabled={pending} className="min-h-11 rounded-lg border border-[var(--bad)] px-4 font-semibold text-[var(--bad)] disabled:opacity-60">{pending ? "Disconnecting…" : "Disconnect"}</button>
        <Note state={state} />
      </form>
    </details>
  );
}
