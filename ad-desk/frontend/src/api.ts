import { useCallback, useEffect, useState } from "react";

export interface Economics { orderValue: number; marginPct: number; delivery: number; returnPct: number; returnCost: number; adTaxPct: number; agencyFee: number }
export interface Profit { contribution: number; returns: number; breakEvenCpa: number | null; breakEvenRoas: number | null; ordersToCoverFee: number | null }
export interface Client { id: string; name: string; website: string; country: string; currency: string; industry: string; product: string; audience: string; offer: string; voice: string; notes: string; economics: Economics | null; brandProfile: string | null; profit: Profit | null }
export interface Field { name: string; label: string; type: "text" | "textarea" | "number" | "select" | "ads" | "file"; hint?: string; required?: boolean; options?: { value: string; label: string }[]; initial?: string; min?: number; max?: number; max_length?: number }
export interface Workflow { id: string; name: string; result: string; about: string; fields: Field[]; steps: { label: string; uses: string }[][] }
export interface Me { id: string; name: string; username: string; role: "admin" | "member"; mustChange: boolean; dailyLimit: number; usedToday: number }
export interface Person extends Me { active: boolean; clients: string[]; created: string }
export interface Session { user: Me | null; needsSetup: boolean; needsCode: boolean }
export interface Personal { kind: string; count: number; examples: string[] }
export interface Model { id: string; name: string; recommended: boolean; provider: "opencode" | "claude" }
export interface Setup { hasKey: boolean; keys: { opencode: boolean; claude: boolean }; plan: "go" | "zen"; model: string; checkModel: string; industries: string[]; workflows: Workflow[]; unavailable: { id: string; reason: string }[] }
export type Status = "waiting" | "running" | "done" | "failed" | "stopped";
export interface Step { id: string; label: string; uses: string; stage: number; status: Status; output?: { markdown: string }; partial?: string; error?: string; tokens?: { input: number; output: number }; ms?: number }
export interface Run { id: string; clientId: string; clientName: string; workflow: string; workflowName: string; model: string; status: Status; error?: string; input?: Record<string, unknown>; steps: Step[]; created: string; finished?: string; by?: { id: string; name: string } }

export class ApiError extends Error { personal?: Personal[] }
// Told when a sign-in has ended, so the app can show the sign-in page again.
let onSignedOut = () => {};
export const whenSignedOut = (f: () => void) => { onSignedOut = f; };

export async function api<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, signal, headers: method === "GET" ? undefined : { "content-type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
  } catch (e) { if (signal?.aborted) throw e; throw new Error("The backend is not answering. Check that it is running, then try again."); }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== "/login") onSignedOut();
  if (!res.ok) { const e = new ApiError(data?.message ?? "The backend is not answering. Check that it is running, then try again."); e.personal = data?.personal; throw e; }
  return data as T;
}

// Loads once, then again every few seconds while `again` says so.
export function useLoad<T>(path: string | null, again?: (data: T) => boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  useEffect(() => {
    if (!path) return;
    let live = true; let timer: ReturnType<typeof setTimeout>;
    const go = () => api<T>("GET", path).then((d) => { if (!live) return; setData(d); setError(""); if (again?.(d)) timer = setTimeout(go, 1200); })
      .catch((e) => { if (!live) return; setError(e.message); if (again) timer = setTimeout(go, 4000); });
    void go();
    return () => { live = false; clearTimeout(timer); };
  }, [path, turn]); // `again` is a plain rule that never changes
  return { data, error, reload };
}

export const go = (to: string) => { location.hash = to; };
export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const money = (n: number, currency: string) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(n); } catch { return `${n} ${currency}`; } };
export const STATUS: Record<Status, string> = { waiting: "Waiting", running: "Working", done: "Done", failed: "Failed", stopped: "Stopped" };
