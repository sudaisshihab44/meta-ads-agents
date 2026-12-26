import { withUser } from "../db/tenant";
import { agencyContextFor } from "../research/load";
import type { Result } from "../research/manage";
import { CAPABILITIES, findCapability } from "./catalog";

// Everything usable is on until someone turns it off. Items missing a tool are always off.
export async function enabledCapabilities(userId: string): Promise<Set<string>> {
  const saved = await withUser(userId, async (c) => (await c.query<{ capability: string; enabled: boolean }>("select capability, enabled from capability_settings")).rows);
  const choice = new Map(saved.map((r) => [r.capability, r.enabled]));
  return new Set(CAPABILITIES.filter((c) => !c.blocked && (choice.get(c.id) ?? true)).map((c) => c.id));
}

export async function setCapability(userId: string, id: string, enabled: boolean): Promise<Result> {
  const item = findCapability(id);
  if (!item) return { ok: false, message: "That agent or skill was not found." };
  if (item.blocked) return { ok: false, message: `${item.blocked}.` };
  const context = await agencyContextFor(userId);
  if (!context) return { ok: false, message: "Your account is not linked to an agency." };
  if (context.role === "analyst") return { ok: false, message: "Only an owner or manager can change this." };
  await withUser(userId, (c) => c.query(
    "insert into capability_settings (org_id, capability, enabled) values ($1, $2, $3) on conflict (org_id, capability) do update set enabled = excluded.enabled, updated_at = now()",
    [context.orgId, id, enabled]));
  return { ok: true };
}
