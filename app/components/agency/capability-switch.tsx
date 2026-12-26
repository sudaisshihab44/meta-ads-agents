"use client";

import { useActionState } from "react";
import { setCapabilityAction, type FormState } from "@/app/agency/actions";

const IDLE: FormState = { status: "idle", message: "", values: {} };

export function CapabilitySwitch({ id, enabled, disabled }: { id: string; enabled: boolean; disabled: boolean }) {
  const [state, action, pending] = useActionState(setCapabilityAction, IDLE);
  return (
    <form action={action} className="shrink-0 text-right">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="enabled" value={String(!enabled)} />
      <button type="submit" role="switch" aria-checked={enabled} aria-label={id} disabled={disabled || pending} className="group inline-flex min-h-11 items-center gap-2 text-sm disabled:opacity-55">
        <span className="w-6 text-[var(--muted)]">{enabled ? "On" : "Off"}</span>
        <span className={`relative h-6 w-11 rounded-full transition-colors ${enabled ? "bg-[var(--accent)]" : "bg-[#857d94]"}`}>
          <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${enabled ? "translate-x-5" : ""}`} />
        </span>
      </button>
      {state.status === "error" && <p role="alert" className="text-sm text-[var(--bad)]">{state.message}</p>}
    </form>
  );
}
